package httpapi

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/live"
	"github.com/cytrafps/zelo/services/api/internal/weather"
)

func TestWeather(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	now := time.Now().Truncate(15 * time.Minute)
	rainy := &weather.Cache[[]weather.Slot]{TTL: time.Minute, Fetch: func(context.Context, float64, float64) ([]weather.Slot, error) {
		return []weather.Slot{{At: now, RainMM: 0.8, TempC: 6}, {At: now.Add(15 * time.Minute), RainMM: 0.4, TempC: 6}}, nil
	}}
	call := func(c *weather.Cache[[]weather.Slot], q string) (int, string) {
		rec := httptest.NewRecorder()
		New(&fakeStore{}, live.NewHub(0), quiet, Config{Weather: c}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/weather?"+q, nil))
		return rec.Code, rec.Body.String()
	}
	if code, body := call(rainy, "at=49.25,4.03&time="+strconv.FormatInt(now.Unix(), 10)); code != 200 || !strings.Contains(body, `"rain":true`) {
		t.Errorf("%d %s", code, body)
	}
	down := &weather.Cache[[]weather.Slot]{TTL: time.Minute, Fetch: func(context.Context, float64, float64) ([]weather.Slot, error) {
		return nil, errors.New("hors service")
	}}
	if code, body := call(down, "at=49.25,4.03"); code != 200 || !strings.Contains(body, `"outlook":null`) {
		t.Errorf("Open-Meteo indisponible : %d %s", code, body)
	}
	if code, _ := call(rainy, "at=x"); code != 400 {
		t.Errorf("point illisible : %d", code)
	}
}

func TestEVModels(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := New(&fakeStore{}, live.NewHub(0), quiet, Config{})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/ev-models", nil))
	etag := rec.Header().Get("ETag")
	if rec.Code != 200 || etag == "" || !strings.Contains(rec.Body.String(), `"batteryKwh"`) {
		t.Fatalf("%d %q", rec.Code, etag)
	}
	req := httptest.NewRequest("GET", "/v1/ev-models", nil)
	req.Header.Set("If-None-Match", etag)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != 304 || rec.Body.Len() != 0 {
		t.Errorf("revalidation : %d", rec.Code)
	}
}

func TestConditions(t *testing.T) {
	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	fog := 150.0
	calls := 0
	foggy := &weather.Cache[weather.Conditions]{TTL: time.Minute, Mesh: 0.02, Fetch: func(context.Context, float64, float64) (weather.Conditions, error) {
		calls++
		return weather.Conditions{WeatherCode: 45, VisibilityM: &fog, Labels: []string{"brouillard", "nuit"}}, nil
	}}
	call := func(c *weather.Cache[weather.Conditions], q string) (int, string) {
		rec := httptest.NewRecorder()
		New(&fakeStore{}, live.NewHub(0), quiet, Config{Conditions: c}).ServeHTTP(rec, httptest.NewRequest("GET", "/v1/conditions?"+q, nil))
		return rec.Code, rec.Body.String()
	}
	if code, body := call(foggy, "at=49.2531,4.0312"); code != 200 || !strings.Contains(body, `"labels":["brouillard","nuit"]`) {
		t.Errorf("%d %s", code, body)
	}
	// Même maille de 2 km : pas de second appel à Open-Meteo.
	if code, _ := call(foggy, "at=49.2549,4.0321"); code != 200 || calls != 1 {
		t.Errorf("même maille : %d, %d appels", code, calls)
	}
	down := &weather.Cache[weather.Conditions]{TTL: time.Minute, Fetch: func(context.Context, float64, float64) (weather.Conditions, error) {
		return weather.Conditions{}, errors.New("hors service")
	}}
	if code, body := call(down, "at=49.25,4.03"); code != 200 || !strings.Contains(body, `"conditions":null`) {
		t.Errorf("Open-Meteo indisponible : %d %s", code, body)
	}
	if code, _ := call(foggy, "at=x"); code != 400 {
		t.Errorf("point illisible : %d", code)
	}
}
