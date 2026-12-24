// Package activity mesure ce que fait l'API par tranches de 5 minutes, pour le tableau de bord de
// l'équipe (ADR 0034). Chaque instance ajoute ses comptes à la tranche en cours : une tranche absente
// veut dire qu'aucune ne tournait.
package activity

import (
	"slices"
	"sync"
	"time"
	_ "time/tzdata" // l'image de l'API n'a pas de base de fuseaux horaires
)

// SlotSize : durée d'une tranche. La même que dans store.SaveActivity.
const SlotSize = 5 * time.Minute

// FastEnough : durée d'un trajet rapide ; objectif, 95 % des trajets (infra/objectifs-de-service.md).
const (
	FastEnough = time.Second
	fastTarget = 0.95
)

// Un incident ne se déduit pas d'un seul cas : à trois trajets lents au moins, et plus d'un trajet
// en panne sur cinq (le seuil de l'alerte ZeloItinerairesEnErreur).
const (
	minSlow      = 3
	failedShare  = 0.2
	ServiceAll   = "serveur"
	ServiceRoute = "itineraires"
	ServiceSpeed = "rapidite"
	ServiceLive  = "signalements"
	ServiceData  = "donnees"
	ServiceSave  = "sauvegarde"
)

// Paris : le jour et l'heure de l'équipe.
var Paris = func() *time.Location {
	l, err := time.LoadLocation("Europe/Paris")
	if err != nil {
		panic(err) // time/tzdata est embarqué : n'arrive pas
	}
	return l
}()

type Counts struct {
	Trips         int // trajets calculés
	Fast          int // dont calculés en moins de FastEnough
	FailedTrips   int // trajets sans réponse par notre faute (5xx)
	FailedReports int // signalements et votes refusés par notre faute (5xx)
	WeatherCalls  int // appels à Open-Meteo
}

func (c *Counts) add(d Counts) {
	c.Trips += d.Trips
	c.Fast += d.Fast
	c.FailedTrips += d.FailedTrips
	c.FailedReports += d.FailedReports
	c.WeatherCalls += d.WeatherCalls
}

// Slot : ce qui s'est passé pendant une tranche, toutes instances ensemble.
type Slot struct {
	At time.Time
	Counts
}

// Counter garde les comptes d'une instance entre deux enregistrements. nil : rien n'est compté.
type Counter struct {
	mu sync.Mutex
	c  Counts
}

func (c *Counter) Add(d Counts) {
	if c == nil {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.c.add(d)
}

// Take rend les comptes et repart de zéro.
func (c *Counter) Take() Counts {
	c.mu.Lock()
	defer c.mu.Unlock()
	out := c.c
	c.c = Counts{}
	return out
}

// Point : les trajets d'une heure ou d'un jour, et ceux de la même durée une semaine avant (quatre
// semaines avant sur 30 jours).
type Point struct {
	At     time.Time `json:"at"`
	Trips  int       `json:"trips"`
	Before int       `json:"before"`
}

// Incident : un service en défaut, à une tranche près.
type Incident struct {
	Service string    `json:"service"`
	From    time.Time `json:"from"`
	To      time.Time `json:"to"`
	Source  string    `json:"source,omitempty"`  // donnees : la source en retard
	FastPct *int      `json:"fastPct,omitempty"` // rapidite : part des trajets en moins d'une seconde
}

type Summary struct {
	From      time.Time  `json:"from"` // début de la période des incidents
	To        time.Time  `json:"to"`
	Since     *time.Time `json:"since"` // première tranche connue, période comparée comprise : avant, on ne sait rien ; null : aucune
	Step      string     `json:"step"`  // hour ou day
	Trips     []Point    `json:"trips"`
	FastPct   *int       `json:"fastPct"` // null : aucun trajet
	Incidents []Incident `json:"incidents"`
}

// period donne le premier jour montré, et l'écart avec la période comparée.
func period(now time.Time, days int) (first time.Time, shift int) {
	y, m, d := now.In(Paris).Date()
	shift = 7
	if days > 7 {
		shift = 28 // quatre semaines : les mêmes jours de la semaine face à face
	}
	return time.Date(y, m, d-days+1, 0, 0, 0, 0, Paris), shift
}

// Since : la plus ancienne tranche utile à Summarize.
func Since(now time.Time, days int) time.Time {
	first, shift := period(now, days)
	return first.AddDate(0, 0, -shift)
}

// Summarize résume les derniers jours (aujourd'hui compris) à partir des tranches, de la plus
// ancienne à la plus récente. Sur un jour : par heure depuis minuit, et les incidents des 24
// dernières heures. Au-delà : par jour.
func Summarize(now time.Time, days int, slots []Slot) Summary {
	first, shift := period(now, days)
	s := Summary{From: first, To: now, Step: "day", Incidents: []Incident{}}
	bucket := func(t time.Time) int64 {
		y, m, d := t.In(Paris).Date()
		return time.Date(y, m, d, 0, 0, 0, 0, Paris).Unix()
	}
	next := func(t time.Time) time.Time { return t.AddDate(0, 0, 1) }
	end := first.AddDate(0, 0, days)
	if days == 1 {
		s.From, s.Step = now.Add(-24*time.Hour), "hour"
		bucket = func(t time.Time) int64 { return t.Truncate(time.Hour).Unix() }
		next = func(t time.Time) time.Time { return t.Add(time.Hour) }
	}

	if len(slots) > 0 {
		s.Since = &slots[0].At
	}
	trips := make(map[int64]int)
	var total Counts
	for _, x := range slots {
		trips[bucket(x.At)] += x.Trips
		if !x.At.Before(s.From) {
			total.add(x.Counts)
		}
	}
	for t := first; t.Before(end); t = next(t) {
		s.Trips = append(s.Trips, Point{t, trips[bucket(t)], trips[bucket(t.AddDate(0, 0, -shift))]})
	}
	s.FastPct = pct(total)
	s.Incidents = append(s.Incidents, incidents(s.From, now, slots)...)
	return s
}

func pct(c Counts) *int {
	if c.Trips == 0 {
		return nil
	}
	p := 100 * c.Fast / c.Trips
	return &p
}

// incidents relit chaque tranche terminée de la période. Avant la première tranche connue, on ne sait
// rien : ce n'est pas une panne.
func incidents(from, now time.Time, slots []Slot) []Incident {
	if len(slots) == 0 {
		return nil
	}
	known := make(map[int64]Counts, len(slots))
	for _, x := range slots {
		known[x.At.Unix()] = x.Counts
	}
	start := from.Truncate(SlotSize)
	if f := slots[0].At; f.After(start) {
		start = f
	}
	var out []Incident
	open := make(map[string]int)      // service → son incident en cours dans out
	counts := make(map[string]Counts) // et ses comptes
	for t := start; !t.Add(SlotSize).After(now); t = t.Add(SlotSize) {
		c, up := known[t.Unix()]
		for _, x := range []struct {
			service string
			bad     bool
		}{
			{ServiceAll, !up},
			{ServiceRoute, float64(c.FailedTrips) > failedShare*float64(c.Trips+c.FailedTrips)},
			{ServiceSpeed, c.Trips-c.Fast >= minSlow && float64(c.Fast) < fastTarget*float64(c.Trips)},
			{ServiceLive, c.FailedReports > 0},
		} {
			i, was := open[x.service]
			if !x.bad {
				delete(open, x.service)
				continue
			}
			if !was {
				i = len(out)
				open[x.service], counts[x.service] = i, Counts{}
				out = append(out, Incident{Service: x.service, From: t})
			}
			sum := counts[x.service]
			sum.add(c)
			counts[x.service] = sum
			out[i].To = t.Add(SlotSize)
			if x.service == ServiceSpeed {
				out[i].FastPct = pct(sum)
			}
		}
	}
	return out
}

// Sort range les incidents du plus récent au plus ancien.
func Sort(in []Incident) {
	slices.SortStableFunc(in, func(a, b Incident) int { return b.From.Compare(a.From) })
}
