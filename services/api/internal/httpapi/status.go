package httpapi

import (
	"net/http"
	"strings"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/activity"
	"github.com/cytrafps/zelo/services/api/internal/machine"
	"github.com/cytrafps/zelo/services/api/internal/store"
)

// Source : une collecte que l'équipe suit et relance.
type Source struct {
	Name  string
	Every time.Duration
}

// late : trois passages manqués, le seuil de l'alerte ZeloDonneesPerimees.
func (s Source) late() time.Duration { return 3 * s.Every }

const (
	// RunTimeout : durée au plus d'un passage. Un passage commencé avant et jamais fini a été coupé
	// (instance tuée, mémoire dépassée).
	RunTimeout = 10 * time.Minute
	shownRuns  = 10
	// backupLate : la sauvegarde part chaque nuit à 3 h et ne dure que quelques minutes.
	backupLate = 26 * time.Hour
)

// États d'une source, dits par l'écran « Données ».
const (
	stateFresh   = "a_jour"
	stateLate    = "en_retard" // les anciennes données restent servies
	stateMissing = "manquante" // jamais chargée
	stateRunning = "en_cours"
)

func (s Source) state(x store.SourceState, now time.Time) string {
	switch {
	case len(x.Runs) > 0 && x.Runs[0].EndedAt == nil && now.Sub(x.Runs[0].StartedAt) < RunTimeout:
		return stateRunning
	case x.OKAt == nil:
		return stateMissing
	case now.Sub(*x.OKAt) > s.late():
		return stateLate
	}
	return stateFresh
}

type sourceJSON struct {
	Source string      `json:"source"`
	State  string      `json:"state"`
	EveryS int         `json:"everyS"`
	Items  *int        `json:"items"`
	OKAt   *time.Time  `json:"okAt"`
	Runs   []store.Run `json:"runs"`
}

// sources : GET /v1/admin/sources — l'état de chaque source et ses derniers passages.
func (a *API) sources(w http.ResponseWriter, r *http.Request, _ string) {
	names := make([]string, len(a.cfg.Sources))
	for i, s := range a.cfg.Sources {
		names[i] = s.Name
	}
	states, err := a.store.Sources(r.Context(), names, shownRuns)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	now, items := a.now(), make([]sourceJSON, len(states))
	for i, x := range states {
		s := a.cfg.Sources[i]
		items[i] = sourceJSON{s.Name, s.state(x, now), int(s.Every.Seconds()), x.Items, x.OKAt, x.Runs}
		for k, run := range x.Runs {
			if run.EndedAt == nil && now.Sub(run.StartedAt) >= RunTimeout {
				x.Runs[k].Error = "passage coupé avant la fin"
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// activity : GET /v1/admin/activity?days=1|7|30 — trajets calculés, part rapide et incidents.
func (a *API) activity(w http.ResponseWriter, r *http.Request, _ string) {
	days, ok := map[string]int{"": 1, "1": 1, "7": 7, "30": 30}[r.URL.Query().Get("days")]
	if !ok {
		httpError(w, http.StatusBadRequest, "days : 1, 7 ou 30")
		return
	}
	now := a.now()
	slots, err := a.store.Activity(r.Context(), activity.Since(now, days))
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	s := activity.Summarize(now, days, slots)

	names, limits := []string{store.BackupSource}, map[string]time.Duration{store.BackupSource: backupLate}
	for _, x := range a.cfg.Sources {
		names, limits[x.Name] = append(names, x.Name), x.late()
	}
	late, err := a.store.LateSpans(r.Context(), s.From, limits)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	states, err := a.store.Sources(r.Context(), names, 1)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	for _, x := range states { // encore en retard
		if x.OKAt != nil && now.Sub(*x.OKAt) > limits[x.Source] {
			late = append(late, store.Late{Source: x.Source, From: x.OKAt.Add(limits[x.Source]), To: now})
		}
	}
	for _, x := range late {
		from := x.From
		if from.Before(s.From) {
			from = s.From
		}
		in := activity.Incident{Service: activity.ServiceData, From: from, To: x.To, Source: x.Source}
		if x.Source == store.BackupSource {
			in.Service, in.Source = activity.ServiceSave, ""
		}
		s.Incidents = append(s.Incidents, in)
	}
	activity.Sort(s.Incidents)
	writeJSON(w, http.StatusOK, s)
}

// server : GET /v1/admin/server — la machine, les versions en ligne, la sauvegarde et le quota météo.
// Ce qui ne se lit pas est null : une panne de Valhalla ne doit pas cacher le disque plein.
func (a *API) server(w http.ResponseWriter, r *http.Request, _ string) {
	now := a.now()
	out := struct {
		Version   string         `json:"version"`
		StartedAt time.Time      `json:"startedAt"`
		MapAt     *time.Time     `json:"mapAt"` // carte des routes : date de construction
		Disk      *machine.Usage `json:"disk"`
		Memory    *machine.Usage `json:"memory"`
		BackupAt  *time.Time     `json:"backupAt"` // dernière sauvegarde réussie, copie distante comprise
		Weather   struct {
			Calls  int `json:"calls"`
			PerDay int `json:"perDay"`
		} `json:"weather"`
	}{Version: a.cfg.Version, StartedAt: a.started}

	if u, err := machine.Disk("/"); err == nil {
		out.Disk = &u
	}
	if u, err := machine.Memory(); err == nil {
		out.Memory = &u
	}
	if a.cfg.MapBuilt != nil {
		if t, err := a.cfg.MapBuilt(r.Context()); err == nil {
			out.MapAt = &t
		}
	}
	backup, err := a.store.Sources(r.Context(), []string{store.BackupSource}, 1)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	if len(backup) == 1 {
		out.BackupAt = backup[0].OKAt
	}
	y, m, d := now.In(activity.Paris).Date()
	slots, err := a.store.Activity(r.Context(), time.Date(y, m, d, 0, 0, 0, 0, activity.Paris))
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	for _, x := range slots {
		out.Weather.Calls += x.WeatherCalls
	}
	out.Weather.PerDay = a.cfg.WeatherPerDay
	writeJSON(w, http.StatusOK, out)
}

// countsOf : ce qu'une requête terminée ajoute à l'activité.
func countsOf(route string, status int, took time.Duration) (c activity.Counts) {
	switch {
	case route == "GET /v1/route" && status == http.StatusOK:
		c.Trips = 1
		if took < activity.FastEnough {
			c.Fast = 1
		}
	case route == "GET /v1/route" && status >= 500:
		c.FailedTrips = 1
	case strings.Contains(route, " /v1/reports") && status >= 500:
		c.FailedReports = 1
	}
	return c
}
