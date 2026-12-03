package route

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// encodePolyline6 : l'inverse de decodePolyline6, pour écrire les réponses de test.
func encodePolyline6(pts [][2]float64) string {
	var b strings.Builder
	var lat, lon int64
	put := func(v int64) {
		u := uint64(v << 1)
		if v < 0 {
			u = ^u
		}
		for u >= 0x20 {
			b.WriteByte(byte(0x20|u&0x1f) + 63)
			u >>= 5
		}
		b.WriteByte(byte(u) + 63)
	}
	for _, p := range pts {
		la, lo := int64(math.Round(p[1]*1e6)), int64(math.Round(p[0]*1e6))
		put(la - lat)
		put(lo - lon)
		lat, lon = la, lo
	}
	return b.String()
}

// Réponse à la forme documentée de trace_attributes : deux tronçons, la dernière position sur le
// second (avenue à deux voies), la toute dernière non recalée.
func traceFixture() string {
	shape := encodePolyline6([][2]float64{{4.0301, 49.2501}, {4.0305, 49.2503}, {4.0310, 49.2506}, {4.0316, 49.2509}})
	return `{"edges":[
		{"lane_count":1,"road_class":"residential","use":"road","names":["Rue de Vesle"],"begin_shape_index":0,"end_shape_index":1},
		{"lane_count":2,"road_class":"primary","use":"road","names":["Avenue Jean Jaurès"],"bridge":true,"begin_shape_index":1,"end_shape_index":3}],
		"shape":"` + shape + `",
		"matched_points":[{"type":"matched","edge_index":0},{"type":"matched","edge_index":1},{"type":"unmatched"}]}`
}

func TestRoad(t *testing.T) {
	var got traceRequest
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/trace_attributes" {
			http.NotFound(w, r)
			return
		}
		body, _ := io.ReadAll(r.Body)
		json.Unmarshal(body, &got)
		io.WriteString(w, traceFixture())
	}))
	defer srv.Close()
	road, err := New(srv.URL).Road(context.Background(), []Point{{49.2501, 4.0301}, {49.2506, 4.0310}, {49.2509, 4.0316}})
	if err != nil {
		t.Fatal(err)
	}
	if road.Lanes != 2 || road.Class != "primary" || !road.Bridge || road.Names[0] != "Avenue Jean Jaurès" || len(road.Shape) != 3 {
		t.Errorf("%+v", road)
	}
	if math.Abs(road.Shape[2][0]-4.0316) > 1e-6 || math.Abs(road.Shape[2][1]-49.2509) > 1e-6 {
		t.Errorf("tracé : %v", road.Shape)
	}
	if len(got.Shape) != 3 || got.ShapeMatch != "map_snap" || got.Costing != Car {
		t.Errorf("requête : %+v", got)
	}
}

func TestRoadUnmatched(t *testing.T) {
	if _, err := parseTrace(strings.NewReader(`{"error_code":171,"error":"No suitable edges near location"}`), 400); !errors.Is(err, ErrOutOfArea) {
		t.Errorf("171 : %v", err)
	}
	// Réponse réelle de Valhalla 3.9.3 (VM 101, 03/12/2026) pour deux points de Reims qu'il ne sait pas relier.
	nomatch := `{"error_code":444,"error":"Map Match algorithm failed to find path: map_snap algorithm failed to snap the shape points to the correct shape.","status_code":400,"status":"Bad Request"}`
	if _, err := parseTrace(strings.NewReader(nomatch), 400); !errors.Is(err, ErrNoMatch) {
		t.Errorf("444 : %v", err)
	}
	if _, err := parseTrace(strings.NewReader(`{"error_code":100,"error":"Failed to parse json request"}`), 400); err == nil || errors.Is(err, ErrOutOfArea) || errors.Is(err, ErrNoMatch) {
		t.Errorf("requête mal formée : %v", err)
	}
	if _, err := parseTrace(strings.NewReader(`{"edges":[],"shape":"","matched_points":[{"type":"unmatched"}]}`), 200); !errors.Is(err, ErrOutOfArea) {
		t.Errorf("rien de recalé : %v", err)
	}
	if _, err := parseTrace(strings.NewReader(`{"error_code":0,"error":"boom"}`), 500); err == nil || errors.Is(err, ErrOutOfArea) {
		t.Errorf("500 : %v", err)
	}
}
