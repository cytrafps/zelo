package route

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

func TestParseEdges(t *testing.T) {
	// Réponse de trace_attributes : arêtes à 50, 50 (fusionnées), inconnue, « unlimited », 130.
	body := `{"edges":[{"length":0.120,"speed_limit":50},{"length":0.080,"speed_limit":50},{"length":0.300},
		{"length":0.050,"speed_limit":"unlimited"},{"length":1.5,"speed_limit":130,"toll":true}]}`
	line := [][2]float64{{4, 49}, {4.01, 49}, {4.02, 49}, {4.028, 49}} // ~2,04 km
	got, tolled, err := parseEdges(strings.NewReader(body), line)
	if err != nil {
		t.Fatal(err)
	}
	want := []Limit{{0, 50}, {200, 0}, {550, 130}}
	if !slices.Equal(got, want) {
		t.Errorf("limitations %v, veut %v", got, want)
	}
	if len(tolled) != 1 || tolled[0].From < 530 || tolled[0].From > 560 || tolled[0].To < 2000 || tolled[0].To > 2060 || tolled[0].Lat != 49 || tolled[0].Lon != 4.01 {
		t.Errorf("morceaux à péage : %+v", tolled)
	}
}

func TestEdgesRequest(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req limitsRequest
		if r.URL.Path != "/trace_attributes" || json.NewDecoder(r.Body).Decode(&req) != nil ||
			req.EncodedPolyline != "abc" || req.ShapeMatch != "edge_walk" || req.Costing != Car {
			t.Errorf("requête : %s %+v", r.URL.Path, req)
		}
		w.Write([]byte(`{"edges":[{"length":1,"speed_limit":80}]}`))
	}))
	defer srv.Close()
	got, _, err := New(srv.URL).Edges(context.Background(), Route{geometry: "abc"}, Car)
	if err != nil || !slices.Equal(got, []Limit{{0, 80}}) {
		t.Fatal(got, err)
	}
	if got, tolled, err := New(srv.URL).Edges(context.Background(), Route{}, Car); got != nil || tolled != nil || err != nil {
		t.Fatal("sans tracé encodé : rien à demander", got, err)
	}
}
