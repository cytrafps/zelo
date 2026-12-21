package fuel

import (
	"strings"
	"testing"
	"time"
)

// Extraits du flux réel du 21/12/2026.
const horairesXML = `<?xml version="1.0" encoding="UTF-8"?><pdv_liste>
<pdv id="1" latitude="4925590" longitude="403420"><horaires automate-24-24="">
  <jour id="1" nom="Lundi" ferme=""><horaire ouverture="07.00" fermeture="12.00"/><horaire ouverture="14.00" fermeture="19.30"/></jour>
  <jour id="5" nom="Vendredi" ferme=""><horaire ouverture="18.00" fermeture="02.00"/></jour>
  <jour id="6" nom="Samedi" ferme="1"/>
  <jour id="7" nom="Dimanche" ferme="1"/>
</horaires></pdv>
<pdv id="2" latitude="4925590" longitude="403420"><horaires automate-24-24="1">
  <jour id="7" nom="Dimanche" ferme="1"/>
</horaires></pdv>
<pdv id="3" latitude="4925590" longitude="403420"><horaires automate-24-24="">
  <jour id="1" nom="Lundi" ferme=""><horaire ouverture="01.00" fermeture="01.00"/></jour>
  <jour id="2" nom="Mardi" ferme=""><horaire ouverture="00.00" fermeture="23.59"/></jour>
</horaires></pdv>
<pdv id="4" latitude="4925590" longitude="403420"></pdv>
</pdv_liste>`

func TestHoursState(t *testing.T) {
	got, err := Parse(strings.NewReader(horairesXML))
	if err != nil {
		t.Fatal(err)
	}
	at := func(s string) time.Time {
		v, err := time.ParseInLocation("2006-01-02 15:04", s, paris)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	// Le 21/12/2026 est un lundi.
	cases := []struct {
		st          int
		when        string
		open, known bool
		opens       string
	}{
		{0, "2026-12-21 08:00", true, true, ""},
		{0, "2026-12-21 12:30", false, true, "2026-12-21 14:00"}, // pause de midi
		{0, "2026-12-21 06:00", false, true, "2026-12-21 07:00"},
		{0, "2026-12-21 21:00", false, true, ""},                 // fermée, mais mardi inconnu : pas d’heure promise
		{0, "2026-12-26 01:30", true, true, ""},                  // samedi fermé, mais le vendredi déborde
		{0, "2026-12-26 03:00", false, true, "2026-12-28 07:00"}, // samedi et dimanche fermés
		{0, "2026-12-22 10:00", false, false, ""},                // mardi : rien de publié
		{1, "2026-12-27 03:00", true, true, ""},                  // automate 24/24, même jour fermé
		{2, "2026-12-21 10:00", false, false, ""},                // « 01.00-01.00 » ne dit rien
		{2, "2026-12-22 23:59", true, true, ""},                  // « 00.00-23.59 » : toute la journée
		{3, "2026-12-21 10:00", false, false, ""},                // pas d'horaires
	}
	for _, c := range cases {
		open, known, opens := got[c.st].Hours.State(at(c.when))
		var want time.Time
		if c.opens != "" {
			want = at(c.opens)
		}
		if open != c.open || known != c.known || !opens.Equal(want) {
			t.Errorf("station %s à %s : ouverte=%v connue=%v ouvre=%v, veut %v %v %v",
				got[c.st].ID, c.when, open, known, opens, c.open, c.known, want)
		}
	}
	if got[3].Hours != nil {
		t.Error("pas de <horaires> : Hours doit être nil")
	}
}
