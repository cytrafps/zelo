package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/closure"
	"github.com/cytrafps/zelo/services/api/internal/live"
	"github.com/cytrafps/zelo/services/api/internal/route"
	"github.com/cytrafps/zelo/services/api/internal/rrn"
	"github.com/cytrafps/zelo/services/api/internal/store"
)

// Valhalla qui ne trouve pas de chemin tant qu'une zone est exclue (arrivée dans la rue fermée).
type blockedRouter struct{ calls []route.Options }

func (b *blockedRouter) Routes(_ context.Context, _, _ route.Point, _ route.Mode, o route.Options) ([]route.Route, error) {
	b.calls = append(b.calls, o)
	if len(o.Exclude) > 0 {
		return nil, route.ErrNoRoute
	}
	return []route.Route{{Coordinates: [][2]float64{{4.0245, 49.2591}, {4.0341, 49.2535}}}}, nil
}

func TestRouteClosures(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	buirette := closure.Closure{Name: "Rue Buirette", Lines: [][][2]float64{{{4.0272, 49.2571}, {4.0300, 49.2560}}}}
	ended := closure.Closure{Name: "Travaux finis", To: time.Date(2025, 6, 1, 0, 0, 0, 0, time.UTC), Lines: buirette.Lines}
	far := closure.Closure{Name: "Paris", Lines: [][][2]float64{{{2.37, 48.86}, {2.38, 48.86}}}}
	fs := &fakeStore{added: []store.Report{
		{Kind: "route_fermee", Lat: 49.256, Lon: 4.03, Confirmations: 1},
		{Kind: "route_fermee", Lat: 49.257, Lon: 4.03, Denials: 2}, // infirmée
		{Kind: "bouchon", Lat: 49.258, Lon: 4.03},
	}}
	call := func(r Router, mode string) int {
		rec := httptest.NewRecorder()
		cfg := Config{Router: r, Closures: func() []closure.Closure { return []closure.Closure{buirette, ended, far} }}
		New(fs, live.NewHub(0), quiet, cfg).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode="+mode, nil))
		return rec.Code
	}

	r := &fakeRouter{}
	if code := call(r, "car"); code != http.StatusOK {
		t.Fatal(code)
	}
	// La rue Buirette (en vigueur, sur le secteur) et la route fermée confirmée : deux zones.
	if len(r.opts.Exclude) != 2 {
		t.Errorf("%d zones exclues, attendu 2", len(r.opts.Exclude))
	}
	if call(r, "walk"); len(r.opts.Exclude) != 0 {
		t.Error("à pied, une rue fermée aux voitures reste ouverte")
	}

	b := &blockedRouter{}
	if code := call(b, "car"); code != http.StatusOK || len(b.calls) != 2 || len(b.calls[1].Exclude) != 0 {
		t.Errorf("sans chemin qui évite la fermeture : nouvel essai sans elle attendu (%d, %d appels)", code, len(b.calls))
	}
}

func TestClosuresList(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	now := time.Now()
	line := [][][2]float64{{{4.0272, 49.2571}, {4.0300, 49.2560}}}
	cs := []closure.Closure{
		{ID: "later", Name: "Travaux à venir", From: now.Add(48 * time.Hour), To: now.Add(96 * time.Hour), Lines: line},
		{ID: "ended", Name: "Travaux finis", To: now.Add(-time.Hour), Lines: line},
		{ID: "far", Name: "Paris", Lines: [][][2]float64{{{2.37, 48.86}, {2.38, 48.86}}}},
		{ID: "now", Name: "Rue Buirette", URL: "javascript:alert(1)", From: now.Add(-time.Hour), To: now.Add(time.Hour), Lines: line},
		{ID: "piétonne", Name: "Rue piétonne la nuit", Lines: line, Periods: []closure.Period{{From: 0, To: 1, Zone: time.UTC}}},
	}
	rec := httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), quiet, Config{Closures: func() []closure.Closure { return cs }}).
		ServeHTTP(rec, httptest.NewRequest("GET", "/v1/closures?bbox=3.9,49.2,4.1,49.3", nil))
	var got struct {
		Items []struct {
			ID       string
			Active   bool
			Periodic bool
			URL      string
			To       *time.Time
		}
	}
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	var ids []string
	for _, c := range got.Items {
		ids = append(ids, c.ID)
	}
	// En cours d'abord, puis par date de début ; la rue piétonne (sans début) n'est active
	// qu'entre 0 h 00 et 0 h 01 UTC, et passe alors devant.
	if got := strings.Join(ids, " "); got != "now piétonne later" && got != "piétonne now later" {
		t.Fatalf("ordre %v", ids)
	}
	for _, c := range got.Items {
		if c.ID == "now" && c.URL != "" {
			t.Errorf("lien non https gardé : %q", c.URL)
		}
		if c.ID == "piétonne" && (!c.Periodic || c.To != nil) {
			t.Errorf("piétonne : %+v", c)
		}
	}
}

func TestRoadEvents(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	now := time.Now()
	// Une route nationale fermée sur le trajet, une voie réduite (pas d'exclusion), une fermeture
	// terminée et un accident hors de la zone demandée.
	closed := rrn.Event{ID: "f", Kind: rrn.Closed, Road: "N31", From: now.Add(-time.Hour),
		Line: [][2]float64{{4.0272, 49.2571}, {4.0300, 49.2560}}}
	lanes := rrn.Event{ID: "v", Kind: rrn.Lanes, Road: "N31", From: now.Add(-2 * time.Hour), To: now.Add(time.Hour),
		Line: [][2]float64{{4.0280, 49.2565}, {4.0290, 49.2562}}}
	ended := rrn.Event{ID: "t", Kind: rrn.Closed, From: now.Add(-48 * time.Hour), To: now.Add(-time.Hour),
		Line: [][2]float64{{4.0275, 49.2570}}}
	far := rrn.Event{ID: "a", Kind: rrn.Accident, Road: "N2", From: now.Add(-time.Minute), Line: [][2]float64{{3.37, 49.38}}}
	cfg := func(r Router) Config {
		return Config{Router: r, RoadEvents: func() []rrn.Event { return []rrn.Event{closed, lanes, ended, far} }}
	}

	r := &fakeRouter{}
	rec := httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), quiet, cfg(r)).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode=car", nil))
	if rec.Code != http.StatusOK {
		t.Fatal(rec.Code)
	}
	// Le début et la fin de la route fermée : deux petites zones, pas la ligne droite entre les deux.
	if len(r.opts.Exclude) != 2 {
		t.Errorf("%d zones exclues, attendu 2", len(r.opts.Exclude))
	}

	rec = httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), quiet, cfg(nil)).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/road-events?bbox=4.0,49.2,4.1,49.3", nil))
	var out struct {
		Items []struct {
			ID, Kind, Road string
			To             *time.Time
			Line           [][2]float64
		}
	}
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil || rec.Code != http.StatusOK {
		t.Fatal(rec.Code, err)
	}
	if len(out.Items) != 2 || out.Items[0].ID != "f" || out.Items[1].ID != "v" {
		t.Fatalf("en cours dans la zone, le plus récent d'abord : %+v", out.Items)
	}
	if out.Items[0].To != nil || out.Items[1].To == nil || out.Items[0].Road != "N31" || len(out.Items[0].Line) != 2 {
		t.Errorf("champs : %+v", out.Items)
	}

	rec = httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), quiet, Config{}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/road-events?bbox=4.0,49.2,4.1,49.3", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"items":[]`) {
		t.Errorf("sans flux : liste vide, pas d'erreur (%d %s)", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), quiet, Config{}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/road-events", nil))
	if rec.Code != http.StatusBadRequest {
		t.Errorf("sans bbox : %d", rec.Code)
	}
}
