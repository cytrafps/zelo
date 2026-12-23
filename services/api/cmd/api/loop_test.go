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
		j.loop(ctx, slog.New(slog.DiscardHandler))

		done := 35 * time.Minute
		want := []time.Duration{0, 5 * time.Minute, 15 * time.Minute, done, done + 24*time.Hour}
		if !slices.Equal(runs, want) {
			t.Fatalf("collectes à %v, attendu %v", runs, want)
		}
	})
}
