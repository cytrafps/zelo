package main

import (
	"compress/gzip"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/overpass"
)

// L'extrait n'est tenu pour importé qu'une fois enregistré : si la base refuse, il est relu au tour suivant.
func TestOSMJobExtrait(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/parkings.ndjson.gz" {
			http.NotFound(w, r)
			return
		}
		if r.Header.Get("If-None-Match") == `"v1"` {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		w.Header().Set("ETag", `"v1"`)
		z := gzip.NewWriter(w)
		z.Write([]byte(`{"type":"node","id":1}` + "\n" + `{"type":"node","id":2}` + "\n" + `{"type":"node","id":3}`))
		z.Close()
	}))
	defer srv.Close()

	var saved []int64
	fail := true
	j := osmJob(osmSource{client: srv.Client(), extraits: srv.URL}, nil, "parkings", 2,
		func(els []overpass.Element) (out []int64) {
			for _, e := range els {
				out = append(out, e.ID)
			}
			return out
		}, nil, nil,
		func(_ context.Context, ids []int64) error {
			if fail {
				return errors.New("base indisponible")
			}
			saved = ids
			return nil
		})
	if _, err := j.fn(t.Context()); err == nil {
		t.Fatal("la panne de la base doit remonter")
	}
	fail = false
	if n, err := j.fn(t.Context()); err != nil || n != 3 || len(saved) != 3 {
		t.Fatalf("n %d, enregistrés %v, err %v", n, saved, err)
	}
	if _, err := j.fn(t.Context()); !errors.Is(err, overpass.ErrUnchanged) {
		t.Fatalf("deuxième passage : %v", err)
	}
}
