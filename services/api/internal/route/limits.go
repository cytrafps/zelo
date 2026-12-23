package route

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/cytrafps/zelo/services/api/internal/toll"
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
		Toll       bool            `json:"toll"`
	} `json:"edges"`
}

// Edges relit le tracé arête par arête : les limitations de vitesse, une entrée par changement, et les
// morceaux à péage. L'itinéraire ne suffit pas pour ceux-ci : sa classe « toll » couvre toute une
// autoroute dès qu'un morceau est payant. Le tracé vient d'un calcul Valhalla : edge_walk le suit
// sans recalage coûteux.
func (c *Client) Edges(ctx context.Context, r Route, mode Mode) ([]Limit, []toll.Stretch, error) {
	if r.geometry == "" {
		return nil, nil, nil
	}
	req := limitsRequest{EncodedPolyline: r.geometry, Costing: mode, ShapeMatch: "edge_walk"}
	req.Filters.Action = "include"
	req.Filters.Attributes = []string{"edge.length", "edge.speed_limit", "edge.toll"}
	body, _ := json.Marshal(req)
	hreq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/trace_attributes", bytes.NewReader(body))
	if err != nil {
		return nil, nil, err
	}
	hreq.Header.Set("Content-Type", "application/json")
	res, err := c.http.Do(hreq)
	if err != nil {
		return nil, nil, fmt.Errorf("valhalla: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, nil, fmt.Errorf("valhalla: arêtes : HTTP %d", res.StatusCode)
	}
	return parseEdges(io.LimitReader(res.Body, 8<<20), r.Coordinates)
}

func parseEdges(r io.Reader, line [][2]float64) ([]Limit, []toll.Stretch, error) {
	var out limitsResponse
	if err := json.NewDecoder(r).Decode(&out); err != nil {
		return nil, nil, fmt.Errorf("valhalla: arêtes illisibles : %w", err)
	}
	var limits []Limit
	var tolled []toll.Stretch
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
		if e.Toll {
			tolled = append(tolled, toll.Stretch{From: along, To: along + e.Length*1000})
		}
		along += e.Length * 1000
	}
	place(tolled, along, line)
	return limits, tolled, nil
}

// place donne à chaque morceau la position de son milieu, et ramène ses abscisses à la longueur du
// tracé, celle des postes de péage (les deux diffèrent de quelques mètres par kilomètre).
func place(tolled []toll.Stretch, total float64, line [][2]float64) {
	if len(tolled) == 0 || len(line) < 2 {
		return
	}
	cum := make([]float64, len(line))
	for i := 1; i < len(cum); i++ {
		cum[i] = cum[i-1] + meters(line[i-1], line[i])
	}
	k, scale := 0, cum[len(cum)-1]/total
	for i := range tolled {
		t := &tolled[i]
		t.From, t.To = t.From*scale, t.To*scale
		for k+1 < len(cum)-1 && cum[k+1] < (t.From+t.To)/2 {
			k++
		}
		t.Lon, t.Lat = line[k][0], line[k][1]
	}
}
