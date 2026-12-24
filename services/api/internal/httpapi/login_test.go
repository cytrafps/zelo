package httpapi

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/github"
	"github.com/cytrafps/zelo/services/api/internal/live"
)

const page = "https://zelo-admin.example.com"

// fakeGitHub imite GitHub : un code ne s'échange qu'avec le secret de l'app et le verifier dont
// l'empreinte est partie à l'aller. account est le compte de la personne devant l'écran.
type fakeGitHub struct {
	account   int64
	challenge string
	exchanges int
}

func (g *fakeGitHub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	switch r.URL.Path {
	case "/login/oauth/access_token":
		g.exchanges++
		sum := sha256.Sum256([]byte(r.FormValue("code_verifier")))
		if r.Method != http.MethodPost || r.FormValue("client_id") != "app" || r.FormValue("client_secret") != "secret" ||
			r.FormValue("code") != "code" || base64.RawURLEncoding.EncodeToString(sum[:]) != g.challenge {
			io.WriteString(w, `{"error":"bad_verification_code"}`)
			return
		}
		io.WriteString(w, `{"access_token":"jeton","token_type":"bearer","scope":""}`)
	case "/user":
		if r.Header.Get("Authorization") != "Bearer jeton" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		fmt.Fprintf(w, `{"login":"peu-importe","id":%d}`, g.account)
	default:
		w.WriteHeader(http.StatusNotFound)
	}
}

// browser garde les cookies d'une réponse à l'autre, comme un navigateur.
type browser struct {
	t   *testing.T
	h   http.Handler
	jar map[string]string
}

func (b *browser) do(method, path string, header ...string) *http.Response {
	b.t.Helper()
	req := httptest.NewRequest(method, "https://zelo.example.com"+path, nil)
	for name, v := range b.jar {
		req.AddCookie(&http.Cookie{Name: name, Value: v})
	}
	for i := 0; i < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	rec := httptest.NewRecorder()
	b.h.ServeHTTP(rec, req)
	res := rec.Result()
	for _, c := range res.Cookies() {
		if !c.Secure || !c.HttpOnly || c.Path != "/" || c.Domain != "" || !strings.HasPrefix(c.Name, "__Host-") {
			b.t.Errorf("cookie %s mal protégé : %+v", c.Name, c)
		}
		if delete(b.jar, c.Name); c.MaxAge > 0 {
			b.jar[c.Name] = c.Value
		}
	}
	return res
}

// signIn fait l'aller-retour chez GitHub et rend l'adresse où le navigateur finit.
func (b *browser) signIn(g *fakeGitHub, back url.Values) string {
	b.t.Helper()
	res := b.do(http.MethodGet, "/v1/admin/login")
	to, err := url.Parse(res.Header.Get("Location"))
	if err != nil || res.StatusCode != http.StatusSeeOther {
		b.t.Fatalf("aller : %d, %v", res.StatusCode, err)
	}
	q := to.Query()
	if q.Get("client_id") != "app" || q.Get("code_challenge_method") != "S256" || q.Has("scope") || len(q.Get("state")) < 26 {
		b.t.Fatalf("aller : %s", to)
	}
	g.challenge = q.Get("code_challenge")
	if !back.Has("state") {
		back.Set("state", q.Get("state"))
	}
	return b.do(http.MethodGet, "/v1/admin/callback?"+back.Encode()).Header.Get("Location")
}

func loginHandler(t *testing.T, s *fakeStore, g *fakeGitHub, team string) http.Handler {
	t.Helper()
	srv := httptest.NewServer(g)
	t.Cleanup(srv.Close)
	login, err := NewLogin(github.App{ID: "app", Secret: "secret", Client: srv.Client(), Site: srv.URL, API: srv.URL}, team, page)
	if err != nil {
		t.Fatal(err)
	}
	s.hub, s.sessions = live.NewHub(0), map[string]int64{}
	return New(s, s.hub, slog.New(slog.DiscardHandler), Config{Login: login})
}

func TestLogin(t *testing.T) {
	s, g := &fakeStore{}, &fakeGitHub{account: 101}
	h := loginHandler(t, s, g, "Luka:101, Alex:102")
	b := &browser{t, h, map[string]string{}}
	if got := b.do(http.MethodGet, "/v1/admin/session"); got.StatusCode != http.StatusNotFound || got.Header.Get("Access-Control-Allow-Origin") != page {
		t.Fatalf("avant : %d, la page doit pouvoir lire ce refus : %v", got.StatusCode, got.Header)
	}
	if got := b.signIn(g, url.Values{"code": {"code"}}); got != page+"/" {
		t.Fatalf("retour : %q", got)
	}
	if len(b.jar) != 1 || b.jar[sessionCookie] == "" {
		t.Fatalf("cookies : %v", b.jar)
	}
	var who struct {
		Name string
		Team []struct {
			Name   string
			SeenAt *string
		}
	}
	res := b.do(http.MethodGet, "/v1/admin/session")
	if err := json.NewDecoder(res.Body).Decode(&who); err != nil || who.Name != "Luka" || len(who.Team) != 2 || who.Team[0].SeenAt == nil || who.Team[1].Name != "Alex" || who.Team[1].SeenAt != nil {
		t.Fatalf("%+v, %v", who, err)
	}
	if res.Header.Get("Cache-Control") != "no-store" || res.Header.Get("Access-Control-Allow-Credentials") != "true" {
		t.Fatalf("en-têtes : %v", res.Header)
	}
	// La page agit ; un sous-domaine voisin, dont les requêtes portent pourtant le cookie, non.
	for _, c := range []struct {
		origin, site string
		want         int
	}{
		{"https://voisin.example.com", "same-site", http.StatusForbidden},
		{"https://ailleurs.example.net", "cross-site", http.StatusForbidden},
		{page, "same-site", http.StatusNoContent},
	} {
		if got := b.do(http.MethodDelete, "/v1/admin/reports/7", "Origin", c.origin, "Sec-Fetch-Site", c.site); got.StatusCode != c.want {
			t.Errorf("depuis %s : %d, want %d", c.origin, got.StatusCode, c.want)
		}
	}
	if want := []string{"Luka signalement_retire"}; !slices.Equal(s.signed, want) {
		t.Fatalf("journal : %q, want %q", s.signed, want)
	}
	// Se déconnecter ferme la connexion elle-même : un cookie copié avant ne sert plus.
	copied := b.jar[sessionCookie]
	if got := b.do(http.MethodDelete, "/v1/admin/session", "Origin", page, "Sec-Fetch-Site", "same-site"); got.StatusCode != http.StatusNoContent || len(b.jar) != 0 {
		t.Fatalf("déconnexion : %d, cookies %v", got.StatusCode, b.jar)
	}
	b.jar[sessionCookie] = copied
	if got := b.do(http.MethodGet, "/v1/admin/session"); got.StatusCode != http.StatusNotFound {
		t.Fatalf("cookie copié : %d", got.StatusCode)
	}
}

func TestLoginRefused(t *testing.T) {
	for _, c := range []struct {
		name      string
		account   int64
		back      url.Values
		want      string
		exchanges int
	}{
		{"compte hors de l'équipe", 999, url.Values{"code": {"code"}}, "/?connexion=refus", 1},
		{"code refusé par GitHub", 101, url.Values{"code": {"faux"}}, "/?connexion=echec", 1},
		{"retour d'une autre demande", 101, url.Values{"code": {"code"}, "state": {"AUTRE"}}, "/?connexion=echec", 0},
		{"retour sans demande", 101, url.Values{"code": {"code"}, "state": {""}}, "/?connexion=echec", 0},
		{"annulé sur GitHub", 101, url.Values{"error": {"access_denied"}}, "/", 0},
	} {
		s, g := &fakeStore{}, &fakeGitHub{account: c.account}
		b := &browser{t, loginHandler(t, s, g, "Luka:101"), map[string]string{}}
		if got := b.signIn(g, c.back); got != page+c.want || g.exchanges != c.exchanges || len(b.jar) != 0 || len(s.sessions) != 0 {
			t.Errorf("%s : %q, %d échanges, cookies %v, connexions %v", c.name, got, g.exchanges, b.jar, s.sessions)
		}
	}
}

// Une personne retirée de l'équipe perd aussitôt l'accès, même connectée.
func TestLoginRemovedMember(t *testing.T) {
	s := &fakeStore{}
	b := &browser{t, loginHandler(t, s, &fakeGitHub{}, "Alex:102"), map[string]string{sessionCookie: "ouverte"}}
	s.sessions["ouverte"] = 101
	if got := b.do(http.MethodGet, "/v1/admin/actions"); got.StatusCode != http.StatusNotFound {
		t.Fatalf("code %d", got.StatusCode)
	}
}

func TestLoginOff(t *testing.T) {
	b := &browser{t, New(&fakeStore{}, live.NewHub(0), slog.New(slog.DiscardHandler), Config{}), map[string]string{sessionCookie: "x"}}
	for _, path := range []string{"login", "callback", "session"} {
		if got := b.do(http.MethodGet, "/v1/admin/"+path); got.StatusCode != http.StatusNotFound || got.Header.Get("Access-Control-Allow-Origin") != "" {
			t.Errorf("%s : %d, %v", path, got.StatusCode, got.Header)
		}
	}
}

func TestAdminPreflight(t *testing.T) {
	b := &browser{t, loginHandler(t, &fakeStore{}, &fakeGitHub{}, "Luka:101"), nil}
	got := b.do(http.MethodOptions, "/v1/admin/reports/7", "Origin", page, "Access-Control-Request-Method", "DELETE")
	if got.StatusCode != http.StatusNoContent || got.Header.Get("Access-Control-Allow-Origin") != page || !strings.Contains(got.Header.Get("Access-Control-Allow-Methods"), "DELETE") {
		t.Fatalf("%d, %v", got.StatusCode, got.Header)
	}
}

func TestNewLogin(t *testing.T) {
	for _, c := range []struct {
		team, page string
		ok         bool
	}{
		{"Luka:101, Alex:102", page, true},
		{"", page, false},
		{"Luka:cytrafps", page, false}, // un pseudo se change : le numéro est demandé
		{"Luka:101", "", false},
		{"Luka:101", page + "/chemin", false},
	} {
		if _, err := NewLogin(github.App{}, c.team, c.page); (err == nil) != c.ok {
			t.Errorf("%q, %q : %v", c.team, c.page, err)
		}
	}
}
