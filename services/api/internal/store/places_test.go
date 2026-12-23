package store

import (
	"context"
	"strings"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/lieu"
)

func TestPlaces(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	place := func(id, name, category, kind, cuisine string, lat, lon float64) lieu.Place {
		return lieu.Place{ID: id, Name: name, Category: category, Kind: kind, Cuisine: cuisine, Lat: lat, Lon: lon,
			Key: lieu.Key(name + " " + kind + " " + cuisine)}
	}
	all := []lieu.Place{
		place("n1", "Le Café du Palais", "manger", "Restaurant", "français", 49.2536, 4.0310),
		place("n2", "L'Étoile d'Or", "manger", "Restaurant", "italien", 49.2600, 4.0300),
		place("n3", "Chez Lou", "cafe", "Café", "", 49.2540, 4.0320),
		place("n4", "Étoile", "manger", "Restaurant", "", 45.7500, 4.8500),
		place("n5", "McDonald's", "manger", "Restauration rapide", "burger", 49.2700, 4.0500),
		place("n6", "UFR Sciences", "ecole", "Établissement supérieur", "", 49.2536, 4.0320),
		place("n7", "Super U", "courses", "Supermarché", "", 49.2540, 4.0380),
		place("n8", "C&A", "boutique", "Vêtements", "", 49.2550, 4.0300),
	}
	if err := s.SavePlaces(ctx, all); err != nil {
		t.Fatal(err)
	}
	search := func(q lieu.Query) string {
		t.Helper()
		ps, err := s.Places(ctx, q, 49.2536, 4.0312, 30)
		if err != nil {
			t.Fatal(err)
		}
		ids := make([]string, len(ps))
		for i, p := range ps {
			ids[i] = p.ID
		}
		return strings.Join(ids, " ")
	}
	for q, want := range map[string]string{
		"resto":            "n1 n2 n5 n4", // du plus proche au plus loin
		"étoile":           "n2 n4",
		"resto italien":    "n2",
		"cafe":             "n3",
		"Café du Palais":   "n1", // un restaurant, malgré son nom
		"mcdo":             "n5",
		"McDonald's":       "n5",
		"super u":          "n7 n6", // les mots entiers d'abord
		"c&a":              "n8",    // deux lettres : seulement des mots entiers
		"toile":            "",      // un mot se cherche par son début
		"boulangerie paul": "",
	} {
		if got := search(lieu.Parse(q)); got != want {
			t.Errorf("%q : %q, attendu %q", q, got, want)
		}
	}
	if got := search(lieu.Query{Category: "cafe"}); got != "n3" {
		t.Errorf("tuile Cafés : %q", got)
	}

	// Import suivant : un nom corrigé, un lieu fermé, et les autres lignes laissées telles quelles.
	version := func(id string) (v string) {
		t.Helper()
		if err := s.db.QueryRow(ctx, `SELECT xmin::text FROM place WHERE id = $1`, id).Scan(&v); err != nil {
			t.Fatal(err)
		}
		return v
	}
	before := version("n1")
	all[1] = place("n2", "L'Étoile du Nord", "manger", "Restaurant", "italien", 49.2600, 4.0300)
	if err := s.SavePlaces(ctx, all[:4]); err != nil {
		t.Fatal(err)
	}
	if got := search(lieu.Parse("étoile nord")); got != "n2" {
		t.Errorf("nom corrigé : %q", got)
	}
	if got := search(lieu.Parse("mcdo")); got != "" {
		t.Errorf("lieu fermé encore là : %q", got)
	}
	if version("n1") != before {
		t.Error("une ligne inchangée a été réécrite")
	}
	if err := s.SavePlaces(ctx, nil); err == nil {
		t.Error("un import vide a vidé la table")
	}
}
