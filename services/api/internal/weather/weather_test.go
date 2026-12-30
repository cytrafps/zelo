package weather

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestParse(t *testing.T) {
	f, err := os.Open("testdata/reims.json") // vraie réponse, 28 octobre 2026 au soir
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	slots, err := Parse(f)
	if err != nil || len(slots) != 24 {
		t.Fatalf("%d créneaux, %v", len(slots), err)
	}
	o, ok := At(slots, time.Date(2026, 10, 28, 21, 0, 0, 0, time.UTC))
	if !ok || o.Rain || o.Cold || o.TempC != 10.8 { // le plus froid entre 20 h 30 et 21 h 30
		t.Errorf("%+v %v", o, ok)
	}
	if _, ok := At(slots, time.Date(2026, 10, 30, 12, 0, 0, 0, time.UTC)); ok {
		t.Error("hors prévision : rien à dire")
	}
}

func TestAtRainAndCold(t *testing.T) {
	t0 := time.Date(2026, 1, 10, 8, 0, 0, 0, time.UTC)
	slots := []Slot{{t0, 0, 3}, {t0.Add(15 * time.Minute), 0.6, 0.5}, {t0.Add(2 * time.Hour), 2, -3}}
	o, _ := At(slots, t0.Add(10*time.Minute))
	if !o.Rain || !o.Cold || o.RainMM != 0.6 || o.TempC != 0.5 {
		t.Errorf("%+v", o)
	}
}

func TestCache(t *testing.T) {
	calls := 0
	c := &Cache[[]Slot]{TTL: time.Minute, Fetch: func(context.Context, float64, float64) ([]Slot, error) {
		calls++
		return []Slot{{}}, nil
	}}
	c.Get(context.Background(), 49.2535, 4.0341)
	c.Get(context.Background(), 49.2591, 4.0245) // même maille
	c.Get(context.Background(), 49.10, 4.0341)   // autre maille
	if calls != 2 {
		t.Errorf("%d appels, attendu 2", calls)
	}
}

// Open-Meteo plus lent que le client : la requête abandonne, la lecture se termine et sert la suivante.
func TestCacheOutlivesRequest(t *testing.T) {
	release := make(chan struct{})
	var calls atomic.Int32
	c := &Cache[[]Slot]{TTL: time.Minute, Fetch: func(context.Context, float64, float64) ([]Slot, error) {
		calls.Add(1)
		<-release
		return []Slot{{}}, nil
	}}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Millisecond)
	defer cancel()
	if _, err := c.Get(ctx, 49.25, 4.03); err == nil {
		t.Fatal("attendu l'expiration de la requête")
	}
	close(release)
	slots, err := c.Get(context.Background(), 49.25, 4.03)
	if err != nil || len(slots) != 1 || calls.Load() != 1 {
		t.Fatalf("slots=%v err=%v appels=%d, attendu la lecture déjà lancée", slots, err, calls.Load())
	}
}

func TestParseConditions(t *testing.T) {
	f, err := os.Open("testdata/current-brouillard.json") // forme documentée du bloc current
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	c, err := ParseConditions(f)
	if err != nil || c.WeatherCode != 45 || c.Day || c.VisibilityM == nil || *c.VisibilityM != 180 {
		t.Fatalf("%+v %v", c, err)
	}
	if got := strings.Join(c.Labels, ","); got != "brouillard,nuit" {
		t.Errorf("étiquettes : %s", got)
	}
	if _, err := ParseConditions(strings.NewReader(`{"hourly":{}}`)); err == nil {
		t.Error("sans bloc current : erreur attendue")
	}
}

func TestLabels(t *testing.T) {
	vis := func(m float64) *float64 { return &m }
	for _, c := range []struct {
		in   Conditions
		want string
	}{
		{Conditions{WeatherCode: 0, Day: true, VisibilityM: vis(24000)}, ""},
		{Conditions{WeatherCode: 3, Day: true, VisibilityM: vis(600)}, "brouillard"},
		{Conditions{WeatherCode: 63, Day: true, PrecipMM: 1.2}, "pluie"},
		{Conditions{WeatherCode: 73, Day: false, SnowfallCm: 0.4, PrecipMM: 0.3}, "neige,nuit"},
		{Conditions{WeatherCode: 95, Day: true}, "pluie"},
		{Conditions{WeatherCode: 2, Day: true, PrecipMM: 0.1}, "pluie"},
	} {
		if got := strings.Join(labels(c.in), ","); got != c.want {
			t.Errorf("%+v : %q, attendu %q", c.in, got, c.want)
		}
	}
}

// Au-delà du quota du jour, plus aucun appel : les points restent sans réponse (#370).
func TestCacheBudget(t *testing.T) {
	calls, seen := 0, 0
	b := &Budget{PerDay: 2, OnCall: func(n int) { seen = n }}
	c := &Cache[int]{TTL: time.Hour, Mesh: 0.01, Budget: b, Fetch: func(context.Context, float64, float64) (int, error) {
		calls++
		return 1, nil
	}}
	ctx := context.Background()
	for i := range 3 {
		_, err := c.Get(ctx, 49+float64(i)*0.1, 4) // trois mailles différentes
		if i < 2 && err != nil || i == 2 && !errors.Is(err, ErrBudget) {
			t.Fatalf("maille %d : %v", i, err)
		}
	}
	if calls != 2 || seen != 2 {
		t.Fatalf("%d appels (compteur %d), veut 2", calls, seen)
	}
	// Une maille déjà lue reste servie depuis le cache.
	if v, err := c.Get(ctx, 49, 4); err != nil || v != 1 {
		t.Fatal(v, err)
	}
	// Le lendemain (heure de Paris), le compteur repart de zéro.
	if !b.Take(time.Now().Add(24 * time.Hour)) {
		t.Fatal("nouveau jour refusé")
	}
}

// Deux répliques partagent un quota de 10 : chacune apprend les appels de l'autre par la base.
func TestBudgetSync(t *testing.T) {
	now := time.Date(2026, 12, 30, 12, 0, 0, 0, paris)
	a, b := &Budget{PerDay: 10}, &Budget{PerDay: 10}
	take := func(x *Budget, n int) (got int) {
		for range n {
			if x.Take(now) {
				got++
			}
		}
		return got
	}
	take(a, 6)
	a.Sync(now, 6, 6)
	b.Sync(now, 6, 0) // vient de démarrer : elle repart du total, pas de zéro
	if got := take(b, 10); got != 4 {
		t.Fatalf("%d appels accordés, attendu 4", got)
	}
	b.Sync(now, 9, 3) // le quatrième est parti pendant l'enregistrement : il compte encore
	if b.Take(now) {
		t.Error("quota dépassé après un recalage")
	}
	a.Sync(now, 10, 0)
	if a.Take(now) {
		t.Error("les appels de l'autre réplique sont ignorés")
	}
	now = now.Add(24 * time.Hour)
	b.Sync(now, 0, 1) // le dernier appel de la veille
	if got := take(b, 11); got != 10 {
		t.Errorf("lendemain : %d appels, attendu 10", got)
	}
}
