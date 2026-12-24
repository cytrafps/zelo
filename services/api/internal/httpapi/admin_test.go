package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/live"
)

// Chaque action est signée par la personne à qui appartient le jeton ; sans jeton valable, aucun
// point d'entrée n'existe, même en lecture.
func TestAdmin(t *testing.T) {
	s := &fakeStore{hub: live.NewHub(0)}
	h := New(s, s.hub, slog.New(slog.NewTextHandler(io.Discard, nil)), Config{
		Admins:  []Admin{{"Luka", "jeton-a"}, {"Alex", "jeton-b"}},
		Sources: []Source{{"parkings", 24 * time.Hour}, {"lieux", 24 * time.Hour}},
	})
	call := func(method, path, token string) int {
		req := httptest.NewRequest(method, "/v1/admin/"+path, nil)
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}
	for _, c := range []struct {
		method, path, token string
		want                int
	}{
		{http.MethodDelete, "reports/7", "jeton-a", http.StatusNoContent},
		{http.MethodDelete, "occultations/7", "jeton-b", http.StatusNoContent},
		{http.MethodPost, "sources/lieux/runs", "jeton-b", http.StatusAccepted},
		{http.MethodGet, "occultations", "jeton-a", http.StatusOK},
		{http.MethodGet, "actions", "jeton-a", http.StatusOK},
		{http.MethodGet, "reports", "jeton-a", http.StatusOK},
		// Déjà parti, identifiant illisible, source inconnue : 404, rien n'est signé.
		{http.MethodDelete, "reports/8", "jeton-a", http.StatusNotFound},
		{http.MethodDelete, "occultations/x", "jeton-a", http.StatusNotFound},
		{http.MethodPost, "sources/inconnue/runs", "jeton-a", http.StatusNotFound},
		{http.MethodDelete, "reports/7", "", http.StatusNotFound},
		{http.MethodDelete, "occultations/7", "jeton-c", http.StatusNotFound},
		{http.MethodPost, "sources/lieux/runs", "jeton", http.StatusNotFound},
		{http.MethodGet, "occultations", "", http.StatusNotFound},
		{http.MethodGet, "actions", "", http.StatusNotFound},
		{http.MethodGet, "reports", "", http.StatusNotFound},
		{http.MethodGet, "sources", "", http.StatusNotFound},
		{http.MethodGet, "activity", "", http.StatusNotFound},
		{http.MethodGet, "server", "", http.StatusNotFound},
		{http.MethodGet, "activity?days=8", "jeton-a", http.StatusBadRequest},
	} {
		if got := call(c.method, c.path, c.token); got != c.want {
			t.Errorf("%s %s avec %q : code %d, want %d", c.method, c.path, c.token, got, c.want)
		}
	}
	want := []string{"Luka signalement_retire", "Alex interdiction_levee", "Alex source_relancee lieux"}
	if !slices.Equal(s.signed, want) {
		t.Fatalf("journal : %q, want %q", s.signed, want)
	}
}

func TestParseAdmins(t *testing.T) {
	for _, c := range []struct {
		in   string
		want []Admin
		ok   bool
	}{
		{"", nil, true},
		{"abc\n", []Admin{{"admin", "abc"}}, true}, // l'ancien format, un seul jeton
		{"Luka:abc, Alex: def", []Admin{{"Luka", "abc"}, {"Alex", "def"}}, true},
		{"Luka:", nil, false}, // un jeton vide ouvrirait l'administration à tout le monde
		{":abc", nil, false},
	} {
		got, err := ParseAdmins(c.in)
		if !slices.Equal(got, c.want) || (err == nil) != c.ok {
			t.Errorf("%q : %v, %v", c.in, got, err)
		}
	}
}
