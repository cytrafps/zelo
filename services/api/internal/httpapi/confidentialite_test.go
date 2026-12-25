package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPolitique(t *testing.T) {
	rec := httptest.NewRecorder()
	politique(rec, httptest.NewRequest(http.MethodGet, "/confidentialite", nil))
	if rec.Code != http.StatusOK || !strings.HasPrefix(rec.Header().Get("Content-Type"), "text/html") {
		t.Fatalf("code %d, type %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	body := rec.Body.String()
	for _, want := range []string{"Politique de confidentialité", "Agenda (lecture seule)", "Tout effacer de ce téléphone"} {
		if !strings.Contains(body, want) {
			t.Errorf("la page ne contient pas %q", want)
		}
	}
	if !strings.Contains(rec.Header().Get("Content-Security-Policy"), "default-src 'none'") {
		t.Error("CSP manquante")
	}
}
