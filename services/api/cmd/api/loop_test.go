package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strconv"
	"testing"
	"testing/synctest"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/overpass"
)

// fakeRuns retient les passages notés : « source, éléments, erreur ».
type fakeRuns struct {
	open string
	done []string
	down bool // base injoignable
}

func (f *fakeRuns) StartRun(_ context.Context, source string) (int64, error) {
	if f.down {
		return 0, errors.New("base injoignable")
	}
	f.open = source
	return 7, nil
}

func (f *fakeRuns) EndRun(ctx context.Context, id int64, items *int, failure error) error {
	if id != 7 || ctx.Err() != nil {
		return errors.New("passage inconnu, ou contexte déjà annulé")
	}
	n := "rien de neuf"
	if items != nil {
		n = strconv.Itoa(*items)
	}
	f.done = append(f.done, fmt.Sprintf("%s, %s, %v", f.open, n, failure))
	return nil
}

// Un import quotidien en échec est relancé après 5, 10 puis 20 minutes ; réussi, il reprend son rythme.
func TestLoopRetriesSoonerAfterFailure(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		var runs []time.Duration
		j := job{"essai", 24 * time.Hour, func(context.Context) (int, error) {
			runs = append(runs, time.Since(start))
			if len(runs) <= 3 {
				return 0, errors.New("source injoignable")
			}
			return 1, nil
		}}
		ctx, stop := context.WithTimeout(t.Context(), 25*time.Hour)
		defer stop()
		j.loop(ctx, slog.New(slog.DiscardHandler), &fakeRuns{}, nil)

		done := 35 * time.Minute
		want := []time.Duration{0, 5 * time.Minute, 15 * time.Minute, done, done + 24*time.Hour}
		if !slices.Equal(runs, want) {
			t.Fatalf("collectes à %v, attendu %v", runs, want)
		}
	})
}

// Une collecte demandée par l'équipe part tout de suite, sans attendre l'échéance ; le rythme repart d'elle.
func TestLoopRunsWhenAsked(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		start := time.Now()
		var runs []time.Duration
		j := job{"essai", 24 * time.Hour, func(context.Context) (int, error) {
			runs = append(runs, time.Since(start))
			return 1, nil
		}}
		asked := make(chan struct{}, 1)
		time.AfterFunc(2*time.Hour, func() { asked <- struct{}{} })
		ctx, stop := context.WithTimeout(t.Context(), 27*time.Hour)
		defer stop()
		j.loop(ctx, slog.New(slog.DiscardHandler), &fakeRuns{}, asked)

		if want := []time.Duration{0, 2 * time.Hour, 26 * time.Hour}; !slices.Equal(runs, want) {
			t.Fatalf("collectes à %v, attendu %v", runs, want)
		}
	})
}

// Chaque passage est noté avec ce qu'il a donné. Une base qui ne le note pas n'empêche pas la collecte.
func TestRunOnceIsRecorded(t *testing.T) {
	log := slog.New(slog.DiscardHandler)
	stopped, stop := context.WithCancel(t.Context())
	defer stop()
	for _, c := range []struct {
		ctx  context.Context
		n    int
		err  error
		want string
	}{
		{t.Context(), 12, nil, "essai, 12, <nil>"},
		{t.Context(), 0, overpass.ErrUnchanged, "essai, rien de neuf, <nil>"},
		{t.Context(), 0, errors.New("HTTP 404"), "essai, 0, HTTP 404"},
		{stopped, 0, context.Canceled, "essai, 0, coupée par l'arrêt de l'instance"},
	} {
		runs := &fakeRuns{}
		job{"essai", time.Hour, func(context.Context) (int, error) {
			if c.ctx == stopped {
				stop()
			}
			return c.n, c.err
		}}.runOnce(c.ctx, log, runs)
		if len(runs.done) != 1 || runs.done[0] != c.want {
			t.Errorf("noté %q, want %q", runs.done, c.want)
		}
	}
	ran := false
	if err := (job{"essai", time.Hour, func(context.Context) (int, error) { ran = true; return 1, nil }}).runOnce(t.Context(), log, &fakeRuns{down: true}); err != nil || !ran {
		t.Fatalf("base injoignable : collecte faite %v, %v", ran, err)
	}
}
