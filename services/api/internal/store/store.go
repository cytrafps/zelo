// Package store persiste les données dans PostgreSQL + PostGIS.
package store

import (
	"cmp"
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/cytrafps/zelo/services/api/internal/fuel"
	"github.com/cytrafps/zelo/services/api/internal/irve"
	"github.com/cytrafps/zelo/services/api/internal/junction"
	"github.com/cytrafps/zelo/services/api/internal/parking"
	"github.com/cytrafps/zelo/services/api/internal/servicearea"
	"github.com/cytrafps/zelo/services/api/internal/trust"
	"github.com/cytrafps/zelo/services/api/internal/vma"
)

//go:embed schema.sql
var schema string

// schemaHash identifie le schéma embarqué : il n'est rejoué que s'il a changé depuis le dernier
// démarrage. Rien à numéroter à la main : modifier schema.sql suffit.
var schemaHash = func() string {
	sum := sha256.Sum256([]byte(schema))
	return hex.EncodeToString(sum[:])
}()

type Store struct {
	db  *pgxpool.Pool
	url string // pour les connexions dédiées (LISTEN, verrou de collecte)
}

// Open attend la base jusqu'à 30 s : au démarrage d'un conteneur ou d'un pod,
// PostgreSQL peut encore être en train de s'initialiser.
func Open(ctx context.Context, url string) (*Store, error) {
	cfg, err := poolConfig(url)
	if err != nil {
		return nil, err
	}
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, err
	}
	if err := pingRetry(ctx, db, 30*time.Second); err != nil {
		db.Close()
		return nil, err
	}
	if err := migrate(ctx, db); err != nil {
		db.Close()
		return nil, fmt.Errorf("schéma: %w", err)
	}
	return &Store{db: db, url: url}, nil
}

// poolConfig complète l'URL par des valeurs sûres, sauf si elle les fixe déjà
// (pool_max_conns, connect_timeout, options=-c statement_timeout=…) :
// une base lente ou bloquée renvoie une erreur au lieu d'accumuler les requêtes en attente.
func poolConfig(url string) (*pgxpool.Config, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, err
	}
	if !strings.Contains(url, "pool_max_conns") {
		cfg.MaxConns = 10 // deux répliques : 20 connexions, loin des 100 de PostgreSQL
	}
	if cfg.ConnConfig.ConnectTimeout == 0 {
		cfg.ConnConfig.ConnectTimeout = 5 * time.Second
	}
	if _, ok := cfg.ConnConfig.RuntimeParams["statement_timeout"]; !ok && !strings.Contains(url, "statement_timeout") {
		// Large : les collectes écrivent des dizaines de milliers de lignes en une requête.
		cfg.ConnConfig.RuntimeParams["statement_timeout"] = "60s"
	}
	// Compilation à la volée coupée : sur les grandes tables, PostgreSQL y passait 130 ms par requête
	// pour des lectures de quelques millisecondes.
	if _, ok := cfg.ConnConfig.RuntimeParams["jit"]; !ok {
		cfg.ConnConfig.RuntimeParams["jit"] = "off"
	}
	return cfg, nil
}

// bulk ouvre la transaction d'un gros import : des centaines de milliers de lignes, qui peuvent
// dépasser sur un disque dur le délai d'une requête ordinaire. Le contexte de la collecte la borne.
func (s *Store) bulk(ctx context.Context, fn func(pgx.Tx) error) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SET LOCAL statement_timeout = 0`); err != nil {
			return err
		}
		return fn(tx)
	})
}

// schemaLock sérialise l'application du schéma : deux répliques qui démarrent ensemble
// se bloqueraient sinon mutuellement (deadlock sur les CREATE … IF NOT EXISTS).
const schemaLock int64 = 0x7a656c6f + 1

// migrate applique schema.sql s'il a changé. Rejoué à chaque démarrage, chaque ALTER TABLE prenait
// le verrou ACCESS EXCLUSIVE même pour une colonne déjà là : une lecture en cours (collecte des
// bornes toutes les 5 min) faisait échouer le démarrage, et bloquait les requêtes derrière lui.
// Le schéma reste idempotent (IF NOT EXISTS) : revenir à une image plus ancienne le rejoue sans risque.
func migrate(ctx context.Context, db *pgxpool.Pool) error {
	return pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		// Un ALTER TABLE attend que la table soit libre, et toutes les lectures attendent derrière lui :
		// plutôt échouer (le pod redémarre et réessaie) que figer l'API derrière une collecte en cours.
		if _, err := tx.Exec(ctx, `SET LOCAL lock_timeout = '5s'`); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, schemaLock); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `CREATE TABLE IF NOT EXISTS schema_version (
			id boolean PRIMARY KEY DEFAULT true CHECK (id),
			hash text NOT NULL,
			applied_at timestamptz NOT NULL DEFAULT now()
		)`); err != nil {
			return err
		}
		var applied string
		err := tx.QueryRow(ctx, `SELECT hash FROM schema_version`).Scan(&applied)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if applied == schemaHash {
			return nil
		}
		if _, err := tx.Exec(ctx, schema); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `INSERT INTO schema_version (hash) VALUES ($1)
			ON CONFLICT (id) DO UPDATE SET hash = EXCLUDED.hash, applied_at = now()`, schemaHash)
		return err
	})
}

func pingRetry(ctx context.Context, db *pgxpool.Pool, max time.Duration) error {
	ctx, cancel := context.WithTimeout(ctx, max)
	defer cancel()
	for wait := 250 * time.Millisecond; ; wait = min(2*wait, 4*time.Second) {
		err := db.Ping(ctx)
		if err == nil {
			return nil
		}
		select {
		case <-ctx.Done():
			return err
		case <-time.After(wait):
		}
	}
}

func (s *Store) Close()                         { s.db.Close() }
func (s *Store) Ping(ctx context.Context) error { return s.db.Ping(ctx) }

// PoolStat : état du pool de connexions, exposé à Prometheus.
func (s *Store) PoolStat() *pgxpool.Stat { return s.db.Stat() }

// BBox en degrés WGS84.
type BBox struct{ MinLon, MinLat, MaxLon, MaxLat float64 }

const envelope = `ST_MakeEnvelope($1, $2, $3, $4, 4326)::geography`

// center : centre de la zone demandée. Quand la limite coupe la liste, on garde les plus proches
// du centre de l'écran plutôt qu'un échantillon arbitraire.
const center = `ST_SetSRID(ST_MakePoint(($1 + $3) / 2, ($2 + $4) / 2), 4326)::geography`

// --- Écritures : COPY dans une table temporaire puis upsert, en une transaction.

// minFuelShare : un flux qui compte moins de 70 % des stations connues est tronqué ou cassé ; on
// garde les prix d'avant plutôt que d'effacer ceux des stations manquantes.
const minFuelShare = 0.7

// minFuelGuard : en dessous, pas de comparaison (base de test, zone minuscule) ; un flux vide reste refusé.
const minFuelGuard = 20

func (s *Store) SaveFuel(ctx context.Context, stations []fuel.Station) error {
	if len(stations) == 0 {
		return errors.New("flux carburant vide : import ignoré pour ne pas effacer les prix")
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		var known int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM fuel_station`).Scan(&known); err != nil {
			return err
		}
		if known >= minFuelGuard && float64(len(stations)) < minFuelShare*float64(known) {
			return fmt.Errorf("flux carburant de %d stations pour %d connues : import refusé", len(stations), known)
		}
		if _, err := tx.Exec(ctx, `
			CREATE TEMP TABLE tmp_station (id text, lon float8, lat float8, address text, city text, postcode text, hours jsonb) ON COMMIT DROP;
			CREATE TEMP TABLE tmp_price (station_id text, fuel text, price numeric(6,3), updated_at timestamptz) ON COMMIT DROP;
			CREATE TEMP TABLE tmp_outage (station_id text, fuel text, since timestamptz) ON COMMIT DROP;`); err != nil {
			return err
		}
		now := time.Now()
		var prices, outages [][]any
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_station"},
			[]string{"id", "lon", "lat", "address", "city", "postcode", "hours"},
			pgx.CopyFromSlice(len(stations), func(i int) ([]any, error) {
				st := stations[i]
				for _, p := range st.Prices {
					prices = append(prices, []any{st.ID, p.Fuel, p.Value, p.UpdatedAt})
				}
				for _, o := range st.Outages {
					if o.Active(now) {
						outages = append(outages, []any{st.ID, o.Fuel, o.Since})
					}
				}
				return []any{st.ID, st.Lon, st.Lat, st.Address, st.City, st.Postcode, st.Hours}, nil
			})); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_price"},
			[]string{"station_id", "fuel", "price", "updated_at"}, pgx.CopyFromRows(prices)); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_outage"},
			[]string{"station_id", "fuel", "since"}, pgx.CopyFromRows(outages)); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO fuel_station (id, geom, address, city, postcode, hours, seen_at)
			SELECT DISTINCT ON (id) id, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography, address, city, postcode, hours, now()
			FROM tmp_station
			ON CONFLICT (id) DO UPDATE SET geom = EXCLUDED.geom, address = EXCLUDED.address,
				city = EXCLUDED.city, postcode = EXCLUDED.postcode, hours = EXCLUDED.hours, seen_at = now()
			-- Toutes les 10 min, ~10 000 stations inchangées : on ne réécrit une ligne que si elle change,
			-- ou une fois par jour pour seen_at (la purge à 7 jours n'a pas besoin de plus de précision).
			WHERE fuel_station.seen_at < now() - interval '1 day'
				OR ST_AsBinary(fuel_station.geom) IS DISTINCT FROM ST_AsBinary(EXCLUDED.geom)
				OR (fuel_station.address, fuel_station.city, fuel_station.postcode, fuel_station.hours)
					IS DISTINCT FROM (EXCLUDED.address, EXCLUDED.city, EXCLUDED.postcode, EXCLUDED.hours);

			-- Chaque changement de prix entre aussi dans l'historique (fuel_price_day) : le prix du
			-- jour, ou NULL pour un carburant que la station ne vend plus.
			WITH gone AS (
				DELETE FROM fuel_price p WHERE NOT EXISTS (
					SELECT 1 FROM tmp_price t WHERE t.station_id = p.station_id AND t.fuel = p.fuel)
				RETURNING station_id, fuel)
			INSERT INTO fuel_price_day (station_id, fuel, day, price)
			SELECT station_id, fuel, (now() AT TIME ZONE 'Europe/Paris')::date, NULL FROM gone
			ON CONFLICT (station_id, fuel, day) DO UPDATE SET price = NULL;

			WITH changed AS (
				INSERT INTO fuel_price (station_id, fuel, price, updated_at)
				SELECT DISTINCT ON (station_id, fuel) station_id, fuel, price, updated_at
				FROM tmp_price ORDER BY station_id, fuel, updated_at DESC
				ON CONFLICT (station_id, fuel) DO UPDATE SET price = EXCLUDED.price, updated_at = EXCLUDED.updated_at
				WHERE fuel_price.updated_at IS DISTINCT FROM EXCLUDED.updated_at
				RETURNING station_id, fuel, price, updated_at)
			-- Un prix qui revient après un « retiré » (carburant remis, station absente d'un flux)
			-- compte à partir du jour de son retour, même s'il porte une date plus ancienne : sinon la
			-- ligne « retiré » masquerait le prix jusqu'à son prochain changement.
			INSERT INTO fuel_price_day (station_id, fuel, day, price)
			SELECT c.station_id, c.fuel, CASE
					WHEN EXISTS (SELECT 1 FROM fuel_price_day h WHERE h.station_id = c.station_id AND h.fuel = c.fuel
						AND h.price IS NULL AND h.day >= (c.updated_at AT TIME ZONE 'Europe/Paris')::date)
					THEN (now() AT TIME ZONE 'Europe/Paris')::date
					ELSE (c.updated_at AT TIME ZONE 'Europe/Paris')::date END, c.price FROM changed c
			ON CONFLICT (station_id, fuel, day) DO UPDATE SET price = EXCLUDED.price
			WHERE fuel_price_day.price IS DISTINCT FROM EXCLUDED.price;

			-- Quelques centaines de ruptures au plus : remplacées en bloc, après les stations (clé étrangère).
			DELETE FROM fuel_outage;
			INSERT INTO fuel_outage (station_id, fuel, since)
			SELECT DISTINCT ON (t.station_id, t.fuel) t.station_id, t.fuel, t.since
			FROM tmp_outage t JOIN fuel_station f ON f.id = t.station_id
			ORDER BY t.station_id, t.fuel, t.since;

			DELETE FROM fuel_station WHERE seen_at < now() - interval '7 days';`)
		return err
	})
}

// PruneFuelHistory ne garde de l'historique des prix que les 35 derniers jours, plus, pour
// chaque station et carburant, le changement qui précède la fenêtre (le prix de son premier jour).
func (s *Store) PruneFuelHistory(ctx context.Context) (int64, error) {
	tag, err := s.db.Exec(ctx, `
		WITH cut AS (SELECT (now() AT TIME ZONE 'Europe/Paris')::date - 35 AS d)
		DELETE FROM fuel_price_day h USING cut WHERE h.day < cut.d AND EXISTS (
			SELECT 1 FROM fuel_price_day n WHERE n.station_id = h.station_id AND n.fuel = h.fuel
				AND n.day > h.day AND n.day <= cut.d)`)
	return tag.RowsAffected(), err
}

// FuelDay : prix d'un carburant sur une zone, un jour donné (prix en vigueur en fin de journée).
type FuelDay struct {
	Day      string  `json:"day"` // AAAA-MM-JJ, heure de Paris
	Avg      float64 `json:"avg"`
	Min      float64 `json:"min"`
	Max      float64 `json:"max"`
	Stations int     `json:"stations"`
	// Complete : la collecte avait commencé ce jour-là ; avant, la moyenne ne porte que sur les
	// stations dont le prix n'a plus changé depuis.
	Complete bool `json:"complete"`
	// Week : évolution moyenne (euros) sur 7 jours, station par station, sur les stations qui ont
	// un prix les deux jours ; null si la collecte n'avait pas commencé 7 jours plus tôt.
	Week *float64 `json:"week"`
}

// FuelTrend renvoie, pour chacun des derniers jours (aujourd'hui compris), la moyenne, le
// minimum et le maximum des prix en vigueur dans la zone : le dernier prix publié à cette date,
// s'il a moins de 30 jours (au-delà, la station ne publie plus). Un jour sans prix est absent.
func (s *Store) FuelTrend(ctx context.Context, b BBox, fuel string, days int) ([]FuelDay, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // lecture seule
	// Le planificateur surestime generate_series et compile la requête (JIT) : ~300 ms perdus.
	if _, err := tx.Exec(ctx, `SET LOCAL jit = off`); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `
		WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Paris')::date AS d),
		days AS (SELECT generate_series(today.d - ($6::int - 1), today.d, interval '1 day')::date AS day FROM today),
		zone AS (SELECT id FROM fuel_station WHERE ST_Intersects(geom, `+envelope+`)),
		start AS (SELECT started FROM fuel_history)
		SELECT to_char(days.day, 'YYYY-MM-DD'), avg(p.price)::float8, min(p.price)::float8, max(p.price)::float8,
			count(*), days.day >= start.started,
			CASE WHEN days.day - 7 >= start.started THEN (avg(p.price - w.price) FILTER (WHERE w.price IS NOT NULL))::float8 END
		FROM days CROSS JOIN zone CROSS JOIN start
		JOIN LATERAL (
			SELECT h.price FROM fuel_price_day h
			WHERE h.station_id = zone.id AND h.fuel = $5 AND h.day <= days.day AND h.day > days.day - 30
			ORDER BY h.day DESC LIMIT 1) p ON p.price IS NOT NULL
		LEFT JOIN LATERAL (
			SELECT h.price FROM fuel_price_day h
			WHERE h.station_id = zone.id AND h.fuel = $5 AND h.day <= days.day - 7 AND h.day > days.day - 37
			ORDER BY h.day DESC LIMIT 1) w ON true
		GROUP BY days.day, start.started ORDER BY days.day`, b.MinLon, b.MinLat, b.MaxLon, b.MaxLat, fuel, days)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (FuelDay, error) {
		var d FuelDay
		err := r.Scan(&d.Day, &d.Avg, &d.Min, &d.Max, &d.Stations, &d.Complete, &d.Week)
		return d, err
	})
}

func (s *Store) SaveChargePoints(ctx context.Context, points []irve.ChargePoint) error {
	return s.bulk(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_cp (
			id text, station_id text, station_name text, operator text, address text,
			lon float8, lat float8, power_kw real, sockets text[], free boolean, card_payment boolean, hours text,
			price_kwh real, price_from boolean, reserved boolean, pmr text, max_height real, two_wheels boolean,
			placement text, bookable boolean) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_cp"},
			[]string{"id", "station_id", "station_name", "operator", "address", "lon", "lat", "power_kw", "sockets", "free", "card_payment", "hours", "price_kwh", "price_from",
				"reserved", "pmr", "max_height", "two_wheels", "placement", "bookable"},
			pgx.CopyFromSlice(len(points), func(i int) ([]any, error) {
				p := points[i]
				var price *float32
				if p.PriceKWh != nil {
					v := float32(*p.PriceKWh)
					price = &v
				}
				var height *float32
				if p.MaxHeight != nil {
					h := float32(*p.MaxHeight)
					height = &h
				}
				return []any{p.ID, p.StationID, p.StationName, p.Operator, p.Address, p.Lon, p.Lat,
					float32(p.PowerKW), p.Sockets, p.Free, p.CardPayment, p.Hours, price, p.PriceFrom,
					p.Reserved, p.PMR, height, p.TwoWheels, p.Placement, p.Bookable}, nil
			})); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO charge_point (id, station_id, station_name, operator, address, geom, power_kw, sockets, free, card_payment, hours,
				price_kwh, price_from, reserved, pmr, max_height, two_wheels, placement, bookable, seen_at)
			SELECT id, station_id, station_name, operator, address, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography,
				power_kw, coalesce(sockets, '{}'), free, card_payment, hours, price_kwh, price_from,
				reserved, coalesce(pmr, ''), max_height, two_wheels, coalesce(placement, ''), bookable, now()
			FROM tmp_cp
			ON CONFLICT (id) DO UPDATE SET station_id = EXCLUDED.station_id, station_name = EXCLUDED.station_name,
				operator = EXCLUDED.operator, address = EXCLUDED.address, geom = EXCLUDED.geom, power_kw = EXCLUDED.power_kw,
				sockets = EXCLUDED.sockets, free = EXCLUDED.free, card_payment = EXCLUDED.card_payment,
				hours = EXCLUDED.hours, price_kwh = EXCLUDED.price_kwh, price_from = EXCLUDED.price_from,
				reserved = EXCLUDED.reserved, pmr = EXCLUDED.pmr, max_height = EXCLUDED.max_height, two_wheels = EXCLUDED.two_wheels,
				placement = EXCLUDED.placement, bookable = EXCLUDED.bookable, seen_at = now();

			DELETE FROM charge_point WHERE seen_at < now() - interval '7 days';`)
		return err
	})
}

// SaveChargeStatus enregistre l'état courant des points de charge connus, et ajoute à l'historique
// ceux dont l'état ou l'occupation a changé. Renvoie le nombre de changements historisés.
func (s *Store) SaveChargeStatus(ctx context.Context, statuses []irve.Status) (int64, error) {
	var changes int64
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_cs (id text, state text, occupancy text, observed_at timestamptz) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_cs"}, []string{"id", "state", "occupancy", "observed_at"},
			pgx.CopyFromSlice(len(statuses), func(i int) ([]any, error) {
				st := statuses[i]
				return []any{st.ID, st.State, st.Occupancy, st.ObservedAt}, nil
			})); err != nil {
			return err
		}
		// Le flux est national (~90 000 points) : seuls les points connus (zone importée) sont gardés,
		// le plus récent par point. Un horodatage dans le futur figerait l'état : jamais remplacé,
		// toujours « récent ».
		if _, err := tx.Exec(ctx, `
			CREATE TEMP TABLE tmp_last ON COMMIT DROP AS
			SELECT DISTINCT ON (t.id) t.id, t.state, t.occupancy, t.observed_at
			FROM tmp_cs t JOIN charge_point c ON c.id = t.id
			WHERE t.observed_at <= now() + interval '10 minutes'
			ORDER BY t.id, t.observed_at DESC`); err != nil {
			return err
		}
		// Historique d'abord : comparé à l'état courant d'avant cette collecte
		tag, err := tx.Exec(ctx, `
			INSERT INTO charge_status_history (id, state, occupancy, observed_at)
			SELECT l.id, l.state, l.occupancy, l.observed_at
			FROM tmp_last l LEFT JOIN charge_status s ON s.id = l.id
			WHERE s.id IS NULL
				OR (s.observed_at < l.observed_at AND (s.state, s.occupancy) IS DISTINCT FROM (l.state, l.occupancy))
			ON CONFLICT DO NOTHING`)
		if err != nil {
			return err
		}
		changes = tag.RowsAffected()
		// Les états de points disparus ou figés depuis une semaine sont effacés.
		_, err = tx.Exec(ctx, `
			INSERT INTO charge_status (id, state, occupancy, observed_at)
			SELECT id, state, occupancy, observed_at FROM tmp_last
			ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, occupancy = EXCLUDED.occupancy, observed_at = EXCLUDED.observed_at
			WHERE charge_status.observed_at < EXCLUDED.observed_at;

			DELETE FROM charge_status s
			WHERE s.observed_at < now() - interval '7 days'
				OR NOT EXISTS (SELECT 1 FROM charge_point c WHERE c.id = s.id);`)
		return err
	})
	return changes, err
}

// StatusChange : un changement d'état d'un point de charge.
type StatusChange struct {
	State      string    `json:"state"`
	Occupancy  string    `json:"occupancy"`
	ObservedAt time.Time `json:"observed_at"`
}

// ChargeHistory renvoie les changements d'état d'un point de charge depuis since, du plus ancien
// au plus récent, précédés de l'état en vigueur à since s'il est connu.
func (s *Store) ChargeHistory(ctx context.Context, id string, since time.Time) ([]StatusChange, error) {
	rows, err := s.db.Query(ctx, `
		(SELECT state, occupancy, observed_at FROM charge_status_history
		 WHERE id = $1 AND observed_at < $2 ORDER BY observed_at DESC LIMIT 1)
		UNION ALL
		(SELECT state, occupancy, observed_at FROM charge_status_history
		 WHERE id = $1 AND observed_at >= $2)
		ORDER BY observed_at`, id, since)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[StatusChange])
}

// Une preuve terrain ne garde ses empreintes que tant qu'elles servent : celle de l'appareil pendant
// la fenêtre du moteur de confiance (une preuve plus vieille ne compte plus), celle du réseau pendant
// les 90 jours de la fiabilité des opérateurs. Au-delà, la preuve reste pour l'historique, sans
// rien qui relie entre elles les bornes visitées par un même téléphone (#246).
const (
	checkDeviceKeep = trust.MaxHalfLives * trust.WorksHalfLife
	checkNetKeep    = 90 * 24 * time.Hour
)

// PruneChargeHistory efface l'historique des états de plus de 90 jours (France entière : de l'ordre de
// 100 Mo par jour, ADR 0032) et les preuves terrain de plus de 400 jours, et
// retire des preuves plus récentes les empreintes qui ne servent plus.
func (s *Store) PruneChargeHistory(ctx context.Context) (int64, error) {
	var n int64
	for _, q := range []struct {
		sql string
		arg any
	}{
		{`DELETE FROM charge_status_history WHERE observed_at < now() - interval '90 days'`, nil},
		{`DELETE FROM charge_check WHERE created_at < now() - interval '400 days'`, nil},
		{`UPDATE charge_check SET device = '' WHERE device <> '' AND created_at < now() - make_interval(secs => $1)`, checkDeviceKeep.Seconds()},
		{`UPDATE charge_check SET net = '' WHERE net <> '' AND created_at < now() - make_interval(secs => $1)`, checkNetKeep.Seconds()},
	} {
		args := []any{}
		if q.arg != nil {
			args = append(args, q.arg)
		}
		tag, err := s.db.Exec(ctx, q.sql, args...)
		if err != nil {
			return n, err
		}
		n += tag.RowsAffected()
	}
	return n, nil
}

// SaveParkings remplace les parkings de la zone importée : un parking disparu d'OSM disparaît ici.
func (s *Store) SaveParkings(ctx context.Context, parkings []parking.Parking) error {
	if len(parkings) == 0 {
		return errors.New("aucun parking reçu : import ignoré pour ne pas vider la table")
	}
	return s.bulk(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_pk (
			id text, name text, operator text, kind text, lon float8, lat float8, capacity int, disabled int,
			charging int, fee boolean, max_height real, opening_hours text, park_ride boolean, vehicle text, covered boolean) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_pk"},
			[]string{"id", "name", "operator", "kind", "lon", "lat", "capacity", "disabled", "charging", "fee", "max_height", "opening_hours", "park_ride", "vehicle", "covered"},
			pgx.CopyFromSlice(len(parkings), func(i int) ([]any, error) {
				p := parkings[i]
				var h *float32
				if p.MaxHeight != nil {
					v := float32(*p.MaxHeight)
					h = &v
				}
				return []any{p.ID, p.Name, p.Operator, p.Kind, p.Lon, p.Lat, p.Capacity, p.Disabled, p.Charging,
					p.Fee, h, p.OpeningHours, p.ParkRide, cmp.Or(p.Vehicle, "car"), p.Covered}, nil
			})); err != nil {
			return err
		}
		// now() vaut l'heure de début de la transaction : tout ce qui n'a pas été vu dans cet import est supprimé.
		_, err := tx.Exec(ctx, `
			INSERT INTO parking (id, name, operator, kind, geom, capacity, disabled, charging, fee, max_height, opening_hours, park_ride, vehicle, covered, seen_at)
			SELECT DISTINCT ON (id) id, name, operator, kind, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography,
				capacity, disabled, charging, fee, max_height, opening_hours, park_ride, vehicle, covered, now()
			FROM tmp_pk
			ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, operator = EXCLUDED.operator, kind = EXCLUDED.kind,
				geom = EXCLUDED.geom, capacity = EXCLUDED.capacity, disabled = EXCLUDED.disabled, charging = EXCLUDED.charging,
				fee = EXCLUDED.fee, max_height = EXCLUDED.max_height, opening_hours = EXCLUDED.opening_hours,
				park_ride = EXCLUDED.park_ride, vehicle = EXCLUDED.vehicle, covered = EXCLUDED.covered, seen_at = now();

			DELETE FROM parking WHERE seen_at < now();`)
		return err
	})
}

// SaveControls remplace les feux et stops : comme pour les parkings, ce qui a disparu d'OSM disparaît.
func (s *Store) SaveControls(ctx context.Context, controls []junction.Control) error {
	if len(controls) == 0 {
		return errors.New("aucun feu ni stop reçu : import ignoré pour ne pas vider la table")
	}
	return s.bulk(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_jc (id text, kind text, lon float8, lat float8) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_jc"}, []string{"id", "kind", "lon", "lat"},
			pgx.CopyFromSlice(len(controls), func(i int) ([]any, error) {
				c := controls[i]
				return []any{c.ID, c.Kind, c.Lon, c.Lat}, nil
			})); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			DELETE FROM junction_control j WHERE NOT EXISTS (SELECT 1 FROM tmp_jc t WHERE t.id = j.id);
			INSERT INTO junction_control (id, kind, geom)
			SELECT DISTINCT ON (id) id, kind, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography FROM tmp_jc
			ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, geom = EXCLUDED.geom
			WHERE (junction_control.kind, ST_AsBinary(junction_control.geom)) IS DISTINCT FROM (EXCLUDED.kind, ST_AsBinary(EXCLUDED.geom));`)
		return err
	})
}

// SaveSpeedSigns remplace tous les panneaux de vitesse. Un import qui en perd plus de la moitié est
// refusé : un fichier tronqué ne vide pas la table.
func (s *Store) SaveSpeedSigns(ctx context.Context, signs []vma.Sign) error {
	if len(signs) == 0 {
		return errors.New("aucun panneau de vitesse reçu : import ignoré pour ne pas vider la table")
	}
	return s.bulk(ctx, func(tx pgx.Tx) error {
		var known int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM speed_sign`).Scan(&known); err != nil {
			return err
		}
		if known > 0 && len(signs)*2 < known {
			return fmt.Errorf("%d panneaux de vitesse reçus pour %d connus : import refusé", len(signs), known)
		}
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_vma (kind text, speed int2, reminder bool, ahead_m int4, vehicles text[], lon float8, lat float8) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_vma"}, []string{"kind", "speed", "reminder", "ahead_m", "vehicles", "lon", "lat"},
			pgx.CopyFromSlice(len(signs), func(i int) ([]any, error) {
				x := signs[i]
				v := x.Vehicles
				if v == nil {
					v = []string{}
				}
				return []any{x.Kind, int16(x.Speed), x.Reminder, int32(x.AheadM), v, x.Lon, x.Lat}, nil
			})); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			DELETE FROM speed_sign;
			INSERT INTO speed_sign (kind, speed, reminder, ahead_m, vehicles, geom)
			SELECT kind, speed, reminder, ahead_m, vehicles, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography FROM tmp_vma;`)
		return err
	})
}

// SpeedSignsAlong : les panneaux de vitesse à moins de within mètres d'un tracé [lon, lat].
func (s *Store) SpeedSignsAlong(ctx context.Context, line [][2]float64, within float64) ([]vma.Sign, error) {
	if len(line) < 2 {
		return nil, nil
	}
	lons, lats := make([]float64, len(line)), make([]float64, len(line))
	for i, p := range line {
		lons[i], lats[i] = p[0], p[1]
	}
	rows, err := s.db.Query(ctx, `
		WITH line AS (
			SELECT ST_MakeLine(ST_SetSRID(ST_MakePoint(lon, lat), 4326) ORDER BY ord)::geography AS g
			FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS p(lon, lat, ord)
		)
		SELECT ST_Y(v.geom::geometry), ST_X(v.geom::geometry), v.kind, v.speed, v.reminder, v.ahead_m, v.vehicles
		FROM speed_sign v, line
		WHERE ST_DWithin(v.geom, line.g, $3)`,
		lons, lats, within)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (vma.Sign, error) {
		var x vma.Sign
		var speed int16
		err := r.Scan(&x.Lat, &x.Lon, &x.Kind, &speed, &x.Reminder, &x.AheadM, &x.Vehicles)
		x.Speed = int(speed)
		if len(x.Vehicles) == 0 {
			x.Vehicles = nil
		}
		return x, err
	})
}

// TollPoint : un poste de péage et le nom de sa gare dans la grille (vide : non rattaché).
type TollPoint struct {
	ID       string
	Gare     string
	Lat, Lon float64
}

// SaveTollPoints remplace les postes de péage. Un import qui rattache moins de la moitié des postes
// de la fois précédente (renommages en masse dans OSM, grille changée) est refusé : mieux vaut les
// anciens rattachements, à relire dans le journal, qu'une table presque vide.
func (s *Store) SaveTollPoints(ctx context.Context, points []TollPoint) error {
	matched := 0
	for _, p := range points {
		if p.Gare != "" {
			matched++
		}
	}
	if matched == 0 {
		return errors.New("aucun poste de péage rattaché : import ignoré pour ne pas vider la table")
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		var before int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM toll_point WHERE gare IS NOT NULL`).Scan(&before); err != nil {
			return err
		}
		if matched*2 < before {
			return fmt.Errorf("%d postes rattachés contre %d avant : import refusé", matched, before)
		}
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_tp (id text, gare text, lon float8, lat float8) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_tp"}, []string{"id", "gare", "lon", "lat"},
			pgx.CopyFromSlice(len(points), func(i int) ([]any, error) {
				p := points[i]
				var gare any
				if p.Gare != "" {
					gare = p.Gare
				}
				return []any{p.ID, gare, p.Lon, p.Lat}, nil
			})); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			DELETE FROM toll_point;
			INSERT INTO toll_point (id, gare, geom)
			SELECT DISTINCT ON (id) id, gare, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography FROM tmp_tp;`)
		return err
	})
}

// TollPointsAlong : postes de péage à moins de `within` mètres du tracé (sans ordre : le trajet
// les ordonne). Le tracé est coupé en petits morceaux, comme pour les feux, et un premier filtre en
// degrés sur l'index évite la distance géodésique à chaque poste de l'emprise d'un morceau.
func (s *Store) TollPointsAlong(ctx context.Context, line [][2]float64, within float64) ([]TollPoint, error) {
	if len(line) < 2 {
		return nil, nil
	}
	lons, lats := make([]float64, len(line)), make([]float64, len(line))
	for i, p := range line {
		lons[i], lats[i] = p[0], p[1]
	}
	rows, err := s.db.Query(ctx, `
		WITH line AS (
			SELECT ST_Subdivide(ST_MakeLine(ST_SetSRID(ST_MakePoint(lon, lat), 4326) ORDER BY ord), 64) AS g
			FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS p(lon, lat, ord)
		)
		SELECT DISTINCT ON (t.id) t.id, coalesce(t.gare, ''), ST_Y(t.geom::geometry), ST_X(t.geom::geometry)
		FROM line JOIN toll_point t ON ST_DWithin(t.geom::geometry, line.g, $3 / 70000.0)
			AND ST_DWithin(t.geom, line.g::geography, $3)`,
		lons, lats, within)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[TollPoint])
}

// SaveAreas remplace les aires d'autoroute de la zone importée.
func (s *Store) SaveAreas(ctx context.Context, areas []servicearea.Area) error {
	if len(areas) == 0 {
		return errors.New("aucune aire reçue : import ignoré pour ne pas vider la table")
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_sa (id text, kind text, name text, operator text, ring text, lon float8, lat float8, services text[]) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_sa"}, []string{"id", "kind", "name", "operator", "ring", "lon", "lat", "services"},
			pgx.CopyFromSlice(len(areas), func(i int) ([]any, error) {
				a := areas[i]
				return []any{a.ID, a.Kind, a.Name, a.Operator, wktPolygon(a.Ring), a.Lon, a.Lat, a.Services}, nil
			})); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			DELETE FROM service_area a WHERE NOT EXISTS (SELECT 1 FROM tmp_sa t WHERE t.id = a.id);
			INSERT INTO service_area (id, kind, name, operator, geom, center, services)
			SELECT DISTINCT ON (id) id, kind, name, operator,
				-- ST_MakeValid : un contour OSM qui se recoupe reste exploitable.
				ST_MakeValid(ST_GeomFromText(ring, 4326))::geography,
				ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography, services
			FROM tmp_sa
			WHERE ST_GeometryType(ST_MakeValid(ST_GeomFromText(ring, 4326))) = 'ST_Polygon'
			ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, name = EXCLUDED.name, operator = EXCLUDED.operator,
				geom = EXCLUDED.geom, center = EXCLUDED.center, services = EXCLUDED.services;`)
		return err
	})
}

func wktPolygon(ring [][2]float64) string {
	var b strings.Builder
	b.WriteString("POLYGON((")
	for i, p := range ring {
		if i > 0 {
			b.WriteByte(',')
		}
		fmt.Fprintf(&b, "%.7f %.7f", p[0], p[1])
	}
	b.WriteString("))")
	return b.String()
}

// --- Lectures

// AreaOnRoute : une aire proche d'un tracé, avec les prix et les bornes de ce qu'elle contient.
type AreaOnRoute struct {
	ID, Kind, Name string
	Lat, Lon       float64
	Services       []string
	Fuel           map[string]float64
	ChargeTotal    int
	ChargeFree     int
	ChargeBroken   int // points hors service
	ChargeKnown    int // points avec un état publié depuis moins de 24 h
}

// AreasAlong : aires à moins de within mètres du tracé ([lon, lat]). Carburant : le prix le plus
// bas de chaque carburant aux stations de l'aire ; recharge : ses points et leur état. Le tracé est
// coupé en petits morceaux, comme pour les feux.
func (s *Store) AreasAlong(ctx context.Context, line [][2]float64, within float64) ([]AreaOnRoute, error) {
	if len(line) < 2 {
		return nil, nil
	}
	lons, lats := make([]float64, len(line)), make([]float64, len(line))
	for i, p := range line {
		lons[i], lats[i] = p[0], p[1]
	}
	rows, err := s.db.Query(ctx, `
		WITH line AS (
			SELECT ST_Subdivide(ST_Simplify(ST_MakeLine(ST_SetSRID(ST_MakePoint(lon, lat), 4326) ORDER BY ord), 0.00005), 64)::geography AS g
			FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS p(lon, lat, ord)
		), near AS (
			SELECT DISTINCT a.id FROM line JOIN service_area a ON ST_DWithin(a.geom, line.g, $3)
		)
		SELECT a.id, a.kind, a.name, ST_Y(a.center::geometry), ST_X(a.center::geometry), a.services,
			coalesce((
				SELECT jsonb_object_agg(fuel, price) FROM (
					SELECT p.fuel, min(p.price)::float8 AS price
					FROM fuel_station f JOIN fuel_price p ON p.station_id = f.id
					WHERE ST_DWithin(f.geom, a.geom, 50) AND p.updated_at > now() - interval '7 days'
						AND NOT EXISTS (SELECT 1 FROM fuel_outage o WHERE o.station_id = p.station_id AND o.fuel = p.fuel)
					GROUP BY p.fuel) x), '{}'),
			c.total, c.free, c.broken, c.known
		FROM near JOIN service_area a USING (id)
		CROSS JOIN LATERAL (
			SELECT count(*) AS total,
				count(*) FILTER (WHERE st.occupancy = 'libre' AND st.state = 'en_service' AND st.observed_at > now() - interval '24 hours') AS free,
				count(*) FILTER (WHERE st.state = 'hors_service' AND st.observed_at > now() - interval '24 hours') AS broken,
				count(st.id) FILTER (WHERE st.observed_at > now() - interval '24 hours') AS known
			FROM charge_point cp LEFT JOIN charge_status st ON st.id = cp.id
			WHERE ST_DWithin(cp.geom, a.geom, 30)) c`, lons, lats, within)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (AreaOnRoute, error) {
		var a AreaOnRoute
		err := r.Scan(&a.ID, &a.Kind, &a.Name, &a.Lat, &a.Lon, &a.Services, &a.Fuel, &a.ChargeTotal, &a.ChargeFree, &a.ChargeBroken, &a.ChargeKnown)
		return a, err
	})
}

// ControlsAlong : feux, stops et cédez-le-passage à moins de within mètres du tracé, coupé en
// petits morceaux : l'emprise d'un trajet de 1 000 km d'un seul tenant contient presque tous les
// feux du pays, et l'index ne servirait à rien (7 s ; 0,2 s coupé).
func (s *Store) ControlsAlong(ctx context.Context, line [][2]float64, within float64) ([]junction.Control, error) {
	if len(line) < 2 {
		return nil, nil
	}
	lons, lats := make([]float64, len(line)), make([]float64, len(line))
	for i, p := range line {
		lons[i], lats[i] = p[0], p[1]
	}
	rows, err := s.db.Query(ctx, `
		WITH line AS (
			SELECT ST_Subdivide(ST_MakeLine(ST_SetSRID(ST_MakePoint(lon, lat), 4326) ORDER BY ord), 64)::geography AS g
			FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS p(lon, lat, ord)
		)
		SELECT DISTINCT ON (j.id) j.id, j.kind, ST_Y(j.geom::geometry), ST_X(j.geom::geometry)
		FROM line JOIN junction_control j ON ST_DWithin(j.geom, line.g, $3)`,
		lons, lats, within)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[junction.Control])
}

type FuelStation struct {
	ID      string  `json:"id"`
	Lat     float64 `json:"lat"`
	Lon     float64 `json:"lon"`
	Address string  `json:"address"`
	City    string  `json:"city"`
	// Prices : les carburants disponibles ; un carburant en rupture n'y figure pas.
	Prices map[string]float64 `json:"prices"`
	// OutOfStock : carburants en rupture de stock, avec le début de la rupture.
	OutOfStock map[string]time.Time `json:"outOfStock"`
	// PricedAt : date de chaque prix de Prices. Le flux date chaque carburant à part : le gazole
	// peut dater du matin et le SP98 de dix jours.
	PricedAt map[string]time.Time `json:"pricedAt"`
	// UpdatedAt est la mise à jour de prix la plus récente de la station.
	UpdatedAt time.Time `json:"updatedAt"`
	// Open : la station délivre du carburant maintenant ; nil si ses horaires du moment ne sont
	// pas publiés (un tiers des stations). Une station fermée n'est jamais « la moins chère ».
	Open *bool `json:"open"`
	// Automate : un automate 24/24 délivre le carburant, même boutique fermée.
	Automate bool `json:"automate"`
	// OpensAt : prochaine ouverture d'une station fermée, si ses horaires la donnent.
	OpensAt *time.Time `json:"opensAt"`
}

func (s *Store) FuelStations(ctx context.Context, b BBox, limit int) ([]FuelStation, error) {
	rows, err := s.db.Query(ctx, `
		SELECT s.id, ST_Y(s.geom::geometry), ST_X(s.geom::geometry), s.address, s.city,
			coalesce((SELECT jsonb_object_agg(p.fuel, p.price) FROM fuel_price p WHERE p.station_id = s.id
				AND NOT EXISTS (SELECT 1 FROM fuel_outage o WHERE o.station_id = s.id AND o.fuel = p.fuel)), '{}'),
			coalesce((SELECT jsonb_object_agg(p.fuel, p.updated_at) FROM fuel_price p WHERE p.station_id = s.id
				AND NOT EXISTS (SELECT 1 FROM fuel_outage o WHERE o.station_id = s.id AND o.fuel = p.fuel)), '{}'),
			coalesce((SELECT jsonb_object_agg(o.fuel, o.since) FROM fuel_outage o WHERE o.station_id = s.id), '{}'),
			coalesce((SELECT max(p.updated_at) FROM fuel_price p WHERE p.station_id = s.id), s.seen_at),
			s.hours
		FROM fuel_station s
		WHERE ST_Intersects(s.geom, `+envelope+`)
		ORDER BY s.geom <-> `+center+`
		LIMIT $5`, b.MinLon, b.MinLat, b.MaxLon, b.MaxLat, limit)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (FuelStation, error) {
		var f FuelStation
		var h *fuel.Hours
		if err := r.Scan(&f.ID, &f.Lat, &f.Lon, &f.Address, &f.City, &f.Prices, &f.PricedAt, &f.OutOfStock, &f.UpdatedAt, &h); err != nil {
			return f, err
		}
		if open, known, opens := h.State(now); known {
			f.Open = &open
			f.Automate = h.Automate
			if !opens.IsZero() {
				f.OpensAt = &opens
			}
		}
		return f, nil
	})
}

// ChargeStation regroupe les points de charge d'une même station.
type ChargeStation struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	Operator   string   `json:"operator"`
	Lat        float64  `json:"lat"`
	Lon        float64  `json:"lon"`
	MaxPowerKW float32  `json:"maxPowerKw"`
	Sockets    []string `json:"sockets"`
	Total      int      `json:"total"`
	// Available est nil quand aucun état récent (moins de 24 h) n'est publié.
	Available *int `json:"available"`
	// OutOfOrder : points déclarés hors service, même règle de fraîcheur. Sans lui, une station
	// entièrement en panne se lisait « 0 libre », comme une station pleine.
	OutOfOrder *int       `json:"outOfOrder"`
	ObservedAt *time.Time `json:"observedAt"`
	// Price : prix au kWh annoncé par l'opérateur, nil s'il n'est pas publié lisiblement.
	Price *ChargePrice `json:"price"`
	// Card : au moins un point se paie par carte bancaire à la borne, sans abonnement.
	Card bool `json:"card"`
	// Reserved : tous les points sont en « accès réservé » (clients, flotte…).
	Reserved bool `json:"reserved"`
	// PMR : au moins un point accessible en fauteuil ; false : aucun ; nil : inconnu.
	PMR *bool `json:"pmr"`
	// MaxHeight : la hauteur maximale la plus basse publiée pour la station (m), nil sinon.
	MaxHeight *float32 `json:"maxHeight"`
	TwoWheels bool     `json:"twoWheels"`
	Placement string   `json:"placement"` // voirie, parking, parking-clients, recharge-rapide, ou vide
	Bookable  bool     `json:"bookable"`
	// Trust : probabilité qu'au moins un point soit libre, et l'état du meilleur (ADR 0022).
	Trust trust.Assessment `json:"trust"`
}

type ChargePrice struct {
	// Free : tous les points de la station sont déclarés gratuits.
	Free bool    `json:"free"`
	KWh  float32 `json:"kwh"` // euros, le moins cher de la station
	// From : d'autres frais s'ajoutent, ou le prix varie selon le point : « dès … ».
	From bool `json:"from"`
}

func (s *Store) ChargeStations(ctx context.Context, b BBox, limit int) ([]ChargeStation, error) {
	rows, err := s.db.Query(ctx, `
		SELECT c.station_id, max(c.station_name), max(c.operator),
			ST_Y(ST_Centroid(ST_Collect(c.geom::geometry))), ST_X(ST_Centroid(ST_Collect(c.geom::geometry))),
			max(c.power_kw),
			(SELECT coalesce(array_agg(DISTINCT x), '{}') FROM charge_point c2, unnest(c2.sockets) AS x WHERE c2.station_id = c.station_id),
			count(*),
			count(*) FILTER (WHERE st.occupancy = 'libre' AND st.state = 'en_service' AND st.observed_at > now() - interval '24 hours'),
			count(*) FILTER (WHERE st.state = 'hors_service' AND st.observed_at > now() - interval '24 hours'),
			count(st.id) FILTER (WHERE st.observed_at > now() - interval '24 hours'),
			max(st.observed_at),
			bool_and(c.free), min(c.price_kwh), bool_or(c.price_from) OR count(DISTINCT c.price_kwh) > 1,
			bool_or(c.card_payment), bool_and(c.reserved),
			CASE WHEN bool_or(c.pmr IN ('accessible', 'réservé')) THEN true WHEN bool_and(c.pmr = 'non') THEN false END,
			min(c.max_height), bool_or(c.two_wheels), max(c.placement), bool_or(c.bookable)
		FROM charge_point c
		LEFT JOIN charge_status st ON st.id = c.id
		WHERE ST_Intersects(c.geom, `+envelope+`)
		GROUP BY c.station_id
		ORDER BY min(c.geom <-> `+center+`)
		LIMIT $5`, b.MinLon, b.MinLat, b.MaxLon, b.MaxLat, limit)
	if err != nil {
		return nil, err
	}
	stations, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (ChargeStation, error) {
		var c ChargeStation
		var free, broken, withStatus int
		var allFree, priceFrom bool
		var price *float32
		err := r.Scan(&c.ID, &c.Name, &c.Operator, &c.Lat, &c.Lon, &c.MaxPowerKW, &c.Sockets, &c.Total, &free, &broken, &withStatus, &c.ObservedAt,
			&allFree, &price, &priceFrom, &c.Card, &c.Reserved, &c.PMR, &c.MaxHeight, &c.TwoWheels, &c.Placement, &c.Bookable)
		if withStatus > 0 {
			c.Available, c.OutOfOrder = &free, &broken
		}
		switch {
		case allFree:
			c.Price = &ChargePrice{Free: true}
		case price != nil:
			c.Price = &ChargePrice{KWh: *price, From: priceFrom}
		}
		return c, err
	})
	if err != nil || len(stations) == 0 {
		return stations, err
	}
	ids := make([]string, len(stations))
	for i, c := range stations {
		ids[i] = c.ID
	}
	points, err := s.chargePoints(ctx, ids)
	if err != nil {
		return nil, err
	}
	byStation := map[string][]trust.Assessment{}
	for _, p := range points {
		byStation[p.StationID] = append(byStation[p.StationID], p.Trust)
	}
	for i := range stations {
		stations[i].Trust = trust.Combine(byStation[stations[i].ID])
	}
	return stations, nil
}

type Parking struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Operator     string   `json:"operator"`
	Kind         string   `json:"kind"`
	Lat          float64  `json:"lat"`
	Lon          float64  `json:"lon"`
	Capacity     *int     `json:"capacity"`
	Disabled     *int     `json:"disabled"`
	Charging     *int     `json:"charging"`
	Fee          *bool    `json:"fee"`
	MaxHeight    *float32 `json:"maxHeight"`
	OpeningHours string   `json:"openingHours"`
	ParkRide     bool     `json:"parkRide"`
	Vehicle      string   `json:"vehicle"` // car, moto, bike
	Covered      bool     `json:"covered"`
}

// Parkings renvoie les parkings du véhicule (car, moto, bike), les plus grands d'abord, pour
// qu'une limite atteinte coupe les petits.
func (s *Store) Parkings(ctx context.Context, b BBox, limit int, vehicle string) ([]Parking, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, name, operator, kind, ST_Y(geom::geometry), ST_X(geom::geometry),
			capacity, disabled, charging, fee, max_height, opening_hours, park_ride, vehicle, covered
		FROM parking
		WHERE ST_Intersects(geom, `+envelope+`) AND vehicle = $6
		ORDER BY capacity DESC NULLS LAST
		LIMIT $5`, b.MinLon, b.MinLat, b.MaxLon, b.MaxLat, limit, vehicle)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Parking])
}

// --- Signalements

func (s *Store) PurgeReports(ctx context.Context) (int64, error) {
	tag, err := s.db.Exec(ctx, `DELETE FROM report WHERE expires_at < now() - interval '1 day'`)
	if err != nil {
		return 0, err
	}
	// Une interdiction préfectorale ne se garde pas après sa fin (ADR 0027).
	if _, err := s.db.Exec(ctx, `DELETE FROM occultation WHERE ends_at < now()`); err != nil {
		return tag.RowsAffected(), err
	}
	_, err = s.db.Exec(ctx, `DELETE FROM admin_action WHERE at < now() - interval '6 months'`)
	return tag.RowsAffected(), err
}
