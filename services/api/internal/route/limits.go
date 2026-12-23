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

type edge struct {
	Length float64 `json:"length"` // km
	// SpeedLimit : km/h, absent si inconnu, « unlimited » sur une autoroute allemande.
	SpeedLimit json.RawMessage `json:"speed_limit"`
	Toll       bool            `json:"toll"`
}

// maxWalk : points relus en une demande. Valhalla refuse un tracé de plus de 16 000 points ou de 1 000 km, et
// le suit par récursion : au-delà d'environ 11 000 arêtes, sa pile déborde et le service s'arrête.
const maxWalk = 6000

// Edges relit le tracé arête par arête : les limitations de vitesse, une entrée par changement, et les
// morceaux à péage. L'itinéraire ne suffit pas pour ceux-ci : sa classe « toll » couvre toute une
// autoroute dès qu'un morceau est payant. Un long trajet est relu en plusieurs demandes.
func (c *Client) Edges(ctx context.Context, r Route, mode Mode) ([]Limit, []toll.Stretch, error) {
	line := r.Coordinates
	if len(line) < 2 {
		return nil, nil, nil
	}
	var edges []edge
	// Des parts égales, reliées par un point commun : jamais un dernier morceau de quelques mètres.
	segments := len(line) - 1
	parts := (segments + maxWalk - 2) / (maxWalk - 1)
	for i := range parts {
		got, err := c.walk(ctx, line[i*segments/parts:(i+1)*segments/parts+1], mode)
		if err != nil {
			return nil, nil, err
		}
		edges = append(edges, got...)
	}
	limits, tolled := readEdges(edges, line)
	return limits, tolled, nil
}

// walk : les arêtes d'un morceau de tracé. Il vient d'un calcul Valhalla : edge_walk le suit sans
// recalage coûteux.
func (c *Client) walk(ctx context.Context, line [][2]float64, mode Mode) ([]edge, error) {
	req := limitsRequest{EncodedPolyline: encodePolyline6(line), Costing: mode, ShapeMatch: "edge_walk"}
	req.Filters.Action = "include"
	req.Filters.Attributes = []string{"edge.length", "edge.speed_limit", "edge.toll"}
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
		return nil, fmt.Errorf("valhalla: arêtes : HTTP %d", res.StatusCode)
	}
	var out struct {
		Edges []edge `json:"edges"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 8<<20)).Decode(&out); err != nil {
		return nil, fmt.Errorf("valhalla: arêtes illisibles : %w", err)
	}
	return out.Edges, nil
}

func readEdges(edges []edge, line [][2]float64) (limits []Limit, tolled []toll.Stretch) {
	along := 0.0
	for _, e := range edges {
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
	return limits, tolled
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
