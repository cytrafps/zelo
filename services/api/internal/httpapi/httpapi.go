// Package httpapi expose l'API REST et le flux temps réel (WebSocket).
package httpapi

import (
	"cmp"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"net/netip"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/coder/websocket"
	"golang.org/x/time/rate"

	"github.com/cytrafps/zelo/services/api/internal/activity"
	"github.com/cytrafps/zelo/services/api/internal/closure"
	"github.com/cytrafps/zelo/services/api/internal/departement"
	"github.com/cytrafps/zelo/services/api/internal/evdata"
	"github.com/cytrafps/zelo/services/api/internal/junction"
	"github.com/cytrafps/zelo/services/api/internal/lieu"
	"github.com/cytrafps/zelo/services/api/internal/live"
	"github.com/cytrafps/zelo/services/api/internal/metrics"
	"github.com/cytrafps/zelo/services/api/internal/reserve"
	"github.com/cytrafps/zelo/services/api/internal/route"
	"github.com/cytrafps/zelo/services/api/internal/rrn"
	"github.com/cytrafps/zelo/services/api/internal/store"
	"github.com/cytrafps/zelo/services/api/internal/tarif"
	"github.com/cytrafps/zelo/services/api/internal/toll"
	"github.com/cytrafps/zelo/services/api/internal/transit"
	"github.com/cytrafps/zelo/services/api/internal/trust"
	"github.com/cytrafps/zelo/services/api/internal/vehicule"
	"github.com/cytrafps/zelo/services/api/internal/vigilance"
	"github.com/cytrafps/zelo/services/api/internal/vma"
	"github.com/cytrafps/zelo/services/api/internal/weather"
	"github.com/cytrafps/zelo/services/api/internal/zfe"
)

const (
	maxResults = 500
	maxSpanDeg = 1.0 // une requête couvre au plus ~110 km de côté
)

// ReportTTL fixe la durée de vie de chaque type de signalement (V4, maquette signaler).
// Jamais le mot « radar » ni « police » : un contrôle se signale en zone de danger (ADR 0027).
var ReportTTL = map[string]time.Duration{
	"accident":         time.Hour,
	"bouchon":          30 * time.Minute,
	"travaux":          24 * time.Hour,
	"zone_danger":      time.Hour, // chaque confirmation la prolonge
	"danger":           30 * time.Minute,
	"objet":            30 * time.Minute,
	"vehicule":         30 * time.Minute,
	"vehicule_bascote": 30 * time.Minute,
	"nid":              7 * 24 * time.Hour, // montré après 2 confirmations
	"animal":           20 * time.Minute,
	"feu":              4 * time.Hour,
	"route_fermee":     6 * time.Hour,
	"voie":             2 * time.Hour,
	"meteo":            2 * time.Hour,
	"verglas":          3 * time.Hour,
	"inondation":       12 * time.Hour,
	"neige":            6 * time.Hour,
	"brouillard":       2 * time.Hour,
	"place_liberee":    10 * time.Minute,
	"borne_hs":         48 * time.Hour,
	"borne_bloquee":    time.Hour,
	"station_sec":      6 * time.Hour,
	"obstacle":         time.Hour, // V3 : les apps déjà installées l'envoient encore
}

// zoneLength : longueur minimale d'une section de zone de danger selon la route (protocole AFFTAC
// 2011). Route inconnue : celle de l'autoroute, la seule qui respecte le protocole partout.
var zoneLength = map[string]int{"autoroute": route.ZoneMotorway, "horsAgglo": route.ZoneRural, "agglo": route.ZoneTown}

type Store interface {
	Ping(context.Context) error
	FuelStations(context.Context, store.BBox, int) ([]store.FuelStation, error)
	FuelTrend(ctx context.Context, b store.BBox, fuel string, days int) ([]store.FuelDay, error)
	ChargeStations(context.Context, store.BBox, int) ([]store.ChargeStation, error)
	ChargePoints(ctx context.Context, stationID string) ([]store.ChargePoint, error)
	AddCheck(ctx context.Context, pointID string, kind trust.Kind, v store.Voter) (station string, created bool, err error)
	Parkings(ctx context.Context, b store.BBox, limit int, vehicle string) ([]store.Parking, error)
	Places(ctx context.Context, q lieu.Query, lat, lon float64, limit int) ([]store.Place, error)
	ControlsAlong(ctx context.Context, line [][2]float64, within float64) ([]junction.Control, error)
	TollPointsAlong(ctx context.Context, line [][2]float64, within float64) ([]store.TollPoint, error)
	AreasAlong(ctx context.Context, line [][2]float64, within float64) ([]store.AreaOnRoute, error)
	SpeedSignsAlong(ctx context.Context, line [][2]float64, within float64) ([]vma.Sign, error)
	Reports(context.Context, store.BBox, int) ([]store.Report, error)
	AddReport(ctx context.Context, in store.NewReport, voter store.Voter) (store.Report, bool, error)
	AddOccultation(ctx context.Context, o store.Occultation) (int64, error)
	Occultations(context.Context) ([]store.ActiveOccultation, error)
	LiftOccultation(ctx context.Context, id int64, author string) error
	AllReports(ctx context.Context, limit int) ([]store.Report, error)
	RemoveReport(ctx context.Context, id int64, author string) error
	RequestRun(ctx context.Context, source, author string) error
	Actions(ctx context.Context, limit int) ([]store.Action, error)
	OpenSession(ctx context.Context, secret string, account int64, ttl time.Duration) error
	Session(ctx context.Context, secret string) (account int64, err error)
	CloseSession(ctx context.Context, secret string) error
	LastSeen(context.Context) (map[int64]time.Time, error)
	Sources(ctx context.Context, names []string, runs int) ([]store.SourceState, error)
	LateSpans(ctx context.Context, since time.Time, limits map[string]time.Duration) ([]store.Late, error)
	Activity(ctx context.Context, since time.Time) ([]activity.Slot, error)
	Vote(ctx context.Context, id int64, voter store.Voter, up bool, ttl func(kind string) time.Duration) (store.Report, bool, error)
}

type Config struct {
	// TrustProxy : les proxys de confiance sont des Cloudflare Tunnel (cloudflared), qui écrasent
	// toujours CF-Connecting-IP. L'en-tête n'est lu que pour une connexion venue de TrustedProxies :
	// d'ailleurs (port publié sur le réseau local), un client choisirait son IP.
	TrustProxy bool
	// TrustedProxies : adresses des proxys de confiance (Traefik dans le cluster, cloudflared dans
	// Compose). Sans TrustProxy, l'IP cliente est lue dans X-Forwarded-For, jamais dans
	// CF-Connecting-IP, que Traefik laisse passer tel quel.
	TrustedProxies []netip.Prefix
	// OriginPatterns autorisés pour le WebSocket depuis un navigateur (tableau de bord web).
	OriginPatterns []string
	// Router calcule les itinéraires (Valhalla) ; nil : /v1/route répond 503.
	Router Router
	// Roads recale les dernières positions sur la carte (Valhalla) ; nil : /v1/road répond 503.
	Roads Roads
	// Transit : horaires du tram et des bus en vigueur (rechargés chaque jour) ; nil ou nil renvoyé : aucun parking relais proposé.
	Transit func() *transit.Timetable
	// Realtime : dernier flux temps réel lu ; nil : horaires théoriques.
	Realtime func() *transit.Realtime
	// Closures : rues fermées publiées dans DiaLog (rechargées chaque jour) ; nil : aucune.
	Closures func() []closure.Closure
	// RoadEvents : événements des routes nationales publiés par Bison Futé (relus toutes les
	// 10 min, ADR 0019) ; nil : aucun.
	RoadEvents func() []rrn.Event
	// Dangers : liste publique convertie en zones de danger le long des trajets (relue chaque jour,
	// ADR 0027) ; nil : aucune.
	Dangers func() []route.DangerSite
	// Zones : zones à faibles émissions de la base nationale (rechargées chaque jour) ; nil : aucune.
	Zones func() []zfe.Zone
	// Zone : zone couverte (celle du graphe routier) ; la météo n'est servie que dedans. Vide : partout.
	Zone store.BBox
	// ZoneDepartements : départements couverts (codes INSEE) ; s'ils sont donnés, ils décident à la
	// place de la boîte Zone, qui déborde d'une région sur l'autre.
	ZoneDepartements []string
	// ZoneNom : la zone dite à l'utilisateur (« le Grand Est et les Hauts-de-France ») ; vide : rien.
	ZoneNom string
	// Admins : l'équipe, un jeton par personne (Authorization: Bearer). Sans jeton ni Login, les
	// points d'entrée d'administration n'existent pas (404).
	Admins []Admin
	// Login : la connexion avec un compte GitHub (ADR 0035) ; nil : jetons seulement.
	Login *Login
	// Sources : les collectes que l'équipe suit et peut relancer.
	Sources []Source
	// Activity compte les trajets et les pannes de cette instance (ADR 0034) ; nil : rien n'est compté.
	Activity *activity.Counter
	// Version : l'image en ligne (sha-abc1234).
	Version string
	// MapBuilt : date de construction de la carte des routes ; nil : pas de Valhalla.
	MapBuilt func(context.Context) (time.Time, error)
	// WeatherPerDay : appels à Open-Meteo permis par jour.
	WeatherPerDay int
	// VoterKey : clé des empreintes d'appareil et de réseau (ADR 0023) ; vide : SHA-256 sans clé.
	VoterKey []byte
	// Weather : prévision au quart d'heure (Open-Meteo, en cache) ; nil : pas de météo.
	Weather *weather.Cache[[]weather.Slot]
	// Conditions : le temps qu'il fait maintenant (Open-Meteo, en cache) ; nil : pas de conditions.
	Conditions *weather.Cache[weather.Conditions]
	// Vigilance : dernière carte de Météo-France, lue pour le département du point ; nil : pas de
	// clé, pas de vigilance.
	Vigilance func() *vigilance.Map
	// Vehicules : fiche d'un modèle d'après les cases K et D.2 de la carte grise ; nil : indisponible.
	Vehicules Vehicules
	// Now : l'heure courante ; nil : time.Now. Les tests la figent sur la semaine de leurs horaires.
	Now func() time.Time
}

func (a *API) now() time.Time {
	if a.cfg.Now != nil {
		return a.cfg.Now()
	}
	return time.Now()
}

// Vehicules retrouve un modèle de voiture (vehicule.Client, ADR 0038).
type Vehicules interface {
	Chercher(ctx context.Context, k, d2 string) (*vehicule.Fiche, error)
}

type Router interface {
	Routes(ctx context.Context, from, to route.Point, mode route.Mode, opts route.Options) ([]route.Route, error)
}

// Roads : la route sous la voiture d'après la carte (ADR 0016).
type Roads interface {
	Road(ctx context.Context, pts []route.Point) (route.Road, error)
}

type API struct {
	store   Store
	hub     *live.Hub
	log     *slog.Logger
	cfg     Config
	started time.Time
	limiter *ipLimiter // création de signalements
	votes   *ipLimiter // votes, plus fréquents
	checks  *ipLimiter // « elle marche ? » et preuves de la caméra
	routes  *ipLimiter // itinéraires (recalculés en roulant)
	search  *ipLimiter // recherche de lieux : une requête à chaque pause dans la frappe
	reads   *ipLimiter // lectures coûteuses : météo (appel Open-Meteo), tendance des prix, relais
	logins  *ipLimiter // connexions de l'équipe : chacune appelle GitHub
	sockets *connLimiter
}

func New(s Store, hub *live.Hub, log *slog.Logger, cfg Config) http.Handler {
	a := &API{store: s, hub: hub, log: log, cfg: cfg, started: time.Now(),
		limiter: newIPLimiter(rate.Every(12*time.Second), 5),
		votes:   newIPLimiter(rate.Every(3*time.Second), 10),
		checks:  newIPLimiter(rate.Every(3*time.Second), 10),
		routes:  newIPLimiter(rate.Every(time.Second), 20),
		search:  newIPLimiter(rate.Every(time.Second/3), 30),
		reads:   newIPLimiter(rate.Every(time.Second), 30),
		logins:  newIPLimiter(rate.Every(10*time.Second), 10),
		sockets: &connLimiter{max: maxSocketsPerNet, open: map[string]int{}}}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("ok")) })
	mux.HandleFunc("GET /healthz", a.health)
	mux.HandleFunc("GET /v1/fuel-stations", a.fuelStations)
	mux.HandleFunc("GET /v1/fuel-trend", a.fuelTrend)
	mux.HandleFunc("GET /v1/charge-stations", a.chargeStations)
	mux.HandleFunc("GET /v1/charge-stations/{id}/points", a.chargePoints)
	mux.HandleFunc("POST /v1/confirmations", a.addConfirmation)
	mux.HandleFunc("GET /v1/parkings", a.parkings)
	mux.HandleFunc("GET /v1/places", a.places)
	mux.HandleFunc("GET /v1/reports", a.reports)
	mux.HandleFunc("POST /v1/reports", a.addReport)
	mux.HandleFunc("POST /v1/reports/{id}/votes", a.vote)
	mux.HandleFunc("GET /v1/live", a.liveFeed)
	mux.HandleFunc("OPTIONS /v1/admin/", a.preflight)
	mux.HandleFunc("GET /v1/admin/login", a.login)
	mux.HandleFunc("GET /v1/admin/callback", a.loginDone)
	mux.HandleFunc("GET /v1/admin/session", a.admin(a.session))
	mux.HandleFunc("DELETE /v1/admin/session", a.admin(a.logout))
	mux.HandleFunc("GET /v1/admin/occultations", a.admin(a.occultations))
	mux.HandleFunc("POST /v1/admin/occultations", a.admin(a.addOccultation))
	mux.HandleFunc("DELETE /v1/admin/occultations/{id}", a.admin(a.liftOccultation))
	mux.HandleFunc("GET /v1/admin/reports", a.admin(a.allReports))
	mux.HandleFunc("DELETE /v1/admin/reports/{id}", a.admin(a.removeReport))
	mux.HandleFunc("POST /v1/admin/sources/{source}/runs", a.admin(a.requestRun))
	mux.HandleFunc("GET /v1/admin/actions", a.admin(a.actions))
	mux.HandleFunc("GET /v1/admin/sources", a.admin(a.sources))
	mux.HandleFunc("GET /v1/admin/activity", a.admin(a.activity))
	mux.HandleFunc("GET /v1/admin/server", a.admin(a.server))
	mux.HandleFunc("GET /v1/route", a.route)
	mux.HandleFunc("GET /v1/durations", a.durations)
	mux.HandleFunc("POST /v1/road", a.road)
	mux.HandleFunc("GET /v1/park-ride", a.parkRide)
	mux.HandleFunc("GET /v1/zfe", a.zfe)
	mux.HandleFunc("GET /v1/closures", a.closures)
	mux.HandleFunc("GET /v1/road-events", a.roadEvents)
	mux.HandleFunc("GET /v1/weather", a.weather)
	mux.HandleFunc("GET /v1/conditions", a.conditions)
	mux.HandleFunc("POST /v1/route/conditions", a.routeConditions)
	mux.HandleFunc("GET /v1/ev-models", evModels)
	mux.HandleFunc("GET /v1/vehicules", a.vehicules)
	mux.HandleFunc("GET /v1/zone", a.zone)
	mux.HandleFunc("GET /v1/carte/style", styleCarte)
	return compress(instrument(mux, cfg.Activity))
}

// instrument compte chaque requête par route déclarée et mesure sa durée. Le flux temps réel,
// ouvert pendant des heures, est compté mais pas chronométré. Une URL inconnue est rangée
// sous « autre » : un robot qui balaie des chemins ne crée pas de nouvelles séries.
func instrument(mux *http.ServeMux, counter *activity.Counter) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		mux.ServeHTTP(rec, r)
		route := r.Pattern
		if route == "" {
			route = "autre"
		}
		metrics.HTTPRequests.WithLabelValues(route, strconv.Itoa(rec.status)).Inc()
		if r.Context().Err() == nil { // le client est parti : ni un trajet rendu, ni une panne
			counter.Add(countsOf(route, rec.status, time.Since(start)))
		}
		if route != "GET /v1/live" {
			metrics.HTTPDuration.WithLabelValues(route).Observe(time.Since(start).Seconds())
		}
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

// Unwrap laisse http.ResponseController (et le passage en WebSocket) atteindre la connexion.
func (s *statusRecorder) Unwrap() http.ResponseWriter { return s.ResponseWriter }

func (a *API) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := a.store.Ping(ctx); err != nil {
		http.Error(w, "base de données injoignable", http.StatusServiceUnavailable)
		return
	}
	w.Write([]byte("ok"))
}

func (a *API) fuelStations(w http.ResponseWriter, r *http.Request) {
	list(a, w, r, a.store.FuelStations, 60)
}

var fuels = map[string]bool{"Gazole": true, "SP95": true, "SP98": true, "E10": true, "E85": true, "GPLc": true}

// fuelTrend : GET /v1/fuel-trend?bbox=…&fuel=E10[&days=30] — prix moyen, min et max par jour.
func (a *API) fuelTrend(w http.ResponseWriter, r *http.Request) {
	if !a.reads.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, réessaie dans un instant")
		return
	}
	q := r.URL.Query()
	fuel := q.Get("fuel")
	if !fuels[fuel] {
		httpError(w, http.StatusBadRequest, "fuel : Gazole, SP95, SP98, E10, E85 ou GPLc")
		return
	}
	days := 30
	if v := q.Get("days"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 35 {
			httpError(w, http.StatusBadRequest, "days : entre 1 et 35")
			return
		}
		days = n
	}
	list(a, w, r, func(ctx context.Context, b store.BBox, _ int) ([]store.FuelDay, error) {
		return a.store.FuelTrend(ctx, b, fuel, days)
	}, 600)
}

func (a *API) chargeStations(w http.ResponseWriter, r *http.Request) {
	list(a, w, r, a.store.ChargeStations, 60)
}

// chargePoints : GET /v1/charge-stations/{id}/points — chaque point avec ce qu'en dit le moteur
// de confiance : probabilité qu'il soit libre, qu'il marche, nombre de preuves, dernière preuve.
func (a *API) chargePoints(w http.ResponseWriter, r *http.Request) {
	points, err := a.store.ChargePoints(r.Context(), r.PathValue("id"))
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	if len(points) == 0 {
		httpError(w, http.StatusNotFound, "station inconnue")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=60")
	writeJSON(w, http.StatusOK, map[string]any{"items": points})
}

// parking : un parking OSM, avec ses tarifs quand ils ont été relevés, et la plateforme où il se
// réserve à l'avance s'il y en a une.
type parking struct {
	store.Parking
	Tariff  *tarif.Summary   `json:"tariff"`
	Booking *reserve.Booking `json:"booking"`
}

func withExtras(p store.Parking) parking { return parking{p, tarif.For(p.ID), reserve.For(p.ID)} }

// parkings : GET /v1/parkings?bbox=…[&vehicle=car|moto|bike] (voiture par défaut).
func (a *API) parkings(w http.ResponseWriter, r *http.Request) {
	vehicle := cmp.Or(r.URL.Query().Get("vehicle"), "car")
	if vehicle != "car" && vehicle != "moto" && vehicle != "bike" {
		httpError(w, http.StatusBadRequest, "vehicle : car, moto ou bike")
		return
	}
	list(a, w, r, func(ctx context.Context, b store.BBox, limit int) ([]parking, error) {
		ps, err := a.store.Parkings(ctx, b, limit, vehicle)
		out := make([]parking, len(ps))
		for i, p := range ps {
			out[i] = withExtras(p)
		}
		return out, err
	}, 300) // données OSM rafraîchies une fois par jour
}

// maxPlaces : une page de résultats. maxQuery : au-delà, ce n'est plus une recherche.
const (
	maxPlaces = 30
	maxQuery  = 80
)

// places : GET /v1/places?near=lat,lon&q=texte ou &category=manger — les restaurants, commerces et
// services les plus proches, partout en France. Le texte tapé n'est ni gardé ni journalisé.
func (a *API) places(w http.ResponseWriter, r *http.Request) {
	if !a.search.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, réessaie dans un instant")
		return
	}
	v := r.URL.Query()
	p, err := parsePoint(v.Get("near"))
	if err != nil {
		httpError(w, http.StatusBadRequest, "attendu : near=lat,lon")
		return
	}
	if utf8.RuneCountInString(v.Get("q")) > maxQuery {
		httpError(w, http.StatusBadRequest, "q : 80 caractères au plus")
		return
	}
	q := lieu.Parse(v.Get("q"))
	if c := v.Get("category"); c != "" {
		if !lieu.Categories[c] {
			httpError(w, http.StatusBadRequest, "category inconnue")
			return
		}
		q = lieu.Query{Category: c}
	}
	if q.Empty() {
		httpError(w, http.StatusBadRequest, "attendu : q=texte ou category")
		return
	}
	items, err := a.store.Places(r.Context(), q, p.Lat, p.Lon, maxPlaces)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	if items == nil {
		items = []store.Place{}
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (a *API) reports(w http.ResponseWriter, r *http.Request) {
	list(a, w, r, a.store.Reports, 0)
}

// zfe : GET /v1/zfe?bbox=… — zones à faibles émissions qui touchent la zone, en vigueur ou à
// venir. L'app décide selon la vignette du conducteur, qui ne quitte pas le téléphone.
func (a *API) zfe(w http.ResponseWriter, r *http.Request) {
	b, err := parseBBox(r.URL.Query().Get("bbox"))
	if err != nil {
		httpError(w, http.StatusBadRequest, err.Error())
		return
	}
	items := []zfe.Zone{}
	if a.cfg.Zones != nil {
		today := time.Now().In(transit.Paris).Format(time.DateOnly)
		for _, z := range a.cfg.Zones() {
			if (z.To == "" || z.To >= today) && zoneTouches(z, b) {
				items = append(items, z)
			}
		}
	}
	w.Header().Set("Cache-Control", "public, max-age=3600")
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// weather : GET /v1/weather?at=lat,lon[&time=<secondes Unix>] — pluie et froid à l'heure
// d'arrivée (maintenant par défaut), et la vigilance Météo-France du département couvert
// (Zelo couvre la Marne : un seul département). La météo n'est qu'un conseil : sans prévision, outlook
// vaut null plutôt qu'une erreur.
func (a *API) weather(w http.ResponseWriter, r *http.Request) {
	if !a.reads.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, réessaie dans un instant")
		return
	}
	p, err := parsePoint(r.URL.Query().Get("at"))
	if err != nil {
		httpError(w, http.StatusBadRequest, "attendu : at=lat,lon")
		return
	}
	at := time.Now()
	if s := r.URL.Query().Get("time"); s != "" {
		sec, err := strconv.ParseInt(s, 10, 64)
		if err != nil {
			httpError(w, http.StatusBadRequest, "time attendu en secondes Unix")
			return
		}
		at = time.Unix(sec, 0)
	}
	var out *weather.Outlook
	// Hors de la zone couverte, pas de prévision : chaque point ailleurs coûterait un appel Open-Meteo.
	if a.cfg.Weather != nil && a.inZone(p) {
		ctx, cancel := context.WithTimeout(r.Context(), 4*time.Second)
		defer cancel()
		slots, err := a.cfg.Weather.Get(ctx, p.Lat, p.Lon)
		if err != nil {
			a.log.Warn("météo", "err", err)
		} else if o, ok := weather.At(slots, at); ok {
			out = &o
		}
	}
	var alert *vigilance.Alert
	// Le département du point, partout en métropole : hors de France (ou outre-mer), pas d'alerte
	// plutôt que celle d'un autre département.
	if dep := departement.At(p.Lat, p.Lon); a.cfg.Vigilance != nil && dep != "" {
		alert = a.cfg.Vigilance().At(dep, at)
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, http.StatusOK, map[string]any{"outlook": out, "vigilance": alert})
}

// conditions : GET /v1/conditions?at=lat,lon — le temps qu'il fait au point (ADR 0016) : code
// météo, visibilité, jour ou nuit, neige, pluie, et des étiquettes (brouillard, neige, pluie,
// nuit). Le téléphone appelle cette route, jamais Open-Meteo : une maille de 2 km coûte un appel
// par quart d'heure, quel que soit le nombre de voitures.
func (a *API) conditions(w http.ResponseWriter, r *http.Request) {
	if !a.reads.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, réessaie dans un instant")
		return
	}
	p, err := parsePoint(r.URL.Query().Get("at"))
	if err != nil {
		httpError(w, http.StatusBadRequest, "attendu : at=lat,lon")
		return
	}
	var out *weather.Conditions
	if a.cfg.Conditions != nil && a.inZone(p) {
		ctx, cancel := context.WithTimeout(r.Context(), 4*time.Second)
		defer cancel()
		if c, err := a.cfg.Conditions.Get(ctx, p.Lat, p.Lon); err != nil {
			a.log.Warn("conditions météo", "err", err)
		} else {
			out = &c
		}
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, http.StatusOK, map[string]any{"conditions": out})
}

// Météo le long d'un trajet (#209) : un point tous les 2 km, 300 km au plus, et un tracé d'au plus
// 20 000 points (≈ 450 Kio de JSON).
const (
	alongStepM     = 2000
	alongMaxM      = 300_000
	alongMaxPoints = 20_000
)

// routeConditions : POST /v1/route/conditions — les tronçons du trajet où la météo est dangereuse
// (brouillard, neige, verglas, pluie forte), lus dans le même cache que /v1/conditions : 100 km
// de route coûtent au plus 50 appels à Open-Meteo par quart d'heure, partagés entre tous les
// conducteurs. Un point sans réponse ne porte aucun danger ; rien n'est gardé.
func (a *API) routeConditions(w http.ResponseWriter, r *http.Request) {
	if !a.routes.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, réessaie dans un instant")
		return
	}
	var in struct {
		Coordinates [][2]float64 `json:"coordinates"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil || len(in.Coordinates) < 2 || len(in.Coordinates) > alongMaxPoints {
		httpError(w, http.StatusBadRequest, fmt.Sprintf(`JSON attendu : {"coordinates": [[lon, lat], …]}, de 2 à %d points (le tracé de /v1/route)`, alongMaxPoints))
		return
	}
	for _, c := range in.Coordinates {
		if !validLatLon(c[1], c[0]) {
			httpError(w, http.StatusBadRequest, "position invalide")
			return
		}
	}
	out := weather.Along{Segments: []weather.Segment{}}
	if a.cfg.Conditions != nil {
		ctx, cancel := context.WithTimeout(r.Context(), 6*time.Second)
		defer cancel()
		inZone := func(lat, lon float64) bool { return a.inZone(route.Point{Lat: lat, Lon: lon}) }
		out = weather.AlongRoute(ctx, in.Coordinates, alongStepM, alongMaxM, inZone, a.cfg.Conditions.Get)
	}
	writeJSON(w, http.StatusOK, out)
}

// inZone : le point est dans la zone couverte (ses départements, sinon Config.Zone) ; sans zone
// configurée, partout.
func (a *API) inZone(p route.Point) bool {
	if len(a.cfg.ZoneDepartements) > 0 {
		return slices.Contains(a.cfg.ZoneDepartements, departement.At(p.Lat, p.Lon))
	}
	z := a.cfg.Zone
	return z == (store.BBox{}) || (p.Lon >= z.MinLon && p.Lon <= z.MaxLon && p.Lat >= z.MinLat && p.Lat <= z.MaxLat)
}

// zone : GET /v1/zone?at=lat,lon — le point est-il dans la zone que Zelo couvre (guidage, bornes,
// parkings) ? Hors zone, l'app le dit au lieu d'une carte vide (maquette etats.html, #361).
func (a *API) zone(w http.ResponseWriter, r *http.Request) {
	p, err := parsePoint(r.URL.Query().Get("at"))
	if err != nil {
		httpError(w, http.StatusBadRequest, "attendu : at=lat,lon")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=3600")
	writeJSON(w, http.StatusOK, map[string]any{"covered": a.inZone(p), "name": a.cfg.ZoneNom})
}

// evModels : GET /v1/ev-models — voitures électriques (Open EV Data), une liste figée à chaque
// version de l'API : l'app la garde en cache et la revalide par ETag.
// vehicules : fiche du modèle désigné par les cases K et D.2 de la carte grise. Ni plaque, ni numéro
// de série, ni titulaire : Normaliser refuse tout ce qui n'a pas la forme d'un numéro de réception.
func (a *API) vehicules(w http.ResponseWriter, r *http.Request) {
	if !a.reads.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, réessaie dans un instant")
		return
	}
	k, d2, err := vehicule.Normaliser(r.URL.Query().Get("k"), r.URL.Query().Get("d2"))
	if err != nil {
		httpError(w, http.StatusBadRequest, "attendu : k (case K de la carte grise, e1*2001/116*0510*25) et d2 (case D.2)")
		return
	}
	if a.cfg.Vehicules == nil {
		httpError(w, http.StatusServiceUnavailable, "fiches véhicule indisponibles")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()
	f, err := a.cfg.Vehicules.Chercher(ctx, k, d2)
	switch {
	case errors.Is(err, vehicule.ErrInconnu):
		httpError(w, http.StatusNotFound, "modèle absent du registre")
		return
	case err != nil:
		a.log.Warn("fiche véhicule", "err", err)
		httpError(w, http.StatusBadGateway, "registre des véhicules injoignable")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	writeJSON(w, http.StatusOK, f)
}

func evModels(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("ETag", evdata.ETag)
	w.Header().Set("Cache-Control", "public, max-age=86400")
	if r.Header.Get("If-None-Match") == evdata.ETag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Write(evdata.JSON)
}

func zoneTouches(z zfe.Zone, b store.BBox) bool {
	for _, poly := range z.Rings {
		for _, ring := range poly {
			minLon, minLat, maxLon, maxLat := 180.0, 90.0, -180.0, -90.0
			for _, p := range ring {
				minLon, maxLon = min(minLon, p[0]), max(maxLon, p[0])
				minLat, maxLat = min(minLat, p[1]), max(maxLat, p[1])
			}
			if minLon <= b.MaxLon && maxLon >= b.MinLon && minLat <= b.MaxLat && maxLat >= b.MinLat {
				return true
			}
		}
	}
	return false
}

func list[T any](a *API, w http.ResponseWriter, r *http.Request,
	query func(context.Context, store.BBox, int) ([]T, error), maxAge int) {
	b, err := parseBBox(r.URL.Query().Get("bbox"))
	if err != nil {
		httpError(w, http.StatusBadRequest, err.Error())
		return
	}
	items, err := query(r.Context(), b, maxResults)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	if maxAge > 0 {
		w.Header().Set("Cache-Control", fmt.Sprintf("public, max-age=%d", maxAge))
	}
	if items == nil {
		items = []T{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

type reportInput struct {
	Kind string  `json:"kind"`
	Lat  float64 `json:"lat"`
	Lon  float64 `json:"lon"`
	// Zone de danger seulement : la route (autoroute, horsAgglo, agglo) et le cap de la voiture.
	Road    string   `json:"road,omitempty"`
	Heading *float64 `json:"heading,omitempty"`
}

func (a *API) addReport(w http.ResponseWriter, r *http.Request) {
	if !a.limiter.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de signalements, réessaie dans une minute")
		return
	}
	var in reportInput
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil {
		httpError(w, http.StatusBadRequest, "JSON invalide")
		return
	}
	ttl, ok := ReportTTL[in.Kind]
	if !ok {
		httpError(w, http.StatusBadRequest, "type de signalement inconnu")
		return
	}
	if !validLatLon(in.Lat, in.Lon) || in.Heading != nil && (*in.Heading < 0 || *in.Heading >= 360) {
		httpError(w, http.StatusBadRequest, "position invalide")
		return
	}
	nr := store.NewReport{Kind: in.Kind, Lat: in.Lat, Lon: in.Lon, TTL: ttl}
	if in.Kind == "zone_danger" {
		nr.ZoneM, nr.Heading = zoneLength["autoroute"], in.Heading
		if l, ok := zoneLength[in.Road]; ok {
			nr.ZoneM = l
		}
	}
	rep, created, err := a.store.AddReport(r.Context(), nr, a.voter(r))
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	// La diffusion passe par PostgreSQL (NOTIFY) pour atteindre les clients de toutes les instances.
	if !created { // doublon à moins de 150 m : compté comme une confirmation
		writeJSON(w, http.StatusOK, rep)
		return
	}
	metrics.Reports.WithLabelValues(in.Kind).Inc()
	writeJSON(w, http.StatusCreated, rep)
}

func (a *API) vote(w http.ResponseWriter, r *http.Request) {
	if !a.votes.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de votes, réessaie dans un instant")
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		httpError(w, http.StatusNotFound, store.ErrReportNotFound.Error())
		return
	}
	var in struct {
		Up *bool `json:"up"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 256))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil || in.Up == nil {
		httpError(w, http.StatusBadRequest, `JSON attendu : {"up": true|false}`)
		return
	}
	rep, removed, err := a.store.Vote(r.Context(), id, a.voter(r), *in.Up, func(kind string) time.Duration { return ReportTTL[kind] })
	switch {
	case errors.Is(err, store.ErrReportNotFound):
		httpError(w, http.StatusNotFound, err.Error())
	case errors.Is(err, store.ErrOwnReport):
		httpError(w, http.StatusConflict, err.Error())
	case err != nil:
		a.serverError(w, r, err)
	default:
		metrics.Votes.WithLabelValues(strconv.FormatBool(*in.Up)).Inc()
		writeJSON(w, http.StatusOK, map[string]any{"report": rep, "removed": removed})
	}
}

// addConfirmation : POST /v1/confirmations {"pointId", "kind"} — une preuve terrain sur un point
// de charge (« elle marche ? » #160, caméra #164). Renvoie le point réévalué : la réponse se voit
// tout de suite. Un renvoi (file hors ligne, double appui) répond 200 sans rien ajouter.
func (a *API) addConfirmation(w http.ResponseWriter, r *http.Request) {
	if !a.checks.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de réponses, réessaie dans un instant")
		return
	}
	var in struct {
		PointID string     `json:"pointId"`
		Kind    trust.Kind `json:"kind"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil || in.PointID == "" || len(in.PointID) > 64 {
		httpError(w, http.StatusBadRequest, `JSON attendu : {"pointId": "…", "kind": "marche|en_panne|paiement_refuse|libre|occupee"}`)
		return
	}
	if !in.Kind.Valid() {
		httpError(w, http.StatusBadRequest, "kind : marche, en_panne, paiement_refuse, libre ou occupee")
		return
	}
	station, created, err := a.store.AddCheck(r.Context(), in.PointID, in.Kind, a.voter(r))
	if errors.Is(err, store.ErrUnknownPoint) {
		httpError(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	points, err := a.store.ChargePoints(r.Context(), station)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
		metrics.ChargeChecks.WithLabelValues(string(in.Kind)).Inc()
	}
	for _, p := range points {
		if p.ID == in.PointID {
			writeJSON(w, status, p)
			return
		}
	}
	w.WriteHeader(status) // point retiré entre-temps par l'import IRVE
}

// voter identifie qui signale ou vote, sans compte : l'appareil (identifiant aléatoire envoyé par
// l'app, X-Zelo-Device, à défaut l'IP) et son réseau. Seules des empreintes sont conservées : des
// HMAC-SHA256 sous une clé gardée hors de la base (ADR 0023). Sans clé, de simples SHA-256 : une IP
// se retrouve alors par force brute, et ce sont des données pseudonymes.
//
// Chaque empreinte est propre à un objet (ADR 0030) : le même téléphone n'a pas la même empreinte
// sur deux signalements ou deux points de charge, donc rien de gardé ne relie deux lieux entre eux.
func (a *API) voter(r *http.Request) store.Voter {
	ip := a.clientIP(r)
	id := r.Header.Get("X-Zelo-Device")
	if len(id) < 16 || len(id) > 64 {
		id = "ip:" + ip
	}
	nk := netKey(ip)
	return store.NewVoter(func(scope string) (string, string) {
		return a.fingerprint("zelo-voter:" + scope + ":" + id), a.fingerprint("zelo-net:" + scope + ":" + nk)
	})
}

func (a *API) fingerprint(s string) string {
	if len(a.cfg.VoterKey) == 0 {
		sum := sha256.Sum256([]byte(s))
		return hex.EncodeToString(sum[:16])
	}
	m := hmac.New(sha256.New, a.cfg.VoterKey)
	m.Write([]byte(s))
	return hex.EncodeToString(m.Sum(nil)[:16])
}

// netKey : le réseau d'une adresse, ce qu'un abonné contrôle d'un coup : /24 en IPv4 (une box,
// un site), /64 en IPv6 (un abonné en reçoit au moins un, soit des milliards d'adresses).
func netKey(ip string) string {
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	addr = addr.Unmap()
	bits := 24
	if addr.Is6() {
		bits = 64
	}
	p, err := addr.Prefix(bits)
	if err != nil {
		return ip
	}
	return p.String()
}

// limitKey : la clé des limites de débit et de connexions. Une adresse IPv4 exacte, pas son /24 :
// derrière le CGNAT d'un opérateur mobile, des milliers de conducteurs partagent un /24 et se
// bloqueraient entre eux (#297). En IPv6, le /64 de l'abonné, comme netKey. Les voix, elles, se
// comptent toujours par netKey : une box ne vote qu'une fois.
func limitKey(ip string) string {
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	if addr = addr.Unmap(); addr.Is4() {
		return addr.String()
	}
	return netKey(addr.String())
}

// family : « ipv4 » ou « ipv6 », pour mesurer la part de conducteurs derrière un CGNAT IPv4 (#297).
func family(ip string) string {
	if addr, err := netip.ParseAddr(ip); err == nil && addr.Unmap().Is6() {
		return "ipv6"
	}
	return "ipv4"
}

// heartbeat est envoyé toutes les heartbeatEvery : le client, qui ne voit pas les pings WebSocket,
// sait ainsi que la connexion vit et la rouvre après un silence (réseau mobile changé, NAT expiré).
var heartbeat = []byte(`{"type":"hb"}`)

var heartbeatEvery = 25 * time.Second

// liveFeed pousse chaque nouveau signalement aux clients connectés.
func (a *API) liveFeed(w http.ResponseWriter, r *http.Request) {
	ip := a.clientIP(r)
	key := limitKey(ip)
	if !a.sockets.acquire(key) {
		httpError(w, http.StatusTooManyRequests, "trop de connexions depuis ce réseau")
		return
	}
	defer a.sockets.release(key)
	metrics.LiveConnections.WithLabelValues(family(ip)).Inc()
	c, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: a.cfg.OriginPatterns})
	if err != nil {
		return // Accept a déjà répondu au client
	}
	defer c.CloseNow()
	events, unsubscribe, ok := a.hub.Subscribe()
	if !ok {
		c.Close(websocket.StatusTryAgainLater, "instance pleine")
		return
	}
	defer unsubscribe()

	ctx := c.CloseRead(r.Context()) // le client n'envoie rien ; on détecte seulement sa déconnexion
	ping := time.NewTicker(heartbeatEvery)
	defer ping.Stop()
	for {
		select {
		case <-ctx.Done():
			c.Close(websocket.StatusNormalClosure, "")
			return
		case msg, ok := <-events:
			if !ok {
				// Client trop lent ou instance qui s'arrête : il se reconnecte (ailleurs) et resynchronise.
				c.Close(websocket.StatusGoingAway, "")
				return
			}
			wctx, cancel := context.WithTimeout(ctx, 5*time.Second)
			err := c.Write(wctx, websocket.MessageText, msg)
			cancel()
			if err != nil {
				return
			}
		case <-ping.C:
			// Le battement garde le client informé ; le ping (qui attend la réponse) détecte un client parti.
			pctx, cancel := context.WithTimeout(ctx, 5*time.Second)
			err := c.Write(pctx, websocket.MessageText, heartbeat)
			if err == nil {
				err = c.Ping(pctx)
			}
			cancel()
			if err != nil {
				return
			}
		}
	}
}

var routeModes = map[string]route.Mode{"car": route.Car, "moto": route.Motorcycle, "bike": route.Bicycle, "walk": route.Walk}

// route : GET /v1/route?from=lat,lon&to=lat,lon&mode=car|moto|bike|walk
// [&alternates=0..2][&heading=0..360][&depart=<secondes Unix>][&avoid=tolls,highways]
// road : POST /v1/road {"points": [{"lat", "lon"}, …]} — les dernières positions (2 à 50, les plus
// récentes en dernier). Renvoie le nombre de voies, la classe et le tracé du tronçon sous la voiture,
// à dessiner « estimé » quand la caméra ne voit plus les lignes. Rien n'est gardé.
func (a *API) road(w http.ResponseWriter, r *http.Request) {
	if a.cfg.Roads == nil {
		httpError(w, http.StatusServiceUnavailable, "carte indisponible")
		return
	}
	if !a.routes.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, réessaie dans un instant")
		return
	}
	var in struct {
		Points []struct {
			Lat float64 `json:"lat"`
			Lon float64 `json:"lon"`
		} `json:"points"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil || len(in.Points) < 2 || len(in.Points) > route.MaxTracePoints {
		httpError(w, http.StatusBadRequest, fmt.Sprintf(`JSON attendu : {"points": [{"lat", "lon"}, …]}, de 2 à %d positions`, route.MaxTracePoints))
		return
	}
	pts := make([]route.Point, len(in.Points))
	for i, p := range in.Points {
		if !validLatLon(p.Lat, p.Lon) {
			httpError(w, http.StatusBadRequest, "position invalide")
			return
		}
		pts[i] = route.Point{Lat: p.Lat, Lon: p.Lon}
	}
	if !a.inZone(pts[len(pts)-1]) {
		httpError(w, http.StatusUnprocessableEntity, route.ErrOutOfArea.Error())
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()
	road, err := a.cfg.Roads.Road(ctx, pts)
	switch {
	case errors.Is(err, route.ErrOutOfArea):
		httpError(w, http.StatusUnprocessableEntity, "aucune route sous ces positions")
	case errors.Is(err, route.ErrNoMatch):
		httpError(w, http.StatusUnprocessableEntity, route.ErrNoMatch.Error())
	case err != nil:
		a.serverError(w, r, err)
	default:
		writeJSON(w, http.StatusOK, roadOut{road, a.signsOn(r.Context(), road.Shape)})
	}
}

// roadOut : la route sous la voiture et les panneaux de vitesse connus de ce tronçon (ADR 0025).
type roadOut struct {
	route.Road
	Signs []roadSign `json:"signs"`
}

// roadSign : un panneau de la Délégation à la sécurité routière, situé sur le tronçon. Ce n'est qu'un
// a priori : la caméra a le dernier mot, et l'app dit d'où vient la valeur affichée.
type roadSign struct {
	Kind     string   `json:"kind"`
	Speed    int      `json:"speed,omitempty"`
	Reminder bool     `json:"reminder,omitempty"`
	AheadM   int      `json:"aheadM,omitempty"`
	Vehicles []string `json:"vehicles,omitempty"`
	// AlongM : distance depuis le début du tronçon, dans le sens de la voiture.
	AlongM int `json:"alongM"`
	// Side : droite (s'adresse à la voiture), gauche (au sens opposé, sauf chaussées séparées) ou
	// incertain (dans l'arrondi des coordonnées du jeu).
	Side string `json:"side"`
}

// signsWithin : un panneau est au bord de la route ; 20 m couvrent l'accotement et l'arrondi du jeu.
const signsWithin = 20

func (a *API) signsOn(ctx context.Context, shape [][2]float64) []roadSign {
	out := []roadSign{}
	signs, err := a.store.SpeedSignsAlong(ctx, shape, signsWithin)
	if err != nil {
		a.log.Warn("panneaux de vitesse", "err", err) // la route reste servie sans eux
		return out
	}
	for _, s := range signs {
		along, _, side := vma.Place(shape, s.Lat, s.Lon)
		out = append(out, roadSign{s.Kind, s.Speed, s.Reminder, s.AheadM, s.Vehicles, int(math.Round(along)), side})
	}
	slices.SortFunc(out, func(x, y roadSign) int { return x.AlongM - y.AlongM })
	return out
}

func (a *API) route(w http.ResponseWriter, r *http.Request) {
	if a.cfg.Router == nil {
		httpError(w, http.StatusServiceUnavailable, "itinéraires indisponibles")
		return
	}
	if !a.routes.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de calculs d'itinéraire, réessaie dans un instant")
		return
	}
	q := r.URL.Query()
	from, err1 := parsePoint(q.Get("from"))
	to, err2 := parsePoint(q.Get("to"))
	mode, ok := routeModes[q.Get("mode")]
	if err := errors.Join(err1, err2); err != nil || !ok {
		httpError(w, http.StatusBadRequest, `attendu : from=lat,lon&to=lat,lon&mode=car|moto|bike|walk`)
		return
	}
	opts, err := routeOptions(q, time.Now())
	if err != nil {
		httpError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	start := time.Now()
	at := opts.Depart
	if at.IsZero() {
		at = start
	}
	res, err := a.compute(ctx, from, to, mode, opts, at)
	metrics.RouteDuration.WithLabelValues(q.Get("mode")).Observe(time.Since(start).Seconds())
	switch {
	case errors.Is(err, route.ErrOutOfArea):
		metrics.Routes.WithLabelValues(q.Get("mode"), "hors_zone").Inc()
		// code et zone : l'app propose alors l'app de cartes du téléphone (maquette etats.html).
		writeJSON(w, http.StatusUnprocessableEntity, map[string]string{"error": "cette adresse est hors de la zone couverte par Zelo", "code": "hors_zone", "zone": a.cfg.ZoneNom})
	case errors.Is(err, route.ErrNoRoute):
		metrics.Routes.WithLabelValues(q.Get("mode"), "sans_itineraire").Inc()
		httpError(w, http.StatusUnprocessableEntity, "aucun itinéraire trouvé")
	case err != nil:
		metrics.Routes.WithLabelValues(q.Get("mode"), "erreur").Inc()
		a.log.Error("itinéraire", "err", err)
		httpError(w, http.StatusBadGateway, "calcul d'itinéraire indisponible")
	default:
		metrics.Routes.WithLabelValues(q.Get("mode"), "ok").Inc()
		if mode != route.Walk {
			// Les itinéraires ensemble : l'un après l'autre, trois longs trajets prenaient 2 s.
			var wg sync.WaitGroup
			for i := range res {
				wg.Go(func() {
					a.annotate(ctx, &res[i], mode.Motorized())
					if mode.Motorized() {
						a.toll(ctx, &res[i], mode, at, a.edges(ctx, &res[i], mode))
						if a.cfg.Dangers != nil {
							route.PlaceDangers(&res[i], a.cfg.Dangers())
						}
					}
				})
			}
			wg.Wait()
		}
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, http.StatusOK, map[string]any{"routes": res})
	}
}

// compute : itinéraires qui contournent les rues fermées à l'heure at.
func (a *API) compute(ctx context.Context, from, to route.Point, mode route.Mode, opts route.Options, at time.Time) ([]route.Route, error) {
	opts.Exclude = a.exclusions(ctx, from, to, mode, at)
	res, err := a.cfg.Router.Routes(ctx, from, to, mode, opts)
	if err != nil && len(opts.Exclude) > 0 && !errors.Is(err, route.ErrOutOfArea) {
		// Départ ou arrivée dans la rue fermée (rue piétonne aux heures où l'on y habite…), ou
		// zones refusées par Valhalla : mieux vaut un itinéraire qui l'emprunte que pas d'itinéraire.
		if !errors.Is(err, route.ErrNoRoute) {
			a.log.Warn("itinéraire avec rues fermées", "err", err, "zones", len(opts.Exclude))
		}
		opts.Exclude = nil
		res, err = a.cfg.Router.Routes(ctx, from, to, mode, opts)
	}
	return res, err
}

const (
	// maxDurations : Maison, Travail et les quatre dernières destinations, avec un peu de marge.
	maxDurations = 8
	// durationsAtOnce : ce que Valhalla calcule à la fois (deploy/base/valhalla.yaml). En envoyer
	// plus ferait attendre les autres conducteurs sans rien accélérer.
	durationsAtOnce = 2
)

type durationOut struct {
	Duration float64 `json:"duration"` // s
	Distance float64 `json:"distance"` // m
}

// durations : GET /v1/durations?from=lat,lon&to=lat,lon[&to=lat,lon…]&mode=car|moto|bike|walk
// Durée et distance vers chaque arrivée, dans l'ordre demandé ; null sans itinéraire. Le calcul est
// celui de /v1/route sans option, rues fermées comprises.
func (a *API) durations(w http.ResponseWriter, r *http.Request) {
	if a.cfg.Router == nil {
		httpError(w, http.StatusServiceUnavailable, "itinéraires indisponibles")
		return
	}
	q := r.URL.Query()
	from, err := parsePoint(q.Get("from"))
	mode, ok := routeModes[q.Get("mode")]
	var to []route.Point
	if asked := q["to"]; len(asked) <= maxDurations {
		for _, s := range asked {
			p, e := parsePoint(s)
			to, err = append(to, p), errors.Join(err, e)
		}
	}
	if err != nil || !ok || len(to) == 0 {
		httpError(w, http.StatusBadRequest, fmt.Sprintf("attendu : from=lat,lon&to=lat,lon&mode=car|moto|bike|walk, %d arrivées au plus", maxDurations))
		return
	}
	// Chaque arrivée est un calcul : elle compte comme un itinéraire.
	if !a.routes.allowN(limitKey(a.clientIP(r)), len(to)) {
		httpError(w, http.StatusTooManyRequests, "trop de calculs d'itinéraire, réessaie dans un instant")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	now := time.Now()
	out, errs := make([]*durationOut, len(to)), make([]error, len(to))
	slots := make(chan struct{}, durationsAtOnce)
	var wg sync.WaitGroup
	for i, p := range to {
		wg.Go(func() {
			slots <- struct{}{}
			defer func() { <-slots }()
			res, err := a.compute(ctx, from, p, mode, route.Options{}, now)
			switch {
			case errors.Is(err, route.ErrOutOfArea) || errors.Is(err, route.ErrNoRoute):
			case err != nil:
				errs[i] = err
			case len(res) > 0:
				out[i] = &durationOut{res[0].Duration, res[0].Distance}
			}
		})
	}
	wg.Wait()
	if err := errors.Join(errs...); err != nil {
		if r.Context().Err() != nil {
			return // l'app n'attend plus la réponse
		}
		a.log.Error("durées", "err", err)
		if !slices.ContainsFunc(out, func(d *durationOut) bool { return d != nil }) {
			httpError(w, http.StatusBadGateway, "calcul d'itinéraire indisponible")
			return
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]any{"durations": out})
}

// edges ajoute les limitations de vitesse du tracé (maquette en-route) quand le calculateur sait les
// lire, et renvoie ses morceaux à péage. Sans eux, l'app n'affiche que la vitesse et les péages
// connus : une erreur est seulement journalisée.
func (a *API) edges(ctx context.Context, r *route.Route, mode route.Mode) []toll.Stretch {
	l, ok := a.cfg.Router.(interface {
		Edges(context.Context, route.Route, route.Mode) ([]route.Limit, []toll.Stretch, error)
	})
	if !ok {
		return nil
	}
	limits, tolled, err := l.Edges(ctx, *r, mode)
	if err != nil {
		a.log.Warn("limitations de vitesse", "err", err)
		return nil
	}
	r.Limits = limits
	return tolled
}

// annotate ajoute feux et stops aux manœuvres, et les aires d'autoroute desservies. Sans eux,
// le trajet reste juste : une base indisponible est seulement journalisée.
func (a *API) annotate(ctx context.Context, r *route.Route, areas bool) {
	if areas { // à vélo, pas d'autoroute
		if found, err := a.store.AreasAlong(ctx, r.Coordinates, route.AreaReach); err != nil {
			a.log.Warn("aires", "err", err)
		} else {
			route.PlaceAreas(r, toAreas(found))
		}
	}
	found, err := a.store.ControlsAlong(ctx, r.Coordinates, route.ControlOffset)
	if err != nil {
		a.log.Warn("feux et stops", "err", err)
		return
	}
	controls := make([]route.Control, len(found))
	for k, c := range found {
		controls[k] = route.Control{Kind: c.Kind, Lat: c.Lat, Lon: c.Lon}
	}
	route.Annotate(r, controls)
	route.Place(r, controls)
}

// toll : péage d'un trajet, d'après les postes franchis dans l'ordre. Un trajet à péage dont rien n'a
// pu être chiffré (postes pas encore importés, base indisponible) reçoit un péage incomplet à 0 :
// « péage non chiffré », jamais « sans péage ». Quand il manque un tarif, le total est estimé d'après
// les kilomètres payants (tolled).
func (a *API) toll(ctx context.Context, r *route.Route, mode route.Mode, day time.Time, tolled []toll.Stretch) {
	if !r.HasToll() {
		return
	}
	class := toll.Car
	if mode == route.Motorcycle {
		class = toll.Moto
	}
	found, err := a.store.TollPointsAlong(ctx, r.Coordinates, route.TollReach)
	if err != nil {
		a.log.Warn("péages", "err", err)
	}
	points := make([]route.TollPoint, len(found))
	for k, p := range found {
		points[k] = route.TollPoint{Gare: p.Gare, Lat: p.Lat, Lon: p.Lon}
	}
	r.Toll = toll.Compute(class, day, route.TollPassages(r, points))
	if r.Toll == nil || err != nil {
		r.Toll = &toll.Fare{Gares: []string{}, AsOf: toll.GridDate}
	}
	r.Toll.Guess(class, tolled)
}

func toAreas(found []store.AreaOnRoute) []route.Area {
	out := make([]route.Area, len(found))
	for i, f := range found {
		a := route.Area{ID: f.ID, Kind: f.Kind, Name: f.Name, Lat: f.Lat, Lon: f.Lon, Services: f.Services}
		if len(f.Fuel) > 0 {
			a.Fuel = f.Fuel
		}
		if f.ChargeTotal > 0 {
			a.Charge = &route.AreaCharge{Total: f.ChargeTotal}
			if f.ChargeKnown > 0 {
				free, broken := f.ChargeFree, f.ChargeBroken
				a.Charge.Available, a.Charge.OutOfOrder = &free, &broken
			}
		}
		out[i] = a
	}
	return out
}

// Départ accepté : de quelques minutes dans le passé (horloge du téléphone) à une semaine.
const (
	departPast = 15 * time.Minute
	departMax  = 7 * 24 * time.Hour
)

func routeOptions(q url.Values, now time.Time) (route.Options, error) {
	var o route.Options
	o.Alternates, _ = strconv.Atoi(q.Get("alternates")) // borné par le client Valhalla
	if s := q.Get("heading"); s != "" {
		h, err := strconv.ParseFloat(s, 64)
		if err != nil || !(h >= 0 && h <= 360) {
			return o, errors.New("heading attendu entre 0 et 360")
		}
		o.Heading = &h
	}
	if s := q.Get("depart"); s != "" {
		sec, err := strconv.ParseInt(s, 10, 64)
		t := time.Unix(sec, 0)
		if err != nil || t.Before(now.Add(-departPast)) || t.After(now.Add(departMax)) {
			return o, errors.New("depart attendu : heure Unix dans les 7 prochains jours")
		}
		o.Depart = t
	}
	if s := q.Get("avoid"); s != "" {
		for _, v := range strings.Split(s, ",") {
			switch v {
			case "tolls":
				o.AvoidTolls = true
			case "highways":
				o.AvoidHighways = true
			default:
				return o, errors.New("avoid attendu : tolls, highways")
			}
		}
	}
	return o, nil
}

// --- utilitaires

func parsePoint(s string) (route.Point, error) {
	lat, lon, ok := strings.Cut(s, ",")
	if !ok {
		return route.Point{}, errors.New("point invalide")
	}
	p := route.Point{}
	var err1, err2 error
	p.Lat, err1 = strconv.ParseFloat(strings.TrimSpace(lat), 64)
	p.Lon, err2 = strconv.ParseFloat(strings.TrimSpace(lon), 64)
	// Écrit à l'envers pour rejeter aussi NaN.
	if err := errors.Join(err1, err2); err != nil || !(p.Lat >= -90 && p.Lat <= 90 && p.Lon >= -180 && p.Lon <= 180) {
		return route.Point{}, errors.New("point invalide")
	}
	return p, nil
}

func parseBBox(s string) (store.BBox, error) {
	parts := strings.Split(s, ",")
	if len(parts) != 4 {
		return store.BBox{}, errors.New("bbox attendu : minLon,minLat,maxLon,maxLat")
	}
	var v [4]float64
	for i, p := range parts {
		f, err := strconv.ParseFloat(strings.TrimSpace(p), 64)
		if err != nil || math.IsNaN(f) || math.IsInf(f, 0) {
			return store.BBox{}, errors.New("bbox : nombre invalide")
		}
		v[i] = f
	}
	b := store.BBox{MinLon: v[0], MinLat: v[1], MaxLon: v[2], MaxLat: v[3]}
	if !validLatLon(b.MinLat, b.MinLon) || !validLatLon(b.MaxLat, b.MaxLon) || b.MinLon >= b.MaxLon || b.MinLat >= b.MaxLat {
		return store.BBox{}, errors.New("bbox : coordonnées hors limites")
	}
	if b.MaxLon-b.MinLon > maxSpanDeg || b.MaxLat-b.MinLat > maxSpanDeg {
		return store.BBox{}, fmt.Errorf("bbox : zone trop grande (max %.0f° de côté)", maxSpanDeg)
	}
	return b, nil
}

func validLatLon(lat, lon float64) bool {
	return lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && !(lat == 0 && lon == 0)
}

// clientIP : l'adresse de la connexion, ou celle que donne un proxy de confiance. Un en-tête venu
// d'ailleurs est ignoré : sinon un client choisirait son IP et contournerait les quotas.
func (a *API) clientIP(r *http.Request) string {
	remote, err := netip.ParseAddrPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	addr := remote.Addr().Unmap()
	if !a.trusted(addr) {
		return addr.String()
	}
	if a.cfg.TrustProxy {
		// Cloudflare Tunnel : il écrase toujours CF-Connecting-IP, un client ne peut pas le choisir.
		// Sans lui, la requête vient d'un autre proxy de confiance (nginx du tableau de bord).
		if ip, err := netip.ParseAddr(strings.TrimSpace(r.Header.Get("CF-Connecting-IP"))); err == nil {
			return ip.Unmap().String()
		}
	}
	// X-Forwarded-For : chaque proxy ajoute à droite l'adresse qu'il a vue. On remonte depuis la
	// droite tant que c'est un proxy de confiance ; la première autre adresse est le client.
	hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(hops) - 1; i >= 0; i-- {
		ip, err := netip.ParseAddr(strings.TrimSpace(hops[i]))
		if err != nil {
			break
		}
		if ip = ip.Unmap(); !a.trusted(ip) || i == 0 {
			return ip.String()
		}
	}
	return addr.String()
}

func (a *API) trusted(ip netip.Addr) bool {
	for _, p := range a.cfg.TrustedProxies {
		if p.Contains(ip) {
			return true
		}
	}
	return false
}

func (a *API) serverError(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, context.Canceled) {
		return
	}
	a.log.Error("requête", "path", r.URL.Path, "err", err)
	httpError(w, http.StatusInternalServerError, "erreur interne")
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func httpError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

// maxLimiterKeys : réseaux suivis au plus par limiteur (quelques Mo).
const maxLimiterKeys = 100_000

// maxSocketsPerNet : connexions au flux en direct par réseau (un foyer, un bureau).
const maxSocketsPerNet = 20

// connLimiter compte les connexions ouvertes par réseau : une seule machine ne peut pas occuper
// toutes les places du flux en direct.
type connLimiter struct {
	mu   sync.Mutex
	max  int
	open map[string]int
}

func (l *connLimiter) acquire(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.open[key] >= l.max {
		return false
	}
	l.open[key]++
	return true
}

func (l *connLimiter) release(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.open[key]--; l.open[key] <= 0 {
		delete(l.open, key)
	}
}

// ipLimiter limite les requêtes par réseau (voir netKey) et oublie les réseaux inactifs.
type ipLimiter struct {
	mu        sync.Mutex
	every     rate.Limit
	burst     int
	clients   map[string]*limiterEntry
	lastSweep time.Time
}

type limiterEntry struct {
	l    *rate.Limiter
	seen time.Time
}

func newIPLimiter(every rate.Limit, burst int) *ipLimiter {
	return &ipLimiter{every: every, burst: burst, clients: make(map[string]*limiterEntry)}
}

func (l *ipLimiter) allow(ip string) bool { return l.allowN(ip, 1) }

// allowN : n requêtes d'un coup, toutes ou aucune.
func (l *ipLimiter) allowN(ip string, n int) bool {
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.lastSweep) > time.Minute {
		for k, e := range l.clients {
			if now.Sub(e.seen) > 10*time.Minute {
				delete(l.clients, k)
			}
		}
		l.lastSweep = now
	}
	e, ok := l.clients[ip]
	if !ok {
		// Mémoire bornée : au-delà de maxLimiterKeys réseaux actifs en 10 min, les nouveaux
		// attendent (une attaque qui en invente autant ne fait pas grossir la table sans fin).
		if len(l.clients) >= maxLimiterKeys {
			return false
		}
		e = &limiterEntry{l: rate.NewLimiter(l.every, l.burst)}
		l.clients[ip] = e
	}
	e.seen = now
	return e.l.AllowN(now, n)
}
