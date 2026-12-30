// Package metrics expose les mesures Prometheus de l'API (lues par Grafana).
package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var (
	// WeatherCalls : appels à Open-Meteo depuis minuit (heure de Paris), face au quota gratuit (#370).
	WeatherCalls = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "zelo_open_meteo_calls_today",
		Help: "Appels à Open-Meteo depuis minuit, heure de Paris (offre gratuite : 10 000 par jour).",
	})

	IngestRuns = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "zelo_ingest_runs_total",
		Help: "Collectes de données ouvertes, par source et résultat.",
	}, []string{"source", "result"})

	IngestRows = promauto.NewGaugeVec(prometheus.GaugeOpts{
		Name: "zelo_ingest_rows",
		Help: "Nombre d'éléments lus lors de la dernière collecte réussie.",
	}, []string{"source"})

	IngestDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "zelo_ingest_duration_seconds",
		Help:    "Durée d'une collecte (téléchargement + enregistrement).",
		Buckets: []float64{0.5, 1, 2, 5, 10, 30, 60, 120},
	}, []string{"source"})

	IngestLastSuccess = promauto.NewGaugeVec(prometheus.GaugeOpts{
		Name: "zelo_ingest_last_success_timestamp_seconds",
		Help: "Heure de la dernière collecte réussie (pour alerter si les données vieillissent).",
	}, []string{"source"})

	// Ruptures de carburant en cours (stations × carburants), à chaque collecte.
	FuelOutages = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "zelo_fuel_outages",
		Help: "Carburants en rupture de stock, toutes stations confondues, à la dernière collecte.",
	})

	// Divisée par jour dans Grafana (increase sur 1 j) : la taille réelle de l'historique (ADR 0020).
	ChargeHistoryRows = promauto.NewCounter(prometheus.CounterOpts{
		Name: "zelo_charge_history_rows_total",
		Help: "Changements d'état de bornes ajoutés à l'historique.",
	})

	// Le disque de la VM porte tout : ces deux tailles disent si c'est la base qui grossit, et si c'est
	// l'historique des bornes (ADR 0032).
	DBBytes = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "zelo_db_size_bytes",
		Help: "Taille de la base sur le disque.",
	})
	ChargeHistoryBytes = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "zelo_charge_history_size_bytes",
		Help: "Taille de l'historique des bornes sur le disque, index compris.",
	})

	// Durée d'un état de borne avant qu'il change, sur 30 jours : de quoi recaler les demi-vies du
	// moteur de confiance (ADR 0022).
	ChargeStateDuration = promauto.NewGaugeVec(prometheus.GaugeOpts{
		Name: "zelo_charge_state_duration_seconds",
		Help: "Durée médiane (quantile=0.5) et 9e décile (0.9) des épisodes terminés d'un état de borne, sur 30 jours.",
	}, []string{"state", "quantile"})
	ChargeStateEpisodes = promauto.NewGaugeVec(prometheus.GaugeOpts{
		Name: "zelo_charge_state_episodes",
		Help: "Épisodes terminés d'un état de borne sur 30 jours, base de zelo_charge_state_duration_seconds.",
	}, []string{"state"})

	// Part de l'IPv4 dans le temps réel : derrière un CGNAT, beaucoup de conducteurs par /24 (#297).
	LiveConnections = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "zelo_live_connections_total",
		Help: "Connexions au flux temps réel acceptées, par famille d'adresse du client.",
	}, []string{"family"})

	Reports = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "zelo_reports_total",
		Help: "Signalements reçus, par type.",
	}, []string{"kind"})

	Leader = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "zelo_collector_leader",
		Help: "1 si cette instance fait les collectes (verrou PostgreSQL), 0 sinon.",
	})

	ValhallaTileset = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "zelo_valhalla_tileset_timestamp_seconds",
		Help: "Date de construction du graphe chargé par Valhalla (tileset_last_modified).",
	})

	Votes = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "zelo_report_votes_total",
		Help: "Votes sur les signalements (up=true : toujours là).",
	}, []string{"up"})

	ChargeChecks = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "zelo_charge_checks_total",
		Help: "Preuves terrain enregistrées sur les points de charge, par type (ADR 0022).",
	}, []string{"kind"})

	// Requêtes HTTP par route déclarée (« GET /v1/route »), jamais par URL : cardinalité bornée.
	HTTPRequests = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "zelo_http_requests_total",
		Help: "Requêtes HTTP, par route et code de réponse.",
	}, []string{"route", "code"})

	HTTPDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "zelo_http_request_duration_seconds",
		Help:    "Durée de traitement d'une requête HTTP (hors flux temps réel).",
		Buckets: []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5},
	}, []string{"route"})

	Routes = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "zelo_routes_total",
		Help: "Calculs d'itinéraire, par mode et résultat (ok, hors_zone, sans_itineraire, erreur).",
	}, []string{"mode", "result"})

	RouteDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "zelo_route_duration_seconds",
		Help:    "Temps de calcul d'un itinéraire par Valhalla.",
		Buckets: []float64{0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5},
	}, []string{"mode"})

	LiveDropped = promauto.NewCounter(prometheus.CounterOpts{
		Name: "zelo_live_dropped_total",
		Help: "Clients du flux temps réel déconnectés car trop lents à lire.",
	})

	LiveRejected = promauto.NewCounter(prometheus.CounterOpts{
		Name: "zelo_live_rejected_total",
		Help: "Connexions au flux temps réel refusées (instance pleine ou à l'arrêt).",
	})

	// Signalement enregistré → reçu par l'instance qui le pousse aux clients (objectif : 2 s au 95e
	// centile, infra/objectifs-de-service.md).
	LiveDelay = promauto.NewHistogram(prometheus.HistogramOpts{
		Name:    "zelo_live_delay_seconds",
		Help:    "Délai entre l'enregistrement d'un événement temps réel et sa réception par l'API qui le diffuse.",
		Buckets: []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5},
	})

	LiveReconnects = promauto.NewCounter(prometheus.CounterOpts{
		Name: "zelo_live_listen_reconnects_total",
		Help: "Reconnexions de l'écoute PostgreSQL (LISTEN) du flux temps réel.",
	})

	// Une collecte peut réussir sur un fichier figé : transport.data.gouv.fr tourne en équipe
	// réduite depuis le printemps 2026. Seule l'heure de l'état le plus récent dit si les bornes
	// bougent encore.
	ChargeNewestStatus = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "zelo_irve_dynamic_newest_timestamp_seconds",
		Help: "Heure de l'état de borne le plus récent du flux IRVE dynamique, à la dernière collecte.",
	})
)
