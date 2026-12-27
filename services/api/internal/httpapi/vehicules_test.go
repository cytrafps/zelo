package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/cytrafps/zelo/services/api/internal/live"
	"github.com/cytrafps/zelo/services/api/internal/vehicule"
)

type fakeVehicules struct{ k, d2 string }

func (f *fakeVehicules) Chercher(_ context.Context, k, d2 string) (*vehicule.Fiche, error) {
	f.k, f.d2 = k, d2
	switch k {
	case "e1*2001/116*0510*25":
		return &vehicule.Fiche{Marque: "Volkswagen", Modele: "Polo", Hauteur: 1.46, Energie: "essence", Exact: true}, nil
	case "e9*2007/46*9999*01":
		return nil, vehicule.ErrInconnu
	}
	return nil, errors.New("RDW : HTTP 503")
}

func TestVehicules(t *testing.T) {
	fv := &fakeVehicules{}
	h := New(&fakeStore{}, live.NewHub(0), slog.New(slog.NewTextHandler(io.Discard, nil)), Config{Vehicules: fv})
	get := func(q string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/vehicules?"+q, nil))
		return rec
	}

	rec := get("k=E1*2001/116*0510*25&d2=6R%20ABCHZB%20FM5FM5DF002E2VR67MM64")
	var f vehicule.Fiche
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &f) != nil || f.Modele != "Polo" || !f.Exact {
		t.Fatalf("Polo : %d %s", rec.Code, rec.Body)
	}
	if fv.k != "e1*2001/116*0510*25" || fv.d2 != "6RABCHZBFM5FM5DF002E2VR67MM64" {
		t.Errorf("cases transmises : %q %q", fv.k, fv.d2)
	}
	for q, code := range map[string]int{
		"k=AB-123-CD":                 http.StatusBadRequest, // une plaque n'est jamais acceptée
		"":                            http.StatusBadRequest,
		"k=e9*2007/46*9999*01":        http.StatusNotFound,
		"k=e2*2007/46*0001*05&d2=XYZ": http.StatusBadGateway,
	} {
		if rec := get(q); rec.Code != code {
			t.Errorf("%q : %d, attendu %d", q, rec.Code, code)
		}
	}
	rec = httptest.NewRecorder()
	New(&fakeStore{}, live.NewHub(0), slog.New(slog.NewTextHandler(io.Discard, nil)), Config{}).
		ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/vehicules?k=e1*2001/116*0510*25", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("sans source : %d", rec.Code)
	}
}
