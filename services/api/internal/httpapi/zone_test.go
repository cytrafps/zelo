package httpapi

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/live"
)

func TestZone(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{ZoneDepartements: []string{"51", "59"}, ZoneNom: "le Grand Est et les Hauts-de-France"})
	for _, c := range []struct {
		at      string
		covered bool
	}{
		{"49.2535,4.0322", true},  // Reims (51)
		{"50.6292,3.0573", true},  // Lille (59)
		{"45.7640,4.8357", false}, // Lyon (69)
		{"50.8503,4.3517", false}, // Bruxelles : pas en France
	} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/zone?at="+c.at, nil))
		var got struct {
			Covered bool   `json:"covered"`
			Name    string `json:"name"`
		}
		if rec.Code != 200 || json.NewDecoder(rec.Body).Decode(&got) != nil || got.Covered != c.covered || got.Name == "" {
			t.Errorf("%s : %d %+v, attendu covered=%v", c.at, rec.Code, got, c.covered)
		}
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/zone?at=nimporte", nil))
	if rec.Code != 400 {
		t.Errorf("point invalide : %d", rec.Code)
	}
	// Sans zone configurée : partout.
	rec = httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), quiet, Config{}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/zone?at=45.7640,4.8357", nil))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"covered":true`) {
		t.Errorf("sans zone : %d %s", rec.Code, rec.Body)
	}
}
