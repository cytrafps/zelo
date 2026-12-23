package store

import (
	"context"
	"errors"
	"math"
	"math/rand/v2"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

type Report struct {
	ID            int64     `json:"id"`
	Kind          string    `json:"kind"`
	Lat           float64   `json:"lat"`
	Lon           float64   `json:"lon"`
	CreatedAt     time.Time `json:"createdAt"`
	ExpiresAt     time.Time `json:"expiresAt"`
	Confirmations int       `json:"confirmations"`
	Denials       int       `json:"denials"`
	// ZoneM : longueur de la section à montrer autour du point (zone de danger, ADR 0027), 0 sinon.
	// Lat/Lon sont alors un point tiré au hasard dans la section, jamais la position signalée.
	ZoneM int `json:"zoneM,omitempty"`
}

// NewReport : un signalement tel qu'il arrive de l'app.
type NewReport struct {
	Kind     string
	Lat, Lon float64
	TTL      time.Duration
	// ZoneM : section à montrer au lieu du point (zone de danger), 0 sinon.
	ZoneM int
	// Heading : cap de la voiture (degrés), s'il est connu. Le point montré glisse le long de la
	// route plutôt que dans un champ voisin.
	Heading *float64
}

// Voter : qui signale ou vote, sans compte. Device : l'appareil (un vote par appareil). Net : son
// réseau (/24 IPv4, /64 IPv6), qui ne compte qu'une fois : inventer des identifiants d'appareil ne
// donne pas plus de voix. Deux empreintes, jamais l'adresse elle-même.
// Voter : qui signale, vote ou répond à « elle marche ? », sans compte. Les empreintes sont propres
// à chaque objet (un signalement, un point de charge, ADR 0030) : deux lieux visités par un même
// téléphone ne se relient pas, même avec la base et la clé.
type Voter struct {
	// Device et Net : empreintes fixes (tests), utilisées quand scoped est nil.
	Device, Net string
	scoped      func(scope string) (device, net string)
}

// NewVoter : empreintes calculées pour chaque objet par f.
func NewVoter(f func(scope string) (device, net string)) Voter { return Voter{scoped: f} }

// For donne les empreintes de l'appareil et du réseau pour un objet (« report:42 », « point:FR… »).
func (v Voter) For(scope string) (device, net string) {
	if v.scoped == nil {
		return v.Device, v.Net
	}
	return v.scoped(scope)
}

var (
	ErrReportNotFound = errors.New("signalement introuvable ou expiré")
	ErrOwnReport      = errors.New("on ne vote pas pour son propre signalement")
)

// Règles de fiabilité.
const (
	// MergeRadius : un signalement du même type à moins de 150 m est un doublon ; il compte
	// comme une confirmation du signalement existant au lieu d'en créer un second.
	MergeRadius = 150.0
	// Un signalement disparaît dès qu'au moins 2 réseaux différents l'infirment et qu'ils sont plus
	// nombreux que ceux qui le confirment.
	minDenials = 2
	// Pour ce qui protège quelqu'un sur la route, 3 réseaux : un seul téléphone qui passe de la 4G
	// au Wi-Fi ne peut plus effacer un accident qui vient d'être signalé (#296).
	minDenialsSafety = 3
)

// safetyKinds : signalements dont la disparition à tort met quelqu'un en danger.
var safetyKinds = map[string]bool{
	"accident": true, "obstacle": true, "route_fermee": true,
	"danger": true, "objet": true, "vehicule": true, "animal": true, "voie": true, "verglas": true, "inondation": true,
}

// confirmationsToShow : un nid-de-poule dure 7 jours ; il n'est montré qu'une fois vu par 2 autres réseaux.
var confirmationsToShow = map[string]int{"nid": 2}

// neverHidden : ce qu'une interdiction ne peut pas cacher (L130-11, II) : accident, obstacle ou animal sur la
// route, chaussée glissante, visibilité réduite, météo exceptionnelle (règlement délégué 886/2013, article 3).
// Un type absent d'ici est caché : bouchon, voie bloquée, route fermée ou travaux peuvent venir du contrôle.
const neverHidden = `('accident', 'objet', 'obstacle', 'vehicule', 'animal', 'verglas', 'neige', 'inondation', 'brouillard', 'meteo')`

// visible : le signalement r peut sortir, hors des zones où le préfet interdit la rediffusion
// (L130-11). Une section de zone de danger qui déborde dans l'interdiction est cachée aussi.
const visible = `r.confirmations >= r.shown_from AND (r.kind IN ` + neverHidden + ` OR NOT EXISTS (
	SELECT 1 FROM occultation o WHERE o.ends_at > now()
	  AND (ST_DWithin(r.geom, o.center, o.radius_m) OR ST_DWithin(r.shown, o.center, o.radius_m + r.zone_m / 2.0))))`

// shownPoint : le point montré. Pour une zone de danger, à une distance tirée au hasard jusqu'à 40 %
// de la section, le long du cap s'il est connu : la position réelle reste dans la section montrée.
func shownPoint(in NewReport) (lat, lon float64) {
	if in.ZoneM <= 0 {
		return in.Lat, in.Lon
	}
	d := (rand.Float64()*2 - 1) * 0.4 * float64(in.ZoneM) // mètres, en avant ou en arrière
	bearing := rand.Float64() * 2 * math.Pi
	if in.Heading != nil {
		bearing = *in.Heading * math.Pi / 180
	}
	const m = 111_320.0 // mètres par degré de latitude
	return in.Lat + d*math.Cos(bearing)/m, in.Lon + d*math.Sin(bearing)/(m*math.Cos(in.Lat*math.Pi/180))
}

func denialsNeeded(kind string) int {
	if safetyKinds[kind] {
		return minDenialsSafety
	}
	return minDenials
}

const reportColumns = `id, kind, ST_Y(shown::geometry), ST_X(shown::geometry), created_at, expires_at, confirmations, denials, zone_m`

// AddReport enregistre un signalement, ou confirme le doublon proche s'il en existe un
// (created = false). L'événement part à toutes les instances (NOTIFY) dans la même transaction,
// sauf si le signalement est caché (zone interdite par le préfet, confirmations attendues).
func (s *Store) AddReport(ctx context.Context, in NewReport, voter Voter) (r Report, created bool, err error) {
	// Doublon : même type à moins de 150 m, ou dans la demi-section d'une zone de danger. Mesuré
	// sur le point montré, pour qu'une fusion n'en dise pas plus que la carte.
	radius := max(MergeRadius, float64(in.ZoneM)/2)
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		// Recherche puis verrouillage en deux temps : FOR UPDATE ne se combine pas au tri KNN (<->).
		var dup int64
		err := tx.QueryRow(ctx, `
			WITH near AS (
				SELECT id FROM report
				WHERE kind = $1 AND expires_at > now()
				  AND ST_DWithin(shown, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography, $4)
				ORDER BY shown <-> ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography
				LIMIT 1
			)
			SELECT r.id FROM report r JOIN near USING (id) WHERE r.expires_at > now() FOR UPDATE OF r`,
			in.Kind, in.Lat, in.Lon, radius).Scan(&dup)
		switch {
		case err == nil:
			r, _, err = vote(ctx, tx, dup, voter, true, in.TTL)
			if errors.Is(err, ErrOwnReport) { // le même appareil re-signale : rien de neuf
				r, err = getReport(ctx, tx, dup)
				return err
			}
			return err
		case !errors.Is(err, pgx.ErrNoRows):
			return err
		}
		created = true
		slat, slon := shownPoint(in)
		// L'identifiant d'abord : les empreintes de l'auteur sont propres à ce signalement.
		var id int64
		if err := tx.QueryRow(ctx, `SELECT nextval(pg_get_serial_sequence('report', 'id'))`).Scan(&id); err != nil {
			return err
		}
		device, net := voter.For(reportScope(id))
		if err := tx.QueryRow(ctx, `
			INSERT INTO report (id, kind, geom, shown, zone_m, shown_from, expires_at, reporter, reporter_net)
			VALUES ($11, $1, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography, ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography,
			        $6, $7, now() + make_interval(secs => $8), $9, $10)
			RETURNING `+reportColumns, in.Kind, in.Lat, in.Lon, slat, slon, in.ZoneM, confirmationsToShow[in.Kind],
			in.TTL.Seconds(), device, net, id).Scan(reportFields(&r)...); err != nil {
			return err
		}
		return notifyReport(ctx, tx, r)
	})
	return r, created, err
}

// notifyReport diffuse le signalement s'il est visible.
func notifyReport(ctx context.Context, tx pgx.Tx, r Report) error {
	var ok bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM report r WHERE r.id = $1 AND `+visible+`)`, r.ID).Scan(&ok); err != nil || !ok {
		return err
	}
	return notify(ctx, tx, LiveEvent{Type: "report", Report: &r})
}

// Vote enregistre « toujours là » (up) ou « plus là » pour un appareil ; un nouveau vote du
// même appareil remplace le précédent. Une confirmation prolonge le signalement de ttl/2 ;
// assez d'infirmations le retirent (removed = true).
func (s *Store) Vote(ctx context.Context, id int64, voter Voter, up bool, ttl func(kind string) time.Duration) (r Report, removed bool, err error) {
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		var kind string
		if err := tx.QueryRow(ctx, `SELECT kind FROM report WHERE id = $1 AND expires_at > now() FOR UPDATE`, id).Scan(&kind); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ErrReportNotFound
			}
			return err
		}
		r, removed, err = vote(ctx, tx, id, voter, up, ttl(kind))
		return err
	})
	return r, removed, err
}

// vote suppose la ligne du signalement verrouillée (FOR UPDATE) par l'appelant.
func vote(ctx context.Context, tx pgx.Tx, id int64, voter Voter, up bool, ttl time.Duration) (Report, bool, error) {
	var reporter, kind string
	if err := tx.QueryRow(ctx, `SELECT reporter, kind FROM report WHERE id = $1`, id).Scan(&reporter, &kind); err != nil {
		return Report{}, false, err
	}
	device, net := voter.For(reportScope(id))
	if reporter != "" && reporter == device {
		return Report{}, false, ErrOwnReport
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO report_vote (report_id, voter, up, net) VALUES ($1, $2, $3, $4)
		ON CONFLICT (report_id, voter) DO UPDATE SET up = EXCLUDED.up, net = EXCLUDED.net, voted_at = now()`, id, device, up, net); err != nil {
		return Report{}, false, err
	}
	var r Report
	// Une voix par réseau ; le réseau de l'auteur ne confirme pas son propre signalement.
	err := tx.QueryRow(ctx, `
		WITH v AS (
			SELECT count(DISTINCT net) FILTER (WHERE up AND (rep.reporter_net = '' OR net <> rep.reporter_net)) AS yes,
			       count(DISTINCT net) FILTER (WHERE NOT up) AS no
			FROM report_vote, (SELECT reporter_net FROM report WHERE id = $1) rep
			WHERE report_id = $1
		)
		UPDATE report SET
			confirmations = v.yes,
			denials = v.no,
			expires_at = CASE
				WHEN v.no >= $4 AND v.no > v.yes THEN now()
				WHEN $2 THEN greatest(expires_at, now() + make_interval(secs => $3))
				ELSE expires_at
			END
		FROM v WHERE report.id = $1
		RETURNING `+reportColumns, id, up, ttl.Seconds()/2, denialsNeeded(kind)).Scan(reportFields(&r)...)
	if err != nil {
		return Report{}, false, err
	}
	removed := r.Denials >= denialsNeeded(kind) && r.Denials > r.Confirmations
	if removed {
		return r, true, notify(ctx, tx, LiveEvent{Type: "report_removed", ID: r.ID})
	}
	return r, false, notifyReport(ctx, tx, r)
}

func getReport(ctx context.Context, tx pgx.Tx, id int64) (Report, error) {
	var r Report
	err := tx.QueryRow(ctx, `SELECT `+reportColumns+` FROM report WHERE id = $1`, id).Scan(reportFields(&r)...)
	return r, err
}

func reportFields(r *Report) []any {
	return []any{&r.ID, &r.Kind, &r.Lat, &r.Lon, &r.CreatedAt, &r.ExpiresAt, &r.Confirmations, &r.Denials, &r.ZoneM}
}

func (s *Store) Reports(ctx context.Context, b BBox, limit int) ([]Report, error) {
	rows, err := s.db.Query(ctx, `
		SELECT `+reportColumns+`
		FROM report r
		WHERE expires_at > now() AND ST_Intersects(shown, `+envelope+`) AND `+visible+`
		ORDER BY created_at DESC LIMIT $5`, b.MinLon, b.MinLat, b.MaxLon, b.MaxLat, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Report])
}

// Occultation : interdiction de rediffusion décidée par le préfet (L130-11, ADR 0027).
type Occultation struct {
	Lat, Lon float64
	RadiusM  int
	Agglo    bool // le contrôle est en agglomération, d'après l'ordre du préfet
	For      time.Duration
	Author   string // qui l'a saisie
}

// ErrOccultation : cercle ou durée hors des bornes de l'article L130-11.
var ErrOccultation = errors.New("interdiction invalide : rayon de 2 km au plus en agglomération, 10 km ailleurs ; durée jusqu'à 12 h")

func (o Occultation) valid() bool {
	maxRadius := 10_000
	if o.Agglo {
		maxRadius = 2_000
	}
	return o.RadiusM > 0 && o.RadiusM <= maxRadius && o.For > 0 && o.For <= 12*time.Hour
}

// AddOccultation enregistre une interdiction qui commence maintenant. Les signalements déjà
// diffusés dans le cercle, sauf neverHidden, sont retirés des cartes (report_removed), sans dire pourquoi.
func (s *Store) AddOccultation(ctx context.Context, o Occultation) (id int64, err error) {
	if !o.valid() {
		return 0, ErrOccultation
	}
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `
			INSERT INTO occultation (center, radius_m, ends_at, author)
			VALUES (ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3, now() + make_interval(secs => $4), $5)
			RETURNING id`, o.Lat, o.Lon, o.RadiusM, o.For.Seconds(), o.Author).Scan(&id); err != nil {
			return err
		}
		hidden, err := hiddenBy(ctx, tx, id)
		if err != nil {
			return err
		}
		for _, rid := range hidden {
			if err := notify(ctx, tx, LiveEvent{Type: "report_removed", ID: rid}); err != nil {
				return err
			}
		}
		return sign(ctx, tx, o.Author, ActionBan, strconv.FormatInt(id, 10), map[string]any{"radiusM": o.RadiusM, "minutes": int(o.For.Minutes())})
	})
	return id, err
}

// hiddenBy donne les signalements actifs qu'une interdiction cache.
func hiddenBy(ctx context.Context, tx pgx.Tx, occultation int64) ([]int64, error) {
	rows, err := tx.Query(ctx, `
		SELECT r.id FROM report r, occultation o
		WHERE o.id = $1 AND r.expires_at > now() AND r.kind NOT IN `+neverHidden+`
		  AND (ST_DWithin(r.geom, o.center, o.radius_m) OR ST_DWithin(r.shown, o.center, o.radius_m + r.zone_m / 2.0))`, occultation)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[int64])
}

func reportScope(id int64) string { return "report:" + strconv.FormatInt(id, 10) }
