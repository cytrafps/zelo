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

func TestParseLimits(t *testing.T) {
	// Réponse de trace_attributes : arêtes à 50, 50 (fusionnées), inconnue, « unlimited », 130.
	body := `{"edges":[{"length":0.120,"speed_limit":50},{"length":0.080,"speed_limit":50},{"length":0.300},
		{"length":0.050,"speed_limit":"unlimited"},{"length":1.5,"speed_limit":130}]}`
	got, err := parseLimits(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	want := []Limit{{0, 50}, {200, 0}, {550, 130}}
	if !slices.Equal(got, want) {
		t.Errorf("limitations %v, veut %v", got, want)
	}
}

func TestLimitsRequest(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req limitsRequest
		if r.URL.Path != "/trace_attributes" || json.NewDecoder(r.Body).Decode(&req) != nil ||
			req.EncodedPolyline != "abc" || req.ShapeMatch != "edge_walk" || req.Costing != Car {
			t.Errorf("requête : %s %+v", r.URL.Path, req)
		}
		w.Write([]byte(`{"edges":[{"length":1,"speed_limit":80}]}`))
	}))
	defer srv.Close()
	got, err := New(srv.URL).Limits(context.Background(), Route{geometry: "abc"}, Car)
	if err != nil || !slices.Equal(got, []Limit{{0, 80}}) {
		t.Fatal(got, err)
	}
	if got, err := New(srv.URL).Limits(context.Background(), Route{}, Car); got != nil || err != nil {
		t.Fatal("sans tracé encodé : rien à demander", got, err)
	}
}
