// Package junction lit les feux tricolores, stops et cédez-le-passage d'OpenStreetMap (via
// Overpass) : ils donnent au guidage ses repères, « au feu, tournez à droite ».
package junction

import (
	"context"
	"errors"
	"net/http"
	"strconv"

	"github.com/cytrafps/zelo/services/api/internal/overpass"
)

type Control struct {
	ID       string // « node/123 »
	Kind     string // « feu », « stop », « cédez »
	Lat, Lon float64
}

// Query : feux, stops et cédez-le-passage de la zone. Les feux réservés aux piétons (traversée
// seule) ne marquent pas un carrefour : ils sont écartés.
func Query(z overpass.Zone) string {
	f := z.Filter()
	return `[out:json][timeout:180];` + z.Prelude() + `(node["highway"="traffic_signals"]` + f + `;node["highway"="stop"]` + f +
		`;node["highway"="give_way"]` + f + `;);out;`
}

func Fetch(ctx context.Context, client *http.Client, endpoint string, z overpass.Zone) ([]Control, error) {
	if overpass.Empty(z) {
		return nil, errors.New("zone d'import obligatoire : Overpass ne sert pas la France entière")
	}
	els, err := overpass.Fetch(ctx, client, endpoint, Query(z))
	if err != nil {
		return nil, err
	}
	return FromElements(els), nil
}

func FromElements(els []overpass.Element) []Control {
	out := make([]Control, 0, len(els))
	for _, e := range els {
		if e.Type != "node" || (e.Lat == 0 && e.Lon == 0) {
			continue
		}
		var kind string
		switch e.Tags["highway"] {
		case "traffic_signals":
			if e.Tags["traffic_signals"] == "crossing_only" {
				continue
			}
			kind = "feu"
		case "stop":
			kind = "stop"
		case "give_way":
			kind = "cédez"
		default:
			continue
		}
		out = append(out, Control{ID: "node/" + strconv.FormatInt(e.ID, 10), Kind: kind, Lat: e.Lat, Lon: e.Lon})
	}
	return out
}
