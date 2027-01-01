// Commande api : collecte les données ouvertes et sert l'API Zelo.
package main

import (
	"context"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"os"
	"os/signal"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"

	"github.com/cytrafps/zelo/services/api/internal/activity"
	"github.com/cytrafps/zelo/services/api/internal/closure"
	"github.com/cytrafps/zelo/services/api/internal/danger"
	"github.com/cytrafps/zelo/services/api/internal/fuel"
	"github.com/cytrafps/zelo/services/api/internal/github"
	"github.com/cytrafps/zelo/services/api/internal/httpapi"
	"github.com/cytrafps/zelo/services/api/internal/irve"
	"github.com/cytrafps/zelo/services/api/internal/junction"
	"github.com/cytrafps/zelo/services/api/internal/lieu"
	"github.com/cytrafps/zelo/services/api/internal/live"
	"github.com/cytrafps/zelo/services/api/internal/metrics"
	"github.com/cytrafps/zelo/services/api/internal/overpass"
	"github.com/cytrafps/zelo/services/api/internal/parking"
	"github.com/cytrafps/zelo/services/api/internal/route"
	"github.com/cytrafps/zelo/services/api/internal/rrn"
	"github.com/cytrafps/zelo/services/api/internal/servicearea"
	"github.com/cytrafps/zelo/services/api/internal/store"
	"github.com/cytrafps/zelo/services/api/internal/tarif"
	"github.com/cytrafps/zelo/services/api/internal/toll"
	"github.com/cytrafps/zelo/services/api/internal/transit"
	"github.com/cytrafps/zelo/services/api/internal/vehicule"
	"github.com/cytrafps/zelo/services/api/internal/vigilance"
	"github.com/cytrafps/zelo/services/api/internal/vma"
	"github.com/cytrafps/zelo/services/api/internal/weather"
	"github.com/cytrafps/zelo/services/api/internal/zfe"
)

// version : l'image construite par la CI (sha-abc1234), posée à la compilation.
var version = "dev"

func main() {
	once := flag.Bool("once", false, "collecter une fois toutes les sources puis quitter")
	check := flag.Bool("healthcheck", false, "interroger /healthz de l'API locale (healthcheck Docker, l'image n'a pas de shell)")
	flag.Parse()
	if *check {
		if err := healthcheck(envOr("ADDR", ":8080")); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}

	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log, *once); err != nil {
		log.Error("arrêt", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger, once bool) error {
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		return errors.New("DATABASE_URL manquant")
	}
	bbox, err := parseBBox(os.Getenv("IMPORT_BBOX"))
	if err != nil {
		return fmt.Errorf("IMPORT_BBOX: %w", err)
	}
	// Départements couverts (codes INSEE) : découpe exacte des bornes et des imports OSM. La boîte
	// IMPORT_BBOX reste utile pour les flux sans département (rues fermées, ZFE).
	deps, err := overpass.ParseDepartements(os.Getenv("IMPORT_DEPARTEMENTS"))
	if err != nil {
		return fmt.Errorf("IMPORT_DEPARTEMENTS: %w", err)
	}
	depCodes := make([]string, len(deps))
	for i, d := range deps {
		depCodes[i] = string(d)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := store.Open(ctx, dbURL)
	if err != nil {
		return fmt.Errorf("base de données: %w", err)
	}
	defer db.Close()

	client := &http.Client{Timeout: 3 * time.Minute}
	jobs := []job{
		{"carburant", 10 * time.Minute, func(ctx context.Context) (int, error) {
			s, err := fuel.Fetch(ctx, client, fuel.FeedURL)
			if err != nil {
				return 0, err
			}
			if err := db.SaveFuel(ctx, s); err != nil {
				return len(s), err
			}
			now, n := time.Now(), 0
			for _, st := range s {
				for _, o := range st.Outages {
					if o.Active(now) {
						n++
					}
				}
			}
			metrics.FuelOutages.Set(float64(n))
			return len(s), nil
		}},
		{"bornes_statique", 24 * time.Hour, func(ctx context.Context) (int, error) {
			p, err := irve.FetchStatic(ctx, client, irve.StaticURL, irve.Zone{Box: bbox, Departements: depCodes})
			if err != nil {
				return 0, err
			}
			return len(p), db.SaveChargePoints(ctx, p)
		}},
		// Panneaux de vitesse de la Sécurité routière (ADR 0025) : un millésime par an, relu chaque semaine.
		{"panneaux_vitesse", 7 * 24 * time.Hour, func(ctx context.Context) (int, error) {
			s, err := vma.Fetch(ctx, client, vma.FeedURL, vma.BBox(bbox))
			if err != nil {
				return 0, err
			}
			return len(s), db.SaveSpeedSigns(ctx, s)
		}},
		{"bornes_dynamique", 5 * time.Minute, func(ctx context.Context) (int, error) {
			s, err := irve.FetchDynamic(ctx, client, irve.DynamicURL)
			if err != nil {
				return 0, err
			}
			var newest time.Time
			for _, st := range s {
				if st.ObservedAt.After(newest) {
					newest = st.ObservedAt
				}
			}
			if !newest.IsZero() {
				metrics.ChargeNewestStatus.Set(float64(newest.Unix()))
			}
			n, err := db.SaveChargeStatus(ctx, s)
			metrics.ChargeHistoryRows.Add(float64(n))
			return len(s), err
		}},
		{"durees_bornes", 24 * time.Hour, func(ctx context.Context) (int, error) {
			durations, err := db.ChargeStateDurations(ctx, 30*24*time.Hour)
			for _, d := range durations {
				metrics.ChargeStateDuration.WithLabelValues(d.State, "0.5").Set(d.P50.Seconds())
				metrics.ChargeStateDuration.WithLabelValues(d.State, "0.9").Set(d.P90.Seconds())
				metrics.ChargeStateEpisodes.WithLabelValues(d.State).Set(float64(d.Episodes))
			}
			return len(durations), err
		}},
		{"fiabilite_operateurs", 15 * time.Minute, func(ctx context.Context) (int, error) {
			return 0, db.RefreshReliability(ctx)
		}},
		{"purge_historique_bornes", 24 * time.Hour, func(ctx context.Context) (int, error) {
			n, err := db.PruneChargeHistory(ctx)
			return int(n), err
		}},
		{"purge_signalements", time.Hour, func(ctx context.Context) (int, error) {
			n, err := db.PurgeReports(ctx)
			return int(n), err
		}},
		{"purge_historique_carburant", 24 * time.Hour, func(ctx context.Context) (int, error) {
			n, err := db.PruneFuelHistory(ctx)
			return int(n), err
		}},
		{"purge_journaux", 24 * time.Hour, func(ctx context.Context) (int, error) {
			n, err := db.PurgeStatus(ctx)
			return int(n), err
		}},
	}

	// Âge du graphe de Valhalla, pour l'alerte ZeloCarteAncienne : le graphe est reconstruit chaque
	// semaine, un graphe qui vieillit veut dire que son déploiement est bloqué.
	if u := os.Getenv("VALHALLA_URL"); u != "" {
		valhalla := route.New(strings.TrimRight(u, "/"))
		jobs = append(jobs, job{"carte_valhalla", 15 * time.Minute, func(ctx context.Context) (int, error) {
			t, err := valhalla.Tileset(ctx)
			if err == nil {
				metrics.ValhallaTileset.Set(float64(t.Unix()))
			}
			return 0, err
		}})
	}
	// OpenStreetMap : l'extrait de la France préparé chaque semaine en CI (services/osm) ; à défaut
	// Overpass, qui ne sert qu'une zone limitée (départements ou IMPORT_BBOX).
	osm := osmSource{client: client, extraits: strings.TrimRight(os.Getenv("OSM_EXTRAITS_URL"), "/"), overpass: envOr("OVERPASS_URL", overpass.URL)}
	// Les aires et les péages servent les trajets : leur zone suit celle du graphe routier. Avec des
	// départements, ce sont les mêmes ; sinon AREAS_BBOX, à défaut IMPORT_BBOX.
	areasBox, err := parseBBox(envOr("AREAS_BBOX", os.Getenv("IMPORT_BBOX")))
	if err != nil {
		return fmt.Errorf("AREAS_BBOX: %w", err)
	}
	if zones := zonesFor(deps, overpass.BBox(bbox)); osm.extraits != "" || len(zones) > 0 {
		jobs = append(jobs,
			osmJob(osm, zones, "parkings", osmBatch, parking.FromElements, parking.Fetch, func(p parking.Parking) string { return p.ID }, db.SaveParkings),
			osmJob(osm, zones, "feux_stops", osmBatch, junction.FromElements, junction.Fetch, func(c junction.Control) string { return c.ID }, db.SaveControls))
	} else {
		log.Warn("ni OSM_EXTRAITS_URL, ni IMPORT_DEPARTEMENTS, ni IMPORT_BBOX : import des parkings et des feux désactivé")
	}
	if osm.extraits != "" { // un pays de commerces : seul l'extrait peut le servir
		jobs = append(jobs, osmJob(osm, nil, "lieux", osmBatch, lieu.FromElements, nil, nil, db.SavePlaces))
	}
	if zones := zonesFor(deps, overpass.BBox(areasBox)); osm.extraits != "" || len(zones) > 0 {
		jobs = append(jobs,
			osmJob(osm, zones, "aires", 0, servicearea.FromElements, servicearea.Fetch, func(a servicearea.Area) string { return a.ID }, db.SaveAreas),
			osmJob(osm, zones, "peages", 0, toll.FromElements, toll.Fetch, func(b toll.Booth) string { return b.ID }, func(ctx context.Context, booths []toll.Booth) error {
				points, unmatched := matchBooths(booths)
				// Les postes sans gare (nom absent de la grille, sortie ambiguë) : à relire pour compléter.
				log.Info("péages", "postes", len(booths), "rattachés", len(booths)-len(unmatched), "sans_gare", unmatched)
				return db.SaveTollPoints(ctx, points)
			}))
	}

	if once {
		for _, j := range jobs {
			if err := j.runOnce(ctx, log, db); err != nil {
				return err
			}
		}
		return nil
	}

	// Plusieurs instances peuvent tourner : une seule, élue par verrou PostgreSQL, fait les collectes.
	go db.RunAsLeader(ctx, store.CollectorLock, func(ctx context.Context) {
		runJobs(ctx, log, db, jobs)
	}, func(leader bool) {
		v := 0.0
		if leader {
			v = 1
		}
		metrics.Leader.Set(v)
		log.Info("collectes", "meneur", leader)
	})

	maxLive, err := strconv.Atoi(envOr("LIVE_MAX_CLIENTS", "5000"))
	if err != nil {
		return fmt.Errorf("LIVE_MAX_CLIENTS: %w", err)
	}
	trusted, err := parsePrefixes(os.Getenv("TRUSTED_PROXIES"))
	if err != nil {
		return fmt.Errorf("TRUSTED_PROXIES: %w", err)
	}
	voterKey, err := voterKeyFrom(os.Getenv("VOTER_KEY"), os.Getenv("TRUST_PROXY") == "true")
	if err != nil {
		return err
	}
	if len(voterKey) == 0 {
		log.Warn("VOTER_KEY vide : empreintes des IP sans clé, réversibles par force brute (ADR 0023) ; refusé derrière le tunnel")
	}
	if os.Getenv("TRUST_PROXY") == "true" && len(trusted) == 0 {
		// Sinon n'importe quel client choisirait son IP par CF-Connecting-IP (quotas contournés).
		return errors.New("TRUST_PROXY=true demande TRUSTED_PROXIES (réseau de cloudflared)")
	}
	admins, err := httpapi.ParseAdmins(os.Getenv("ADMIN_TOKEN"))
	if err != nil {
		return fmt.Errorf("ADMIN_TOKEN: %w", err)
	}
	var login *httpapi.Login // connexion GitHub de l'équipe (ADR 0035) ; sans GITHUB_CLIENT_ID, jetons seulement
	if id := os.Getenv("GITHUB_CLIENT_ID"); id != "" {
		secret := os.Getenv("GITHUB_CLIENT_SECRET")
		if secret == "" {
			return errors.New("GITHUB_CLIENT_SECRET manquant")
		}
		if login, err = httpapi.NewLogin(github.App{ID: id, Secret: secret, Client: client}, os.Getenv("ADMIN_TEAM"), os.Getenv("ADMIN_URL")); err != nil {
			return fmt.Errorf("ADMIN_TEAM, ADMIN_URL: %w", err)
		}
	}
	hub := live.NewHub(maxLive)
	go db.Listen(ctx, log, hub.Broadcast)
	prometheus.MustRegister(prometheus.NewGaugeFunc(prometheus.GaugeOpts{
		Name: "zelo_live_clients", Help: "Clients connectés au flux temps réel.",
	}, func() float64 { return float64(hub.Len()) }))
	registerPoolMetrics(db)

	// Gardées en mémoire, donc relues par chaque instance. Après un échec, les données précédentes
	// restent servies.
	var timetable atomic.Pointer[transit.Timetable]
	var realtime atomic.Pointer[transit.Realtime]
	var closures atomic.Pointer[[]closure.Closure]
	var roadEvents atomic.Pointer[roadEventSet]
	var zones atomic.Pointer[[]zfe.Zone]
	var dangers atomic.Pointer[[]route.DangerSite]
	var vigil atomic.Pointer[vigilance.Map]
	local := []job{
		timetableJob(log, client, envOr("GTFS_URL", transit.FeedURL), envOr("OVERPASS_URL", overpass.URL), &timetable),
		// Tarifs des parkings sur le site des exploitants. Une page illisible garde la grille précédente :
		// un exploitant qui refond son site se voit à l'alerte de fraîcheur.
		{"tarifs", 24 * time.Hour, func(ctx context.Context) (int, error) {
			n, changed, err := tarif.Refresh(ctx, client)
			if len(changed) > 0 {
				log.Info("tarifs des parkings modifiés", "parkings", changed)
			}
			return n, err
		}},
		// Liste publique, un millésime par an, convertie en sections sur les trajets (ADR 0027).
		{"zones_danger", 24 * time.Hour, func(ctx context.Context) (int, error) {
			d, err := danger.Fetch(ctx, client, envOr("DANGER_URL", danger.FeedURL), voterKey)
			if err == nil {
				dangers.Store(&d)
			}
			return len(d), err
		}},
	}
	if bbox != (irve.BBox{}) {
		local = append(local,
			// Fermetures de rues de DiaLog : flux national d'environ 80 Mo, lu au fil de l'eau ; seules
			// celles de la zone restent en mémoire.
			job{"fermetures", 24 * time.Hour, func(ctx context.Context) (int, error) {
				c, err := closure.Fetch(ctx, client, envOr("DIALOG_URL", closure.FeedURL), closure.BBox(bbox))
				if err == nil {
					closures.Store(&c)
				}
				return len(c), err
			}},
			// Événements des routes nationales (Bison Futé, ADR 0019), servis une heure au plus.
			job{"evenements_routes", 10 * time.Minute, func(ctx context.Context) (int, error) {
				e, err := rrn.Fetch(ctx, client, envOr("BISON_FUTE_URL", rrn.FeedURL), rrn.BBox(bbox))
				if err == nil {
					roadEvents.Store(&roadEventSet{items: e, at: time.Now()})
				}
				return len(e), err
			}},
			job{"zfe", 24 * time.Hour, func(ctx context.Context) (int, error) {
				z, err := zfe.Fetch(ctx, client, envOr("ZFE_URL", zfe.FeedURL), zfe.BBox(bbox))
				if err == nil {
					zones.Store(&z)
				}
				return len(z), err
			}})
	}
	if key := os.Getenv("METEOFRANCE_API_KEY"); key != "" {
		// Mise à jour au moins deux fois par jour, plus en cas d'évolution.
		local = append(local, job{"vigilance", 15 * time.Minute, func(ctx context.Context) (int, error) {
			m, err := vigilance.Fetch(ctx, client, envOr("VIGILANCE_URL", vigilance.URL), key)
			if err != nil {
				return 0, err
			}
			vigil.Store(m)
			return len(m.Spans), nil
		}})
	} else {
		log.Warn("METEOFRANCE_API_KEY vide : pas de vigilance Météo-France")
	}
	go runJobs(ctx, log, db, local)
	go loadRealtime(ctx, log, envOr("GTFS_RT_URL", transit.RealtimeURL), &realtime)

	counter := &activity.Counter{} // ce que fait cette instance (ADR 0034)

	mux := http.NewServeMux()
	// METRICS_ADDR : /metrics sur un port à part, jamais publié (Compose, où un tunnel relaie tout
	// le port de l'API). Vide : sur le port de l'API, que l'Ingress du cluster ne publie pas.
	if addr := os.Getenv("METRICS_ADDR"); addr != "" {
		metricsMux := http.NewServeMux()
		metricsMux.Handle("/metrics", promhttp.Handler())
		metricsSrv := &http.Server{Addr: addr, Handler: metricsMux, ReadHeaderTimeout: 5 * time.Second}
		go func() {
			if err := metricsSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
				log.Error("métriques", "err", err)
			}
		}()
		defer metricsSrv.Close()
	} else {
		mux.Handle("/metrics", promhttp.Handler())
	}
	weatherClient := &http.Client{Timeout: 4 * time.Second}
	// Quota gratuit d'Open-Meteo : 10 000 appels par jour. On s'arrête à 9 000 pour garder de la marge
	// (les instances ne se recalent que chaque minute) ; au-delà, les points restent sans réponse et l'app le sait.
	perDay, err := strconv.Atoi(envOr("OPEN_METEO_PER_DAY", "9000"))
	if err != nil || perDay < 0 {
		return fmt.Errorf("OPEN_METEO_PER_DAY : un nombre d'appels par jour")
	}
	meteo := &weather.Budget{PerDay: perDay, OnCall: func(n int) {
		metrics.WeatherCalls.Set(float64(n))
		counter.Add(activity.Counts{WeatherCalls: 1})
	}}
	// Ce que fait cette instance, ajouté chaque minute à la tranche en cours (ADR 0034). Au démarrage aussi : le
	// quota météo déjà consommé dans la journée est relu tout de suite.
	go func() {
		for {
			saveActivity(ctx, log, db, counter, meteo)
			if size, history, err := db.Sizes(ctx); err == nil { // en échec, saveActivity l'a déjà dit
				metrics.DBBytes.Set(float64(size))
				metrics.ChargeHistoryBytes.Set(float64(history))
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(time.Minute):
			}
		}
	}()

	var sources []httpapi.Source
	for _, j := range slices.Concat(jobs, local) {
		sources = append(sources, httpapi.Source{Name: j.name, Every: j.every})
	}
	cfg := httpapi.Config{
		VoterKey:         voterKey,
		Admins:           admins,
		Login:            login,
		Sources:          sources,
		Activity:         counter,
		Version:          version,
		WeatherPerDay:    perDay,
		TrustProxy:       os.Getenv("TRUST_PROXY") == "true",
		TrustedProxies:   trusted,
		Transit:          timetable.Load,
		Realtime:         realtime.Load,
		Vigilance:        vigil.Load,
		Vehicules:        &vehicule.Client{HTTP: &http.Client{Timeout: 15 * time.Second}, Token: os.Getenv("RDW_APP_TOKEN")},
		Zone:             store.BBox{MinLon: areasBox.MinLon, MinLat: areasBox.MinLat, MaxLon: areasBox.MaxLon, MaxLat: areasBox.MaxLat},
		ZoneDepartements: depCodes,
		ZoneNom:          os.Getenv("ZONE_NOM"),
		Weather: &weather.Cache[[]weather.Slot]{TTL: 15 * time.Minute, Budget: meteo, Fetch: func(ctx context.Context, lat, lon float64) ([]weather.Slot, error) {
			return weather.Fetch(ctx, weatherClient, envOr("WEATHER_URL", weather.BaseURL), lat, lon)
		}},
		// Maille de 0,02° (environ 2 km) : le brouillard et les averses sont locaux.
		Conditions: &weather.Cache[weather.Conditions]{TTL: 15 * time.Minute, Mesh: 0.02, Budget: meteo, Fetch: func(ctx context.Context, lat, lon float64) (weather.Conditions, error) {
			return weather.FetchConditions(ctx, weatherClient, envOr("WEATHER_URL", weather.BaseURL), lat, lon)
		}},
		Zones: func() []zfe.Zone {
			if z := zones.Load(); z != nil {
				return *z
			}
			return nil
		},
		Closures: func() []closure.Closure {
			if c := closures.Load(); c != nil {
				return *c
			}
			return nil
		},
		Dangers: func() []route.DangerSite {
			if d := dangers.Load(); d != nil {
				return *d
			}
			return nil
		},
		RoadEvents: func() []rrn.Event {
			// Un accident ou une fermeture d'il y a plus d'une heure sans nouvelle du flux n'est plus
			// une information : rien plutôt qu'un événement peut-être terminé.
			if e := roadEvents.Load(); e != nil && time.Since(e.at) < roadEventsMaxAge {
				return e.items
			}
			return nil
		},
		OriginPatterns: splitList(os.Getenv("WS_ORIGINS")),
	}
	if u := os.Getenv("VALHALLA_URL"); u != "" {
		valhalla := route.New(strings.TrimRight(u, "/"))
		cfg.Router, cfg.Roads, cfg.MapBuilt = valhalla, valhalla, valhalla.Tileset
	} else {
		log.Warn("VALHALLA_URL vide : itinéraires désactivés")
	}
	mux.Handle("/", httpapi.New(db, hub, log, cfg))

	srv := &http.Server{
		Addr:              envOr("ADDR", ":8080"),
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		// Les délais ne s'appliquent plus aux connexions passées en WebSocket (testé dans httpapi).
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  2 * time.Minute,
	}
	// Shutdown n'attend pas les WebSocket (connexions détournées) : on les ferme proprement
	// (« going away ») pour que les clients rejoignent tout de suite une autre réplique.
	srv.RegisterOnShutdown(hub.Close)
	errc := make(chan error, 1)
	go func() {
		log.Info("écoute", "addr", srv.Addr)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	err = srv.Shutdown(shutdownCtx)
	saveActivity(shutdownCtx, log, db, counter, meteo) // la dernière minute
	return err
}

// saveActivity enregistre les comptes de l'instance ; en échec, ils attendent la tranche suivante.
// Le total du jour, toutes instances ensemble, recale le quota météo.
func saveActivity(ctx context.Context, log *slog.Logger, db *store.Store, counter *activity.Counter, meteo *weather.Budget) {
	c := counter.Take()
	total, err := db.SaveActivity(ctx, c)
	if err != nil {
		counter.Add(c)
		if ctx.Err() == nil {
			log.Warn("activité", "err", err)
		}
		return
	}
	meteo.Sync(time.Now(), total, c.WeatherCalls)
	metrics.WeatherCalls.Set(float64(total))
}

// runJobs fait tourner les collectes et lance tout de suite celles que l'équipe demande, jusqu'à
// l'annulation de ctx.
func runJobs(ctx context.Context, log *slog.Logger, db *store.Store, jobs []job) {
	var wg sync.WaitGroup
	// Une demande par collecte au plus : celle qui arrive pendant une collecte en lance une autre après.
	asked := make(map[string]chan struct{}, len(jobs))
	for _, j := range jobs {
		c := make(chan struct{}, 1)
		asked[j.name] = c
		wg.Go(func() { j.loop(ctx, log, db, c) })
	}
	db.WatchRuns(ctx, log, runsEvery, func(source string) {
		select {
		case asked[source] <- struct{}{}:
		default:
		}
	})
	wg.Wait()
}

type job struct {
	name  string
	every time.Duration
	fn    func(context.Context) (int, error)
}

// runLog garde chaque passage pour le tableau de bord (store.Store).
type runLog interface {
	StartRun(ctx context.Context, source string) (int64, error)
	EndRun(ctx context.Context, id int64, items *int, failure error) error
}

func (j job) runOnce(ctx context.Context, log *slog.Logger, runs runLog) error {
	start := time.Now()
	id, noted := runs.StartRun(ctx, j.name)
	n, err := j.run(ctx)
	if noted == nil {
		items, failure := &n, err
		switch {
		case errors.Is(err, overpass.ErrUnchanged):
			items, failure = nil, nil
		case err != nil && ctx.Err() != nil:
			failure = errors.New("coupée par l'arrêt de l'instance")
		}
		end, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		noted = runs.EndRun(end, id, items, failure)
	}
	if noted != nil && ctx.Err() == nil { // le tableau de bord attendra, pas les données
		log.Warn("passage non noté", "source", j.name, "err", noted)
	}
	if errors.Is(err, overpass.ErrUnchanged) {
		// Rien de neuf à la source : les données en place sont les bonnes.
		metrics.IngestRuns.WithLabelValues(j.name, "ok").Inc()
		metrics.IngestLastSuccess.WithLabelValues(j.name).SetToCurrentTime()
		return nil
	}
	metrics.IngestDuration.WithLabelValues(j.name).Observe(time.Since(start).Seconds())
	if err != nil {
		metrics.IngestRuns.WithLabelValues(j.name, "erreur").Inc()
		log.Error("collecte", "source", j.name, "err", err)
		return fmt.Errorf("%s: %w", j.name, err)
	}
	metrics.IngestRuns.WithLabelValues(j.name, "ok").Inc()
	metrics.IngestRows.WithLabelValues(j.name).Set(float64(n))
	metrics.IngestLastSuccess.WithLabelValues(j.name).SetToCurrentTime()
	log.Info("collecte", "source", j.name, "elements", n, "duree", time.Since(start).Round(time.Millisecond).String())
	return nil
}

func (j job) run(ctx context.Context) (int, error) {
	ctx, cancel := context.WithTimeout(ctx, httpapi.RunTimeout)
	defer cancel()
	return j.fn(ctx)
}

// Attente après un échec, doublée à chaque nouvel échec : une source qui ne répond pas au démarrage
// ne doit pas priver l'app d'un import quotidien jusqu'au lendemain.
const (
	retryFirst = 5 * time.Minute
	retryMax   = time.Hour
)

// runsEvery : délai au plus entre une demande de l'équipe et le début de la collecte.
const runsEvery = 3 * time.Second

// loop lance la collecte tout de suite puis à intervalle régulier, plus tôt après un échec ou si
// l'équipe le demande.
func (j job) loop(ctx context.Context, log *slog.Logger, runs runLog, asked <-chan struct{}) {
	retry := retryFirst
	for {
		wait := j.every
		if j.runOnce(ctx, log, runs) == nil {
			retry = retryFirst
		} else {
			wait = min(retry, j.every)
			retry = min(2*retry, retryMax)
		}
		select {
		case <-ctx.Done():
			return
		case <-asked:
		case <-time.After(wait):
		}
	}
}

// osmBatch : objets d'un extrait convertis à la fois. Assez pour aller vite, sans garder en mémoire
// les étiquettes de tous les parkings de France.
const osmBatch = 10_000

// osmSource : d'où viennent les données d'OpenStreetMap.
type osmSource struct {
	client   *http.Client
	extraits string // adresse des extraits de la France ; vide : Overpass
	overpass string
}

// osmJob importe un thème chaque jour : l'extrait de la France s'il a changé, sinon Overpass, une
// requête par zone. batch : voir overpass.Extract (0 quand les objets se lisent ensemble : une aire
// et ses services, un péage et la sortie voisine).
func osmJob[T any](
	src osmSource, zones []overpass.Zone, name string, batch int,
	convert func([]overpass.Element) []T,
	fetch func(context.Context, *http.Client, string, overpass.Zone) ([]T, error),
	id func(T) string,
	save func(context.Context, []T) error,
) job {
	var etag string // de la dernière version enregistrée
	return job{name, 24 * time.Hour, func(ctx context.Context) (int, error) {
		if src.extraits == "" {
			items, err := collect(zones, func(z overpass.Zone) ([]T, error) { return fetch(ctx, src.client, src.overpass, z) }, id)
			if err != nil {
				return 0, err
			}
			return len(items), save(ctx, items)
		}
		var items []T
		next, err := overpass.Extract(ctx, src.client, src.extraits+"/"+name+".ndjson.gz", etag, batch, func(els []overpass.Element) {
			items = append(items, convert(els)...)
		})
		if err != nil {
			return 0, err
		}
		if err := save(ctx, items); err != nil {
			return 0, err
		}
		etag = next
		return len(items), nil
	}}
}

// zonesFor : un département par requête Overpass (découpe exacte), à défaut la boîte.
func zonesFor(deps []overpass.Departement, box overpass.BBox) []overpass.Zone {
	if len(deps) > 0 {
		zones := make([]overpass.Zone, len(deps))
		for i, d := range deps {
			zones[i] = d
		}
		return zones
	}
	if overpass.Empty(box) {
		return nil
	}
	return []overpass.Zone{box}
}

// collect interroge les zones l'une après l'autre (Overpass n'accorde qu'une requête à la fois)
// et fusionne sans doublon : un parking à cheval sur deux départements revient deux fois. Une
// zone en échec fait échouer l'import entier : les données de la veille restent en place.
func collect[T any](zones []overpass.Zone, fetch func(overpass.Zone) ([]T, error), id func(T) string) ([]T, error) {
	seen := make(map[string]struct{})
	var out []T
	for _, z := range zones {
		items, err := fetch(z)
		if err != nil {
			return nil, fmt.Errorf("%v: %w", z, err)
		}
		for _, it := range items {
			k := id(it)
			if _, dup := seen[k]; dup {
				continue
			}
			seen[k] = struct{}{}
			out = append(out, it)
		}
	}
	return out, nil
}

func parseBBox(s string) (irve.BBox, error) {
	if s == "" {
		return irve.BBox{}, nil
	}
	p := strings.Split(s, ",")
	if len(p) != 4 {
		return irve.BBox{}, errors.New("format attendu : minLon,minLat,maxLon,maxLat")
	}
	var v [4]float64
	for i := range p {
		f, err := strconv.ParseFloat(strings.TrimSpace(p[i]), 64)
		if err != nil {
			return irve.BBox{}, err
		}
		v[i] = f
	}
	return irve.BBox{MinLon: v[0], MinLat: v[1], MaxLon: v[2], MaxLat: v[3]}, nil
}

// parsePrefixes lit « 10.42.0.0/16, 10.43.0.0/16 » ; une adresse seule vaut pour elle-même.
func parsePrefixes(s string) ([]netip.Prefix, error) {
	var out []netip.Prefix
	for _, x := range splitList(s) {
		if !strings.Contains(x, "/") {
			a, err := netip.ParseAddr(x)
			if err != nil {
				return nil, err
			}
			out = append(out, netip.PrefixFrom(a, a.BitLen()))
			continue
		}
		p, err := netip.ParsePrefix(x)
		if err != nil {
			return nil, err
		}
		out = append(out, p.Masked())
	}
	return out, nil
}

func splitList(s string) []string {
	var out []string
	for _, x := range strings.Split(s, ",") {
		if x = strings.TrimSpace(x); x != "" {
			out = append(out, x)
		}
	}
	return out
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// timetableJob lit les horaires du tram et des bus (quelques Mo en mémoire). Les noms accentués
// viennent d'OpenStreetMap : sans eux, ceux du GTFS (en capitales) restent.
func timetableJob(log *slog.Logger, client *http.Client, url, osmURL string, into *atomic.Pointer[transit.Timetable]) job {
	return job{"transports", 24 * time.Hour, func(ctx context.Context) (int, error) {
		tt, err := transit.Fetch(ctx, client, url)
		if err != nil {
			return 0, err
		}
		if osm, err := tt.FetchNames(ctx, client, osmURL); err != nil {
			log.Warn("noms des arrêts", "err", err)
		} else {
			log.Info("noms des arrêts", "renommes", tt.Rename(osm))
		}
		into.Store(tt)
		return len(tt.Stops), nil
	}}
}

// roadEventSet : derniers événements lus et l'heure de la lecture.
type roadEventSet struct {
	items []rrn.Event
	at    time.Time
}

const roadEventsMaxAge = time.Hour

// loadRealtime lit le temps réel (GTFS-RT) toutes les 30 s ; un flux en échec n'efface pas le
// précédent, que Plan ignore de lui-même passé quelques minutes.
func loadRealtime(ctx context.Context, log *slog.Logger, url string, into *atomic.Pointer[transit.Realtime]) {
	client := &http.Client{Timeout: 10 * time.Second}
	failures := 0
	for {
		rt, err := transit.FetchRealtime(ctx, client, url)
		if err != nil {
			if failures++; failures == 1 || failures%20 == 0 {
				log.Warn("temps réel tram et bus", "err", err, "echecs", failures)
			}
			metrics.IngestRuns.WithLabelValues("temps_reel", "erreur").Inc()
		} else {
			failures = 0
			into.Store(rt)
			metrics.IngestRuns.WithLabelValues("temps_reel", "ok").Inc()
			metrics.IngestLastSuccess.WithLabelValues("temps_reel").SetToCurrentTime()
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(30 * time.Second):
		}
	}
}

// registerPoolMetrics expose le pool PostgreSQL : un pool saturé (acquisitions qui attendent)
// explique une API lente avant que la base elle-même ne le soit.
func registerPoolMetrics(db *store.Store) {
	gauge := func(name, help string, v func() float64) {
		prometheus.MustRegister(prometheus.NewGaugeFunc(prometheus.GaugeOpts{Name: name, Help: help}, v))
	}
	counter := func(name, help string, v func() float64) {
		prometheus.MustRegister(prometheus.NewCounterFunc(prometheus.CounterOpts{Name: name, Help: help}, v))
	}
	gauge("zelo_db_pool_acquired_conns", "Connexions PostgreSQL en cours d'utilisation.",
		func() float64 { return float64(db.PoolStat().AcquiredConns()) })
	gauge("zelo_db_pool_idle_conns", "Connexions PostgreSQL ouvertes et libres.",
		func() float64 { return float64(db.PoolStat().IdleConns()) })
	gauge("zelo_db_pool_max_conns", "Taille maximale du pool PostgreSQL.",
		func() float64 { return float64(db.PoolStat().MaxConns()) })
	counter("zelo_db_pool_empty_acquire_total", "Acquisitions qui ont dû attendre une connexion libre.",
		func() float64 { return float64(db.PoolStat().EmptyAcquireCount()) })
	counter("zelo_db_pool_acquire_wait_seconds_total", "Temps total passé à attendre une connexion.",
		func() float64 { return db.PoolStat().AcquireDuration().Seconds() })
}

// matchBooths : tous les postes, avec leur gare quand on la connaît, et la liste des autres.
func matchBooths(booths []toll.Booth) ([]store.TollPoint, []string) {
	points := make([]store.TollPoint, 0, len(booths))
	var unmatched []string
	for _, b := range booths {
		p := store.TollPoint{ID: b.ID, Lat: b.Lat, Lon: b.Lon}
		if g, ok := toll.Match(b); ok {
			p.Gare = g.Name
		} else {
			label := b.Name
			if label == "" {
				label = "sortie " + b.Exit + " " + b.ExitName
			}
			unmatched = append(unmatched, b.ID+" « "+strings.TrimSpace(label)+" »")
		}
		points = append(points, p)
	}
	return points, unmatched
}

// voterKeyFrom : la clé des empreintes (ADR 0023). Vide, les empreintes des IP se retrouvent par
// force brute ; c'est toléré en local, refusé derrière le tunnel (API publique).
func voterKeyFrom(env string, public bool) ([]byte, error) {
	key, err := hex.DecodeString(env)
	switch {
	case err != nil || len(key) > 0 && len(key) < 32:
		return nil, errors.New("VOTER_KEY : 32 octets au moins, en hexadécimal (openssl rand -hex 32)")
	case len(key) == 0 && public:
		return nil, errors.New("VOTER_KEY obligatoire avec TRUST_PROXY=true (API publique) : openssl rand -hex 32 dans infra/.env (ADR 0023)")
	}
	return key, nil
}

// healthcheck : 0 si /healthz répond 200 (API et base joignables).
func healthcheck(addr string) error {
	_, port, err := net.SplitHostPort(addr)
	if err != nil {
		return err
	}
	c := &http.Client{Timeout: 3 * time.Second}
	res, err := c.Get("http://127.0.0.1:" + port + "/healthz")
	if err != nil {
		return err
	}
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("healthz : HTTP %d", res.StatusCode)
	}
	return nil
}
