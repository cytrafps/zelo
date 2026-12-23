package overpass

import (
	"compress/gzip"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
)

func TestExtract(t *testing.T) {
	body := `{"type":"node","id":1,"lat":49.3,"lon":4.3,"tags":{"highway":"stop"}}
{"type":"way","id":2,"center":{"lat":49.1,"lon":4.1},"tags":{"amenity":"parking"}}
{"type":"way","id":3,"geometry":[{"lat":49,"lon":4},{"lat":49.1,"lon":4}],"tags":{"highway":"services"}}
`
	truncated := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("If-None-Match") == `"v1"` {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		w.Header().Set("ETag", `"v1"`)
		z := gzip.NewWriter(w)
		z.Write([]byte(body))
		if truncated {
			z.Flush() // pas de fin de fichier : téléchargement coupé
			return
		}
		z.Close()
	}))
	defer srv.Close()

	var lots []int
	var ids []int64
	read := func(els []Element) {
		lots = append(lots, len(els))
		for _, e := range els {
			ids = append(ids, e.ID)
			if e.ID == 2 && (e.Center == nil || e.Center.Lat != 49.1) || e.ID == 3 && len(e.Geometry) != 2 {
				t.Errorf("objet mal lu : %+v", e)
			}
		}
	}
	etag, err := Extract(t.Context(), srv.Client(), srv.URL, "", 2, read)
	if err != nil || etag != `"v1"` || !slices.Equal(lots, []int{2, 1}) || !slices.Equal(ids, []int64{1, 2, 3}) {
		t.Fatalf("etag %q, lots %v, ids %v, err %v", etag, lots, ids, err)
	}
	if _, err := Extract(t.Context(), srv.Client(), srv.URL, etag, 2, read); !errors.Is(err, ErrUnchanged) {
		t.Fatalf("extrait inchangé : %v", err)
	}
	lots = nil
	if _, err := Extract(t.Context(), srv.Client(), srv.URL, "", 0, read); err != nil || !slices.Equal(lots, []int{3}) {
		t.Fatalf("tout ensemble : lots %v, err %v", lots, err)
	}
	truncated = true
	if _, err := Extract(t.Context(), srv.Client(), srv.URL, "", 0, func([]Element) {}); err == nil {
		t.Fatal("un fichier coupé doit échouer, pas remplacer les données")
	}
}
