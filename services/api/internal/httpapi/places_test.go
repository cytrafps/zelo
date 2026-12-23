package httpapi

import (
	"io"
	"log/slog"
	"net/http/httptest"
	"net/url"
	"reflect"
	"strings"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/lieu"
	"github.com/cytrafps/zelo/services/api/internal/live"
)

func TestPlaces(t *testing.T) {
	fs := &fakeStore{}
	h := New(fs, live.NewHub(0), slog.New(slog.NewTextHandler(io.Discard, nil)), Config{})
	get := func(q string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/places?"+q, nil))
		return rec
	}
	for q, want := range map[string]lieu.Query{
		"near=49.25,4.03&q=" + url.QueryEscape("un resto italien"): {Category: "manger", Word: "resto", Words: []string{"italien"}},
		"near=49.25,4.03&category=courses":                         {Category: "courses"},
	} {
		rec := get(q)
		if rec.Code != 200 || strings.TrimSpace(rec.Body.String()) != `{"items":[]}` || !reflect.DeepEqual(fs.search, want) {
			t.Errorf("%s : %d %s, recherche %+v", q, rec.Code, rec.Body, fs.search)
		}
	}
	for _, q := range []string{
		"q=pizza", "near=nord&q=pizza", "near=49.25,4.03", "near=49.25,4.03&q=le+la", "near=49.25,4.03&category=armes",
		"near=49.25,4.03&q=" + strings.Repeat("a", maxQuery+1),
	} {
		if rec := get(q); rec.Code != 400 {
			t.Errorf("%s : %d, attendu 400", q, rec.Code)
		}
	}
}
