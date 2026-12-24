package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/activity"
	"github.com/cytrafps/zelo/services/api/internal/live"
	"github.com/cytrafps/zelo/services/api/internal/store"
)

// status appelle un point d'entrée du tableau de bord à l'heure now et lit sa réponse dans out.
func status(t *testing.T, s *fakeStore, now time.Time, path string, out any) {
	t.Helper()
	s.hub = live.NewHub(0)
	h := New(s, s.hub, slog.New(slog.NewTextHandler(io.Discard, nil)), Config{
		Admins:        []Admin{{"Luka", "jeton"}},
		Sources:       []Source{{"lieux", 24 * time.Hour}, {"carburant", 10 * time.Minute}},
		Version:       "sha-abc1234",
		WeatherPerDay: 9000,
		MapBuilt:      func(context.Context) (time.Time, error) { return now.Add(-48 * time.Hour), nil },
		Now:           func() time.Time { return now },
	})
	req := httptest.NewRequest(http.MethodGet, "/v1/admin/"+path, nil)
	req.Header.Set("Authorization", "Bearer jeton")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("%s : code %d, %s", path, rec.Code, rec.Body)
	}
	if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
		t.Fatal(err)
	}
}

func TestSourceStates(t *testing.T) {
	now := time.Date(2026, 12, 24, 12, 0, 0, 0, time.UTC)
	ago := func(d time.Duration) *time.Time { t := now.Add(-d); return &t }
	for _, c := range []struct {
		name string
		x    store.SourceState
		want string
	}{
		{"jamais lancée", store.SourceState{}, stateMissing},
		{"en échec depuis toujours", store.SourceState{Runs: []store.Run{{StartedAt: *ago(time.Hour), EndedAt: ago(time.Hour), Error: "HTTP 404"}}}, stateMissing},
		{"échec d'hier, données d'avant-hier", store.SourceState{OKAt: ago(47 * time.Hour), Runs: []store.Run{{StartedAt: *ago(time.Hour), EndedAt: ago(time.Hour), Error: "HTTP 404"}}}, stateFresh},
		{"trois jours sans réussite", store.SourceState{OKAt: ago(73 * time.Hour)}, stateLate},
		{"en cours", store.SourceState{OKAt: ago(73 * time.Hour), Runs: []store.Run{{StartedAt: *ago(time.Minute)}}}, stateRunning},
		{"coupée", store.SourceState{OKAt: ago(25 * time.Hour), Runs: []store.Run{{StartedAt: *ago(time.Hour)}}}, stateFresh},
	} {
		var out struct {
			Items []sourceJSON `json:"items"`
		}
		status(t, &fakeStore{sources: map[string]store.SourceState{"lieux": c.x}}, now, "sources", &out)
		if len(out.Items) != 2 || out.Items[0].Source != "lieux" || out.Items[0].State != c.want || out.Items[0].EveryS != 86400 {
			t.Errorf("%s : %+v, want %s", c.name, out.Items, c.want)
		}
		if c.name == "coupée" && out.Items[0].Runs[0].Error == "" {
			t.Error("un passage jamais fini doit le dire")
		}
	}
}

// Les retards des sources rejoignent les pannes des services, du plus récent au plus ancien.
func TestActivityIncidents(t *testing.T) {
	now := time.Date(2026, 12, 24, 12, 0, 0, 0, time.UTC)
	okAt := now.Add(-time.Hour)                        // carburant : 30 min de retard permises, donc en retard depuis 30 min
	savedAt := now.Add(-26*time.Hour - 10*time.Minute) // la sauvegarde de la nuit manque depuis 10 min
	s := &fakeStore{
		sources: map[string]store.SourceState{"carburant": {OKAt: &okAt}, "lieux": {OKAt: &okAt}, store.BackupSource: {OKAt: &savedAt}},
		late:    []store.Late{{Source: "lieux", From: now.Add(-40 * time.Hour), To: now.Add(-20 * time.Hour)}},
	}
	for at := now.Add(-3 * time.Hour); at.Before(now); at = at.Add(activity.SlotSize) {
		if at.Equal(now.Add(-2 * time.Hour)) {
			continue // aucune instance pendant 5 min
		}
		s.slots = append(s.slots, activity.Slot{At: at, Counts: activity.Counts{Trips: 1, Fast: 1}})
	}
	var out activity.Summary
	status(t, s, now, "activity", &out)
	want := []activity.Incident{
		{Service: activity.ServiceSave, From: now.Add(-10 * time.Minute), To: now},
		{Service: activity.ServiceData, Source: "carburant", From: now.Add(-30 * time.Minute), To: now},
		{Service: activity.ServiceAll, From: now.Add(-2 * time.Hour), To: now.Add(-2*time.Hour + activity.SlotSize)},
		{Service: activity.ServiceData, Source: "lieux", From: now.Add(-24 * time.Hour), To: now.Add(-20 * time.Hour)}, // coupé au début de la période
	}
	if len(out.Incidents) != len(want) || out.FastPct == nil || *out.FastPct != 100 || out.Since == nil || !out.Since.Equal(now.Add(-3*time.Hour)) {
		t.Fatalf("%+v", out)
	}
	for i, w := range want {
		if g := out.Incidents[i]; g.Service != w.Service || g.Source != w.Source || !g.From.Equal(w.From) || !g.To.Equal(w.To) {
			t.Errorf("incident %d : %+v, want %+v", i, g, w)
		}
	}
}

func TestServer(t *testing.T) {
	now := time.Date(2026, 12, 23, 23, 30, 0, 0, time.UTC) // 0 h 30 à Paris le 24
	backup := now.Add(-22 * time.Hour)
	var out struct {
		Version         string
		MapAt, BackupAt *time.Time
		Weather         struct{ Calls, PerDay int }
	}
	status(t, &fakeStore{
		sources: map[string]store.SourceState{store.BackupSource: {OKAt: &backup}},
		slots: []activity.Slot{
			{At: now.Add(-time.Hour), Counts: activity.Counts{WeatherCalls: 800}}, // hier, à Paris
			{At: now.Add(-10 * time.Minute), Counts: activity.Counts{WeatherCalls: 12}},
		},
	}, now, "server", &out)
	if out.Version != "sha-abc1234" || out.MapAt == nil || out.BackupAt == nil || !out.BackupAt.Equal(backup) || out.Weather.Calls != 12 || out.Weather.PerDay != 9000 {
		t.Fatalf("%+v", out)
	}
}

// Seul ce que l'API a fait ou raté compte : une adresse fausse ou un client parti n'est pas une panne.
func TestCountsOf(t *testing.T) {
	for _, c := range []struct {
		route  string
		status int
		took   time.Duration
		want   activity.Counts
	}{
		{"GET /v1/route", 200, 300 * time.Millisecond, activity.Counts{Trips: 1, Fast: 1}},
		{"GET /v1/route", 200, 1500 * time.Millisecond, activity.Counts{Trips: 1}},
		{"GET /v1/route", 502, time.Second, activity.Counts{FailedTrips: 1}},
		{"GET /v1/route", 422, time.Second, activity.Counts{}},
		{"POST /v1/reports/{id}/votes", 500, time.Second, activity.Counts{FailedReports: 1}},
		{"POST /v1/reports", 429, time.Second, activity.Counts{}},
		{"DELETE /v1/admin/reports/{id}", 500, time.Second, activity.Counts{}},
		{"GET /v1/parkings", 500, time.Second, activity.Counts{}},
	} {
		if got := countsOf(c.route, c.status, c.took); got != c.want {
			t.Errorf("%s %d : %+v, want %+v", c.route, c.status, got, c.want)
		}
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/route", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusBadGateway) })
	counter := &activity.Counter{}
	h := instrument(mux, counter)
	gone, cancel := context.WithCancel(t.Context())
	cancel()
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/v1/route", nil).WithContext(gone))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/v1/route", nil))
	if got := counter.Take(); got != (activity.Counts{FailedTrips: 1}) {
		t.Fatalf("un client parti compte comme une panne : %+v", got)
	}
}
