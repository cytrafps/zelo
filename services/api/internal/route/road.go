package route

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
)

// Road : la route sous la voiture d'après la carte (OpenStreetMap, via Valhalla), pour dessiner la
// chaussée quand la caméra ne voit plus les lignes (ADR 0016). Tout ce qui en sort est « estimé ».
type Road struct {
	// Lanes : nombre de voies dans le sens de la voiture. Valhalla en déduit un quand OSM ne dit
	// rien : ce n'est qu'un ordre de grandeur sur les petites routes.
	Lanes      int      `json:"lanes"`
	Class      string   `json:"class"` // motorway, trunk, primary… residential, service_other
	Use        string   `json:"use"`   // road, ramp, turn_channel…
	Names      []string `json:"names"`
	Roundabout bool     `json:"roundabout"`
	Tunnel     bool     `json:"tunnel"`
	Bridge     bool     `json:"bridge"`
	// Shape : le tracé recalé de ce tronçon jusqu'à la dernière position, [lon, lat].
	Shape [][2]float64 `json:"shape"`
}

// MaxTracePoints : quelques secondes de positions suffisent à recaler la voiture.
const MaxTracePoints = 50

type tracePoint struct {
	Lat float64 `json:"lat"`
	Lon float64 `json:"lon"`
}

type traceRequest struct {
	Shape      []tracePoint `json:"shape"`
	Costing    Mode         `json:"costing"`
	ShapeMatch string       `json:"shape_match"`
	Filters    struct {
		Attributes []string `json:"attributes"`
		Action     string   `json:"action"`
	} `json:"filters"`
}

type traceResponse struct {
	Edges []struct {
		LaneCount  int      `json:"lane_count"`
		RoadClass  string   `json:"road_class"`
		Use        string   `json:"use"`
		Names      []string `json:"names"`
		Roundabout bool     `json:"roundabout"`
		Tunnel     bool     `json:"tunnel"`
		Bridge     bool     `json:"bridge"`
		Begin      int      `json:"begin_shape_index"`
		End        int      `json:"end_shape_index"`
	} `json:"edges"`
	Shape   string `json:"shape"`
	Matched []struct {
		Type      string `json:"type"`
		EdgeIndex *int   `json:"edge_index"`
	} `json:"matched_points"`
	ErrorCode int    `json:"error_code"`
	Error     string `json:"error"`
}

// Road recale les dernières positions sur la carte (trace_attributes) et décrit le tronçon de la
// dernière position recalée. Les positions ne sont gardées que le temps de la requête.
func (c *Client) Road(ctx context.Context, pts []Point) (Road, error) {
	var req traceRequest
	for _, p := range pts {
		req.Shape = append(req.Shape, tracePoint{p.Lat, p.Lon})
	}
	req.Costing, req.ShapeMatch = Car, "map_snap"
	req.Filters.Action = "include"
	req.Filters.Attributes = []string{"edge.lane_count", "edge.road_class", "edge.use", "edge.names",
		"edge.roundabout", "edge.tunnel", "edge.bridge", "edge.begin_shape_index", "edge.end_shape_index",
		"matched.type", "matched.edge_index", "shape"}
	body, _ := json.Marshal(req)
	hreq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/trace_attributes", bytes.NewReader(body))
	if err != nil {
		return Road{}, err
	}
	hreq.Header.Set("Content-Type", "application/json")
	res, err := c.http.Do(hreq)
	if err != nil {
		return Road{}, fmt.Errorf("valhalla: %w", err)
	}
	defer res.Body.Close()
	return parseTrace(io.LimitReader(res.Body, 4<<20), res.StatusCode)
}

func parseTrace(r io.Reader, status int) (Road, error) {
	var out traceResponse
	if err := json.NewDecoder(r).Decode(&out); err != nil {
		return Road{}, fmt.Errorf("valhalla: réponse illisible (HTTP %d): %w", status, err)
	}
	// Valhalla répond 400 pour tout ; seul son code dit pourquoi (docs/api/route/api-reference.md) :
	// 170-171, aucune route assez proche ou région isolée ; 442-444, positions sur la carte mais sans trajet qui
	// les relie. Le reste (requête mal formée…) est notre faute : erreur serveur, pas « hors de la carte ».
	if status == http.StatusBadRequest {
		switch out.ErrorCode {
		case 170, 171:
			return Road{}, ErrOutOfArea
		case 442, 443, 444:
			return Road{}, ErrNoMatch
		}
	}
	if status != http.StatusOK {
		return Road{}, fmt.Errorf("valhalla: HTTP %d, %d: %s", status, out.ErrorCode, out.Error)
	}
	edge := -1
	for i := len(out.Matched) - 1; i >= 0 && edge < 0; i-- {
		if m := out.Matched[i]; m.Type != "unmatched" && m.EdgeIndex != nil && *m.EdgeIndex < len(out.Edges) {
			edge = *m.EdgeIndex
		}
	}
	if edge < 0 {
		return Road{}, ErrOutOfArea
	}
	e := out.Edges[edge]
	shape, err := decodePolyline6(out.Shape)
	if err != nil {
		return Road{}, fmt.Errorf("valhalla: tracé : %w", err)
	}
	road := Road{Lanes: e.LaneCount, Class: e.RoadClass, Use: e.Use, Names: e.Names,
		Roundabout: e.Roundabout, Tunnel: e.Tunnel, Bridge: e.Bridge}
	if e.Begin >= 0 && e.Begin <= e.End && e.End < len(shape) {
		road.Shape = shape[e.Begin : e.End+1]
	}
	if road.Names == nil {
		road.Names = []string{}
	}
	return road, nil
}
