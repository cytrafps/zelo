package route

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
)

// Limit : à partir de At mètres depuis le départ, la vitesse maximale est Kmh ; 0 : inconnue
// (OpenStreetMap ne la donne pas). L'app n'affiche rien plutôt qu'une limitation devinée.
type Limit struct {
	At  int `json:"at"`
	Kmh int `json:"kmh"`
}

type limitsRequest struct {
	EncodedPolyline string `json:"encoded_polyline"`
	Costing         Mode   `json:"costing"`
	ShapeMatch      string `json:"shape_match"`
	Filters         struct {
		Attributes []string `json:"attributes"`
		Action     string   `json:"action"`
	} `json:"filters"`
}

type limitsResponse struct {
	Edges []struct {
		Length float64 `json:"length"` // km
		// SpeedLimit : km/h, absent si inconnu, « unlimited » sur une autoroute allemande.
		SpeedLimit json.RawMessage `json:"speed_limit"`
	} `json:"edges"`
}

// Limits : les limitations de vitesse du tracé, une entrée par changement. Le tracé vient d'un
// calcul Valhalla : edge_walk le suit arête par arête, sans recalage coûteux.
func (c *Client) Limits(ctx context.Context, r Route, mode Mode) ([]Limit, error) {
	if r.geometry == "" {
		return nil, nil
	}
	req := limitsRequest{EncodedPolyline: r.geometry, Costing: mode, ShapeMatch: "edge_walk"}
	req.Filters.Action = "include"
	req.Filters.Attributes = []string{"edge.length", "edge.speed_limit"}
	body, _ := json.Marshal(req)
	hreq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/trace_attributes", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	hreq.Header.Set("Content-Type", "application/json")
	res, err := c.http.Do(hreq)
	if err != nil {
		return nil, fmt.Errorf("valhalla: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("valhalla: limitations : HTTP %d", res.StatusCode)
	}
	return parseLimits(io.LimitReader(res.Body, 8<<20))
}

func parseLimits(r io.Reader) ([]Limit, error) {
	var out limitsResponse
	if err := json.NewDecoder(r).Decode(&out); err != nil {
		return nil, fmt.Errorf("valhalla: limitations illisibles : %w", err)
	}
	var limits []Limit
	along := 0.0
	for _, e := range out.Edges {
		kmh := 0
		// Un nombre plausible seulement ; « unlimited », 0 ou absent : inconnue.
		if v := 0; json.Unmarshal(e.SpeedLimit, &v) == nil && v > 0 && v <= 130 {
			kmh = v
		}
		if len(limits) == 0 || limits[len(limits)-1].Kmh != kmh {
			limits = append(limits, Limit{At: int(along), Kmh: kmh})
		}
		along += e.Length * 1000
	}
	return limits, nil
}
