package toll

import (
	"strings"
	"testing"
	"time"
)

// gare : indice de la première gare du réseau dont le nom contient s.
func gare(t *testing.T, s string) (*Network, int) {
	t.Helper()
	for _, n := range Sanef {
		for i, g := range n.Gares {
			if strings.Contains(g, s) {
				return n, i
			}
		}
	}
	t.Fatalf("gare %q introuvable", s)
	return nil, 0
}

// Tarifs relevés à la main dans la grille Sanef du 1er février 2026.
func TestSanefGrid(t *testing.T) {
	if len(Sanef) != 3 {
		t.Fatalf("%d réseaux, 3 attendus", len(Sanef))
	}
	for _, c := range []struct {
		class   Class
		a, b    string
		want    float64
		present bool
	}{
		{Car, "Thillois", "Taissy", 2.8, true},
		{Car, "Taissy", "Thillois", 2.8, true}, // dans les deux sens
		{Car, "REIMS SUD", "REIMS NORD", 0.5, true},
		{Car, "CHÂLONS", "Thillois", 4.8, true},
		{Car, "STRASBOURG", "Taissy", 32.2, true},
		{Car, "PARIS / NOISY", "Thillois", 12.6, true},
		{Car, "Courcy", "LAON", 4.8, true},
		{Car, "Courcy", "CALAIS", 26.6, true},
		{Moto, "Thillois", "Taissy", 1.5, true},
		{Car, "REIMS NORD", "Thillois", 0, false}, // case grise
		{Car, "VERDUN", "Taissy", 0, false},       // section gratuite
	} {
		n, a := gare(t, c.a)
		m, b := gare(t, c.b)
		if n != m {
			t.Fatalf("%s et %s : réseaux différents", c.a, c.b)
		}
		got, ok := n.Price(c.class, a, b)
		if ok != c.present || got != c.want {
			t.Errorf("%s → %s (classe %d) : %v %v, attendu %v %v", c.a, c.b, c.class, got, ok, c.want, c.present)
		}
	}
	n, _ := gare(t, "Courcy")
	if p, ok := n.Flat(Car, "LA NEUVILLETTE N°15", winter); !ok || p != 0.9 {
		t.Errorf("La Neuvillette : %v %v", p, ok)
	}
}

var winter, summer = time.Date(2026, 12, 23, 9, 0, 0, 0, time.UTC), time.Date(2026, 7, 14, 9, 0, 0, 0, time.UTC)

// Prix de l'arrêté du 28 janvier 2026, relus dans ses annexes III, IV, VII, IX et X.
func TestDecree(t *testing.T) {
	price := func(c Class, a, b string) float64 {
		from, _ := Lookup(a)
		to, ok := Lookup(b)
		if !ok {
			t.Fatal(b)
		}
		p, _ := from.price(c, to)
		return p
	}
	for _, c := range []struct {
		class Class
		a, b  string
		want  float64
	}{
		{Car, "Roumois (A28)", "Alençon (A28)", 34.8}, {Moto, "Roumois (A28)", "Alençon (A28)", 20.3},
		{Car, "Sées (A28)", "Bernay (A28)", 9.4}, {Car, "Bazas (A65)", "Thèze (A65)", 18.4},
		{Car, "Aire-sur-l'Adour centre (A65)", "Aire-sur-l'Adour Sud (A65)", 0}, // « - » dans l'arrêté
		{Car, "Bazas (A65)", "Bernay (A28)", 0},
	} {
		if got := price(c.class, c.a, c.b); got != c.want {
			t.Errorf("%s – %s : %v, veut %v", c.a, c.b, got, c.want)
		}
	}
	day := func(m time.Month, d int) time.Time { return time.Date(2026, m, d, 12, 0, 0, 0, time.UTC) }
	millau, _ := Lookup("Viaduc de Millau")
	for _, c := range []struct {
		class Class
		day   time.Time
		want  float64
	}{{Car, day(6, 14), 11.3}, {Car, day(6, 15), 13.8}, {Car, day(9, 15), 13.8}, {Car, day(9, 16), 11.3}, {Moto, winter, 6.8}, {Moto, summer, 6.8}} {
		if p, only, ok := millau.flat(c.class, c.day); p != c.want || !only || !ok {
			t.Errorf("Millau, classe %d, %s : %v, veut %v", c.class, c.day.Format("2/1"), p, c.want)
		}
	}
}

func TestDecreeGates(t *testing.T) {
	for _, c := range []struct {
		lat, lon float64
		want     string
	}{
		{49.354, .835, "Roumois (A28)"}, {48.633, .191, "Sées (A28)"}, {44.134, 3.026, "Viaduc de Millau"}, {43.835, -1.181, "Castets (A63)"},
		{48.638, .182, ""}, // la barrière de Sées sur l'A88, sans tarif
	} {
		g, ok := Match(Booth{Lat: c.lat, Lon: c.lon})
		if got := ""; ok != (c.want != "") || ok && g.Name != c.want {
			if ok {
				got = g.Name
			}
			t.Errorf("%v, %v : %q, veut %q", c.lat, c.lon, got, c.want)
		}
	}
	// Une barrière à plusieurs voies ne se paie qu'une fois ; deux barrières, deux fois.
	f := Compute(Car, winter, []Passage{{Gare: "Bouville (A150)", Along: 30_000}, {Gare: "Bouville (A150)", Along: 30_002}, {Gare: "Bouville (A150)", Along: 30_010}})
	if f.Price != 4.2 || !f.Complete || len(f.Stops) != 1 {
		t.Errorf("A150 : %+v", f)
	}
	f = Compute(Car, winter, []Passage{{Gare: "Saugnac-et-Muret (A63)", Along: 60_000}, {Gare: "Castets (A63)", Along: 125_000}})
	if f.Price != 8.8 || !f.Complete || len(f.Stops) != 2 {
		t.Errorf("A63 : %+v", f)
	}
}
