package httpapi

import (
	"io"
	"log/slog"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/live"
)

func TestStyleCarte(t *testing.T) {
	h := New(&fakeStore{}, live.NewHub(0), slog.New(slog.NewTextHandler(io.Discard, nil)), Config{})
	get := func(v string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/carte/style?v="+v, nil))
		return rec
	}
	ok := get("20261227_080001_pt")
	if ok.Code != 200 || !strings.Contains(ok.Body.String(), "/planet/20261227_080001_pt/{z}/{x}/{y}.pbf") {
		t.Fatalf("%d %s", ok.Code, ok.Body)
	}
	for _, v := range []string{"", "latest", "20261227_080001_pt/..", "20261227_080001_pt%0A"} {
		if rec := get(v); rec.Code != 400 {
			t.Errorf("%q : %d, attendu 400", v, rec.Code)
		}
	}
	// Une police ou une adresse changée dans l'app seule laisserait la carte sans noms hors ligne.
	src, err := os.ReadFile("../../../../apps/mobile/src/screens/map/map-style.ts")
	if err != nil {
		t.Skip("sources de l'app absentes")
	}
	for _, s := range []string{tuiles, "/fonts/{fontstack}/{range}.pbf", "'Noto Sans Regular'", "'Noto Sans Bold'"} {
		if !strings.Contains(string(src), s) || !strings.Contains(ok.Body.String(), strings.Trim(s, "'")) {
			t.Errorf("%s : l'app et le style hors ligne ne sont plus d'accord", s)
		}
	}
	if n := strings.Count(string(src), "['Noto Sans"); n != 2 {
		t.Errorf("%d polices dans map-style.ts, 2 dans le style hors ligne", n)
	}
}
