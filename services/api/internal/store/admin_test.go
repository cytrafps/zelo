package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"testing"
	"time"
)

// listen ouvre le flux temps réel et rend une fonction qui attend l'événement d'un signalement.
func listen(t *testing.T, s *Store) func(kind string, id int64) bool {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	events := make(chan LiveEvent, 64)
	go s.Listen(ctx, quiet, func(m []byte) {
		var ev LiveEvent
		if json.Unmarshal(m, &ev) == nil {
			events <- ev
		}
	})
	time.Sleep(500 * time.Millisecond)
	return func(kind string, id int64) bool {
		for {
			select {
			case ev := <-events:
				if ev.Type == kind && (ev.ID == id || ev.Report != nil && ev.Report.ID == id) {
					return true
				}
			case <-time.After(time.Second):
				return false
			}
		}
	}
}

func signedBy(t *testing.T, s *Store, author string) []Action {
	t.Helper()
	all, err := s.Actions(context.Background(), 200)
	if err != nil {
		t.Fatal(err)
	}
	var out []Action
	for _, a := range all {
		if a.Author == author {
			out = append(out, a)
		}
	}
	return out
}

// Un signalement retiré par l'équipe quitte toutes les cartes et ne revient pas par un vote.
func TestRemoveReport(t *testing.T) {
	s, ctx := testStore(t), context.Background()
	event := listen(t, s)
	author := fmt.Sprint("Luka-", time.Now().UnixNano())
	r, _, err := s.AddReport(ctx, NewReport{Kind: "accident", Lat: uniqueLat(43.0), Lon: 2.5, TTL: time.Hour}, Voter{Device: author, Net: "net-a"})
	if err != nil {
		t.Fatal(err)
	}
	if err := s.RemoveReport(ctx, r.ID, author); err != nil {
		t.Fatal(err)
	}
	if !event("report_removed", r.ID) {
		t.Fatal("les cartes ouvertes n'ont pas été prévenues")
	}
	if _, _, err := s.Vote(ctx, r.ID, Voter{Device: "bob", Net: "net-b"}, true, func(string) time.Duration { return time.Hour }); !errors.Is(err, ErrReportNotFound) {
		t.Fatalf("vote après le retrait : %v", err)
	}
	if err := s.RemoveReport(ctx, r.ID, author); !errors.Is(err, ErrReportNotFound) {
		t.Fatalf("second retrait : %v", err)
	}
	if got := signedBy(t, s, author); len(got) != 1 || got[0].Action != ActionRemoveReport || got[0].Target != strconv.FormatInt(r.ID, 10) || got[0].Detail["kind"] != "accident" {
		t.Fatalf("journal : %+v", got)
	}
}

// Un vote commencé avant le retrait, et qui attendait la même ligne, ne prolonge pas le signalement.
func TestRemoveReportBeatsPendingVote(t *testing.T) {
	s, ctx := testStore(t), context.Background()
	author := fmt.Sprint("Luka-", time.Now().UnixNano())
	r, _, err := s.AddReport(ctx, NewReport{Kind: "accident", Lat: uniqueLat(43.0), Lon: 2.6, TTL: time.Hour}, Voter{Device: author, Net: "net-a"})
	if err != nil {
		t.Fatal(err)
	}
	vote, err := s.db.Begin(ctx) // l'heure du vote est fixée ici
	if err != nil {
		t.Fatal(err)
	}
	defer vote.Rollback(ctx)
	if _, err := vote.Exec(ctx, `SELECT now()`); err != nil {
		t.Fatal(err)
	}
	if err := s.RemoveReport(ctx, r.ID, author); err != nil {
		t.Fatal(err)
	}
	var active bool
	if err := vote.QueryRow(ctx, `SELECT expires_at > now() FROM report WHERE id = $1`, r.ID).Scan(&active); err != nil || active {
		t.Fatalf("le vote en attente voit encore le signalement : %v, %v", active, err)
	}
}

// Lever une interdiction rend aux cartes ouvertes ce qu'elle cachait, sauf ce qu'une autre cache encore.
func TestLiftOccultation(t *testing.T) {
	s, ctx := testStore(t), context.Background()
	event := listen(t, s)
	author := fmt.Sprint("Luka-", time.Now().UnixNano())
	lat, lon := uniqueLat(42.7), 1.5
	r, _, err := s.AddReport(ctx, NewReport{Kind: "bouchon", Lat: lat, Lon: lon, TTL: time.Hour}, Voter{Device: author, Net: "net-a"})
	if err != nil {
		t.Fatal(err)
	}
	ban := func() int64 {
		id, err := s.AddOccultation(ctx, Occultation{Lat: lat, Lon: lon, RadiusM: 2000, For: 2 * time.Hour, Author: author})
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	first, second := ban(), ban()
	t.Cleanup(func() { s.db.Exec(ctx, `DELETE FROM occultation WHERE author = $1`, author) })
	if list, err := s.Occultations(ctx); err != nil || len(list) < 2 || list[len(list)-1].Author != author || list[len(list)-1].RadiusM != 2000 {
		t.Fatalf("interdictions en cours : %+v, %v", list, err)
	}
	if err := s.LiftOccultation(ctx, first, author); err != nil {
		t.Fatal(err)
	}
	if event("report", r.ID) && event("report", r.ID) { // le premier vient de sa création
		t.Fatal("signalement montré alors qu'une autre interdiction le cache")
	}
	if err := s.LiftOccultation(ctx, second, author); err != nil {
		t.Fatal(err)
	}
	if !event("report", r.ID) {
		t.Fatal("signalement pas rendu aux cartes ouvertes")
	}
	if err := s.LiftOccultation(ctx, second, author); !errors.Is(err, ErrOccultationNotFound) {
		t.Fatalf("seconde levée : %v", err)
	}
	got := signedBy(t, s, author)
	if len(got) != 4 || got[0].Action != ActionLift || got[3].Action != ActionBan || got[3].Detail["radiusM"] != 2000.0 || got[3].Detail["minutes"] != 120.0 {
		t.Fatalf("journal : %+v", got)
	}
}

// Une collecte demandée à une instance est lancée par celle qui fait les collectes, une seule fois.
// Une demande plus ancienne que l'élection est ignorée : la nouvelle meneuse lance déjà tout.
func TestWatchRuns(t *testing.T) {
	s, other := testStore(t), testStore(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	run := fmt.Sprint(time.Now().UnixNano())
	if err := other.RequestRun(ctx, "avant-"+run, "Luka"); err != nil {
		t.Fatal(err)
	}
	got := make(chan string, 8)
	go s.WatchRuns(ctx, quiet, 50*time.Millisecond, func(source string) { got <- source })
	time.Sleep(300 * time.Millisecond)
	for _, source := range []string{"lieux-" + run, "peages-" + run} {
		if err := other.RequestRun(ctx, source, "Luka"); err != nil {
			t.Fatal(err)
		}
	}
	for _, want := range []string{"lieux-" + run, "peages-" + run} {
		select {
		case source := <-got:
			if source != want {
				t.Fatalf("collecte %q, want %q", source, want)
			}
		case <-time.After(2 * time.Second):
			t.Fatalf("%q jamais lancée", want)
		}
	}
	select {
	case source := <-got:
		t.Fatalf("%q lancée une fois de trop", source)
	case <-time.After(300 * time.Millisecond):
	}
}
