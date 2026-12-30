package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus/testutil"

	"github.com/cytrafps/zelo/services/api/internal/activity"
	"github.com/cytrafps/zelo/services/api/internal/junction"
	"github.com/cytrafps/zelo/services/api/internal/lieu"
	"github.com/cytrafps/zelo/services/api/internal/live"
	"github.com/cytrafps/zelo/services/api/internal/metrics"
	"github.com/cytrafps/zelo/services/api/internal/route"
	"github.com/cytrafps/zelo/services/api/internal/store"
	"github.com/cytrafps/zelo/services/api/internal/toll"
	"github.com/cytrafps/zelo/services/api/internal/trust"
	"github.com/cytrafps/zelo/services/api/internal/vigilance"
	"github.com/cytrafps/zelo/services/api/internal/vma"
	"github.com/cytrafps/zelo/services/api/internal/weather"
)

// fakeStore imite la base, y compris la diffusion NOTIFY vers le hub.
type fakeStore struct {
	added     []store.Report
	reporters []store.Voter
	hub       *live.Hub
	controls  []junction.Control
	areas     []store.AreaOnRoute
	signs     []vma.Sign
	parkings  []store.Parking
	vehicle   string
	trend     string // dernier appel à FuelTrend : « carburant/jours »
	tolls     []store.TollPoint
	checks    []string // preuves terrain reçues : type + appareil
	last      store.NewReport
	occ       []store.Occultation
	signed    []string // actions de l'équipe : auteur, action, cible
	sources   map[string]store.SourceState
	late      []store.Late
	slots     []activity.Slot
	search    lieu.Query       // dernière recherche de lieux
	sessions  map[string]int64 // connexions ouvertes : cookie, compte
}

func (f *fakeStore) OpenSession(_ context.Context, secret string, account int64, _ time.Duration) error {
	f.sessions[secret] = account
	return nil
}
func (f *fakeStore) Session(_ context.Context, secret string) (int64, error) {
	account, ok := f.sessions[secret]
	if !ok {
		return 0, store.ErrNoSession
	}
	return account, nil
}
func (f *fakeStore) CloseSession(_ context.Context, secret string) error {
	delete(f.sessions, secret)
	return nil
}
func (f *fakeStore) LastSeen(context.Context) (map[int64]time.Time, error) {
	return map[int64]time.Time{101: time.Date(2026, 12, 24, 8, 0, 0, 0, time.UTC)}, nil
}

func (f *fakeStore) Ping(context.Context) error { return nil }
func (f *fakeStore) FuelStations(context.Context, store.BBox, int) ([]store.FuelStation, error) {
	return nil, nil
}
func (f *fakeStore) FuelTrend(_ context.Context, _ store.BBox, fuel string, days int) ([]store.FuelDay, error) {
	f.trend = fmt.Sprintf("%s/%d", fuel, days)
	return nil, nil
}
func (f *fakeStore) TollPointsAlong(context.Context, [][2]float64, float64) ([]store.TollPoint, error) {
	return f.tolls, nil
}
func (f *fakeStore) ChargeStations(context.Context, store.BBox, int) ([]store.ChargeStation, error) {
	return nil, nil
}
func (f *fakeStore) ChargePoints(_ context.Context, id string) ([]store.ChargePoint, error) {
	if id != "FR-S1" {
		return nil, nil
	}
	return []store.ChargePoint{{ID: "FR-S1-1", PowerKW: 22, Sockets: []string{"t2"}, OperatorReliability: 0.86,
		Trust: trust.Assessment{PFree: 0.64, PWorks: 0.8, State: trust.Libre, Evidence: 1}}}, nil
}
func (f *fakeStore) AddCheck(_ context.Context, id string, kind trust.Kind, v store.Voter) (string, bool, error) {
	if id != "FR-S1-1" {
		return "", false, store.ErrUnknownPoint
	}
	for _, c := range f.checks {
		if c == string(kind)+v.Device {
			return "FR-S1", false, nil
		}
	}
	f.checks = append(f.checks, string(kind)+v.Device)
	return "FR-S1", true, nil
}
func (f *fakeStore) Places(_ context.Context, q lieu.Query, _, _ float64, _ int) ([]store.Place, error) {
	f.search = q
	return nil, nil
}

func (f *fakeStore) Parkings(_ context.Context, _ store.BBox, _ int, vehicle string) ([]store.Parking, error) {
	f.vehicle = vehicle
	if f.parkings != nil {
		return f.parkings, nil
	}
	return []store.Parking{{ID: "way/31432939", Name: "Erlon"}, {ID: "way/1", Name: "Sans relevé"}, {ID: "way/87834494", Name: "Gare P1"}}, nil
}
func (f *fakeStore) ControlsAlong(context.Context, [][2]float64, float64) ([]junction.Control, error) {
	return f.controls, nil
}
func (f *fakeStore) AreasAlong(context.Context, [][2]float64, float64) ([]store.AreaOnRoute, error) {
	return f.areas, nil
}
func (f *fakeStore) SpeedSignsAlong(context.Context, [][2]float64, float64) ([]vma.Sign, error) {
	return f.signs, nil
}
func (f *fakeStore) Reports(context.Context, store.BBox, int) ([]store.Report, error) {
	return f.added, nil
}
func (f *fakeStore) AddOccultation(_ context.Context, o store.Occultation) (int64, error) {
	f.occ = append(f.occ, o)
	return int64(len(f.occ)), nil
}
func (f *fakeStore) Occultations(context.Context) ([]store.ActiveOccultation, error) {
	return []store.ActiveOccultation{}, nil
}
func (f *fakeStore) AllReports(context.Context, int) ([]store.Report, error) { return f.added, nil }
func (f *fakeStore) Actions(context.Context, int) ([]store.Action, error) {
	return []store.Action{}, nil
}
func (f *fakeStore) Sources(_ context.Context, names []string, _ int) ([]store.SourceState, error) {
	out := make([]store.SourceState, len(names))
	for i, n := range names {
		out[i] = f.sources[n]
		out[i].Source = n
	}
	return out, nil
}
func (f *fakeStore) LateSpans(context.Context, time.Time, map[string]time.Duration) ([]store.Late, error) {
	return f.late, nil
}
func (f *fakeStore) Activity(_ context.Context, since time.Time) (out []activity.Slot, _ error) {
	for _, s := range f.slots {
		if !s.At.Before(since) {
			out = append(out, s)
		}
	}
	return out, nil
}
func (f *fakeStore) sign(author, action string, id int64, notFound error) error {
	if id != 7 {
		return notFound
	}
	f.signed = append(f.signed, author+" "+action)
	return nil
}
func (f *fakeStore) LiftOccultation(_ context.Context, id int64, author string) error {
	return f.sign(author, store.ActionLift, id, store.ErrOccultationNotFound)
}
func (f *fakeStore) RemoveReport(_ context.Context, id int64, author string) error {
	return f.sign(author, store.ActionRemoveReport, id, store.ErrReportNotFound)
}
func (f *fakeStore) RequestRun(_ context.Context, source, author string) error {
	return f.sign(author, store.ActionRun+" "+source, 7, nil)
}
func (f *fakeStore) AddReport(_ context.Context, in store.NewReport, voter store.Voter) (store.Report, bool, error) {
	f.last = in
	r := store.Report{ID: int64(len(f.added) + 1), Kind: in.Kind, Lat: in.Lat, Lon: in.Lon, ExpiresAt: time.Now().Add(in.TTL), ZoneM: in.ZoneM}
	f.added = append(f.added, r)
	f.reporters = append(f.reporters, voter)
	msg, _ := json.Marshal(store.LiveEvent{Type: "report", Report: &r})
	f.hub.Broadcast(msg)
	return r, true, nil
}
func (f *fakeStore) Vote(_ context.Context, id int64, voter store.Voter, up bool, _ func(string) time.Duration) (store.Report, bool, error) {
	if id < 1 || int(id) > len(f.added) {
		return store.Report{}, false, store.ErrReportNotFound
	}
	scope := "report:" + strconv.FormatInt(id, 10)
	author, _ := f.reporters[id-1].For(scope)
	if device, _ := voter.For(scope); author == device {
		return store.Report{}, false, store.ErrOwnReport
	}
	r := f.added[id-1]
	if up {
		r.Confirmations++
	} else {
		r.Denials++
	}
	return r, false, nil
}

func newTestAPI() (http.Handler, *fakeStore, *live.Hub) {
	hub := live.NewHub(0)
	s := &fakeStore{hub: hub}
	return New(s, hub, slog.New(slog.NewTextHandler(io.Discard, nil)), Config{}), s, hub
}

func TestParseBBox(t *testing.T) {
	ok := []string{"3.98,49.22,4.08,49.28", " 3.98 , 49.22 , 4.08 , 49.28 "}
	bad := []string{"", "1,2,3", "4.08,49.22,3.98,49.28", "0,40,10,50", "a,b,c,d", "NaN,49,4,50"}
	for _, s := range ok {
		if _, err := parseBBox(s); err != nil {
			t.Errorf("parseBBox(%q) : %v", s, err)
		}
	}
	for _, s := range bad {
		if _, err := parseBBox(s); err == nil {
			t.Errorf("parseBBox(%q) aurait dû échouer", s)
		}
	}
}

func TestAddReportBroadcasts(t *testing.T) {
	h, s, hub := newTestAPI()
	events, unsubscribe, _ := hub.Subscribe()
	defer unsubscribe()

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/v1/reports",
		strings.NewReader(`{"kind":"accident","lat":49.25,"lon":4.03}`)))
	if rec.Code != http.StatusCreated {
		t.Fatalf("code = %d, corps = %s", rec.Code, rec.Body)
	}
	if len(s.added) != 1 || s.added[0].Kind != "accident" {
		t.Fatalf("signalement non enregistré : %+v", s.added)
	}
	select {
	case msg := <-events:
		var ev struct {
			Type   string       `json:"type"`
			Report store.Report `json:"report"`
		}
		if err := json.Unmarshal(msg, &ev); err != nil || ev.Type != "report" || ev.Report.Kind != "accident" {
			t.Fatalf("événement = %s (%v)", msg, err)
		}
	case <-time.After(time.Second):
		t.Fatal("aucun événement diffusé")
	}
}

func TestAddReportRejects(t *testing.T) {
	for _, body := range []string{
		`{"kind":"police","lat":49.25,"lon":4.03}`, // jamais de contrôles de police
		`{"kind":"radar","lat":49.25,"lon":4.03}`,
		`{"kind":"controle","lat":49.25,"lon":4.03}`,
		`{"kind":"accident","lat":95,"lon":4.03}`,
		`{"kind":"zone_danger","lat":49.25,"lon":4.03,"heading":360}`,
		`{"kind":"accident","lat":49.25,"lon":4.03,"user":"x"}`,
		`pas du json`,
	} {
		h, s, _ := newTestAPI() // une API par cas : la limite de 5 par minute ne s'en mêle pas
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/v1/reports", strings.NewReader(body)))
		if rec.Code != http.StatusBadRequest || len(s.added) != 0 {
			t.Errorf("%s : code %d, want 400 (%d enregistré)", body, rec.Code, len(s.added))
		}
	}
}

// Zone de danger (ADR 0027) : la section suit la route (AFFTAC), celle de l'autoroute si on ne sait pas.
func TestZoneDangerLength(t *testing.T) {
	for _, c := range []struct {
		body string
		want int
	}{
		{`{"kind":"zone_danger","lat":49.25,"lon":4.03,"road":"autoroute","heading":90}`, 4000},
		{`{"kind":"zone_danger","lat":49.25,"lon":4.03,"road":"agglo"}`, 300},
		{`{"kind":"zone_danger","lat":49.25,"lon":4.03}`, 4000},
		{`{"kind":"zone_danger","lat":49.25,"lon":4.03,"road":"horsAgglo"}`, 2000},
		{`{"kind":"nid","lat":49.25,"lon":4.03,"road":"autoroute"}`, 0},
	} {
		h, s, _ := newTestAPI()
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/v1/reports", strings.NewReader(c.body)))
		if rec.Code != http.StatusCreated || s.last.ZoneM != c.want {
			t.Errorf("%s : code %d, zone %d m, want %d", c.body, rec.Code, s.last.ZoneM, c.want)
		}
	}
}

// Sans jeton configuré, ou avec un mauvais jeton, le point d'entrée n'existe pas.
func TestOccultationNeedsToken(t *testing.T) {
	body := `{"lat":49.25,"lon":4.03,"radiusM":2000,"minutes":120,"agglo":true}`
	s := &fakeStore{hub: live.NewHub(0)}
	h := New(s, s.hub, slog.New(slog.NewTextHandler(io.Discard, nil)), Config{Admins: []Admin{{"Luka", "secret"}}})
	for _, c := range []struct {
		api  http.Handler
		auth string
		want int
	}{
		{h, "", http.StatusNotFound},
		{h, "Bearer faux", http.StatusNotFound},
		{h, "Bearer secret", http.StatusCreated},
	} {
		req := httptest.NewRequest(http.MethodPost, "/v1/admin/occultations", strings.NewReader(body))
		if c.auth != "" {
			req.Header.Set("Authorization", c.auth)
		}
		rec := httptest.NewRecorder()
		c.api.ServeHTTP(rec, req)
		if rec.Code != c.want {
			t.Errorf("%q : code %d, want %d", c.auth, rec.Code, c.want)
		}
	}
	if len(s.occ) != 1 || s.occ[0].For != 2*time.Hour || s.occ[0].RadiusM != 2000 || !s.occ[0].Agglo || s.occ[0].Author != "Luka" {
		t.Fatalf("interdiction enregistrée : %+v", s.occ)
	}
	// Sans « agglo », on ne sait pas quel rayon la loi permet : rien n'est enregistré.
	req := httptest.NewRequest(http.MethodPost, "/v1/admin/occultations", strings.NewReader(`{"lat":49.25,"lon":4.03,"radiusM":2000,"minutes":120}`))
	req.Header.Set("Authorization", "Bearer secret")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest || len(s.occ) != 1 {
		t.Fatalf("sans agglo : code %d, %d interdictions", rec.Code, len(s.occ))
	}
	noToken, _, _ := newTestAPI()
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/v1/admin/occultations", strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer ")
	noToken.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("sans jeton configuré : code %d, want 404", rec.Code)
	}
}

func TestRateLimit(t *testing.T) {
	h, _, _ := newTestAPI()
	codes := make([]int, 7)
	for i := range codes {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/v1/reports",
			strings.NewReader(`{"kind":"bouchon","lat":49.25,"lon":4.03}`)))
		codes[i] = rec.Code
	}
	if codes[4] != http.StatusCreated || codes[5] != http.StatusTooManyRequests {
		t.Fatalf("codes = %v, want 5 × 201 puis 429", codes)
	}
}

func TestLivezIgnoresDatabase(t *testing.T) {
	h, _, _ := newTestAPI()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/livez", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("code = %d", rec.Code)
	}
}

// « Elle marche ? » : une réponse crée une preuve et renvoie le point réévalué ; un renvoi depuis
// la file hors ligne ne crée rien ; une réponse mal formée ou sur un point inconnu est refusée.
func TestAddConfirmation(t *testing.T) {
	h, _, _ := newTestAPI()
	send := func(body, device string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/v1/confirmations", strings.NewReader(body))
		req.Header.Set("X-Zelo-Device", device)
		h.ServeHTTP(rec, req)
		return rec
	}
	const device = "appareil-0123456789"
	rec := send(`{"pointId":"FR-S1-1","kind":"marche"}`, device)
	var p store.ChargePoint
	if rec.Code != http.StatusCreated || json.Unmarshal(rec.Body.Bytes(), &p) != nil || p.ID != "FR-S1-1" {
		t.Fatalf("première réponse : %d %s", rec.Code, rec.Body)
	}
	if rec := send(`{"pointId":"FR-S1-1","kind":"marche"}`, device); rec.Code != http.StatusOK {
		t.Errorf("renvoi : %d", rec.Code)
	}
	for body, code := range map[string]int{
		`{"pointId":"INCONNU","kind":"marche"}`:       http.StatusNotFound,
		`{"pointId":"FR-S1-1","kind":"peut-etre"}`:    http.StatusBadRequest,
		`{"pointId":"","kind":"marche"}`:              http.StatusBadRequest,
		`{"pointId":"FR-S1-1","kind":"marche","x":1}`: http.StatusBadRequest,
		`{"pointId":"FR-S1-1","kind":"en_panne"`:      http.StatusBadRequest,
	} {
		if rec := send(body, device); rec.Code != code {
			t.Errorf("%s : %d, attendu %d", body, rec.Code, code)
		}
	}
}

// Chaque point de charge sort avec les trois champs du moteur de confiance.
func TestChargePoints(t *testing.T) {
	h, _, _ := newTestAPI()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/charge-stations/FR-S1/points", nil))
	var body struct {
		Items []map[string]any `json:"items"`
	}
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &body) != nil || len(body.Items) != 1 {
		t.Fatalf("code %d : %s", rec.Code, rec.Body)
	}
	tr, _ := body.Items[0]["trust"].(map[string]any)
	for _, k := range []string{"pFree", "pWorks", "state", "evidence", "lastSeenAt"} {
		if _, ok := tr[k]; !ok {
			t.Errorf("champ %s absent : %v", k, tr)
		}
	}
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/charge-stations/INCONNUE/points", nil))
	if rec.Code != http.StatusNotFound {
		t.Errorf("station inconnue : code %d", rec.Code)
	}
}

func post(h http.Handler, path, body string, device string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	if device != "" {
		req.Header.Set("X-Zelo-Device", device)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestVote(t *testing.T) {
	h, _, _ := newTestAPI()
	const alice, bob = "alice-0123456789abcdef", "bob-0123456789abcdef"
	if rec := post(h, "/v1/reports", `{"kind":"accident","lat":49.25,"lon":4.03}`, alice); rec.Code != http.StatusCreated {
		t.Fatalf("création : %d", rec.Code)
	}
	cases := []struct {
		name, path, body, device string
		want                     int
	}{
		{"confirmation", "/v1/reports/1/votes", `{"up":true}`, bob, http.StatusOK},
		{"son propre signalement", "/v1/reports/1/votes", `{"up":false}`, alice, http.StatusConflict},
		{"inconnu", "/v1/reports/99/votes", `{"up":true}`, bob, http.StatusNotFound},
		{"id invalide", "/v1/reports/abc/votes", `{"up":true}`, bob, http.StatusNotFound},
		{"vote absent", "/v1/reports/1/votes", `{}`, bob, http.StatusBadRequest},
		{"champ inconnu", "/v1/reports/1/votes", `{"up":true,"x":1}`, bob, http.StatusBadRequest},
	}
	for _, c := range cases {
		if rec := post(h, c.path, c.body, c.device); rec.Code != c.want {
			t.Errorf("%s : code %d, want %d (%s)", c.name, rec.Code, c.want, rec.Body)
		}
	}
}

// Sans identifiant d'appareil valide, le votant est identifié par son IP : on ne contourne pas
// la règle « pas de vote sur son propre signalement » en omettant l'en-tête.
func TestVoterFallsBackToIP(t *testing.T) {
	h, _, _ := newTestAPI()
	post(h, "/v1/reports", `{"kind":"travaux","lat":49.25,"lon":4.03}`, "")
	if rec := post(h, "/v1/reports/1/votes", `{"up":false}`, "court"); rec.Code != http.StatusConflict {
		t.Fatalf("code %d, want 409", rec.Code)
	}
}

type fakeRoads struct{ got []route.Point }

func (f *fakeRoads) Road(_ context.Context, pts []route.Point) (route.Road, error) {
	f.got = pts
	if pts[len(pts)-1].Lat > 49.29 {
		return route.Road{}, route.ErrOutOfArea
	}
	if pts[len(pts)-1].Lon > 4.1 {
		return route.Road{}, route.ErrNoMatch
	}
	return route.Road{Lanes: 2, Class: "primary", Names: []string{"Avenue Jean Jaurès"}, Shape: [][2]float64{{4.03, 49.25}, {4.031, 49.251}}}, nil
}

// La route sous la voiture : positions relayées telles quelles, réponse de la carte renvoyée,
// requêtes mal formées refusées, rien hors de la carte.
func TestRoad(t *testing.T) {
	roads := &fakeRoads{}
	// Tronçon de fakeRoads, vers le nord-est : un 70 à 10 m à droite (s'adresse à la voiture), une
	// sortie d'agglomération à 10 m à gauche (sens opposé), un 50 sous l'arrondi du jeu.
	signs := []vma.Sign{
		{Lat: 49.2505492, Lon: 4.0303847, Kind: vma.TownOut},
		{Lat: 49.2504508, Lon: 4.0306153, Kind: vma.Limit, Speed: 70, Reminder: true},
		{Lat: 49.2501, Lon: 4.0301, Kind: vma.Limit, Speed: 50},
	}
	h := New(&fakeStore{signs: signs}, live.NewHub(0), slog.New(slog.NewTextHandler(io.Discard, nil)), Config{Roads: roads})
	send := func(body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/v1/road", strings.NewReader(body)))
		return rec
	}
	rec := send(`{"points":[{"lat":49.2501,"lon":4.0301},{"lat":49.2506,"lon":4.0310}]}`)
	var road route.Road
	if rec.Code != 200 || json.Unmarshal(rec.Body.Bytes(), &road) != nil || road.Lanes != 2 || len(roads.got) != 2 {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	var out struct {
		Signs []struct {
			Kind, Side string
			Speed      int
			Reminder   bool
			AlongM     int
		}
	}
	json.Unmarshal(rec.Body.Bytes(), &out)
	if s := out.Signs; len(s) != 3 || s[0].Speed != 50 || s[0].Side != vma.Unknown ||
		s[1].Side != vma.Right && s[1].Side != vma.Left || s[1].AlongM < 60 || s[1].AlongM > 72 {
		t.Fatalf("panneaux : %s", rec.Body)
	}
	for _, x := range out.Signs {
		if x.Kind == vma.Limit && x.Speed == 70 && (x.Side != vma.Right || !x.Reminder) || x.Kind == vma.TownOut && x.Side != vma.Left {
			t.Errorf("côté : %+v", x)
		}
	}
	many := `{"points":[` + strings.Repeat(`{"lat":49.25,"lon":4.03},`, route.MaxTracePoints) + `{"lat":49.25,"lon":4.03}]}`
	for body, code := range map[string]int{
		`{"points":[{"lat":49.2501,"lon":4.0301}]}`: 400,
		many: 400,
		`{"points":[{"lat":91,"lon":4.03},{"lat":49.25,"lon":4.03}]}`:          400,
		`{"points":[{"lat":49.25,"lon":4.03},{"lat":49.295,"lon":4.03}]}`:      422,
		`{"points":[{"lat":49.25,"lon":4.03},{"lat":49.25,"lon":4.03}],"x":1}`: 400,
	} {
		if rec := send(body); rec.Code != code {
			t.Errorf("%.60s… : %d, attendu %d", body, rec.Code, code)
		}
	}
	// Positions sur la carte mais impossibles à relier : 422 qui le dit, pas « aucune route ».
	if rec := send(`{"points":[{"lat":49.25,"lon":4.03},{"lat":49.25,"lon":4.12}]}`); rec.Code != 422 || !strings.Contains(rec.Body.String(), "recaler") {
		t.Errorf("recalage impossible : %d %s", rec.Code, rec.Body)
	}
	rec = httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), slog.New(slog.NewTextHandler(io.Discard, nil)), Config{}).ServeHTTP(rec,
		httptest.NewRequest(http.MethodPost, "/v1/road", strings.NewReader(`{"points":[]}`)))
	if rec.Code != 503 {
		t.Errorf("sans Valhalla : %d", rec.Code)
	}
}

type fakeRouter struct {
	tolled bool // le trajet emprunte une route à péage
	err    error
	got    []route.Point
	mode   route.Mode
	opts   route.Options
}

func (f *fakeRouter) Routes(_ context.Context, from, to route.Point, mode route.Mode, opts route.Options) ([]route.Route, error) {
	f.got, f.mode, f.opts = []route.Point{from, to}, mode, opts
	r := route.Route{Distance: 1875, Duration: 449, Coordinates: [][2]float64{{4.0245, 49.2591}, {4.0341, 49.2535}}}
	if f.tolled {
		r = route.WithToll(r)
	}
	return []route.Route{r}, f.err
}

func TestRoute(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	call := func(cfg Config, query string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		New(&fakeStore{}, live.NewHub(0), quiet, cfg).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?"+query, nil))
		return rec
	}
	ok := "from=49.2591,4.0245&to=49.2535,4.0341&mode=car&alternates=2"

	if rec := call(Config{}, ok); rec.Code != http.StatusServiceUnavailable {
		t.Errorf("sans Valhalla : %d", rec.Code)
	}

	r := &fakeRouter{}
	rec := call(Config{Router: r}, ok)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `{"routes":[{"distance":1875`) {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	if r.mode != route.Car || r.opts.Alternates != 2 || r.got[0] != (route.Point{Lat: 49.2591, Lon: 4.0245}) {
		t.Errorf("relayé : %+v %v", r.got, r.mode)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Error("un itinéraire ne doit pas être mis en cache")
	}

	for _, q := range []string{"", "from=49.2,4.0&to=49.3,4.1", "from=49.2,4.0&to=49.3,4.1&mode=velo", "from=NaN,4&to=49.3,4.1&mode=walk", "from=95,4&to=49.3,4.1&mode=walk"} {
		if rec := call(Config{Router: r}, q); rec.Code != http.StatusBadRequest {
			t.Errorf("%q : %d", q, rec.Code)
		}
	}

	// Options : cap, heure de départ, évitements.
	depart := time.Now().Add(time.Hour).Truncate(time.Second)
	rec = call(Config{Router: r}, ok+"&heading=270.5&avoid=tolls,highways&depart="+strconv.FormatInt(depart.Unix(), 10))
	if rec.Code != http.StatusOK || r.opts.Heading == nil || *r.opts.Heading != 270.5 || !r.opts.AvoidTolls || !r.opts.AvoidHighways || !r.opts.Depart.Equal(depart) {
		t.Errorf("options : %d %+v", rec.Code, r.opts)
	}
	for _, bad := range []string{"&heading=361", "&heading=NaN", "&avoid=ferries", "&depart=12", "&depart=" + strconv.FormatInt(time.Now().Add(30*24*time.Hour).Unix(), 10)} {
		if rec := call(Config{Router: r}, ok+bad); rec.Code != http.StatusBadRequest {
			t.Errorf("%q : %d", bad, rec.Code)
		}
	}

	for err, code := range map[error]int{route.ErrOutOfArea: 422, route.ErrNoRoute: 422, errors.New("valhalla: timeout"): 502} {
		if rec := call(Config{Router: &fakeRouter{err: err}}, ok); rec.Code != code {
			t.Errorf("%v : %d, attendu %d", err, rec.Code, code)
		}
	}
	// Hors zone : un code et le nom de la zone, pour proposer l'app de cartes du téléphone.
	if rec := call(Config{Router: &fakeRouter{err: route.ErrOutOfArea}, ZoneNom: "la Marne"}, ok); !strings.Contains(rec.Body.String(), `"code":"hors_zone"`) || !strings.Contains(rec.Body.String(), `"zone":"la Marne"`) {
		t.Errorf("hors zone : %s", rec.Body)
	}
}

// byDestination répond selon la latitude d'arrivée, et note combien de calculs se croisent.
type byDestination struct {
	errs      map[float64]error
	now, most atomic.Int32
}

func (b *byDestination) Routes(_ context.Context, _, to route.Point, _ route.Mode, _ route.Options) ([]route.Route, error) {
	n := b.now.Add(1)
	defer b.now.Add(-1)
	for m := b.most.Load(); n > m && !b.most.CompareAndSwap(m, n); m = b.most.Load() {
	}
	time.Sleep(time.Millisecond)
	if err := b.errs[to.Lat]; err != nil {
		return nil, err
	}
	return []route.Route{{Duration: to.Lat * 10, Distance: to.Lat * 100}}, nil
}

func TestDurations(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	get := func(h http.Handler, query string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/durations?"+query, nil))
		return rec
	}
	api := func(r Router) http.Handler {
		return New(&fakeStore{}, live.NewHub(0), quiet, Config{Router: r})
	}
	const from = "from=49.2,4&mode=car"
	down := errors.New("valhalla: timeout")

	if rec := get(api(nil), from+"&to=49,4"); rec.Code != http.StatusServiceUnavailable {
		t.Errorf("sans Valhalla : %d", rec.Code)
	}

	// Dans l'ordre demandé ; null sans itinéraire, et une panne sur une arrivée n'efface pas les autres.
	r := &byDestination{errs: map[float64]error{46: route.ErrNoRoute, 45: route.ErrOutOfArea, 44: down}}
	rec := get(api(r), from+"&to=48,4&to=46,4&to=45,4&to=44,4&to=47,4&to=43,4")
	want := `{"durations":[{"duration":480,"distance":4800},null,null,null,{"duration":470,"distance":4700},{"duration":430,"distance":4300}]}`
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != want {
		t.Errorf("%d %s", rec.Code, rec.Body)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Error("une durée ne doit pas être mise en cache")
	}
	if n := r.most.Load(); n != durationsAtOnce {
		t.Errorf("%d calculs à la fois, attendu %d", n, durationsAtOnce)
	}

	// Rien d'autre que des pannes : une erreur, pas « aucun itinéraire ».
	if rec := get(api(r), from+"&to=44,4&to=46,4"); rec.Code != http.StatusBadGateway {
		t.Errorf("panne : %d", rec.Code)
	}

	nine := strings.Repeat("&to=49,4", maxDurations+1)
	for _, q := range []string{"", from, from + nine, from + "&to=49,4&to=95,4", from + "&to=49", "from=49.2,4&to=49,4&mode=velo", "to=49,4&mode=car"} {
		if rec := get(api(r), q); rec.Code != http.StatusBadRequest {
			t.Errorf("%q : %d", q, rec.Code)
		}
	}

	// Le quota compte chaque arrivée, comme autant d'itinéraires : 20 d'un coup, pas 20 fois 8.
	h := api(r)
	eight := strings.Repeat("&to=49,4", maxDurations)
	for i, code := range []int{200, 200, 429} {
		if rec := get(h, from+eight); rec.Code != code {
			t.Errorf("demande %d : %d, attendu %d", i+1, rec.Code, code)
		}
	}
}

func TestParkingsTariff(t *testing.T) {
	rec := httptest.NewRecorder()
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	New(&fakeStore{}, live.NewHub(0), quiet, Config{}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/parkings?bbox=4,49,4.1,49.3", nil))
	body := rec.Body.String()
	if rec.Code != http.StatusOK || !strings.Contains(body, `"name":"Erlon"`) || !strings.Contains(body, `"tariff":{"free":30,"prices":[{"minutes":60,"cents":120}`) || !strings.Contains(body, `"name":"Sans relevé","operator":"","kind":"","lat":0,"lon":0,"capacity":null,"disabled":null,"charging":null,"fee":null,"maxHeight":null,"openingHours":"","parkRide":false,"vehicle":"","covered":false,"tariff":null,"booking":null`) {
		t.Fatalf("%d %s", rec.Code, body)
	}
	// Gare de Reims Clairmarais P1 : réservable sur Onepark (internal/reserve).
	if !strings.Contains(body, `"booking":{"platform":"Onepark","url":"https://www.onepark.co/parkings/2876-`) {
		t.Fatalf("réservation absente : %s", body)
	}
}

func TestMetrics(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{Router: &fakeRouter{}})
	count := func(route, code string) float64 {
		return testutil.ToFloat64(metrics.HTTPRequests.WithLabelValues(route, code))
	}
	okBefore, unknownBefore := count("GET /v1/route", "200"), count("autre", "404")
	routesBefore := testutil.ToFloat64(metrics.Routes.WithLabelValues("car", "ok"))

	for _, path := range []string{"/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode=car", "/wp-login.php"} {
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", path, nil))
	}
	if count("GET /v1/route", "200") != okBefore+1 || count("autre", "404") != unknownBefore+1 {
		t.Errorf("requêtes : %v %v", count("GET /v1/route", "200"), count("autre", "404"))
	}
	if testutil.ToFloat64(metrics.Routes.WithLabelValues("car", "ok")) != routesBefore+1 {
		t.Error("itinéraire non compté")
	}
}

// Itinéraire en voiture : les manœuvres faites à un feu le disent ; à pied, rien n'est ajouté.
func TestRouteMarksTrafficLights(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	r := route.Route{
		Coordinates: [][2]float64{{4.0, 49.25}, {4.0013784, 49.25}, {4.0013784, 49.2508983}},
		Steps:       []route.Step{{Type: 1, Shape: 0}, {Type: 15, Shape: 1, Instruction: "Tournez à gauche."}, {Type: 4, Shape: 2}},
	}
	s := &fakeStore{controls: []junction.Control{{ID: "node/1", Kind: "feu", Lat: 49.25, Lon: 4.0012}}}
	for mode, want := range map[string]string{"car": "Au feu, tournez à gauche.", "walk": "Tournez à gauche."} {
		rec := httptest.NewRecorder()
		New(s, live.NewHub(0), quiet, Config{Router: fixedRouter{r}}).ServeHTTP(rec,
			httptest.NewRequest("GET", "/v1/route?from=49.25,4.0&to=49.2509,4.0014&mode="+mode, nil))
		var body struct{ Routes []route.Route }
		if err := json.NewDecoder(rec.Body).Decode(&body); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("%s : %d %v", mode, rec.Code, err)
		}
		if got := body.Routes[0].Steps[1].Instruction; got != want {
			t.Errorf("%s : %q, attendu %q", mode, got, want)
		}
	}
}

type fixedRouter struct{ r route.Route }

func (f fixedRouter) Routes(context.Context, route.Point, route.Point, route.Mode, route.Options) ([]route.Route, error) {
	r := f.r
	r.Steps = append([]route.Step(nil), f.r.Steps...) // chaque appel reçoit sa copie, comme de Valhalla
	return []route.Route{r}, nil
}

func TestToAreas(t *testing.T) {
	got := toAreas([]store.AreaOnRoute{
		{ID: "a", Fuel: map[string]float64{"Gazole": 1.8}, ChargeTotal: 4, ChargeFree: 2, ChargeBroken: 1, ChargeKnown: 4},
		{ID: "b", ChargeTotal: 2},
		{ID: "c", Fuel: map[string]float64{}},
	})
	if got[0].Charge == nil || *got[0].Charge.Available != 2 || *got[0].Charge.OutOfOrder != 1 || got[0].Fuel["Gazole"] != 1.8 {
		t.Errorf("a : %+v", got[0])
	}
	if got[1].Charge == nil || got[1].Charge.Available != nil {
		t.Errorf("b sans état publié : %+v", got[1].Charge)
	}
	if got[2].Charge != nil || got[2].Fuel != nil {
		t.Errorf("c sans station ni borne : %+v", got[2])
	}
}

// Moto et vélo : le bon mode part vers Valhalla ; les feux valent pour les deux.
func TestRouteModes(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	for q, want := range map[string]route.Mode{"moto": route.Motorcycle, "bike": route.Bicycle, "car": route.Car, "walk": route.Walk} {
		router := &fakeRouter{}
		rec := httptest.NewRecorder()
		New(&fakeStore{}, live.NewHub(0), quiet, Config{Router: router}).ServeHTTP(rec,
			httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode="+q, nil))
		if rec.Code != http.StatusOK || router.mode != want {
			t.Errorf("mode=%s : %d, %q", q, rec.Code, router.mode)
		}
	}
}

func TestParkingsVehicle(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	for q, want := range map[string]string{"": "car", "&vehicle=bike": "bike", "&vehicle=moto": "moto"} {
		s := &fakeStore{}
		rec := httptest.NewRecorder()
		New(s, live.NewHub(0), quiet, Config{}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/parkings?bbox=4,49,4.1,49.3"+q, nil))
		if rec.Code != http.StatusOK || s.vehicle != want {
			t.Errorf("%q : %d, %q", q, rec.Code, s.vehicle)
		}
	}
	rec := httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), quiet, Config{}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/parkings?bbox=4,49,4.1,49.3&vehicle=avion", nil))
	if rec.Code != http.StatusBadRequest {
		t.Errorf("véhicule inconnu : %d", rec.Code)
	}
}

func TestFuelTrendValidatesParams(t *testing.T) {
	fs := &fakeStore{}
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := New(fs, live.NewHub(0), quiet, Config{})
	const box = "bbox=3.66,49.06,4.42,49.46"
	for _, c := range []struct {
		query string
		code  int
		trend string
	}{
		{box + "&fuel=E10", 200, "E10/30"},
		{box + "&fuel=Gazole&days=7", 200, "Gazole/7"},
		{box + "&fuel=gazole", 400, ""},
		{box, 400, ""},
		{box + "&fuel=E10&days=36", 400, ""},
		{box + "&fuel=E10&days=0", 400, ""},
		{"fuel=E10", 400, ""},
	} {
		fs.trend = ""
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/fuel-trend?"+c.query, nil))
		if rec.Code != c.code || fs.trend != c.trend {
			t.Errorf("%s : %d %q, attendu %d %q", c.query, rec.Code, fs.trend, c.code, c.trend)
		}
	}
}

// Péage : calculé pour la classe du véhicule demandé (voiture ou moto) sur un trajet à péage ;
// rien sur un trajet sans péage.
func TestRouteToll(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	thillois, _ := toll.Match(toll.Booth{Name: "Péage de Thillois"})
	taissy, _ := toll.Match(toll.Booth{Name: "Péage de Taissy"})
	// Les deux postes sous le tracé du faux routeur (4,0245 49,2591 → 4,0341 49,2535).
	fs := &fakeStore{tolls: []store.TollPoint{
		{Gare: thillois.Name, Lat: 49.2591, Lon: 4.0245},
		{Gare: taissy.Name, Lat: 49.2535, Lon: 4.0341},
	}}
	for _, c := range []struct {
		mode   string
		tolled bool
		want   string
	}{
		{"car", true, `"toll":{"price":2.8,"complete":true`},
		{"moto", true, `"toll":{"price":1.5,"complete":true`},
		{"car", false, ""},
	} {
		h := New(fs, live.NewHub(0), quiet, Config{Router: &fakeRouter{tolled: c.tolled}})
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode="+c.mode, nil))
		body := rec.Body.String()
		if rec.Code != 200 || (c.want == "" && strings.Contains(body, `"toll"`)) || (c.want != "" && !strings.Contains(body, c.want)) {
			t.Errorf("%s péage=%v : %d %s", c.mode, c.tolled, rec.Code, body)
		}
	}
	// Trajet à péage sans poste connu : péage non chiffré, pas « sans péage ».
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{Router: &fakeRouter{tolled: true}})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode=car", nil))
	if !strings.Contains(rec.Body.String(), `"toll":{"price":0,"complete":false`) {
		t.Errorf("péage non chiffré : %s", rec.Body.String())
	}
	// Le même, avec 250 km payants chez Vinci (A7) : le total est estimé.
	h = New(&fakeStore{}, live.NewHub(0), quiet, Config{Router: &vinciRouter{fakeRouter{tolled: true}}})
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode=car", nil))
	if !strings.Contains(rec.Body.String(), `"toll":{"price":0,"complete":false,"estimate":29`) {
		t.Errorf("péage estimé : %s", rec.Body.String())
	}
}

// Un itinéraire que Valhalla ne sait pas relire ne prive pas les suivants de leurs limitations.
func TestRouteLimitsAfterRefusal(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{Router: &refusingRouter{}})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode=car&alternates=1", nil))
	var got struct{ Routes []route.Route }
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil || len(got.Routes) != 2 || got.Routes[0].Limits != nil || len(got.Routes[1].Limits) != 1 {
		t.Fatalf("%v %s", err, rec.Body)
	}
}

// refusingRouter : deux itinéraires, le premier (0 m) impossible à relire.
type refusingRouter struct{ fakeRouter }

func (f *refusingRouter) Routes(ctx context.Context, from, to route.Point, mode route.Mode, opts route.Options) ([]route.Route, error) {
	first, _ := f.fakeRouter.Routes(ctx, from, to, mode, opts)
	second, err := f.fakeRouter.Routes(ctx, from, to, mode, opts)
	first[0].Distance, second[0].Distance = 0, 1000
	return append(first[:1:1], second[0]), err
}

func (*refusingRouter) Edges(_ context.Context, r route.Route, _ route.Mode) ([]route.Limit, []toll.Stretch, error) {
	if r.Distance == 0 {
		return nil, nil, errors.New("valhalla: arêtes : HTTP 400")
	}
	return []route.Limit{{Kmh: 80}}, nil, nil
}

// vinciRouter lit aussi les arêtes du tracé, comme Valhalla.
type vinciRouter struct{ fakeRouter }

func (*vinciRouter) Edges(context.Context, route.Route, route.Mode) ([]route.Limit, []toll.Stretch, error) {
	return []route.Limit{{Kmh: 130}}, []toll.Stretch{{From: 20_000, To: 270_000, Lat: 44.52, Lon: 4.79}}, nil
}

func TestNetKey(t *testing.T) {
	for in, want := range map[string]string{
		"203.0.113.7":            "203.0.113.0/24",
		"203.0.113.250":          "203.0.113.0/24",
		"::ffff:203.0.113.7":     "203.0.113.0/24",
		"2001:db8:1:2:aa::1":     "2001:db8:1:2::/64",
		"2001:db8:1:2:ffff::999": "2001:db8:1:2::/64",
		"pas une ip":             "pas une ip",
	} {
		if got := netKey(in); got != want {
			t.Errorf("netKey(%q) = %q, attendu %q", in, got, want)
		}
	}
}

// Les limites suivent l'adresse en IPv4 (CGNAT mobile, #297) et le /64 en IPv6.
func TestLimitKey(t *testing.T) {
	for in, want := range map[string]string{
		"203.0.113.7":            "203.0.113.7",
		"203.0.113.250":          "203.0.113.250",
		"::ffff:203.0.113.7":     "203.0.113.7",
		"2001:db8:1:2:aa::1":     "2001:db8:1:2::/64",
		"2001:db8:1:2:ffff::999": "2001:db8:1:2::/64",
		"pas une ip":             "pas une ip",
	} {
		if got := limitKey(in); got != want {
			t.Errorf("limitKey(%q) = %q, attendu %q", in, got, want)
		}
	}
	for in, want := range map[string]string{"203.0.113.7": "ipv4", "::ffff:203.0.113.7": "ipv4", "2001:db8::1": "ipv6"} {
		if got := family(in); got != want {
			t.Errorf("family(%q) = %q, attendu %q", in, got, want)
		}
	}
}

// Deux identifiants d'appareil inventés depuis le même réseau : deux appareils, un seul réseau.
func TestVoterNetwork(t *testing.T) {
	a := &API{}
	req := func(device, ip string) *http.Request {
		r := httptest.NewRequest("POST", "/v1/reports/1/votes", nil)
		r.RemoteAddr = ip + ":1234"
		r.Header.Set("X-Zelo-Device", device)
		return r
	}
	d1, n1 := a.voter(req("aaaaaaaaaaaaaaaa1", "2001:db8::1")).For("report:1")
	d2, n2 := a.voter(req("bbbbbbbbbbbbbbbb2", "2001:db8::ffff")).For("report:1")
	if d1 == d2 || n1 != n2 {
		t.Fatalf("%s %s / %s %s", d1, n1, d2, n2)
	}
	if _, n3 := a.voter(req("aaaaaaaaaaaaaaaa1", "2001:db9::1")).For("report:1"); n3 == n1 {
		t.Fatal("deux /64 différents : deux réseaux")
	}
	// ADR 0030 : le même téléphone, sur deux objets, n'a pas les mêmes empreintes.
	if d, n := a.voter(req("aaaaaaaaaaaaaaaa1", "2001:db8::1")).For("point:FR*ABC"); d == d1 || n == n1 {
		t.Fatal("empreintes communes à deux objets : deux lieux se relient")
	}
}

// Avec une clé, les empreintes sont des HMAC : stables, distinctes de celles sans clé, et une autre
// clé en donne d'autres. Une base copiée seule ne permet plus de retrouver les IP (ADR 0023).
func TestVoterKey(t *testing.T) {
	r := httptest.NewRequest("POST", "/v1/reports/1/votes", nil)
	r.RemoteAddr = "203.0.113.7:1234"
	type prints struct{ device, net string }
	of := func(a *API) prints { d, n := a.voter(r).For("report:1"); return prints{d, n} }
	plain := of(&API{})
	key := []byte("0123456789abcdef0123456789abcdef")
	k1, k1bis := of(&API{cfg: Config{VoterKey: key}}), of(&API{cfg: Config{VoterKey: key}})
	other := of(&API{cfg: Config{VoterKey: []byte("fedcba9876543210fedcba9876543210")}})
	if k1 != k1bis {
		t.Fatalf("même clé, empreintes différentes : %+v %+v", k1, k1bis)
	}
	if k1.device == plain.device || k1.net == plain.net || k1.net == other.net || len(k1.net) != 32 {
		t.Fatalf("sans clé %+v, clé 1 %+v, clé 2 %+v", plain, k1, other)
	}
}

func TestLiveSocketsPerNetwork(t *testing.T) {
	l := &connLimiter{max: 2, open: map[string]int{}}
	if !l.acquire("n") || !l.acquire("n") || l.acquire("n") {
		t.Fatal("3e connexion du même réseau acceptée")
	}
	if !l.acquire("autre") {
		t.Fatal("autre réseau refusé")
	}
	l.release("n")
	if !l.acquire("n") {
		t.Fatal("place libérée non réutilisée")
	}
}

// Hors de la zone couverte, aucune prévision demandée à Open-Meteo.
func TestWeatherOutsideZone(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	calls := 0
	cache := &weather.Cache[[]weather.Slot]{TTL: time.Minute, Fetch: func(context.Context, float64, float64) ([]weather.Slot, error) {
		calls++
		return nil, errors.New("hors test")
	}}
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{Weather: cache, Zone: store.BBox{MinLon: 3.38, MinLat: 48.51, MaxLon: 5.04, MaxLat: 49.41}})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/weather?at=43.30,5.37", nil)) // Marseille
	if rec.Code != 200 || calls != 0 || !strings.Contains(rec.Body.String(), `"outlook":null`) {
		t.Fatalf("%d appels, %d %s", calls, rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/weather?at=49.25,4.03", nil)) // Reims
	if calls != 1 {
		t.Fatalf("Reims : %d appel(s), 1 attendu", calls)
	}
	// L'échec est resservi sans rappeler Open-Meteo pendant ErrorTTL.
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/v1/weather?at=49.25,4.03", nil))
	if calls != 1 {
		t.Fatalf("échec rappelé : %d appels", calls)
	}
}

// La vigilance est celle du département du point, plus toujours celle de la Marne (#361).
func TestWeatherVigilanceOfPoint(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	now := time.Now()
	m := &vigilance.Map{Spans: map[string][]vigilance.Span{
		"51": {{Phenomenon: "5", Color: 2, From: now.Add(-time.Hour), To: now.Add(time.Hour)}},
		"13": {{Phenomenon: "1", Color: 3, From: now.Add(-time.Hour), To: now.Add(time.Hour)}},
	}}
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{Vigilance: func() *vigilance.Map { return m }})
	for _, c := range []struct{ name, at, want string }{
		{"Reims", "49.25,4.03", `"department":"51"`},
		{"Marseille", "43.30,5.37", `"department":"13"`},
		{"Laon (vert)", "49.56,3.62", `"vigilance":null`},
		{"Bruxelles", "50.85,4.35", `"vigilance":null`},
	} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/weather?at="+c.at, nil))
		if rec.Code != 200 || !strings.Contains(rec.Body.String(), c.want) {
			t.Errorf("%s : %d %s, veut %s", c.name, rec.Code, rec.Body.String(), c.want)
		}
	}
}

// La liste publique ne sort qu'en sections, en véhicule motorisé seulement (ADR 0027).
func TestRouteDangers(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{Router: &fakeRouter{}, Dangers: func() []route.DangerSite {
		return []route.DangerSite{{Lat: 49.25630, Lon: 4.02930, Kmh: 50, Shift: 0.2}}
	}})
	for mode, want := range map[string]bool{"car": true, "moto": true, "bike": false, "walk": false} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/route?from=49.2591,4.0245&to=49.2535,4.0341&mode="+mode, nil))
		body := rec.Body.String()
		if strings.Contains(body, `"dangers":[{"fromM":`) != want {
			t.Errorf("%s : %s", mode, body)
		}
		if strings.Contains(body, "49.2563") || strings.Contains(body, "4.0293") {
			t.Errorf("%s : la position sort de l'API : %s", mode, body)
		}
	}
}
