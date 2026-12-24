package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"testing"
	"time"
)

// uniqueLat : une position propre à chaque exécution, pour ne rien fusionner avec un essai précédent.
func uniqueLat(base float64) float64 { return base + float64(time.Now().UnixNano()%100000)/1e6 }

func meters(aLat, aLon, bLat, bLon float64) float64 {
	dy := (aLat - bLat) * 111_320
	dx := (aLon - bLon) * 111_320 * math.Cos(aLat*math.Pi/180)
	return math.Hypot(dx, dy)
}

func box(lat, lon, m float64) BBox {
	d := m / 111_320
	return BBox{MinLon: lon - d*2, MinLat: lat - d, MaxLon: lon + d*2, MaxLat: lat + d}
}

func has(list []Report, id int64) bool {
	for _, r := range list {
		if r.ID == id {
			return true
		}
	}
	return false
}

// Zone de danger (ADR 0027) : le point montré est dans la section, jamais la position signalée, et
// aucune requête ne la retrouve (carte ni fusion).
func TestZoneDangerNeverShowsThePoint(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	heading := 90.0
	kind := fmt.Sprint("zone_danger-", time.Now().UnixNano()) // rien à fusionner avec un essai précédent
	base := uniqueLat(45.0)                                   // une fois : tirée à chaque tour, deux tours pouvaient tomber à 100 m et fusionner
	for i := range 20 {
		lat, lon := base+float64(i)*0.1, 5.0
		r, created, err := s.AddReport(ctx, NewReport{Kind: kind, Lat: lat, Lon: lon, TTL: time.Hour, ZoneM: 2000, Heading: &heading}, Voter{Device: "alice", Net: "net-alice"})
		if err != nil || !created {
			t.Fatalf("création : %v", err)
		}
		d := meters(lat, lon, r.Lat, r.Lon)
		if r.ZoneM != 2000 || d > 0.4*2000+1 {
			t.Fatalf("point montré à %.0f m, zone %d m", d, r.ZoneM)
		}
		if math.Abs(r.Lat-lat) > 1e-6 { // cap 90° : le point glisse vers l'est, sur la route
			t.Fatalf("le point aurait dû glisser le long du cap : %.6f → %.6f", lat, r.Lat)
		}
		// Une carte de 10 m autour de la position réelle ne la contient que si le hasard l'y a mis.
		b := box(lat, lon, 10)
		got, err := s.Reports(ctx, b, 50)
		if err != nil {
			t.Fatal(err)
		}
		inside := r.Lat >= b.MinLat && r.Lat <= b.MaxLat && r.Lon >= b.MinLon && r.Lon <= b.MaxLon
		if has(got, r.ID) != inside {
			t.Fatalf("la carte autour de la position réelle trahit la zone (point montré à %.0f m)", d)
		}
		// Un second signalement près du point montré confirme la zone au lieu d'en ouvrir une autre.
		dup, created, err := s.AddReport(ctx, NewReport{Kind: kind, Lat: r.Lat, Lon: r.Lon, TTL: time.Hour, ZoneM: 2000}, Voter{Device: "bob", Net: "net-bob"})
		if err != nil || created || dup.ID != r.ID || dup.Confirmations != 1 {
			t.Fatalf("doublon : %+v created=%v err=%v", dup, created, err)
		}
	}
}

// Un nid-de-poule n'est montré qu'après deux confirmations venues d'autres réseaux.
func TestPotholeNeedsTwoConfirmations(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	lat, lon := uniqueLat(46.0), 4.5
	ttl := func(string) time.Duration { return 7 * 24 * time.Hour }
	r, _, err := s.AddReport(ctx, NewReport{Kind: "nid", Lat: lat, Lon: lon, TTL: 7 * 24 * time.Hour}, Voter{Device: "alice", Net: "net-alice"})
	if err != nil {
		t.Fatal(err)
	}
	for i, who := range []string{"", "bob", "carol"} {
		if who != "" {
			if _, _, err := s.Vote(ctx, r.ID, Voter{Device: who, Net: "net-" + who}, true, ttl); err != nil {
				t.Fatal(err)
			}
		}
		got, err := s.Reports(ctx, box(lat, lon, 50), 50)
		if err != nil {
			t.Fatal(err)
		}
		if has(got, r.ID) != (i == 2) {
			t.Fatalf("après %d confirmation(s) : montré = %v", i, has(got, r.ID))
		}
	}
}

// Interdiction préfectorale (L130-11) : rien ne sort du cercle, ni sur la carte ni sur le flux, et
// ce qui était déjà diffusé est retiré des cartes.
// L130-11 : 2 km autour du contrôle en agglomération, 10 km ailleurs, 12 h au plus.
func TestOccultationLimits(t *testing.T) {
	for _, c := range []struct {
		o    Occultation
		want bool
	}{
		{Occultation{RadiusM: 2_000, Agglo: true, For: time.Hour}, true},
		{Occultation{RadiusM: 2_001, Agglo: true, For: time.Hour}, false},
		{Occultation{RadiusM: 10_000, For: 12 * time.Hour}, true},
		{Occultation{RadiusM: 10_001, For: time.Hour}, false},
		{Occultation{RadiusM: 0, For: time.Hour}, false},
		{Occultation{RadiusM: 2_000, For: 0}, false},
		{Occultation{RadiusM: 2_000, For: 12*time.Hour + time.Minute}, false},
	} {
		if got := c.o.valid(); got != c.want {
			t.Errorf("%+v : %v, want %v", c.o, got, c.want)
		}
	}
}

// Dans le cercle, tout disparaît sauf ce qui protège les conducteurs (L130-11, II).
func TestOccultation(t *testing.T) {
	s := testStore(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	events := make(chan LiveEvent, 16)
	go s.Listen(ctx, quiet, func(m []byte) {
		var ev LiveEvent
		if json.Unmarshal(m, &ev) == nil && ev.Type != "resync" {
			events <- ev
		}
	})
	time.Sleep(500 * time.Millisecond)
	next := func() (LiveEvent, bool) {
		select {
		case ev := <-events:
			return ev, true
		case <-time.After(time.Second):
			return LiveEvent{}, false
		}
	}

	// Sur une base déjà utilisée, l'interdiction (2 h) et les signalements (1 h) d'une exécution
	// précédente restent dans la zone de ce test et faussent les événements attendus : on la vide
	// avant, et après.
	purge := func() {
		const near = `ST_DWithin(%s, ST_SetSRID(ST_MakePoint(3.5, 44.05), 4326)::geography, 20000)`
		for _, q := range []string{
			`DELETE FROM occultation WHERE ` + fmt.Sprintf(near, "center"),
			`DELETE FROM report WHERE ` + fmt.Sprintf(near, "geom"),
		} {
			if _, err := s.db.Exec(context.Background(), q); err != nil {
				t.Fatal(err)
			}
		}
	}
	purge()
	t.Cleanup(purge)
	lat, lon := uniqueLat(44.0), 3.5
	run := fmt.Sprint(time.Now().UnixNano())
	before, _, err := s.AddReport(ctx, NewReport{Kind: "zone_danger", Lat: lat, Lon: lon, ZoneM: 300, TTL: time.Hour}, Voter{Device: "alice-" + run, Net: "net-a"})
	if err != nil {
		t.Fatal(err)
	}
	if ev, ok := next(); !ok || ev.Report == nil || ev.Report.ID != before.ID {
		t.Fatalf("avant l'interdiction, le signalement est diffusé : %+v", ev)
	}
	outside, _, err := s.AddReport(ctx, NewReport{Kind: "bouchon", Lat: lat + 0.05, Lon: lon, TTL: time.Hour}, Voter{Device: "alice-" + run, Net: "net-a"}) // ~5,5 km
	if err != nil {
		t.Fatal(err)
	}
	next()
	crash, _, err := s.AddReport(ctx, NewReport{Kind: "accident", Lat: lat, Lon: lon, TTL: time.Hour}, Voter{Device: "alice-" + run, Net: "net-a"})
	if err != nil {
		t.Fatal(err)
	}
	next()

	for _, bad := range []Occultation{{Lat: lat, Lon: lon, RadiusM: 10_001, For: time.Hour}, {Lat: lat, Lon: lon, RadiusM: 2001, Agglo: true, For: time.Hour}} {
		if _, err := s.AddOccultation(ctx, bad); !errors.Is(err, ErrOccultation) {
			t.Fatalf("%+v : %v, want ErrOccultation", bad, err)
		}
	}
	if _, err := s.AddOccultation(ctx, Occultation{Lat: lat, Lon: lon, RadiusM: 2000, For: 2 * time.Hour}); err != nil {
		t.Fatal(err)
	}
	if ev, ok := next(); !ok || ev.Type != "report_removed" || ev.ID != before.ID {
		t.Fatalf("le signalement déjà diffusé doit être retiré : %+v", ev)
	}

	// Accepté sans être rediffusé, y compris quand un vote le met à jour.
	during, created, err := s.AddReport(ctx, NewReport{Kind: "travaux", Lat: lat + 0.001, Lon: lon, TTL: time.Hour}, Voter{Device: "bob-" + run, Net: "net-b"})
	if err != nil || !created {
		t.Fatalf("pendant l'interdiction, le signalement est accepté : %v", err)
	}
	if _, _, err := s.Vote(ctx, during.ID, Voter{Device: "carol-" + run, Net: "net-c"}, true, func(string) time.Duration { return time.Hour }); err != nil {
		t.Fatal(err)
	}
	if ev, ok := next(); ok { // ni ces travaux, ni un retrait de l'accident
		t.Fatalf("rien d'autre ne doit sortir du cercle : %+v", ev)
	}
	ice, _, err := s.AddReport(ctx, NewReport{Kind: "verglas", Lat: lat, Lon: lon, TTL: time.Hour}, Voter{Device: "bob-" + run, Net: "net-b"})
	if err != nil {
		t.Fatal(err)
	}
	if ev, ok := next(); !ok || ev.Report == nil || ev.Report.ID != ice.ID {
		t.Fatalf("le verglas doit être diffusé pendant l'interdiction : %+v", ev)
	}
	got, err := s.Reports(ctx, box(lat, lon, 8000), 500)
	if err != nil {
		t.Fatal(err)
	}
	all, err := s.AllReports(ctx, 500) // ce que voit l'équipe : la même chose, sans cadre
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		name string
		id   int64
		want bool
	}{{"zone de danger", before.ID, false}, {"travaux", during.ID, false}, {"accident", crash.ID, true}, {"verglas", ice.ID, true}, {"dehors", outside.ID, true}} {
		if has(got, c.id) != c.want {
			t.Errorf("carte, %s : %v, want %v", c.name, !c.want, c.want)
		}
		if has(all, c.id) != c.want {
			t.Errorf("liste de l'équipe, %s : %v, want %v", c.name, !c.want, c.want)
		}
	}
}

// ADR 0030 : les empreintes de l'auteur et des votants sont propres à chaque signalement. Un même
// téléphone reste reconnu sur son signalement, mais rien de gardé ne relie ses deux signalements.
func TestVoterScopedPerReport(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	alice := NewVoter(func(scope string) (string, string) { return "alice@" + scope, "net-a@" + scope })
	bob := NewVoter(func(scope string) (string, string) { return "bob@" + scope, "net-b@" + scope })
	lat, lon := uniqueLat(46.0), 3.0
	r1, _, err := s.AddReport(ctx, NewReport{Kind: "travaux", Lat: lat, Lon: lon, TTL: time.Hour}, alice)
	if err != nil {
		t.Fatal(err)
	}
	r2, _, err := s.AddReport(ctx, NewReport{Kind: "travaux", Lat: lat + 0.05, Lon: lon, TTL: time.Hour}, alice)
	if err != nil || r2.ID == r1.ID {
		t.Fatalf("second signalement : %v", err)
	}
	if _, _, err := s.Vote(ctx, r1.ID, alice, true, func(string) time.Duration { return time.Hour }); !errors.Is(err, ErrOwnReport) {
		t.Fatalf("vote sur son propre signalement : %v", err)
	}
	for _, id := range []int64{r1.ID, r2.ID} {
		if _, _, err := s.Vote(ctx, id, bob, true, func(string) time.Duration { return time.Hour }); err != nil {
			t.Fatal(err)
		}
	}
	var reporters, voters int
	if err := s.db.QueryRow(ctx, `SELECT count(DISTINCT reporter) FROM report WHERE id = ANY($1)`, []int64{r1.ID, r2.ID}).Scan(&reporters); err != nil {
		t.Fatal(err)
	}
	if err := s.db.QueryRow(ctx, `SELECT count(DISTINCT voter) FROM report_vote WHERE report_id = ANY($1)`, []int64{r1.ID, r2.ID}).Scan(&voters); err != nil {
		t.Fatal(err)
	}
	if reporters != 2 || voters != 2 {
		t.Fatalf("empreintes partagées entre deux signalements : %d auteurs, %d votants distincts", reporters, voters)
	}
}
