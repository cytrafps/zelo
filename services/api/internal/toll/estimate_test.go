package toll

import (
	"math"
	"testing"
)

// Le vrai prix et les kilomètres payants (OpenStreetMap) relevés le 23 décembre 2026.
func TestGuess(t *testing.T) {
	montelimar := Stretch{Lat: 44.52, Lon: 4.79} // A 7, ASF
	millau := Stretch{Lat: 44.08, Lon: 3.02}     // le viaduc
	along := func(s Stretch, from, km float64) Stretch { s.From, s.To = from*1000, (from+km)*1000; return s }
	for _, c := range []struct {
		name   string
		f      Fare
		c      Class
		tolled []Stretch
		want   float64
	}{
		{"Lyon – Marseille (28,10 €)", Fare{}, Car, []Stretch{along(montelimar, 20, 250)}, 29},
		{"à moto", Fare{}, Moto, []Stretch{along(montelimar, 20, 250)}, 17},
		{"Paris – Marseille : le ticket APRR connu, puis l'estimation", Fare{Price: 41.3, paid: []Stretch{{From: 40_000, To: 430_000}}}, Car,
			[]Stretch{along(montelimar, 60, 300), along(montelimar, 460, 250)}, 70},
		{"tarif déjà complet", Fare{Price: 14.6, Complete: true}, Car, []Stretch{along(montelimar, 0, 100)}, 0},
		{"viaduc de Millau : payé au passage, pas au kilomètre", Fare{}, Car, []Stretch{along(millau, 100, 13)}, 0},
		{"rien à payer au kilomètre", Fare{}, Car, nil, 0},
	} {
		c.f.Guess(c.c, c.tolled)
		if c.f.Estimate != c.want {
			t.Errorf("%s : %v, want %v", c.name, c.f.Estimate, c.want)
		}
	}
}

// Chaque tarif reste plausible : entre 8 et 26 centimes par kilomètre pour une voiture.
func TestCompanyRates(t *testing.T) {
	known := 0
	for _, g := range companyGates {
		if g.perKm != 0 {
			known++
			if g.perKm < .08 || g.perKm > .26 {
				t.Fatalf("tarif %v", g.perKm)
			}
		}
		if math.Abs(g.lat-46.5) > 5 || g.lon < -5 || g.lon > 9 {
			t.Fatalf("gare hors de France : %+v", g)
		}
	}
	if known < 1000 || known == len(companyGates) {
		t.Fatalf("%d gares avec un tarif sur %d", known, len(companyGates))
	}
}
