package rrn

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

// Marne, Aisne et Ardennes, comme le relevé de l'ADR 0019.
var zone = BBox{MinLon: 3.0, MinLat: 48.5, MaxLon: 5.1, MaxLat: 50.1}

func fixture(t *testing.T) []byte {
	t.Helper()
	b, err := os.ReadFile("testdata/content.xml") // extrait du vrai flux du 13 décembre 2026
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestParse(t *testing.T) {
	evs, err := Parse(strings.NewReader(string(fixture(t))), zone)
	if err != nil {
		t.Fatal(err)
	}
	byID := map[string]Event{}
	for _, e := range evs {
		byID[e.ID] = e
	}
	// Dans la zone : les voies réduites de la RN31, le basculement et les travaux de la RN4,
	// l'accident de la RN2. Écartés : restrictions de poids (RN51, RN2), gestion du réseau (A34,
	// RN4), et tout ce qui est hors de la zone (RN57, A16, RN88).
	want := map[string]string{
		"251212-002057-1":   Lanes,
		"251212-002057-3":   Lanes,
		"261001-002758-1":   Works,
		"261001-002758-104": Lanes,
		"261213-001583-1":   Accident,
	}
	if len(evs) != len(want) {
		t.Fatalf("%d événements, %d attendus : %+v", len(evs), len(want), byID)
	}
	for id, kind := range want {
		if byID[id].Kind != kind {
			t.Errorf("%s : %q, %q attendu", id, byID[id].Kind, kind)
		}
	}

	lane := byID["251212-002057-1"]
	if lane.Road != "N31" || lane.Detail != "laneClosures" || len(lane.Line) != 2 {
		t.Errorf("voie réduite : %+v", lane)
	}
	if lane.Line[0] != [2]float64{3.5177126, 49.340298} || lane.Line[1] != [2]float64{3.5671785, 49.333878} {
		t.Errorf("tronçon de la RN31 : %v (début puis fin, [lon, lat])", lane.Line)
	}
	if !lane.To.Equal(time.Date(2027, 7, 3, 16, 0, 0, 0, time.UTC)) {
		t.Errorf("fin : %v", lane.To)
	}

	acc := byID["261213-001583-1"]
	if acc.Road != "N2" || len(acc.Line) != 1 || !acc.To.IsZero() {
		t.Errorf("accident : %+v", acc)
	}
	if !acc.Active(time.Date(2026, 12, 13, 22, 0, 0, 0, time.UTC)) || acc.Active(time.Date(2026, 12, 13, 20, 0, 0, 0, time.UTC)) {
		t.Error("l'accident s'applique de son début jusqu'à ce que la DIR le retire")
	}
	if c := lane.Comment; !strings.HasPrefix(c, "Arrêté n° T26-605") || !strings.Contains(c, "Bazoches-sur-Vesle") || strings.Contains(c, "CEI de Soissons") {
		t.Errorf("commentaire : arrêté et lieu, sans le service de la DIR : %q", c)
	}
}

func TestParseKinds(t *testing.T) {
	// Hors zone, tout le flux : les types écartés le restent, la suspension aussi.
	evs, err := Parse(strings.NewReader(string(fixture(t))), BBox{MinLon: -180, MinLat: -90, MaxLon: 180, MaxLat: 90})
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]string{}
	for _, e := range evs {
		got[e.ID] = e.Kind
	}
	for id, kind := range map[string]string{
		"261207-000888-102": Vehicle,  // véhicule en panne, RN88
		"261207-000888-1":   Obstacle, // obstacle générique du même incident
		"261203-000393-103": Lanes,    // circulation alternée, RN57
	} {
		if got[id] != kind {
			t.Errorf("%s : %q, %q attendu", id, got[id], kind)
		}
	}
	for _, id := range []string{"261210-000761-1", "250428-001558-1", "260403-004178-1"} {
		if k, ok := got[id]; ok {
			t.Errorf("%s gardé (%s) : suspendu, restriction de poids ou gestion du réseau", id, k)
		}
	}
}

func TestParseRejects(t *testing.T) {
	for name, doc := range map[string]string{
		"vide":       `<?xml version="1.0"?><soap:Envelope xmlns:soap="x"><soap:Body/></soap:Envelope>`,
		"tronqué":    `<?xml version="1.0"?><a><situationRecord id="1"><validity>`,
		"pas du XML": `<html>maintenance</html`,
	} {
		if _, err := Parse(strings.NewReader(doc), zone); err == nil {
			t.Errorf("%s : accepté", name)
		}
	}
}

func TestFetch(t *testing.T) {
	body := fixture(t)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/panne" {
			http.Error(w, "indisponible", http.StatusServiceUnavailable)
			return
		}
		w.Write(body)
	}))
	defer srv.Close()
	evs, err := Fetch(context.Background(), srv.Client(), srv.URL, zone)
	if err != nil || len(evs) != 5 {
		t.Fatalf("%d événements, err %v", len(evs), err)
	}
	if _, err := Fetch(context.Background(), srv.Client(), srv.URL+"/panne", zone); err == nil {
		t.Error("une erreur HTTP doit remonter : les événements précédents restent alors en place")
	}
}
