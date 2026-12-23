package route

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
)

func TestReadEdges(t *testing.T) {
	// Réponse de trace_attributes : arêtes à 50, 50 (fusionnées), inconnue, « unlimited », 130.
	body := `[{"length":0.120,"speed_limit":50},{"length":0.080,"speed_limit":50},{"length":0.300},
		{"length":0.050,"speed_limit":"unlimited"},{"length":1.5,"speed_limit":130,"toll":true}]`
	var edges []edge
	if err := json.Unmarshal([]byte(body), &edges); err != nil {
		t.Fatal(err)
	}
	line := [][2]float64{{4, 49}, {4.01, 49}, {4.02, 49}, {4.028, 49}} // ~2,04 km
	got, tolled := readEdges(edges, line)
	want := []Limit{{0, 50}, {200, 0}, {550, 130}}
	if !slices.Equal(got, want) {
		t.Errorf("limitations %v, veut %v", got, want)
	}
	if len(tolled) != 1 || tolled[0].From < 530 || tolled[0].From > 560 || tolled[0].To < 2000 || tolled[0].To > 2060 || tolled[0].Lat != 49 || tolled[0].Lon != 4.01 {
		t.Errorf("morceaux à péage : %+v", tolled)
	}
}

// Un tracé long est relu en parts égales, reliées par un point commun ; une limitation qui continue d'une
// part à l'autre ne donne qu'une entrée. Une part refusée : pas de limitations, plutôt que décalées.
func TestEdgesRequest(t *testing.T) {
	line := make([][2]float64, 3*(maxWalk-1)+2) // un segment de trop pour trois parts
	for i := range line {
		line[i] = [2]float64{float64(4_000_000+10*i) / 1e6, 49} // comme les donne Valhalla, au millionième
	}
	var parts [][][2]float64
	refuse := -1
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req limitsRequest
		if r.URL.Path != "/trace_attributes" || json.NewDecoder(r.Body).Decode(&req) != nil || req.ShapeMatch != "edge_walk" || req.Costing != Car {
			t.Errorf("requête : %s %+v", r.URL.Path, req)
		}
		pts, err := decodePolyline6(req.EncodedPolyline)
		if err != nil {
			t.Error(err)
		}
		if len(parts) == refuse {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		parts = append(parts, pts)
		w.Write([]byte(`{"edges":[{"length":1,"speed_limit":80}]}`))
	}))
	defer srv.Close()
	c := New(srv.URL)
	got, _, err := c.Edges(context.Background(), Route{Coordinates: line}, Car)
	if err != nil || !slices.Equal(got, []Limit{{0, 80}}) {
		t.Fatal(got, err)
	}
	joined := line[:1]
	for _, p := range parts {
		if len(p) < maxWalk/2 || len(p) > maxWalk || p[0] != joined[len(joined)-1] {
			t.Fatalf("part de %d points, commence en %v", len(p), p[0])
		}
		joined = append(slices.Clip(joined), p[1:]...)
	}
	if len(parts) != 4 || !slices.Equal(joined, line) {
		t.Fatalf("%d parts, %d points sur %d", len(parts), len(joined), len(line))
	}
	parts, refuse = nil, 2
	if got, tolled, err := c.Edges(context.Background(), Route{Coordinates: line}, Car); got != nil || tolled != nil || err == nil {
		t.Fatal("part refusée :", got, tolled, err)
	}
	if got, tolled, err := c.Edges(context.Background(), Route{}, Car); got != nil || tolled != nil || err != nil {
		t.Fatal("sans tracé : rien à demander", got, err)
	}
}
