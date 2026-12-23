package overpass

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestFetchRetriesWhenBusy(t *testing.T) {
	backoff = []time.Duration{time.Millisecond, time.Millisecond}
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if calls.Add(1) < 3 {
			w.WriteHeader(http.StatusBadGateway)
			return
		}
		w.Write([]byte(`{"elements":[{"type":"node","id":1,"lat":49.25,"lon":4.03}]}`))
	}))
	defer srv.Close()

	els, err := Fetch(context.Background(), srv.Client(), srv.URL, "q")
	if err != nil || len(els) != 1 || calls.Load() != 3 {
		t.Fatalf("els=%v err=%v appels=%d, attendu 1 élément au 3e appel", els, err, calls.Load())
	}
}

func TestFetchGivesUp(t *testing.T) {
	backoff = []time.Duration{time.Millisecond}
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		w.WriteHeader(http.StatusTooManyRequests)
	}))
	defer srv.Close()

	if _, err := Fetch(context.Background(), srv.Client(), srv.URL, "q"); err == nil || calls.Load() != 2 {
		t.Fatalf("err=%v appels=%d, attendu une erreur après 2 appels", err, calls.Load())
	}
}

func TestFetchNoRetryOnBadRequest(t *testing.T) {
	backoff = []time.Duration{time.Millisecond}
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		w.WriteHeader(http.StatusBadRequest)
	}))
	defer srv.Close()

	if _, err := Fetch(context.Background(), srv.Client(), srv.URL, "q"); err == nil || calls.Load() != 1 {
		t.Fatalf("err=%v appels=%d, attendu une erreur au 1er appel", err, calls.Load())
	}
}

// Trois imports lancés ensemble : jamais deux requêtes en même temps.
func TestFetchOneAtATime(t *testing.T) {
	var inflight, peak atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		n := inflight.Add(1)
		for p := peak.Load(); n > p && !peak.CompareAndSwap(p, n); p = peak.Load() {
		}
		time.Sleep(20 * time.Millisecond)
		inflight.Add(-1)
		w.Write([]byte(`{"elements":[]}`))
	}))
	defer srv.Close()

	done := make(chan error, 3)
	for range 3 {
		go func() { _, err := Fetch(context.Background(), srv.Client(), srv.URL, "q"); done <- err }()
	}
	for range 3 {
		if err := <-done; err != nil {
			t.Fatal(err)
		}
	}
	if peak.Load() != 1 {
		t.Fatalf("%d requêtes simultanées, attendu 1", peak.Load())
	}
}

func TestParseDepartements(t *testing.T) {
	got, err := ParseDepartements(" 02, 51,51,2a ,974,")
	if err != nil {
		t.Fatal(err)
	}
	if fmt.Sprint(got) != "[département 02 département 51 département 2A département 974]" {
		t.Fatalf("got %v", got)
	}
	for _, bad := range []string{"5", "00", "20", "96", "999", `51"];out;`, "AB"} {
		if _, err := ParseDepartements(bad); err == nil {
			t.Errorf("%q accepté", bad)
		}
	}
}

func TestParseDepartementsFrance(t *testing.T) {
	got, err := ParseDepartements(" France ")
	if err != nil || len(got) != 101 {
		t.Fatalf("%d départements, err %v", len(got), err)
	}
	for _, d := range got {
		if !validDepartement(string(d)) {
			t.Errorf("code invalide : %q", d)
		}
	}
}

// Un département passe par son contour administratif : la zone est définie en tête, puis chaque
// sélecteur la reprend.
func TestDepartementZone(t *testing.T) {
	var z Zone = Departement("02")
	if z.Prelude() != `area["boundary"="administrative"]["admin_level"="6"]["ref:INSEE"="02"]->.dep;` || z.Filter() != "(area.dep)" {
		t.Fatalf("prelude %q, filtre %q", z.Prelude(), z.Filter())
	}
	if !Empty(nil) || !Empty(BBox{}) || Empty(BBox{MinLon: 1}) || Empty(Departement("51")) {
		t.Fatal("Empty")
	}
}
