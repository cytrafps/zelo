// Package weather lit la prévision au quart d'heure d'Open-Meteo (modèles Météo-France AROME et
// ARPEGE) : pluie et température à l'heure d'arrivée, pour proposer un parking couvert.
package weather

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"sync"
	"time"
)

// BaseURL : API gratuite d'Open-Meteo (usage non commercial, 10 000 appels par jour).
const BaseURL = "https://api.open-meteo.com/v1/forecast"

// Slot : un quart d'heure de prévision.
type Slot struct {
	At     time.Time
	RainMM float64 // précipitations sur le quart d'heure
	TempC  float64
}

// Fetch : prévision des 12 prochaines heures au point.
func Fetch(ctx context.Context, client *http.Client, base string, lat, lon float64) ([]Slot, error) {
	q := url.Values{
		"latitude":             {strconv.FormatFloat(lat, 'f', 4, 64)},
		"longitude":            {strconv.FormatFloat(lon, 'f', 4, 64)},
		"minutely_15":          {"precipitation,temperature_2m"},
		"forecast_minutely_15": {"48"},
		"timezone":             {"GMT"},
		"models":               {"meteofrance_seamless"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"?"+q.Encode(), nil)
	if err != nil {
		return nil, err
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("open-meteo: HTTP %d", res.StatusCode)
	}
	return Parse(io.LimitReader(res.Body, 1<<20))
}

// Parse lit la réponse d'Open-Meteo (heures en GMT).
func Parse(r io.Reader) ([]Slot, error) {
	var body struct {
		M struct {
			Time []string   `json:"time"`
			Rain []*float64 `json:"precipitation"`
			Temp []*float64 `json:"temperature_2m"`
		} `json:"minutely_15"`
	}
	if err := json.NewDecoder(r).Decode(&body); err != nil {
		return nil, fmt.Errorf("open-meteo: %w", err)
	}
	m := body.M
	if len(m.Rain) != len(m.Time) || len(m.Temp) != len(m.Time) {
		return nil, fmt.Errorf("open-meteo: séries de longueurs différentes")
	}
	out := make([]Slot, 0, len(m.Time))
	for i, s := range m.Time {
		at, err := time.Parse("2006-01-02T15:04", s)
		if err != nil || m.Rain[i] == nil || m.Temp[i] == nil {
			continue // créneau sans valeur : ignoré
		}
		out = append(out, Slot{At: at, RainMM: *m.Rain[i], TempC: *m.Temp[i]})
	}
	return out, nil
}

// Seuils : au-delà de 0,2 mm en un quart d'heure, on se mouille ; à 1 °C ou moins, gel possible.
const (
	RainMM = 0.2
	ColdC  = 1.0
)

// Outlook : le temps autour d'une heure d'arrivée (une demi-heure de part et d'autre).
type Outlook struct {
	Rain  bool    `json:"rain"`
	Cold  bool    `json:"cold"`
	TempC float64 `json:"temperature"`
	// RainMM : le plus fort quart d'heure de la fenêtre.
	RainMM float64 `json:"rainMm"`
}

// At : le temps à l'arrivée ; ok faux si la prévision ne couvre pas cette heure.
func At(slots []Slot, arrive time.Time) (o Outlook, ok bool) {
	from, to := arrive.Add(-30*time.Minute), arrive.Add(30*time.Minute)
	minT := math.Inf(1)
	for _, s := range slots {
		if s.At.Before(from) || s.At.After(to) {
			continue
		}
		ok = true
		o.RainMM = max(o.RainMM, s.RainMM)
		minT = min(minT, s.TempC)
	}
	if !ok {
		return Outlook{}, false
	}
	o.TempC, o.Rain, o.Cold = minT, o.RainMM >= RainMM, minT <= ColdC
	return o, true
}

// Cache : une valeur par maille (Mesh degrés, 0,05° soit environ 4 km par défaut), gardée TTL.
// Open-Meteo est appelé une fois par maille, quel que soit le nombre de conducteurs.
type Cache[T any] struct {
	Fetch func(ctx context.Context, lat, lon float64) (T, error)
	TTL   time.Duration
	Mesh  float64
	// Budget : quota d'appels partagé ; nil, sans limite.
	Budget *Budget

	mu       sync.Mutex
	cells    map[[2]int]cell[T]
	inflight map[[2]int]*call[T]
}

type cell[T any] struct {
	at  time.Time
	v   T
	err error // échec récent : gardé ErrorTTL pour ne pas rappeler Open-Meteo à chaque requête
}

// ErrorTTL : durée pendant laquelle un échec d'Open-Meteo est resservi sans nouvel appel.
var ErrorTTL = time.Minute

// call : une lecture en cours, partagée par toutes les requêtes de la même maille.
type call[T any] struct {
	done chan struct{}
	v    T
	err  error
}

const defaultMesh = 0.05

// FetchTimeout borne une lecture d'Open-Meteo. Elle ne dépend pas de la requête qui l'a lancée :
// Open-Meteo répond parfois en 3 à 4 s, plus que ce qu'un client attend ; la lecture se termine
// quand même et remplit le cache pour les requêtes suivantes.
var FetchTimeout = 15 * time.Second

func (c *Cache[T]) mesh() float64 {
	if c.Mesh > 0 {
		return c.Mesh
	}
	return defaultMesh
}

// Get : la valeur de la maille du point, ou l'erreur de ctx s'il expire avant la réponse.
func (c *Cache[T]) Get(ctx context.Context, lat, lon float64) (T, error) {
	m := c.mesh()
	k := [2]int{int(math.Floor(lat / m)), int(math.Floor(lon / m))}
	c.mu.Lock()
	if e, ok := c.cells[k]; ok && (e.err == nil && time.Since(e.at) < c.TTL || e.err != nil && time.Since(e.at) < ErrorTTL) {
		c.mu.Unlock()
		return e.v, e.err
	}
	f, ok := c.inflight[k]
	if !ok {
		if c.inflight == nil {
			c.inflight = map[[2]int]*call[T]{}
		}
		f = &call[T]{done: make(chan struct{})}
		c.inflight[k] = f
		go c.fill(k, f)
	}
	c.mu.Unlock()
	select {
	case <-f.done:
		return f.v, f.err
	case <-ctx.Done():
		var zero T
		return zero, ctx.Err()
	}
}

func (c *Cache[T]) fill(k [2]int, f *call[T]) {
	ctx, cancel := context.WithTimeout(context.Background(), FetchTimeout)
	defer cancel()
	// Centre de la maille : tous les points de la maille partagent la même valeur.
	m := c.mesh()
	if c.Budget.Take(time.Now()) {
		f.v, f.err = c.Fetch(ctx, (float64(k[0])+0.5)*m, (float64(k[1])+0.5)*m)
	} else {
		f.err = ErrBudget
	}
	c.mu.Lock()
	delete(c.inflight, k)
	if c.cells == nil {
		c.cells = map[[2]int]cell[T]{}
	}
	if f.err != nil {
		c.cells[k] = cell[T]{at: time.Now(), err: f.err}
	} else {
		for key, e := range c.cells { // les mailles périmées ne s'accumulent pas
			if time.Since(e.at) >= c.TTL {
				delete(c.cells, key)
			}
		}
		c.cells[k] = cell[T]{at: time.Now(), v: f.v}
	}
	c.mu.Unlock()
	close(f.done)
}
