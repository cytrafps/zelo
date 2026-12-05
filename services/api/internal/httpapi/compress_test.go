package httpapi

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/live"
)

func serve(h http.Handler, accept string, header map[string]string) *httptest.ResponseRecorder {
	r := httptest.NewRequest("GET", "/", nil)
	if accept != "" {
		r.Header.Set("Accept-Encoding", accept)
	}
	for k, v := range header {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func gunzip(t *testing.T, b []byte) string {
	t.Helper()
	z, err := gzip.NewReader(strings.NewReader(string(b)))
	if err != nil {
		t.Fatal(err)
	}
	out, err := io.ReadAll(z)
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

func TestCompress(t *testing.T) {
	big := map[string]string{"error": strings.Repeat("borne en panne ", 200)}
	jsonH := compress(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, http.StatusTeapot, big) }))

	t.Run("gros JSON compressé, statut gardé", func(t *testing.T) {
		w := serve(jsonH, "gzip, deflate, br", nil)
		if w.Code != http.StatusTeapot || w.Header().Get("Content-Encoding") != "gzip" || w.Header().Get("Vary") != "Accept-Encoding" {
			t.Fatalf("code %d, en-têtes %v", w.Code, w.Header())
		}
		var got map[string]string
		if err := json.Unmarshal([]byte(gunzip(t, w.Body.Bytes())), &got); err != nil || got["error"] != big["error"] {
			t.Fatalf("contenu altéré : %v", err)
		}
		if w.Body.Len() > 1000 {
			t.Errorf("%d octets compressés : la compression ne sert à rien", w.Body.Len())
		}
	})
	t.Run("client sans gzip", func(t *testing.T) {
		for _, accept := range []string{"", "br", "gzip;q=0", "identity"} {
			if w := serve(jsonH, accept, nil); w.Header().Get("Content-Encoding") != "" {
				t.Errorf("%q : compressé quand même", accept)
			}
		}
	})
	t.Run("petite réponse telle quelle", func(t *testing.T) {
		small := compress(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { httpError(w, 404, "introuvable") }))
		w := serve(small, "gzip", nil)
		if w.Code != 404 || w.Header().Get("Content-Encoding") != "" || !strings.Contains(w.Body.String(), "introuvable") {
			t.Fatalf("code %d, en-têtes %v, corps %q", w.Code, w.Header(), w.Body.String())
		}
	})
	t.Run("ni image ni 304", func(t *testing.T) {
		png := compress(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "image/png")
			w.Write(make([]byte, 4096))
		}))
		if w := serve(png, "gzip", nil); w.Header().Get("Content-Encoding") != "" || w.Body.Len() != 4096 {
			t.Errorf("image recompressée")
		}
		nm := compress(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNotModified) }))
		if w := serve(nm, "gzip", nil); w.Code != http.StatusNotModified || w.Body.Len() != 0 || w.Header().Get("Content-Encoding") != "" {
			t.Errorf("304 : code %d, %d octets", w.Code, w.Body.Len())
		}
	})
	t.Run("passage en WebSocket intact", func(t *testing.T) {
		var seen http.ResponseWriter
		h := compress(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { seen = w }))
		rec := httptest.NewRecorder()
		r := httptest.NewRequest("GET", "/", nil)
		r.Header.Set("Accept-Encoding", "gzip")
		r.Header.Set("Upgrade", "websocket")
		h.ServeHTTP(rec, r)
		if seen != rec {
			t.Fatal("le WebSocket doit recevoir la connexion d'origine")
		}
	})
}

// La vraie liste des voitures électriques, servie par l'API : le gain réel sur un gros JSON.
func TestCompressEVModels(t *testing.T) {
	h := New(&fakeStore{}, live.NewHub(0), slog.New(slog.NewTextHandler(io.Discard, nil)), Config{})
	plain := httptest.NewRecorder()
	h.ServeHTTP(plain, httptest.NewRequest("GET", "/v1/ev-models", nil))
	r := httptest.NewRequest("GET", "/v1/ev-models", nil)
	r.Header.Set("Accept-Encoding", "gzip")
	gz := httptest.NewRecorder()
	h.ServeHTTP(gz, r)
	if gz.Header().Get("Content-Encoding") != "gzip" || gz.Header().Get("ETag") == "" {
		t.Fatalf("en-têtes %v", gz.Header())
	}
	if gunzip(t, gz.Body.Bytes()) != plain.Body.String() {
		t.Fatal("contenu différent après décompression")
	}
	t.Logf("/v1/ev-models : %d octets → %d compressés (%.0f %%)", plain.Body.Len(), gz.Body.Len(), 100*float64(gz.Body.Len())/float64(plain.Body.Len()))
	if gz.Body.Len()*3 > plain.Body.Len() {
		t.Errorf("moins de 3× plus petit : %d → %d", plain.Body.Len(), gz.Body.Len())
	}
}
