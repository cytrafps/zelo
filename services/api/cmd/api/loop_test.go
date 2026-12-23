package main

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"testing"
	"testing/synctest"
	"time"
)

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
		j.loop(ctx, slog.New(slog.DiscardHandler), nil)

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
		j.loop(ctx, slog.New(slog.DiscardHandler), asked)

		if want := []time.Duration{0, 2 * time.Hour, 26 * time.Hour}; !slices.Equal(runs, want) {
			t.Fatalf("collectes à %v, attendu %v", runs, want)
		}
	})
}
