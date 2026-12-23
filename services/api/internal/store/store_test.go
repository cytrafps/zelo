package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"os"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/cytrafps/zelo/services/api/internal/fuel"
	"github.com/cytrafps/zelo/services/api/internal/irve"
	"github.com/cytrafps/zelo/services/api/internal/junction"
	"github.com/cytrafps/zelo/services/api/internal/overpass"
	"github.com/cytrafps/zelo/services/api/internal/servicearea"
	"github.com/cytrafps/zelo/services/api/internal/trust"
	"github.com/cytrafps/zelo/services/api/internal/vma"
)

// Tests d'intégration : ils demandent une vraie base PostGIS (ZELO_TEST_DATABASE_URL),
// fournie par la CI ; sans elle, ils sont ignorés.
func testStore(t *testing.T) *Store {
	t.Helper()
	url := os.Getenv("ZELO_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("ZELO_TEST_DATABASE_URL absent : test d'intégration ignoré")
	}
	s, err := Open(context.Background(), url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.Close)
	return s
}

// Plusieurs répliques qui démarrent en même temps appliquent le schéma sans se bloquer.
func TestConcurrentStartup(t *testing.T) {
	url := os.Getenv("ZELO_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("ZELO_TEST_DATABASE_URL absent : test d'intégration ignoré")
	}
	errs := make(chan error, 4)
	for range 4 {
		go func() {
			s, err := Open(context.Background(), url)
			if err == nil {
				s.Close()
			}
			errs <- err
		}()
	}
	for range 4 {
		if err := <-errs; err != nil {
			t.Fatal(err)
		}
	}
}

// Schéma inchangé : le démarrage ne prend aucun verrou sur les tables, même pendant une lecture
// (avant, l'ALTER rejoué attendait la fin de la collecte et le démarrage échouait en 5 s).
// Schéma modifié : il est rejoué et sa nouvelle empreinte enregistrée.
func TestMigrateOnlyWhenSchemaChanges(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	reader, err := s.db.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Rollback(ctx)
	if _, err := reader.Exec(ctx, `SELECT count(*) FROM charge_point`); err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	again, err := Open(ctx, os.Getenv("ZELO_TEST_DATABASE_URL"))
	if err != nil {
		t.Fatalf("démarrage pendant une lecture : %v", err)
	}
	again.Close()
	if d := time.Since(start); d > 2*time.Second {
		t.Fatalf("démarrage en %v : il a attendu un verrou", d)
	}
	if err := reader.Rollback(ctx); err != nil {
		t.Fatal(err)
	}

	if _, err := s.db.Exec(ctx, `UPDATE schema_version SET hash = 'ancien'`); err != nil {
		t.Fatal(err)
	}
	if err := migrate(ctx, s.db); err != nil {
		t.Fatal(err)
	}
	var hash string
	if err := s.db.QueryRow(ctx, `SELECT hash FROM schema_version`).Scan(&hash); err != nil {
		t.Fatal(err)
	}
	if hash != schemaHash {
		t.Fatalf("empreinte %q, attendu %q", hash, schemaHash)
	}
}

var quiet = slog.New(slog.NewTextHandler(io.Discard, nil))

// Un signalement enregistré par une instance atteint les auditeurs de toutes les instances.
func TestReportReachesEveryInstance(t *testing.T) {
	a, b := testStore(t), testStore(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	got := make(chan []byte, 4)
	go a.Listen(ctx, quiet, func(m []byte) { got <- m })
	go b.Listen(ctx, quiet, func(m []byte) { got <- m })
	time.Sleep(500 * time.Millisecond) // le temps que les deux LISTEN soient actifs

	// Position propre à chaque exécution : sinon le signalement d'un essai précédent (base réutilisée
	// en local) serait confirmé au lieu d'être créé.
	lat := 49.2 + float64(time.Now().UnixNano()%1000)/10_000
	r, _, err := a.AddReport(ctx, NewReport{Kind: "bouchon", Lat: lat, Lon: 4.03, TTL: time.Minute}, Voter{Device: "test-a", Net: "net-a"})
	if err != nil {
		t.Fatal(err)
	}
	for i := range 2 {
		select {
		case m := <-got:
			var ev LiveEvent
			if err := json.Unmarshal(m, &ev); err != nil || ev.Type != "report" || ev.Report.ID != r.ID {
				t.Fatalf("événement %d = %s (%v)", i, m, err)
			}
		case <-time.After(3 * time.Second):
			t.Fatalf("seulement %d instance(s) sur 2 ont reçu le signalement", i)
		}
	}
}

// Une seule instance collecte ; si elle s'arrête, une autre prend le relais.
func TestSingleCollectorWithFailover(t *testing.T) {
	leaderRetry, leaderCheck = 200*time.Millisecond, 100*time.Millisecond
	s := testStore(t)
	key := time.Now().UnixNano() // verrou propre au test

	var active atomic.Int32
	var maxActive atomic.Int32
	run := func(ctx context.Context) {
		n := active.Add(1)
		for {
			m := maxActive.Load()
			if n <= m || maxActive.CompareAndSwap(m, n) {
				break
			}
		}
		<-ctx.Done()
		active.Add(-1)
	}
	leaders := make(chan int, 8)
	start := func(id int) context.CancelFunc {
		ctx, cancel := context.WithCancel(context.Background())
		go s.RunAsLeader(ctx, key, run, func(l bool) {
			if l {
				leaders <- id
			}
		})
		return cancel
	}

	stop1, stop2 := start(1), start(2)
	defer stop2()
	first := <-leaders
	time.Sleep(time.Second) // le suiveur retente plusieurs fois sans succès
	if maxActive.Load() != 1 {
		t.Fatalf("%d instances collectaient en même temps", maxActive.Load())
	}

	if first == 1 {
		stop1()
	} else {
		stop2()
		defer stop1()
	}
	select {
	case next := <-leaders:
		if next == first {
			t.Fatalf("l'instance arrêtée (%d) a repris la main", first)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("aucune instance n'a repris les collectes")
	}
	if maxActive.Load() != 1 {
		t.Fatalf("chevauchement : %d instances actives", maxActive.Load())
	}
}

func TestReportReliability(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	ttl := func(string) time.Duration { return time.Hour }
	lat, lon := 49.20, 4.10
	// Types propres à cette exécution : les signalements des exécutions précédentes ne comptent pas.
	run := fmt.Sprint(time.Now().UnixNano())
	accident, travaux := "accident-"+run, "travaux-"+run
	v := func(name string) Voter { return Voter{Device: name, Net: "net-" + name} } // chacun chez soi

	r, created, err := s.AddReport(ctx, NewReport{Kind: accident, Lat: lat, Lon: lon, TTL: time.Hour}, v("alice"))
	if err != nil || !created {
		t.Fatalf("création : %v (created=%v)", err, created)
	}

	// Doublon à ~50 m : c'est une confirmation, pas un nouveau signalement.
	dup, created, err := s.AddReport(ctx, NewReport{Kind: accident, Lat: lat + 0.0004, Lon: lon, TTL: time.Hour}, v("bob"))
	if err != nil || created || dup.ID != r.ID || dup.Confirmations != 1 {
		t.Fatalf("doublon : %+v created=%v err=%v", dup, created, err)
	}
	// Autre type au même endroit : signalement distinct.
	if other, created, err := s.AddReport(ctx, NewReport{Kind: travaux, Lat: lat, Lon: lon, TTL: time.Hour}, v("bob")); err != nil || !created || other.ID == r.ID {
		t.Fatalf("autre type : %+v created=%v err=%v", other, created, err)
	}

	if _, _, err := s.Vote(ctx, r.ID, v("alice"), false, ttl); !errors.Is(err, ErrOwnReport) {
		t.Fatalf("vote sur son signalement : %v", err)
	}

	// Une confirmation prolonge : il reste au moins ttl/2.
	conf, _, err := s.Vote(ctx, r.ID, v("carol"), true, ttl)
	if err != nil || conf.Confirmations != 2 || time.Until(conf.ExpiresAt) < 29*time.Minute {
		t.Fatalf("confirmation : %+v err=%v", conf, err)
	}

	// Bob change d'avis : son vote est remplacé, pas ajouté.
	if v, _, err := s.Vote(ctx, r.ID, v("bob"), false, ttl); err != nil || v.Confirmations != 1 || v.Denials != 1 {
		t.Fatalf("changement d'avis : %+v err=%v", v, err)
	}
	// 2 « plus là » contre 1 confirmation : retiré.
	if v, removed, err := s.Vote(ctx, r.ID, v("dave"), false, ttl); err != nil || !removed {
		t.Fatalf("aurait dû être retiré : %+v err=%v", v, err)
	}
	if _, _, err := s.Vote(ctx, r.ID, v("frank"), true, ttl); !errors.Is(err, ErrReportNotFound) {
		t.Fatalf("vote sur un signalement retiré : %v", err)
	}

	// Un seul réseau, plusieurs identifiants inventés : une seule voix, le signalement reste.
	r2, _, err := s.AddReport(ctx, NewReport{Kind: accident, Lat: lat + 0.01, Lon: lon, TTL: time.Hour}, v("alice"))
	if err != nil {
		t.Fatal(err)
	}
	for _, device := range []string{"fake-1", "fake-2", "fake-3"} {
		got, removed, err := s.Vote(ctx, r2.ID, Voter{Device: device, Net: "net-mallory"}, false, ttl)
		if err != nil || removed || got.Denials != 1 {
			t.Fatalf("%s : %+v removed=%v err=%v", device, got, removed, err)
		}
	}
	// Le réseau de l'auteur (un autre téléphone chez lui) ne confirme pas.
	if got, _, err := s.Vote(ctx, r2.ID, Voter{Device: "alice-tablette", Net: "net-alice"}, true, ttl); err != nil || got.Confirmations != 0 {
		t.Fatalf("confirmation depuis le réseau de l'auteur : %+v err=%v", got, err)
	}
}

// Un accident tout neuf ne disparaît pas sur 2 « plus là » venus de 2 réseaux (un téléphone en 4G
// puis en Wi-Fi, #296) : il en faut 3. Un bouchon reste retiré à 2.
func TestSafetyReportNeedsThreeNetworks(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	ttl := func(string) time.Duration { return time.Hour }
	// Position propre à cette exécution : aucun signalement d'une exécution précédente à fusionner.
	lat := 48.0 + float64(time.Now().UnixNano()%100000)/1e6
	acc, _, err := s.AddReport(ctx, NewReport{Kind: "accident", Lat: lat, Lon: 3.0, TTL: time.Hour}, Voter{Device: "alice", Net: "net-alice"})
	if err != nil {
		t.Fatal(err)
	}
	for i, net := range []string{"net-4g", "net-wifi"} {
		got, removed, err := s.Vote(ctx, acc.ID, Voter{Device: fmt.Sprint("mallory-", i), Net: net}, false, ttl)
		if err != nil || removed {
			t.Fatalf("accident retiré par %d réseaux : %+v err=%v", i+1, got, err)
		}
	}
	if _, removed, err := s.Vote(ctx, acc.ID, Voter{Device: "carol", Net: "net-carol"}, false, ttl); err != nil || !removed {
		t.Fatalf("3 réseaux : aurait dû être retiré (err=%v)", err)
	}

	jam, _, err := s.AddReport(ctx, NewReport{Kind: "bouchon", Lat: lat, Lon: 3.0, TTL: time.Hour}, Voter{Device: "alice", Net: "net-alice"})
	if err != nil {
		t.Fatal(err)
	}
	s.Vote(ctx, jam.ID, Voter{Device: "bob", Net: "net-bob"}, false, ttl)
	if _, removed, err := s.Vote(ctx, jam.ID, Voter{Device: "dave", Net: "net-dave"}, false, ttl); err != nil || !removed {
		t.Fatalf("bouchon : 2 réseaux auraient dû suffire (err=%v)", err)
	}
}

// Prix d'une station : le moins cher de ses points, « dès » s'ils diffèrent ; gratuite si tous le sont.
func TestChargeStationPrice(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	price := func(v float64) *float64 { return &v }
	pt := func(id, station string, p *float64, free bool) irve.ChargePoint {
		return irve.ChargePoint{ID: id, StationID: station, StationName: station, Lat: 49.2501, Lon: 4.0301, PowerKW: 22, PriceKWh: p, Free: free}
	}
	if err := s.SaveChargePoints(ctx, []irve.ChargePoint{
		pt("T-PRIX-1", "T-PRIX-A", price(0.59), false),
		pt("T-PRIX-2", "T-PRIX-A", price(0.36), false),
		pt("T-PRIX-3", "T-PRIX-B", nil, false),
		pt("T-PRIX-4", "T-PRIX-C", nil, true),
	}); err != nil {
		t.Fatal(err)
	}
	stations, err := s.ChargeStations(ctx, BBox{4.03, 49.25, 4.0302, 49.2502}, 50)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]*ChargePrice{}
	for _, c := range stations {
		got[c.ID] = c.Price
	}
	if p := got["T-PRIX-A"]; p == nil || p.KWh < 0.3599 || p.KWh > 0.3601 || !p.From || p.Free {
		t.Errorf("A : %+v", p)
	}
	if p := got["T-PRIX-B"]; p != nil {
		t.Errorf("B sans prix publié : %+v", p)
	}
	if p := got["T-PRIX-C"]; p == nil || !p.Free {
		t.Errorf("C gratuite : %+v", p)
	}
}

// Une station en panne ne doit pas se lire comme une station pleine : les points hors service
// sont comptés à part.
func TestChargeStationOutOfOrder(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	pt := func(id, station string) irve.ChargePoint {
		return irve.ChargePoint{ID: id, StationID: station, StationName: station, Lat: 49.2701, Lon: 4.0501, PowerKW: 22}
	}
	if err := s.SaveChargePoints(ctx, []irve.ChargePoint{
		pt("T-HS-1", "T-HS-PANNE"), pt("T-HS-2", "T-HS-PANNE"),
		pt("T-HS-3", "T-HS-PLEINE"), pt("T-HS-4", "T-HS-PLEINE"),
		pt("T-HS-5", "T-HS-SANS"),
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(ctx, `DELETE FROM charge_status WHERE id LIKE 'T-HS-%'`); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	if _, err := s.SaveChargeStatus(ctx, []irve.Status{
		{ID: "T-HS-1", State: "hors_service", Occupancy: "inconnu", ObservedAt: now},
		{ID: "T-HS-2", State: "hors_service", Occupancy: "inconnu", ObservedAt: now},
		{ID: "T-HS-3", State: "en_service", Occupancy: "occupe", ObservedAt: now},
		{ID: "T-HS-4", State: "en_service", Occupancy: "occupe", ObservedAt: now},
	}); err != nil {
		t.Fatal(err)
	}
	stations, err := s.ChargeStations(ctx, BBox{4.05, 49.27, 4.0502, 49.2702}, 50)
	if err != nil {
		t.Fatal(err)
	}
	by := map[string]ChargeStation{}
	for _, c := range stations {
		by[c.ID] = c
	}
	if c := by["T-HS-PANNE"]; c.Available == nil || *c.Available != 0 || c.OutOfOrder == nil || *c.OutOfOrder != 2 {
		t.Errorf("station en panne : libres %v, hors service %v", c.Available, c.OutOfOrder)
	}
	if c := by["T-HS-PLEINE"]; c.Available == nil || *c.Available != 0 || c.OutOfOrder == nil || *c.OutOfOrder != 0 {
		t.Errorf("station pleine : libres %v, hors service %v", c.Available, c.OutOfOrder)
	}
	if c := by["T-HS-SANS"]; c.Available != nil || c.OutOfOrder != nil {
		t.Errorf("station sans état : libres %v, hors service %v", c.Available, c.OutOfOrder)
	}
}

// Le moteur de confiance lit le statut officiel et les preuves terrain : une preuve compte une
// fois par appareil et par réseau, et chaque preuve recopie le statut du moment, ce qui mesure la
// fiabilité de l'opérateur.
func TestChargeTrust(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if _, err := s.db.Exec(ctx, `DELETE FROM charge_check WHERE point_id LIKE 'T-TR-%'`); err != nil {
		t.Fatal(err)
	}
	pt := func(id, station, operator string) irve.ChargePoint {
		return irve.ChargePoint{ID: id, StationID: station, StationName: station, Operator: operator, Lat: 49.2801, Lon: 4.0601, PowerKW: 50}
	}
	if err := s.SaveChargePoints(ctx, []irve.ChargePoint{
		pt("T-TR-1", "T-TR-A", "T-TR-OP"), pt("T-TR-2", "T-TR-A", "T-TR-OP"), pt("T-TR-3", "T-TR-B", "T-TR-OP"),
	}); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	if _, err := s.SaveChargeStatus(ctx, []irve.Status{
		{ID: "T-TR-1", State: "en_service", Occupancy: "libre", ObservedAt: now},
		{ID: "T-TR-2", State: "en_service", Occupancy: "occupe", ObservedAt: now},
		{ID: "T-TR-3", State: "en_service", Occupancy: "libre", ObservedAt: now},
	}); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.AddCheck(ctx, "T-TR-INCONNU", trust.Broken, Voter{Device: "a", Net: "n1"}); !errors.Is(err, ErrUnknownPoint) {
		t.Fatalf("point inconnu : %v", err)
	}
	// Le même appareil renvoie trois fois (file hors ligne) : une seule ligne. Un autre appareil du
	// même réseau en ajoute une, mais le réseau ne compte qu'une fois : une preuve.
	for i, v := range []Voter{{Device: "a", Net: "n1"}, {Device: "a", Net: "n1"}, {Device: "a", Net: "n1"}, {Device: "b", Net: "n1"}} {
		station, created, err := s.AddCheck(ctx, "T-TR-1", trust.Broken, v)
		if err != nil || station != "T-TR-A" || created != (i == 0 || i == 3) {
			t.Fatalf("réponse %d : station %q, créée %v, %v", i, station, created, err)
		}
	}
	var rows int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM charge_check WHERE point_id = 'T-TR-1'`).Scan(&rows); err != nil || rows != 2 {
		t.Fatalf("%d lignes, %v", rows, err)
	}
	points, err := s.ChargePoints(ctx, "T-TR-A")
	if err != nil || len(points) != 2 {
		t.Fatalf("%d points, %v", len(points), err)
	}
	by := map[string]ChargePoint{}
	for _, p := range points {
		by[p.ID] = p
	}
	if p := by["T-TR-1"]; p.Trust.Evidence != 2 || p.Trust.State != trust.Incertain {
		t.Errorf("une panne signalée : %+v", p.Trust)
	}
	if p := by["T-TR-2"]; p.Trust.State != trust.Occupee || p.Trust.Evidence != 1 {
		t.Errorf("occupée selon l'opérateur : %+v", p.Trust)
	}
	// Un second réseau confirme la panne : deux preuves contre l'opérateur.
	if _, _, err := s.AddCheck(ctx, "T-TR-1", trust.Broken, Voter{Device: "c", Net: "n2"}); err != nil {
		t.Fatal(err)
	}
	stations, err := s.ChargeStations(ctx, BBox{4.06, 49.28, 4.0602, 49.2802}, 50)
	if err != nil {
		t.Fatal(err)
	}
	st := map[string]ChargeStation{}
	for _, c := range stations {
		st[c.ID] = c
	}
	if a := st["T-TR-A"].Trust; a.State != trust.Occupee || a.Evidence != 4 || a.LastSeenAt == nil {
		t.Errorf("station A (une en panne, une occupée) : %+v", a)
	}
	// L'opérateur a eu tort 2 fois sur 2 : sa fiabilité baisse, partout, au prochain recalcul.
	if err := s.RefreshReliability(ctx); err != nil {
		t.Fatal(err)
	}
	points, err = s.ChargePoints(ctx, "T-TR-B")
	if err != nil || len(points) != 1 {
		t.Fatalf("%d points, %v", len(points), err)
	}
	if want := trust.Reliability(0, 2); points[0].OperatorReliability != math.Round(want*100)/100 || points[0].OperatorReliability >= trust.DefaultReliability {
		t.Errorf("fiabilité de l'opérateur : %.2f, attendu %.2f", points[0].OperatorReliability, want)
	}
	if st := st["T-TR-B"].Trust; st.State != trust.Libre {
		t.Errorf("station B : %+v", st)
	}
	// Un paiement refusé est accepté par la base (contrainte posée par ALTER TABLE).
	if _, created, err := s.AddCheck(ctx, "T-TR-3", trust.Refused, Voter{Device: "d", Net: "n3"}); err != nil || !created {
		t.Fatalf("paiement refusé : %v", err)
	}
	if _, err := s.db.Exec(ctx, `INSERT INTO charge_check (point_id, kind, device, net) VALUES ('T-TR-3', 'peut-etre', 'x', 'y')`); err == nil {
		t.Fatal("type de preuve inconnu accepté par la base")
	}
	// Le réseau n2 répond ensuite « paiement refusé » sur T-TR-1 : sa panne compte toujours contre
	// l'opérateur, le refus n'entre pas dans la fiabilité.
	if _, _, err := s.AddCheck(ctx, "T-TR-1", trust.Refused, Voter{Device: "c", Net: "n2"}); err != nil {
		t.Fatal(err)
	}
	if err := s.RefreshReliability(ctx); err != nil {
		t.Fatal(err)
	}
	points, err = s.ChargePoints(ctx, "T-TR-B")
	if want := math.Round(trust.Reliability(0, 2)*100) / 100; err != nil || len(points) != 1 || points[0].OperatorReliability != want {
		t.Errorf("fiabilité après un paiement refusé : %+v, attendu %.2f, %v", points, want, err)
	}
}

// Durées des états : un point libre 1 h puis occupé 30 min puis libre (en cours, non compté) ;
// un autre hors service 6 h puis libre.
func TestChargeStateDurations(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if _, err := s.db.Exec(ctx, `DELETE FROM charge_status_history`); err != nil {
		t.Fatal(err)
	}
	t0 := time.Now().Add(-48 * time.Hour).Truncate(time.Minute)
	for _, r := range []struct {
		id, state, occ string
		at             time.Duration
	}{
		{"T-D-1", "en_service", "libre", 0},
		{"T-D-1", "en_service", "occupe", time.Hour},
		{"T-D-1", "en_service", "libre", 90 * time.Minute},
		{"T-D-2", "hors_service", "inconnu", 0},
		{"T-D-2", "en_service", "libre", 6 * time.Hour},
		{"T-D-3", "en_service", "libre", -40 * 24 * time.Hour}, // hors de la fenêtre
		{"T-D-3", "en_service", "occupe", -40*24*time.Hour + time.Minute},
	} {
		if _, err := s.db.Exec(ctx, `INSERT INTO charge_status_history (id, state, occupancy, observed_at) VALUES ($1, $2, $3, $4)`,
			r.id, r.state, r.occ, t0.Add(r.at)); err != nil {
			t.Fatal(err)
		}
	}
	got, err := s.ChargeStateDurations(ctx, 30*24*time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	want := []StateDuration{
		{"hors_service", 6 * time.Hour, 6 * time.Hour, 1},
		{"libre", time.Hour, time.Hour, 1},
		{"occupe", 30 * time.Minute, 30 * time.Minute, 1},
	}
	if len(got) != len(want) {
		t.Fatalf("%+v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("%+v, attendu %+v", got[i], want[i])
		}
	}
}

// Le flux dynamique est national : seuls les points connus gardent un état, le plus récent.
func TestChargeStatusKeepsKnownPoints(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if err := s.SaveChargePoints(ctx, []irve.ChargePoint{{ID: "T-ST-1", StationID: "T-ST", Lat: 49.26, Lon: 4.04}}); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	if _, err := s.SaveChargeStatus(ctx, []irve.Status{
		{ID: "T-ST-1", State: "en_service", Occupancy: "occupe", ObservedAt: now.Add(-time.Minute)},
		{ID: "T-ST-1", State: "en_service", Occupancy: "libre", ObservedAt: now}, // doublon du flux : le plus récent gagne
		{ID: "T-ST-INCONNU", State: "en_service", Occupancy: "libre", ObservedAt: now},
	}); err != nil {
		t.Fatal(err)
	}
	var occupancy string
	if err := s.db.QueryRow(ctx, `SELECT occupancy FROM charge_status WHERE id = 'T-ST-1'`).Scan(&occupancy); err != nil || occupancy != "libre" {
		t.Fatalf("T-ST-1 : %q (%v), attendu libre", occupancy, err)
	}
	var unknown int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM charge_status WHERE id = 'T-ST-INCONNU'`).Scan(&unknown); err != nil || unknown != 0 {
		t.Fatalf("point inconnu enregistré (%d, %v)", unknown, err)
	}
}

// L'historique ne garde que les changements : une collecte identique n'écrit rien, un état revenu
// à l'identique après un changement est bien une nouvelle ligne.
func TestChargeHistoryKeepsChangesOnly(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if err := s.SaveChargePoints(ctx, []irve.ChargePoint{{ID: "T-HI-1", StationID: "T-HI", Lat: 49.26, Lon: 4.04}}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(ctx, `DELETE FROM charge_status_history WHERE id = 'T-HI-1'; DELETE FROM charge_status WHERE id = 'T-HI-1'`); err != nil {
		t.Fatal(err)
	}
	t0 := time.Now().UTC().Truncate(time.Second).Add(-time.Hour)
	collecte := func(minutes int, occupancy string, observed int) int64 {
		t.Helper()
		n, err := s.SaveChargeStatus(ctx, []irve.Status{
			{ID: "T-HI-1", State: "en_service", Occupancy: occupancy, ObservedAt: t0.Add(time.Duration(observed) * time.Minute)},
			{ID: "T-HI-INCONNU", State: "en_service", Occupancy: occupancy, ObservedAt: t0},
		})
		if err != nil {
			t.Fatalf("collecte à %d min : %v", minutes, err)
		}
		return n
	}
	steps := []struct {
		occupancy string
		observed  int
		want      int64
	}{
		{"libre", 0, 1},   // premier état connu
		{"libre", 0, 0},   // même collecte rejouée
		{"libre", 5, 0},   // même état, nouvel horodatage : rien
		{"occupe", 10, 1}, // changement
		{"libre", 3, 0},   // plus ancien que l'état courant : ignoré
		{"libre", 20, 1},  // retour à libre : nouvelle ligne
	}
	for i, st := range steps {
		if n := collecte(i*5, st.occupancy, st.observed); n != st.want {
			t.Errorf("étape %d (%s à %d min) : %d ligne(s), attendu %d", i, st.occupancy, st.observed, n, st.want)
		}
	}
	h, err := s.ChargeHistory(ctx, "T-HI-1", t0.Add(15*time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	// L'état en vigueur au début de la fenêtre (occupé depuis 10 min), puis le retour à libre
	if len(h) != 2 || h[0].Occupancy != "occupe" || h[1].Occupancy != "libre" {
		t.Fatalf("historique : %+v", h)
	}
	var unknown int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM charge_status_history WHERE id = 'T-HI-INCONNU'`).Scan(&unknown); err != nil || unknown != 0 {
		t.Fatalf("point hors zone historisé (%d, %v)", unknown, err)
	}
}

// Une station inchangée n'est pas réécrite à chaque collecte ; une adresse corrigée l'est.
func TestFuelUpsertSkipsUnchanged(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	st := fuel.Station{ID: "T-FUEL-1", Lat: 49.27, Lon: 4.05, Address: "1 rue A", City: "Reims", Postcode: "51100"}
	version := func() (x string) {
		t.Helper()
		if err := s.db.QueryRow(ctx, `SELECT xmin::text FROM fuel_station WHERE id = $1`, st.ID).Scan(&x); err != nil {
			t.Fatal(err)
		}
		return x
	}
	if err := s.SaveFuel(ctx, []fuel.Station{st}); err != nil {
		t.Fatal(err)
	}
	v1 := version()
	if err := s.SaveFuel(ctx, []fuel.Station{st}); err != nil {
		t.Fatal(err)
	}
	if v2 := version(); v2 != v1 {
		t.Fatalf("station inchangée réécrite (xmin %s → %s)", v1, v2)
	}
	st.Address = "2 rue A"
	if err := s.SaveFuel(ctx, []fuel.Station{st}); err != nil {
		t.Fatal(err)
	}
	if v3 := version(); v3 == v1 {
		t.Fatal("adresse corrigée non enregistrée")
	}
}

// Liste coupée par la limite : on garde les stations les plus proches du centre de la zone.
func TestFuelStationsNearestFirst(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	at := func(id string, lon float64) fuel.Station { return fuel.Station{ID: id, Lat: 49.30, Lon: lon} }
	if err := s.SaveFuel(ctx, []fuel.Station{at("T-KNN-BORD", 4.100), at("T-KNN-CENTRE", 4.1101), at("T-KNN-AUTRE-BORD", 4.119)}); err != nil {
		t.Fatal(err)
	}
	got, err := s.FuelStations(ctx, BBox{4.10, 49.29, 4.12, 49.31}, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].ID != "T-KNN-CENTRE" {
		t.Fatalf("limite 1 : %+v, attendu T-KNN-CENTRE", got)
	}
}

// Feux et stops : remplacés à chaque import, cherchés le long du tracé.
func TestControlsAlong(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if err := s.SaveControls(ctx, []junction.Control{
		{ID: "node/T1", Kind: "feu", Lat: 49.2800, Lon: 4.0500},
		{ID: "node/T2", Kind: "stop", Lat: 49.2810, Lon: 4.0500}, // ~110 m plus au nord
	}); err != nil {
		t.Fatal(err)
	}
	got, err := s.ControlsAlong(ctx, [][2]float64{{4.0490, 49.2800}, {4.0510, 49.2800}}, 10)
	if err != nil || len(got) != 1 || got[0].ID != "node/T1" || got[0].Kind != "feu" {
		t.Fatalf("%+v %v", got, err)
	}
	// Nouvel import sans T1 : il disparaît.
	if err := s.SaveControls(ctx, []junction.Control{{ID: "node/T2", Kind: "stop", Lat: 49.2810, Lon: 4.0500}}); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.ControlsAlong(ctx, [][2]float64{{4.0490, 49.2800}, {4.0510, 49.2800}}, 10); len(got) != 0 {
		t.Fatalf("feu supprimé d'OSM encore là : %+v", got)
	}
}

// Panneaux de vitesse : remplacés en entier, retrouvés le long d'un tracé, import tronqué refusé.
func TestSpeedSigns(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if _, err := s.db.Exec(ctx, `DELETE FROM speed_sign`); err != nil { // la garde dépend de ce qui est déjà là
		t.Fatal(err)
	}
	near := vma.Sign{Lat: 49.2800, Lon: 4.0500, Kind: vma.Limit, Speed: 70, Reminder: true, Vehicles: []string{"m4f"}}
	far := vma.Sign{Lat: 49.2810, Lon: 4.0500, Kind: vma.TownIn}
	if err := s.SaveSpeedSigns(ctx, []vma.Sign{near, far}); err != nil {
		t.Fatal(err)
	}
	line := [][2]float64{{4.0490, 49.2800}, {4.0510, 49.2800}}
	got, err := s.SpeedSignsAlong(ctx, line, 20)
	if err != nil || len(got) != 1 || got[0].Speed != 70 || !got[0].Reminder || len(got[0].Vehicles) != 1 || got[0].Kind != vma.Limit {
		t.Fatalf("%+v %v", got, err)
	}
	// Nouvel import : l'ancien panneau disparaît (pas d'identifiant stable, la table est remplacée).
	if err := s.SaveSpeedSigns(ctx, []vma.Sign{far, {Lat: 49.2800, Lon: 4.0501, Kind: vma.TownOut}}); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.SpeedSignsAlong(ctx, line, 20); len(got) != 1 || got[0].Kind != vma.TownOut || got[0].Vehicles != nil {
		t.Fatalf("après remplacement : %+v", got)
	}
	// Un fichier tronqué (moins de la moitié des panneaux connus) ne vide pas la table.
	if err := s.SaveSpeedSigns(ctx, make([]vma.Sign, 0)); err == nil {
		t.Error("import vide accepté")
	}
	many := make([]vma.Sign, 10)
	for i := range many {
		many[i] = vma.Sign{Lat: 48 + float64(i)/100, Lon: 4, Kind: vma.TownIn}
	}
	if err := s.SaveSpeedSigns(ctx, many); err != nil {
		t.Fatal(err)
	}
	if err := s.SaveSpeedSigns(ctx, many[:4]); err == nil {
		t.Error("import tronqué accepté")
	}
}

// Aires : enregistrées depuis OSM, retrouvées le long d'un tracé avec le carburant de leur station.
func TestAreasAlong(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	ring := [][2]float64{{4.30, 49.30}, {4.31, 49.30}, {4.31, 49.31}, {4.30, 49.31}, {4.30, 49.30}}
	if err := s.SaveAreas(ctx, []servicearea.Area{
		{ID: "way/T1", Kind: "services", Name: "Aire test", Ring: ring, Lat: 49.305, Lon: 4.305, Services: []string{"restauration", "douches"}},
	}); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	if err := s.SaveFuel(ctx, []fuel.Station{
		{ID: "T-AIRE-1", Lat: 49.305, Lon: 4.305, Prices: []fuel.Price{{Fuel: "Gazole", Value: 1.789, UpdatedAt: now}, {Fuel: "SP98", Value: 1.999, UpdatedAt: now}}},
		{ID: "T-AIRE-2", Lat: 49.306, Lon: 4.306, Prices: []fuel.Price{{Fuel: "Gazole", Value: 1.759, UpdatedAt: now}}},
	}); err != nil {
		t.Fatal(err)
	}
	line := [][2]float64{{4.3115, 49.29}, {4.3115, 49.32}} // longe l'aire à l'est, à ~40 m
	got, err := s.AreasAlong(ctx, line, 400)
	if err != nil || len(got) != 1 {
		t.Fatalf("%+v %v", got, err)
	}
	a := got[0]
	if a.Name != "Aire test" || a.Fuel["Gazole"] != 1.759 || a.Fuel["SP98"] != 1.999 || a.ChargeTotal != 0 || len(a.Services) != 2 {
		t.Fatalf("%+v", a)
	}
	if far, _ := s.AreasAlong(ctx, [][2]float64{{4.40, 49.29}, {4.40, 49.32}}, 400); len(far) != 0 {
		t.Fatalf("aire à 6 km retenue : %+v", far)
	}
	if cut, err := s.AreasAlong(ctx, zigzag(4.3110, 4.3120, 49.29, 49.32), 400); err != nil || len(cut) != 1 {
		t.Fatalf("aire répétée ou perdue sur un tracé coupé : %+v %v", cut, err)
	}
	// La station la moins chère tombe en rupture de gazole : l'aire affiche le prix de l'autre.
	if err := s.SaveFuel(ctx, []fuel.Station{
		{ID: "T-AIRE-1", Lat: 49.305, Lon: 4.305, Prices: []fuel.Price{{Fuel: "Gazole", Value: 1.789, UpdatedAt: now}, {Fuel: "SP98", Value: 1.999, UpdatedAt: now}}},
		{ID: "T-AIRE-2", Lat: 49.306, Lon: 4.306, Prices: []fuel.Price{{Fuel: "Gazole", Value: 1.759, UpdatedAt: now}},
			Outages: []fuel.Outage{{Fuel: "Gazole", Since: now.Add(-time.Hour)}}},
	}); err != nil {
		t.Fatal(err)
	}
	if got, err = s.AreasAlong(ctx, line, 400); err != nil || len(got) != 1 || got[0].Fuel["Gazole"] != 1.789 {
		t.Fatalf("gazole en rupture compté : %+v %v", got, err)
	}
}

// zigzag : un tracé de 400 points entre deux longitudes, que les recherches le long du trajet coupent en morceaux.
func zigzag(lon1, lon2, lat1, lat2 float64) [][2]float64 {
	line := make([][2]float64, 400)
	for i := range line {
		line[i] = [2]float64{lon1, lat1 + (lat2-lat1)*float64(i)/399}
		if i%2 == 1 {
			line[i][0] = lon2
		}
	}
	return line
}

// Ruptures : le carburant en rupture sort des prix et passe dans outOfStock, même sans prix
// publié ; une rupture terminée n'est pas gardée ; l'import suivant sans rupture les efface.
func TestFuelOutages(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	now := time.Now()
	since := now.Add(-2 * time.Hour).Truncate(time.Second)
	st := fuel.Station{ID: "T-RUPT", Lat: 49.50, Lon: 4.50,
		Prices: []fuel.Price{{Fuel: "Gazole", Value: 1.789, UpdatedAt: now}, {Fuel: "E10", Value: 1.849, UpdatedAt: now}},
		Outages: []fuel.Outage{
			{Fuel: "Gazole", Since: since},
			{Fuel: "E85", Since: since},
			{Fuel: "SP95", Since: now.Add(-48 * time.Hour), Until: now.Add(-24 * time.Hour)},
		}}
	if err := s.SaveFuel(ctx, []fuel.Station{st}); err != nil {
		t.Fatal(err)
	}
	box := BBox{4.49, 49.49, 4.51, 49.51}
	got, err := s.FuelStations(ctx, box, 10)
	if err != nil || len(got) != 1 {
		t.Fatalf("%+v %v", got, err)
	}
	f := got[0]
	if len(f.Prices) != 1 || f.Prices["E10"] != 1.849 {
		t.Errorf("prix : %v, attendu E10 seul", f.Prices)
	}
	// La date suit le prix : rien pour un carburant en rupture.
	if len(f.PricedAt) != 1 || !f.PricedAt["E10"].Equal(now.Truncate(time.Microsecond)) {
		t.Errorf("dates des prix : %v, attendu E10 à %v", f.PricedAt, now)
	}
	if len(f.OutOfStock) != 2 || !f.OutOfStock["Gazole"].Equal(since) || f.OutOfStock["E85"].IsZero() {
		t.Errorf("ruptures : %v", f.OutOfStock)
	}
	st.Outages = nil
	if err := s.SaveFuel(ctx, []fuel.Station{st}); err != nil {
		t.Fatal(err)
	}
	if got, _ = s.FuelStations(ctx, box, 10); len(got) != 1 || len(got[0].OutOfStock) != 0 || len(got[0].Prices) != 2 {
		t.Errorf("après la fin des ruptures : %+v", got)
	}
}

// Horaires : enregistrés, relus, et l'état du moment calculé à la lecture (#367).
func TestFuelHours(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	var closed fuel.Hours
	for i := range closed.Days {
		closed.Days[i].Closed = true
	}
	at := func(id string, lon float64, h *fuel.Hours) fuel.Station {
		return fuel.Station{ID: id, Lat: 49.60, Lon: lon, Hours: h}
	}
	save := func(st ...fuel.Station) {
		t.Helper()
		if err := s.SaveFuel(ctx, st); err != nil {
			t.Fatal(err)
		}
	}
	save(at("T-H-AUTO", 4.601, &fuel.Hours{Automate: true, Days: closed.Days}), at("T-H-FERMEE", 4.602, &closed), at("T-H-INCONNUE", 4.603, nil))
	read := func() map[string]FuelStation {
		t.Helper()
		got, err := s.FuelStations(ctx, BBox{4.60, 49.59, 4.61, 49.61}, 10)
		if err != nil {
			t.Fatal(err)
		}
		by := map[string]FuelStation{}
		for _, f := range got {
			by[f.ID] = f
		}
		return by
	}
	by := read()
	if f := by["T-H-AUTO"]; f.Open == nil || !*f.Open || !f.Automate {
		t.Errorf("automate 24/24 : %+v", f)
	}
	if f := by["T-H-FERMEE"]; f.Open == nil || *f.Open || f.Automate || f.OpensAt != nil {
		t.Errorf("toujours fermée : %+v", f)
	}
	if f := by["T-H-INCONNUE"]; f.Open != nil || f.OpensAt != nil {
		t.Errorf("sans horaires : %+v", f)
	}
	// Un changement d'horaires seul est bien réécrit.
	save(at("T-H-AUTO", 4.601, &fuel.Hours{Automate: true}), at("T-H-FERMEE", 4.602, &fuel.Hours{Automate: true}), at("T-H-INCONNUE", 4.603, nil))
	if f := read()["T-H-FERMEE"]; f.Open == nil || !*f.Open {
		t.Errorf("après passage à l'automate : %+v", f)
	}
}

// Les contours réels de la Marne s'enregistrent tous (aucun perdu à la validation).
func TestSaveAreasMarne(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	f, err := os.Open("../servicearea/testdata/marne.json")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	els, err := overpass.Parse(f)
	if err != nil {
		t.Fatal(err)
	}
	areas := servicearea.FromElements(els)
	if err := s.SaveAreas(ctx, areas); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM service_area`).Scan(&n); err != nil || n != len(areas) {
		t.Fatalf("%d aires enregistrées sur %d (%v)", n, len(areas), err)
	}
}

// Accès et usage : une station dont tous les points sont réservés l'est ; la hauteur la plus
// basse l'emporte ; l'accès PMR d'un seul point suffit.
func TestChargeStationAccess(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	h := func(v float64) *float64 { return &v }
	pt := func(id, station string, reserved bool, pmr string, height *float64, twoWheels bool) irve.ChargePoint {
		return irve.ChargePoint{ID: id, StationID: station, StationName: station, Lat: 49.2601, Lon: 4.0401, PowerKW: 22,
			Reserved: reserved, PMR: pmr, MaxHeight: height, TwoWheels: twoWheels, Placement: "parking"}
	}
	points := []irve.ChargePoint{
		pt("T-ACC-1", "T-ACC-HOTEL", true, "non", h(2.1), false),
		pt("T-ACC-2", "T-ACC-HOTEL", true, "non", h(1.9), false),
		pt("T-ACC-3", "T-ACC-PUBLIC", false, "accessible", nil, true),
		pt("T-ACC-4", "T-ACC-PUBLIC", true, "", nil, false),
	}
	points[2].CardPayment = true // un seul point de la station suffit
	if err := s.SaveChargePoints(ctx, points); err != nil {
		t.Fatal(err)
	}
	got, err := s.ChargeStations(ctx, BBox{4.04, 49.26, 4.0402, 49.2602}, 50)
	if err != nil {
		t.Fatal(err)
	}
	by := map[string]ChargeStation{}
	for _, c := range got {
		by[c.ID] = c
	}
	hotel, public := by["T-ACC-HOTEL"], by["T-ACC-PUBLIC"]
	if !hotel.Reserved || hotel.PMR == nil || *hotel.PMR || hotel.MaxHeight == nil || *hotel.MaxHeight < 1.89 || *hotel.MaxHeight > 1.91 {
		t.Errorf("hôtel : %+v", hotel)
	}
	if hotel.Card || !public.Card {
		t.Errorf("carte bancaire : hôtel %v, publique %v", hotel.Card, public.Card)
	}
	if public.Reserved || public.PMR == nil || !*public.PMR || !public.TwoWheels || public.Placement != "parking" {
		t.Errorf("publique : %+v", public)
	}
}

// Historique des prix : le prix d'un jour est le dernier changement à cette date ou avant ;
// un nouvel import le jour même remplace le prix du jour ; un carburant retiré sort de la moyenne.
func TestFuelTrend(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	paris, _ := time.LoadLocation("Europe/Paris")
	noon := func(daysAgo int) time.Time {
		y, m, d := time.Now().In(paris).AddDate(0, 0, -daysAgo).Date()
		return time.Date(y, m, d, 12, 0, 0, 0, paris)
	}
	day := func(daysAgo int) string { return noon(daysAgo).Format("2006-01-02") }
	// Collecte commencée il y a 20 jours (la base de test, elle, vient d'être créée).
	if _, err := s.db.Exec(ctx, `UPDATE fuel_history SET started = $1::date`, day(20)); err != nil {
		t.Fatal(err)
	}
	box := BBox{5.50, 45.00, 5.52, 45.02} // à l'écart des autres tests
	if _, err := s.db.Exec(ctx, `DELETE FROM fuel_station WHERE id LIKE 'T-TREND-%'`); err != nil {
		t.Fatal(err)
	}
	e10 := func(v float64, at time.Time) []fuel.Price {
		return []fuel.Price{{Fuel: "E10", Value: v, UpdatedAt: at}}
	}
	a := fuel.Station{ID: "T-TREND-A", Lat: 45.01, Lon: 5.51, Prices: e10(1.800, noon(10))}
	b := fuel.Station{ID: "T-TREND-B", Lat: 45.011, Lon: 5.511, Prices: e10(1.700, noon(3))}
	c := fuel.Station{ID: "T-TREND-C", Lat: 45.012, Lon: 5.512, Prices: e10(1.500, noon(9))}
	save := func(st ...fuel.Station) {
		t.Helper()
		if err := s.SaveFuel(ctx, st); err != nil {
			t.Fatal(err)
		}
	}
	save(a, b, c)
	a.Prices = e10(1.760, noon(1))
	save(a, b, c)
	a.Prices = e10(1.740, noon(1).Add(time.Hour))
	c.Prices = nil // C ne vend plus d'E10
	save(a, b, c)

	got, err := s.FuelTrend(ctx, box, "E10", 12)
	if err != nil {
		t.Fatal(err)
	}
	type want struct {
		avg, min, max float64
		n             int
		week          string
	}
	wants := map[string]want{
		day(10): {1.800, 1.800, 1.800, 1, "–"},
		day(9):  {1.650, 1.500, 1.800, 2, "–"},
		day(3):  {1.667, 1.500, 1.800, 3, "0.000"},  // A et C sans changement depuis 7 jours, B inconnu alors
		day(1):  {1.647, 1.500, 1.740, 3, "-0.030"}, // A : 1,800 → 1,740, C stable : −0,06 et 0
		day(0):  {1.720, 1.700, 1.740, 2, "-0.060"}, // C retiré aujourd'hui ; A seul connu 7 jours plus tôt
	}
	if len(got) != 11 || got[0].Day != day(10) || got[10].Day != day(0) {
		t.Fatalf("jours : %+v", got)
	}
	for _, g := range got {
		w, ok := wants[g.Day]
		if !ok {
			continue
		}
		week := "–"
		if g.Week != nil {
			week = fmt.Sprintf("%.3f", *g.Week)
		}
		if fmt.Sprintf("%.3f %.3f %.3f %d %s", g.Avg, g.Min, g.Max, g.Stations, week) != fmt.Sprintf("%.3f %.3f %.3f %d %s", w.avg, w.min, w.max, w.n, w.week) {
			t.Errorf("%s : %+v (semaine %s), attendu %+v", g.Day, g, week, w)
		}
		if !g.Complete {
			t.Errorf("%s : collecte commencée il y a 20 jours, jour complet attendu", g.Day)
		}
	}
}

// Postes de péage : ceux près du tracé, rattachés ou non ; pas ceux d'à côté. Un import qui en
// perd plus de la moitié est refusé.
func TestTollPointsAlong(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if _, err := s.db.Exec(ctx, `DELETE FROM toll_point`); err != nil {
		t.Fatal(err)
	}
	pts := []TollPoint{
		{ID: "T-PEAGE-A", Gare: "A", Lat: 45.10, Lon: 5.60},
		{ID: "T-PEAGE-B", Gare: "B", Lat: 45.10, Lon: 5.62},
		{ID: "T-PEAGE-X", Lat: 45.10, Lon: 5.61},                 // non rattaché
		{ID: "T-PEAGE-COTE", Gare: "C", Lat: 45.1005, Lon: 5.61}, // ~55 m : la chaussée d'en face
	}
	if err := s.SaveTollPoints(ctx, pts); err != nil {
		t.Fatal(err)
	}
	got, err := s.TollPointsAlong(ctx, [][2]float64{{5.59, 45.10}, {5.63, 45.10}}, 15)
	if err != nil {
		t.Fatal(err)
	}
	ids := map[string]string{}
	for _, p := range got {
		ids[p.ID] = p.Gare
	}
	if len(got) != 3 || ids["T-PEAGE-A"] != "A" || ids["T-PEAGE-X"] != "" || ids["T-PEAGE-B"] != "B" {
		t.Fatalf("postes : %+v", got)
	}
	// Un tracé coupé en morceaux passe plusieurs fois à côté du poste : il ne compte qu'une fois.
	if cut, err := s.TollPointsAlong(ctx, zigzag(5.59995, 5.60005, 45.0999, 45.1001), 15); err != nil || len(cut) != 1 {
		t.Fatalf("poste répété ou perdu sur un tracé coupé : %+v %v", cut, err)
	}
	if err := s.SaveTollPoints(ctx, pts[:1]); err == nil {
		t.Fatal("import de 1 poste rattaché sur 3 accepté")
	}
}

// Flux carburant vide ou tronqué : refusé, les prix d'avant restent. Un prix qui revient compte
// à partir d'aujourd'hui dans la tendance.
func TestFuelFeedGuard(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if err := s.SaveFuel(ctx, nil); err == nil {
		t.Fatal("flux vide accepté")
	}
	paris, _ := time.LoadLocation("Europe/Paris")
	old := time.Now().In(paris).AddDate(0, 0, -5)
	box := BBox{5.70, 45.20, 5.72, 45.22}
	st := func(id string, prices ...fuel.Price) fuel.Station {
		return fuel.Station{ID: id, Lat: 45.21, Lon: 5.71, Prices: prices}
	}
	e10 := fuel.Price{Fuel: "E10", Value: 1.8, UpdatedAt: old}
	if err := s.SaveFuel(ctx, []fuel.Station{st("T-RETOUR", e10)}); err != nil {
		t.Fatal(err)
	}
	if err := s.SaveFuel(ctx, []fuel.Station{st("T-RETOUR")}); err != nil { // E10 retiré aujourd'hui
		t.Fatal(err)
	}
	if err := s.SaveFuel(ctx, []fuel.Station{st("T-RETOUR", e10)}); err != nil { // il revient, même date
		t.Fatal(err)
	}
	days, err := s.FuelTrend(ctx, box, "E10", 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(days) != 1 || days[0].Stations != 1 {
		t.Fatalf("prix revenu absent de la tendance du jour : %+v", days)
	}
}

// Une preuve garde l'empreinte de l'appareil 4 jours et celle du réseau 90 jours, puis les perd ;
// elle est effacée à 400 jours. Les preuves récentes ne sont pas touchées.
func TestPruneChecksFingerprints(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	if err := s.SaveChargePoints(ctx, []irve.ChargePoint{{ID: "T-PR-1", StationID: "T-PR-A", StationName: "T-PR-A", Lat: 49.29, Lon: 4.07, PowerKW: 22}}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(ctx, `DELETE FROM charge_check WHERE point_id = 'T-PR-1'`); err != nil {
		t.Fatal(err)
	}
	ages := map[string]string{"recente": "1 hour", "semaine": "5 days", "trimestre": "100 days", "vieille": "401 days"}
	for dev, age := range ages {
		if _, err := s.db.Exec(ctx, `INSERT INTO charge_check (point_id, kind, device, net, created_at)
			VALUES ('T-PR-1', 'marche', $1, 'net-'||$1, now() - $2::interval)`, dev, age); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := s.PruneChargeHistory(ctx); err != nil {
		t.Fatal(err)
	}
	rows, err := s.db.Query(ctx, `SELECT device, net FROM charge_check WHERE point_id = 'T-PR-1' ORDER BY created_at DESC`)
	if err != nil {
		t.Fatal(err)
	}
	got, err := pgx.CollectRows(rows, pgx.RowToStructByPos[struct{ Device, Net string }])
	if err != nil {
		t.Fatal(err)
	}
	want := []struct{ Device, Net string }{{"recente", "net-recente"}, {"", "net-semaine"}, {"", ""}}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Errorf("après la purge : %v, attendu %v", got, want)
	}
}
