package toll

import (
	"cmp"
	"math"
	"slices"
	"strings"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/overpass"
)

func TestGateNamesUnique(t *testing.T) {
	seen := map[string]bool{}
	for _, g := range Gates {
		if seen[g.Name] {
			t.Errorf("gare %q en double : Lookup par nom ambigu", g.Name)
		}
		seen[g.Name] = true
	}
}

// Sans nom connu de la grille Sanef, un poste se rattache à la gare officielle la plus proche.
func TestMatchByPosition(t *testing.T) {
	for _, c := range []struct {
		booth Booth
		want  string
	}{
		{Booth{Lat: 49.04220, Lon: 4.32100}, "CHÂLONS-EN-CHAMPAGNE / LA VEUVE N°24"},
		{Booth{Lat: 49.04475, Lon: 4.32275}, "CHALONS MOURMELON"}, // à 300 m de la précédente
		{Booth{Lat: 47.34460, Lon: 5.15930, Name: "Péage"}, "DIJON-ARC S/TILLE"},
		{Booth{Lat: 45.65455, Lon: 5.09467}, "ST QUENTIN FAL. BARRIERE"},
		{Booth{Lat: 43.6, Lon: 5.1}, ""},                                                   // loin de tout péage connu
		{Booth{Lat: 47.34460, Lon: 5.15930, Name: "Laon"}, "DIJON-ARC S/TILLE"},            // homonyme à 300 km
		{Booth{Lat: 45.8413, Lon: 3.1605, Name: "Clermont Barrière"}, "CLERMONT-BARRIERE"}, // pas Clermont-en-Argonne
		{Booth{Lat: 45.6728, Lon: 5.0512, Name: "Saint Exupéry"}, "SAINT EXUPERY"},         // à 1,7 km de sa position officielle
	} {
		got := ""
		if g, ok := Match(c.booth); ok {
			got = g.Name
		}
		if got != c.want {
			t.Errorf("%+v : %q, attendu %q", c.booth, got, c.want)
		}
	}
}

// Trajets sur plusieurs réseaux, et prix fixes d'APRR. Prix lus dans les fichiers d'origine ; Paris – Lyon à 41,30 €
// est aussi le prix publié par la presse en 2026.
func TestComputeNational(t *testing.T) {
	pass := func(names ...string) (out []Passage) {
		for i, n := range names {
			out = append(out, Passage{Gare: n, Along: float64(i) * 50_000})
		}
		return out
	}
	const taissy = "REIMS EST (péage de Taissy)"
	for _, c := range []struct {
		name     string
		passed   []Passage
		price    float64
		complete bool
		kinds    string
	}{
		{"Reims – Dijon : un seul ticket, de Sanef à APRR", pass(taissy, "DIJON-ARC S/TILLE"), 29.6, true, "ticket paiement"},
		{"Paris – Lyon, puis un réseau sans grille", append(pass("FLEURY-EN-BIERE", "VILLEFRANCHE-LIMAS"), Passage{Along: 200_000}), 41.3, false, "ticket paiement ?"},
		{"Paris – Lyon – Grenoble : deux tickets", pass("FLEURY-EN-BIERE", "VILLEFRANCHE-LIMAS", "ST QUENTIN FAL. BARRIERE", "VOREPPE BARRIERE"), 41.3 + 13.7, true, "ticket paiement ticket paiement"},
		{"prix fixe seul", pass("QUINCIEUX BARRIERE"), 3.6, true, "paiement"},
		{"prix fixe d'une gare qui vend aussi des tickets", pass("VILLEFRANCHE-VILLE"), 2.8, true, "paiement"},
	} {
		f := Compute(Car, winter, c.passed)
		var kinds []string
		for _, s := range f.Stops {
			kinds = append(kinds, cmp.Or(s.Kind, "?"))
		}
		if f.Complete != c.complete || math.Abs(f.Price-c.price) > 1e-9 || strings.Join(kinds, " ") != c.kinds {
			t.Errorf("%s : %.2f complet=%v %v, attendu %.2f complet=%v %s", c.name, f.Price, f.Complete, kinds, c.price, c.complete, c.kinds)
		}
	}
}

func TestMatch(t *testing.T) {
	for _, c := range []struct {
		booth Booth
		want  string // "" : pas de gare
	}{
		{Booth{Name: "Péage de Thillois"}, "REIMS OUEST (péage de Thillois) N°22"},
		{Booth{Name: "Barrière de péage de Taissy"}, "REIMS EST (péage de Taissy)"},
		{Booth{Name: "Reims Sud"}, "REIMS SUD N°23"},
		{Booth{Name: "Péage de Courcy"}, "REIMS (péage de Courcy)"},
		{Booth{Name: "Péage de Reims"}, ""}, // « Reims » : Courcy ne se reconnaît qu'à son nom de péage
		// Nom donné par OSM aux barrières de Taissy : « Reims Est » désigne une seule gare.
		{Booth{Name: "Péage de Reims Est"}, "REIMS EST (péage de Taissy)"},
		{Booth{Name: "Reims Nord"}, "REIMS NORD (péage d'Ormes)"},
		{Booth{Name: "Châlons-en-Champagne"}, "CHÂLONS-EN-CHAMPAGNE / LA VEUVE N°24"},
		{Booth{Name: "La Neuvillette"}, "LA NEUVILLETTE N°15"},
		{Booth{Name: "Saint-Quentin"}, ""},       // Nord ou Sud : on ne choisit pas
		{Booth{Name: "Péage de Saint-Witz"}, ""}, // inconnu de la grille
		// Sans nom : la sortie voisine, son numéro ET son nom.
		{Booth{Exit: "23", ExitName: "Reims-Sud"}, "REIMS SUD N°23"},
		{Booth{Exit: "23", ExitName: "Cormontreuil"}, ""},
		{Booth{Exit: "24", ExitName: "Châlons-en-Champagne"}, "CHÂLONS-EN-CHAMPAGNE / LA VEUVE N°24"},
		{Booth{Exit: "24"}, ""}, // numéro seul : jamais
		// Nommé autrement : la sortie voisine ne compte pas.
		{Booth{Name: "Parking Gare", Exit: "23", ExitName: "Reims-Sud"}, ""},
	} {
		g, ok := Match(c.booth)
		got := ""
		if ok {
			got = g.Name
		}
		if got != c.want {
			t.Errorf("%+v : %q, attendu %q", c.booth, got, c.want)
		}
	}
}

func TestCompute(t *testing.T) {
	g := func(s string) string {
		t.Helper()
		gare, ok := Match(Booth{Name: s})
		if !ok {
			t.Fatalf("gare %q", s)
		}
		return gare.Name
	}
	noisy := Sanef[0].Gares[0]
	for _, n := range Sanef {
		if n.Gares[0] != noisy && len(n.Gares) > 30 {
			noisy = n.Gares[0] // réseau A4 – A26 Sud : Paris / Noisy en tête
		}
	}
	thillois, taissy, courcy := g("Thillois"), g("Taissy"), g("Courcy")
	chalons, neuvillette := g("Châlons-en-Champagne"), g("La Neuvillette")
	dormans, vatry := g("Dormans"), g("Vatry")
	chateau, _ := Match(Booth{Exit: "20", ExitName: "Château-Thierry"})
	pass := func(names ...string) (out []Passage) {
		for _, n := range names {
			out = append(out, Passage{Gare: n})
		}
		return out
	}
	for _, c := range []struct {
		name     string
		passed   []Passage
		price    float64
		complete bool
	}{
		{"Reims → Paris", pass(thillois, thillois, noisy), 12.6, true},
		{"Thillois → Taissy → Châlons (traversée de Reims gratuite, même ticket)", pass(thillois, taissy, chalons), 4.8, true},
		{"deux réseaux à la suite", pass(courcy, taissy, chalons), 3.0, false}, // Courcy seul : barrière sans tarif
		{"sortie puis retour sur l'autoroute : deux tickets", []Passage{{Gare: chateau.Name}, {Gare: dormans}, {Gare: thillois, Break: true}, {Gare: vatry}}, 2.3 + 7.1, true},
		{"poste non rattaché sur le trajet", []Passage{{Gare: dormans}, {Gare: ""}, {Gare: chalons}}, 0, false},
		{"péage fixe puis barrière", pass(neuvillette, courcy), 0.9, false},
		{"péage fixe seul", pass(neuvillette), 0.9, true},
		{"gare d'une ancienne grille", pass("GARE DISPARUE"), 0, false},
	} {
		f := Compute(Car, winter, c.passed)
		if f == nil || f.Complete != c.complete || f.Price < c.price-1e-9 || f.Price > c.price+1e-9 || f.AsOf != GridDate {
			t.Errorf("%s : %+v, attendu %.2f complet=%v", c.name, f, c.price, c.complete)
		}
	}
	if Compute(Car, winter, nil) != nil {
		t.Error("sans péage : nil attendu")
	}
}

// Ce que l'app montre à chaque péage : le ticket, puis le prix seulement quand il est sûr.
func TestStops(t *testing.T) {
	g := func(s string) string {
		t.Helper()
		gare, ok := Match(Booth{Name: s})
		if !ok {
			t.Fatalf("gare %q", s)
		}
		return gare.Name
	}
	thillois, taissy, chalons := g("Thillois"), g("Taissy"), g("Châlons-en-Champagne")
	neuvillette, courcy := g("La Neuvillette"), g("Courcy")
	at := func(gare string, along float64) Passage {
		return Passage{Gare: gare, Along: along, Lat: 49, Lon: along / 1e5}
	}
	for _, c := range []struct {
		name   string
		passed []Passage
		want   []Stop
	}{
		{"ticket puis paiement ; deux voies d'un même péage n'en font qu'un",
			[]Passage{at(chalons, 5_000), at(chalons, 5_010), at(thillois, 40_000)},
			[]Stop{{Lat: 49, Lon: 0.05, Kind: Ticket}, {Lat: 49, Lon: 0.4, Kind: Payment, Price: 4.8}}},
		{"une gare au milieu : pas de prix annoncé à la dernière",
			[]Passage{at(thillois, 1_000), at(taissy, 12_000), at(chalons, 45_000)},
			[]Stop{{Lat: 49, Lon: 0.01, Kind: Ticket}, {Lat: 49, Lon: 0.12}, {Lat: 49, Lon: 0.45, Kind: Payment}}},
		{"péage fixe, puis barrière seule",
			[]Passage{at(neuvillette, 1_000), at(courcy, 9_000)},
			[]Stop{{Lat: 49, Lon: 0.01, Kind: Payment, Price: 0.9}, {Lat: 49, Lon: 0.09}}},
		{"poste inconnu : montré, sans consigne",
			[]Passage{at("", 3_000), at("", 3_020)},
			[]Stop{{Lat: 49, Lon: 0.03}}},
	} {
		if got := Compute(Car, winter, c.passed).Stops; !slices.Equal(got, c.want) {
			t.Errorf("%s : %+v, attendu %+v", c.name, got, c.want)
		}
	}
}

// La requête doit rendre les coordonnées des nœuds (« out tags » ne les donne pas) et ne viser que
// les postes posés sur une autoroute ou une bretelle.
func TestQuery(t *testing.T) {
	q := Query(overpass.BBox{MinLon: 3.38, MinLat: 48.51, MaxLon: 5.04, MaxLat: 49.41})
	if !strings.HasSuffix(q, ";);out;") || !strings.Contains(q, `node(w.m)["barrier"="toll_booth"]`) {
		t.Fatalf("requête : %s", q)
	}
}
