package weather

import (
	"context"
	"errors"
	"sync"
	"testing"
	"testing/synctest"
	"time"
)

// Les durées du cache se testent dans une bulle synctest : l'horloge avance d'un coup quand
// toutes les goroutines attendent, sans dormir pour de vrai (#229).

func TestCacheTTL(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		calls := 0
		c := &Cache[Conditions]{TTL: 15 * time.Minute, Mesh: 0.02, Fetch: func(context.Context, float64, float64) (Conditions, error) {
			calls++
			return Conditions{WeatherCode: calls}, nil
		}}
		get := func() int { v, _ := c.Get(context.Background(), 49.25, 4.03); return v.WeatherCode }
		get()
		time.Sleep(15*time.Minute - time.Second)
		if v := get(); v != 1 || calls != 1 {
			t.Fatalf("avant 15 min : valeur %d, %d lectures", v, calls)
		}
		time.Sleep(2 * time.Second)
		if v := get(); v != 2 || calls != 2 {
			t.Fatalf("après 15 min : valeur %d, %d lectures", v, calls)
		}
	})
}

func TestCacheErrorTTL(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		calls := 0
		c := &Cache[Conditions]{TTL: 15 * time.Minute, Fetch: func(context.Context, float64, float64) (Conditions, error) {
			calls++
			return Conditions{}, errors.New("hors service")
		}}
		for range 3 {
			if _, err := c.Get(context.Background(), 49.25, 4.03); err == nil {
				t.Fatal("erreur attendue")
			}
			time.Sleep(20 * time.Second)
		}
		if calls != 1 {
			t.Fatalf("Open-Meteo rappelé %d fois en une minute, l'échec doit être resservi", calls)
		}
		time.Sleep(time.Second) // 61 s après l'échec
		c.Get(context.Background(), 49.25, 4.03)
		if calls != 2 {
			t.Fatalf("%d lectures, attendu un nouvel essai après ErrorTTL", calls)
		}
	})
}

// Une lecture bloquée est coupée à FetchTimeout ; l'échec est gardé ErrorTTL, puis Open-Meteo est rappelé.
func TestCacheFetchTimeout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		calls := 0
		c := &Cache[Conditions]{TTL: 15 * time.Minute, Fetch: func(ctx context.Context, _, _ float64) (Conditions, error) {
			calls++
			<-ctx.Done()
			return Conditions{}, ctx.Err()
		}}
		start := time.Now()
		_, err := c.Get(context.Background(), 49.25, 4.03)
		if !errors.Is(err, context.DeadlineExceeded) || time.Since(start) != FetchTimeout {
			t.Fatalf("err=%v après %v, attendu l'expiration à %v", err, time.Since(start), FetchTimeout)
		}
		time.Sleep(ErrorTTL)
		c.Get(context.Background(), 49.25, 4.03)
		if calls != 2 {
			t.Fatalf("%d lectures", calls)
		}
	})
}

// Cent conducteurs dans la même maille au même instant : une seule lecture d'Open-Meteo.
func TestCacheSharesInflight(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		calls := 0
		c := &Cache[Conditions]{TTL: 15 * time.Minute, Mesh: 0.02, Fetch: func(context.Context, float64, float64) (Conditions, error) {
			calls++
			time.Sleep(3 * time.Second) // Open-Meteo lent
			return Conditions{WeatherCode: 45}, nil
		}}
		var wg sync.WaitGroup
		for i := range 100 {
			wg.Go(func() {
				v, err := c.Get(context.Background(), 49.25+float64(i)*1e-5, 4.03)
				if err != nil || v.WeatherCode != 45 {
					t.Errorf("conducteur %d : %v %v", i, v, err)
				}
			})
		}
		wg.Wait()
		if calls != 1 {
			t.Fatalf("%d lectures pour une maille, attendu 1", calls)
		}
	})
}
