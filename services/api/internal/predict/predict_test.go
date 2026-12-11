package predict

import (
	"math"
	"testing"
	"time"
)

var paris = func() *time.Location {
	l, err := time.LoadLocation("Europe/Paris")
	if err != nil {
		panic(err)
	}
	return l
}()

// Une borne de bureau : prise de 8 h à 18 h en semaine, libre le reste du temps, sur n semaines
// à partir du lundi 2 novembre 2026 (heure de Paris).
func bureau(weeks int) (changes []Change, from, to time.Time) {
	from = time.Date(2026, 11, 2, 0, 0, 0, 0, paris)
	to = from.AddDate(0, 0, 7*weeks)
	changes = append(changes, Change{from, "libre"})
	for d := from; d.Before(to); d = d.AddDate(0, 0, 1) {
		if d.Weekday() == time.Saturday || d.Weekday() == time.Sunday {
			continue
		}
		changes = append(changes,
			Change{d.Add(8 * time.Hour), "occupe"},
			Change{d.Add(18 * time.Hour), "libre"})
	}
	return changes, from, to
}

func TestFitLearnsTheWeek(t *testing.T) {
	changes, from, to := bureau(4)
	m := Fit(changes, from, to, paris)
	mardi := func(h int) time.Time { return time.Date(2026, 12, 8, h, 30, 0, 0, paris) }
	if p := m.PFree(mardi(10)); p > 0.05 {
		t.Errorf("mardi 10 h : %.3f, attendu presque 0", p)
	}
	if p := m.PFree(mardi(3)); p < 0.95 {
		t.Errorf("mardi 3 h : %.3f, attendu presque 1", p)
	}
	if p := m.PFree(time.Date(2026, 12, 12, 10, 30, 0, 0, paris)); p < 0.95 {
		t.Errorf("samedi 10 h : %.3f, attendu presque 1", p)
	}
	// 50 h prises sur 168 : 118/168 du temps libre.
	if o := m.Overall(); math.Abs(o-118.0/168) > 1e-9 {
		t.Errorf("part libre : %.4f, attendu %.4f", o, 118.0/168)
	}
}

// Sans donnée, ni libre ni prise : 0,5. Les états inconnus ne pèsent pas.
func TestPriorAndUnknown(t *testing.T) {
	from := time.Date(2026, 11, 2, 0, 0, 0, 0, paris)
	m := Fit([]Change{{from, "inconnu"}}, from, from.AddDate(0, 0, 7), paris)
	if p := m.PFree(from.Add(5 * time.Hour)); p != 0.5 {
		t.Errorf("sans donnée : %.3f, attendu 0,5", p)
	}
}

// Un état à cheval sur deux heures est réparti entre les deux cases.
func TestSplitAcrossHours(t *testing.T) {
	from := time.Date(2026, 11, 2, 9, 30, 0, 0, paris) // lundi
	to := from.Add(time.Hour)
	m := Fit([]Change{{from, "libre"}}, from, to, paris)
	if got := m.known[time.Monday][9]; got != 1800 {
		t.Errorf("9 h : %v s, attendu 1800", got)
	}
	if got := m.known[time.Monday][10]; got != 1800 {
		t.Errorf("10 h : %v s, attendu 1800", got)
	}
}

// Les heures suivent Paris, changement d'heure compris : le 29 mars 2026, 8 h reste 8 h.
func TestLocalHoursAcrossDST(t *testing.T) {
	from := time.Date(2026, 3, 30, 8, 0, 0, 0, paris) // lundi, heure d'été
	m := Fit([]Change{{from, "occupe"}, {from.Add(time.Hour), "libre"}}, from, from.Add(2*time.Hour), paris)
	if m.known[time.Monday][8] != 3600 || m.free[time.Monday][8] != 0 {
		t.Errorf("8 h d'été mal rangée : connu %v, libre %v", m.known[time.Monday][8], m.free[time.Monday][8])
	}
}

// Sur une semaine de test qui suit le même rythme, la référence par heure fait bien mieux que la
// part libre globale, elle-même meilleure que 0,5.
func TestBrierRanksModels(t *testing.T) {
	changes, from, to := bureau(5)
	split := from.AddDate(0, 0, 28)
	m := Fit(changes, from, split, paris)
	hourly, n := Brier(m.PFree, changes, split, to, 15*time.Minute)
	overall, _ := Brier(func(time.Time) float64 { return m.Overall() }, changes, split, to, 15*time.Minute)
	coin, _ := Brier(func(time.Time) float64 { return 0.5 }, changes, split, to, 15*time.Minute)
	if n != 7*24*4 {
		t.Fatalf("%d instants évalués, attendu %d", n, 7*24*4)
	}
	if !(hourly < 0.01 && hourly < overall && overall < coin && math.Abs(coin-0.25) < 1e-9) {
		t.Errorf("Brier par heure %.4f, global %.4f, 0,5 %.4f", hourly, overall, coin)
	}
}
