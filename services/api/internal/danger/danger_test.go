package danger

import (
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Lignes inventées, au format du fichier publié (latin-1, « NA », espace devant Longitude).
const sample = "Num\xe9ro de radar;Type de radar;Date de mise en service;VMA ;Latitude; Longitude\n" +
	"1;ETF;01/01/2020 00:00;80;+49.31000;+3.65000\n" +
	"2;ETFR;01/01/2020 00:00;NA;+49.250;+4.030\n" + // vitesse inconnue, 3 décimales
	"3;ETF;01/01/2020 00:00;90;+16.25425;-61.56169\n" + // Guadeloupe
	"4;ETF;01/01/2020 00:00;80;+49.3;+3.6\n" + // à 5 km près
	"5;ETF;01/01/2020 00:00;80;;\n"

func TestParse(t *testing.T) {
	got, err := Parse(strings.NewReader(sample), []byte("clé"))
	if err != nil || len(got) != 2 {
		t.Fatalf("%v %+v", err, got)
	}
	if a := got[0]; a.Lat != 49.31 || a.Lon != 3.65 || a.Kmh != 80 || a.ErrM > 1 {
		t.Errorf("première ligne : %+v", a)
	}
	if b := got[1]; b.Kmh != 0 || math.Abs(b.ErrM-55.66) > 0.1 {
		t.Errorf("vitesse inconnue, arrondi : %+v", b)
	}
	again, _ := Parse(strings.NewReader(sample), []byte("clé"))
	other, _ := Parse(strings.NewReader(sample), []byte("autre"))
	for i, s := range got {
		if math.Abs(s.Shift) > maxShift || s.Shift != again[i].Shift || s.Shift == other[i].Shift {
			t.Errorf("décalage : %v, relu %v, autre clé %v", s.Shift, again[i].Shift, other[i].Shift)
		}
	}
	if _, err := Parse(strings.NewReader("a;b;c;d;e;f\n"), nil); err == nil {
		t.Error("un en-tête inconnu doit être refusé")
	}
}

// Une liste tronquée ne doit pas remplacer la bonne.
func TestFetchRefusesShortList(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte(sample)) }))
	defer srv.Close()
	if got, err := Fetch(t.Context(), srv.Client(), srv.URL, nil); err == nil {
		t.Errorf("%d lignes acceptées", len(got))
	}
}
