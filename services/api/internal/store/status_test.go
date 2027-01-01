package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/activity"
)

func TestSourceRuns(t *testing.T) {
	s, ctx := testStore(t), context.Background()
	name := fmt.Sprint("essai-", time.Now().UnixNano())
	t.Cleanup(func() { s.db.Exec(ctx, `DELETE FROM source_run WHERE source = $1`, name) })
	read := func() SourceState {
		t.Helper()
		x, err := s.Sources(ctx, []string{"jamais-vue", name}, 3)
		if err != nil || len(x) != 2 || x[0].Source != "jamais-vue" || x[0].OKAt != nil || x[0].Items != nil || len(x[0].Runs) != 0 || x[1].Source != name {
			t.Fatalf("%+v, %v", x, err)
		}
		return x[1]
	}
	run := func(items *int, failure error) {
		t.Helper()
		id, err := s.StartRun(ctx, name)
		if err != nil {
			t.Fatal(err)
		}
		if err := s.EndRun(ctx, id, items, failure); err != nil {
			t.Fatal(err)
		}
	}
	n := 42
	run(&n, nil)
	run(nil, nil) // rien de neuf : le compte d'avant reste
	run(&n, errors.New(strings.Repeat("é", 600)))
	if _, err := s.StartRun(ctx, name); err != nil {
		t.Fatal(err)
	}
	x := read()
	if x.OKAt == nil || x.Items == nil || *x.Items != 42 || len(x.Runs) != 3 {
		t.Fatalf("%+v", x)
	}
	if x.Runs[0].EndedAt != nil || x.Runs[1].EndedAt == nil || len([]rune(x.Runs[1].Error)) != 500 || x.Runs[1].Items != nil || x.Runs[2].Error != "" {
		t.Fatalf("passages, du plus récent au plus ancien : %+v", x.Runs)
	}
}

// Une source est en retard dès que la limite passe, jusqu'à sa réussite suivante. Ses échecs entre
// les deux ne comptent pas.
func TestLateSpans(t *testing.T) {
	s, ctx := testStore(t), context.Background()
	name := fmt.Sprint("essai-", time.Now().UnixNano())
	t.Cleanup(func() { s.db.Exec(ctx, `DELETE FROM source_run WHERE source = $1`, name) })
	now := time.Now().Truncate(time.Second)
	for _, r := range []struct {
		ago time.Duration
		err string
	}{{10 * time.Hour, ""}, {9 * time.Hour, "HTTP 503"}, {8 * time.Hour, ""}, {7*time.Hour + 30*time.Minute, ""}, {2 * time.Hour, ""}} {
		at := now.Add(-r.ago)
		if _, err := s.db.Exec(ctx, `INSERT INTO source_run (source, started_at, ended_at, error) VALUES ($1, $2, $2, $3)`, name, at, r.err); err != nil {
			t.Fatal(err)
		}
	}
	got, err := s.LateSpans(ctx, now.Add(-24*time.Hour), map[string]time.Duration{name: time.Hour})
	if err != nil || len(got) != 2 {
		t.Fatalf("%+v, %v", got, err)
	}
	for i, w := range [][2]time.Duration{{9 * time.Hour, 8 * time.Hour}, {6*time.Hour + 30*time.Minute, 2 * time.Hour}} {
		if !got[i].From.Equal(now.Add(-w[0])) || !got[i].To.Equal(now.Add(-w[1])) {
			t.Errorf("retard %d : %+v, want de -%v à -%v", i, got[i], w[0], w[1])
		}
	}
	if got, err := s.LateSpans(ctx, now.Add(-time.Hour), map[string]time.Duration{name: time.Hour}); err != nil || len(got) != 0 {
		t.Fatalf("retards finis avant la période : %+v, %v", got, err)
	}
}

// Deux instances s'ajoutent dans la même tranche ; une minute sans rien prouve qu'elles tournent.
func TestActivitySlots(t *testing.T) {
	a, b, ctx := testStore(t), testStore(t), context.Background()
	total := func() (c activity.Counts) {
		t.Helper()
		slots, err := a.Activity(ctx, time.Now().Add(-activity.SlotSize*2))
		if err != nil {
			t.Fatal(err)
		}
		for _, x := range slots {
			if !x.At.Equal(x.At.Truncate(activity.SlotSize)) {
				t.Fatalf("tranche mal calée : %v", x.At)
			}
			c.Trips += x.Trips
			c.Fast += x.Fast
			c.FailedTrips += x.FailedTrips
			c.FailedReports += x.FailedReports
			c.WeatherCalls += x.WeatherCalls
		}
		return c
	}
	today, err := a.SaveActivity(ctx, activity.Counts{})
	if err != nil {
		t.Fatal(err)
	}
	before := total()
	for i, s := range []*Store{a, b} {
		got, err := s.SaveActivity(ctx, activity.Counts{Trips: 3, Fast: 2, FailedTrips: 1, FailedReports: 4, WeatherCalls: 5})
		if err != nil {
			t.Fatal(err)
		}
		// Le total du jour compte l'autre instance : c'est lui qui tient le quota météo.
		if want := today + 5*(i+1); got != want {
			t.Fatalf("appels météo du jour : %d, attendu %d", got, want)
		}
	}
	after := total()
	want := activity.Counts{Trips: 6, Fast: 4, FailedTrips: 2, FailedReports: 8, WeatherCalls: 10}
	got := activity.Counts{Trips: after.Trips - before.Trips, Fast: after.Fast - before.Fast, FailedTrips: after.FailedTrips - before.FailedTrips, FailedReports: after.FailedReports - before.FailedReports, WeatherCalls: after.WeatherCalls - before.WeatherCalls}
	if got != want {
		t.Fatalf("%+v, want %+v", got, want)
	}
}

func TestPurgeStatus(t *testing.T) {
	s, ctx := testStore(t), context.Background()
	name := fmt.Sprint("essai-", time.Now().UnixNano())
	for _, q := range []string{
		`INSERT INTO source_run (source, started_at) VALUES ($1, now() - interval '61 days'), ($1, now() - interval '59 days')`,
		`INSERT INTO admin_action (author, action, target, detail, at) VALUES ($1, 'x', 'x', '{}', now() - interval '7 months'), ($1, 'x', 'x', '{}', now() - interval '5 months')`,
	} {
		if _, err := s.db.Exec(ctx, q, name); err != nil {
			t.Fatal(err)
		}
	}
	account := time.Now().UnixNano()
	if _, err := s.db.Exec(ctx, `INSERT INTO admin_session (hash, account, ends_at) VALUES (sha256($2), $1, now() - interval '61 days'), (sha256($3), $1, now() - interval '59 days')`, account, []byte(name), []byte(name+"b")); err != nil {
		t.Fatal(err)
	}
	if _, err := s.PurgeStatus(ctx); err != nil {
		t.Fatal(err)
	}
	var runs, actions int
	if err := s.db.QueryRow(ctx, `SELECT (SELECT count(*) FROM source_run WHERE source = $1), (SELECT count(*) FROM admin_action WHERE author = $1)`, name).Scan(&runs, &actions); err != nil || runs != 1 || actions != 1 {
		t.Fatalf("restent %d passages et %d actions, %v", runs, actions, err)
	}
	var sessions int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM admin_session WHERE account = $1`, account).Scan(&sessions); err != nil || sessions != 1 {
		t.Fatalf("restent %d connexions, %v", sessions, err)
	}
	s.db.Exec(ctx, `DELETE FROM admin_session WHERE account = $1`, account)
	s.db.Exec(ctx, `DELETE FROM source_run WHERE source = $1`, name)
	s.db.Exec(ctx, `DELETE FROM admin_action WHERE author = $1`, name)
}

func TestSizes(t *testing.T) {
	db, history, err := testStore(t).Sizes(context.Background())
	if err != nil || history <= 0 || db <= history {
		t.Fatalf("base %d, historique %d, %v", db, history, err)
	}
}
