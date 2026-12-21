package weather

import (
	"context"
	"errors"
	"math"
	"sync/atomic"
	"testing"
)

// line : un tracé droit vers l'est à la latitude de Reims, de lon0 à lon1, un point tous les 0,01°.
func line(lon0, lon1 float64) [][2]float64 {
	var out [][2]float64
	for lon := lon0; lon <= lon1+1e-9; lon += 0.01 {
		out = append(out, [2]float64{lon, 49.25})
	}
	return out
}

func everywhere(float64, float64) bool { return true }

func TestAlongRouteFogPatch(t *testing.T) {
	coords := line(4.00, 4.30) // ≈ 21,8 km
	get := func(_ context.Context, lat, lon float64) (Conditions, error) {
		if lon >= 4.10 && lon <= 4.15 {
			return Conditions{WeatherCode: 45, Labels: []string{Fog}}, nil
		}
		return Conditions{WeatherCode: 1, Labels: []string{}}, nil
	}
	got := AlongRoute(context.Background(), coords, 2000, 400_000, everywhere, get)
	if !got.Complete || math.Abs(got.CheckedM-meters(coords[0], coords[len(coords)-1])) > 0.5 {
		t.Fatalf("lecture : %+v", got)
	}
	if len(got.Segments) != 1 {
		t.Fatalf("un seul tronçon attendu : %+v", got.Segments)
	}
	s := got.Segments[0]
	// 4,10° est à ≈ 7,27 km du départ, 4,15° à ≈ 10,9 km : les points à 8, 10 km sont dans le
	// brouillard, chacun vaut 1 km de part et d'autre.
	if s.Hazard != Fog || s.Source != "meteo" || s.FromM != 7000 || s.ToM != 11000 {
		t.Errorf("tronçon : %+v", s)
	}
	if s.From[0] < 4.09 || s.From[0] > 4.10 || s.To[0] < 4.15 || s.To[0] > 4.16 {
		t.Errorf("points du tronçon : %v → %v", s.From, s.To)
	}
}

func TestAlongRouteNothingInvented(t *testing.T) {
	down := func(context.Context, float64, float64) (Conditions, error) {
		return Conditions{}, errors.New("hors service")
	}
	got := AlongRoute(context.Background(), line(4.00, 4.30), 2000, 400_000, everywhere, down)
	if got.Complete || len(got.Segments) != 0 {
		t.Errorf("Open-Meteo muet : %+v", got)
	}
	outside := func(lat, lon float64) bool { return lon < 4.10 }
	var calls atomic.Int32 // AlongRoute lit les points en parallèle
	ice := func(context.Context, float64, float64) (Conditions, error) {
		calls.Add(1)
		return Conditions{WeatherCode: 66}, nil
	}
	got = AlongRoute(context.Background(), line(4.00, 4.30), 2000, 400_000, outside, ice)
	if got.Complete || len(got.Segments) != 1 || got.Segments[0].Hazard != Ice || got.Segments[0].ToM > 8000 {
		t.Errorf("hors zone : %+v", got)
	}
	if calls := calls.Load(); calls != 4 { // 0, 2, 4, 6 km : 4,10° est à 7,27 km
		t.Errorf("%d lectures hors zone comprises, 4 attendues", calls)
	}
}

func TestAlongRouteCap(t *testing.T) {
	var reads atomic.Int32
	get := func(context.Context, float64, float64) (Conditions, error) { reads.Add(1); return Conditions{}, nil }
	got := AlongRoute(context.Background(), line(4.00, 5.00), 2000, 10_000, everywhere, get)
	if n := reads.Load(); got.CheckedM != 10_000 || n != 6 {
		t.Errorf("plafond de 10 km : %v m lus en %d points", got.CheckedM, n)
	}
}

func TestHazards(t *testing.T) {
	for _, c := range []struct {
		in   Conditions
		want string
	}{
		{Conditions{WeatherCode: 61, PrecipMM: 0.4, TempC: 0.5}, Ice},
		{Conditions{WeatherCode: 61, PrecipMM: 0.4, TempC: 6}, ""},
		{Conditions{WeatherCode: 67, TempC: 3}, Ice},
		{Conditions{WeatherCode: 65, PrecipMM: 6, TempC: 9}, HeavyRain},
		{Conditions{WeatherCode: 95, TempC: 20}, HeavyRain},
		{Conditions{WeatherCode: 73, SnowfallCm: 1, TempC: -1, PrecipMM: 1, Labels: []string{Snow}}, Snow},
		{Conditions{WeatherCode: 2, TempC: -5, Labels: []string{"nuit"}}, ""},
	} {
		got := Hazards(c.in)
		if c.want == "" && len(got) != 0 || c.want != "" && (len(got) != 1 || got[0] != c.want) {
			t.Errorf("%+v : %v, attendu %q", c.in, got, c.want)
		}
	}
}

// Au-delà de 60 km, un point tous les 5 km : 300 km coûtent 79 lectures au plus, pas 151 (#370).
func TestAlongRouteFarSpacing(t *testing.T) {
	var reads atomic.Int32
	get := func(context.Context, float64, float64) (Conditions, error) { reads.Add(1); return Conditions{}, nil }
	got := AlongRoute(context.Background(), line(0.00, 5.00), 2000, 300_000, everywhere, get)
	if n := reads.Load(); got.CheckedM != 300_000 || n != 79 {
		t.Errorf("300 km : %v m lus en %d points, veut 79", got.CheckedM, n)
	}
	s := sample([][2]float64{{0, 49}, {3, 49}}, 2000, 100_000)
	if s[30].d != 60_000 || s[31].d != 65_000 || s[31].half != 2500 || s[1].half != 1000 {
		t.Errorf("écarts : %+v %+v %+v", s[1], s[30], s[31])
	}
}
