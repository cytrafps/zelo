package lieu

import (
	"reflect"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/overpass"
)

func TestFromElements(t *testing.T) {
	node := func(id int64, tags map[string]string) overpass.Element {
		return overpass.Element{Type: "node", ID: id, Lat: 49.25, Lon: 4.03, Tags: tags}
	}
	got := FromElements([]overpass.Element{
		node(1, map[string]string{"amenity": "restaurant", "name": "L'Étoile d'Or", "cuisine": "local;italian", "addr:housenumber": "12",
			"addr:street": "Rue de Vesle", "addr:postcode": "51100", "addr:city": "Reims", "phone": "+33 (0)3 26 47 96 45", "website": "https://exemple.fr", "opening_hours": "Mo-Sa 12:00-14:00"}),
		node(2, map[string]string{"shop": "supermarket", "name": "Market", "brand": "Carrefour Market", "phone": "3639", "website": "javascript:alert(1)", "addr:housenumber": "3"}),
		node(3, map[string]string{"amenity": "restaurant"}),
		node(4, map[string]string{"amenity": "bench", "name": "Banc"}),
	})
	want := []Place{
		{ID: "node/1", Name: "L'Étoile d'Or", Category: "manger", Kind: "Restaurant", Cuisine: "italien", Address: "12 Rue de Vesle", City: "51100 Reims",
			Hours: "Mo-Sa 12:00-14:00", Phone: "0326479645", Website: "https://exemple.fr", Lat: 49.25, Lon: 4.03, Key: "l etoile d or restaurant italien"},
		{ID: "node/2", Name: "Market", Category: "courses", Kind: "Supermarché", Lat: 49.25, Lon: 4.03, Key: "market carrefour market supermarche"},
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got  %+v\nwant %+v", got, want)
	}
}

func TestParse(t *testing.T) {
	for q, want := range map[string]Query{
		"un restaurant italien": {Category: "manger", Word: "restaurant", Words: []string{"italien"}},
		"Pharmacies":            {Category: "pharmacie", Word: "pharmacies"},
		"Carrefour":             {Words: []string{"carrefour"}},
		"L'Étoile d’Or":         {Words: []string{"etoile", "or"}},
		"Le Café du Palais":     {Category: "cafe", Word: "cafe", Words: []string{"palais"}},
		"McDonald's":            {Words: []string{"mcdonalds"}},
		"  ":                    {},
		"a b c d e f g h i":     {Words: []string{"b", "c", "e", "f", "g", "h"}},
	} {
		if got := Parse(q); !reflect.DeepEqual(got, want) {
			t.Errorf("%q : %+v, attendu %+v", q, got, want)
		}
	}
}
