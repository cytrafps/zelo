package route

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestTileset(t *testing.T) {
	body := `{"version":"3.5.1","tileset_last_modified":1762041600,"has_tiles":true}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/status" {
			http.NotFound(w, r)
			return
		}
		io.WriteString(w, body)
	}))
	defer srv.Close()
	c := New(srv.URL)
	if got, err := c.Tileset(context.Background()); err != nil || got.Unix() != 1762041600 {
		t.Fatalf("%v %v", got, err)
	}
	body = `{"version":"3.5.1","tileset_last_modified":0,"has_tiles":false}`
	if _, err := c.Tileset(context.Background()); err == nil {
		t.Error("sans graphe : erreur attendue")
	}
}
