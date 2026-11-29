package main

import (
	"errors"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/overpass"
)

func TestZonesFor(t *testing.T) {
	box := overpass.BBox{MinLon: 3.38, MinLat: 48.51, MaxLon: 5.04, MaxLat: 49.41}
	if z := zonesFor([]overpass.Departement{"02", "51"}, box); len(z) != 2 || z[0] != overpass.Zone(overpass.Departement("02")) {
		t.Fatalf("départements prioritaires : %v", z)
	}
	if z := zonesFor(nil, box); len(z) != 1 || z[0] != overpass.Zone(box) {
		t.Fatalf("boîte à défaut : %v", z)
	}
	if z := zonesFor(nil, overpass.BBox{}); z != nil {
		t.Fatalf("rien sans zone : %v", z)
	}
}

// Un élément à cheval sur deux départements revient deux fois : il n'est gardé qu'une fois. Une
// zone en échec fait échouer le tout (les données de la veille restent).
func TestCollect(t *testing.T) {
	zones := []overpass.Zone{overpass.Departement("02"), overpass.Departement("51")}
	got, err := collect(zones, func(z overpass.Zone) ([]string, error) {
		if z == overpass.Zone(overpass.Departement("02")) {
			return []string{"way/1", "way/2"}, nil
		}
		return []string{"way/2", "way/3"}, nil
	}, func(s string) string { return s })
	if err != nil || len(got) != 3 {
		t.Fatalf("got %v, %v", got, err)
	}
	_, err = collect(zones, func(z overpass.Zone) ([]string, error) {
		if z == overpass.Zone(overpass.Departement("51")) {
			return nil, errors.New("Overpass saturé")
		}
		return []string{"way/1"}, nil
	}, func(s string) string { return s })
	if err == nil || err.Error() != "département 51: Overpass saturé" {
		t.Fatalf("erreur attendue avec la zone, got %v", err)
	}
}
