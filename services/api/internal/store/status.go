package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/cytrafps/zelo/services/api/internal/activity"
)

// BackupSource : la sauvegarde de la nuit, notée par son CronJob comme un passage de collecte.
const BackupSource = "sauvegarde"

// Run : un passage d'une collecte.
type Run struct {
	StartedAt time.Time  `json:"startedAt"`
	EndedAt   *time.Time `json:"endedAt"` // null : en cours
	Items     *int       `json:"items"`   // null : rien de neuf, ou échec
	Error     string     `json:"error"`
}

// SourceState : ce que l'on sait d'une source.
type SourceState struct {
	Source string
	OKAt   *time.Time // dernier passage réussi
	Items  *int       // éléments lus la dernière fois qu'il y en avait de nouveaux
	Runs   []Run      // les derniers, le plus récent d'abord
}

// StartRun note le début d'un passage.
func (s *Store) StartRun(ctx context.Context, source string) (id int64, err error) {
	err = s.db.QueryRow(ctx, `INSERT INTO source_run (source) VALUES ($1) RETURNING id`, source).Scan(&id)
	return id, err
}

// EndRun note sa fin. items nil : rien de neuf à la source.
func (s *Store) EndRun(ctx context.Context, id int64, items *int, failure error) error {
	msg := ""
	if failure != nil {
		msg, items = failure.Error(), nil
	}
	_, err := s.db.Exec(ctx, `UPDATE source_run SET ended_at = now(), items = $2, error = left($3, 500) WHERE id = $1`, id, items, msg)
	return err
}

// Sources donne l'état de chaque source demandée, dans le même ordre, avec ses derniers passages.
func (s *Store) Sources(ctx context.Context, names []string, runs int) ([]SourceState, error) {
	rows, err := s.db.Query(ctx, `
		SELECT n.source, ok.at, last.items, coalesce(r.runs, '[]')
		FROM unnest($1::text[]) WITH ORDINALITY n(source, rank)
		LEFT JOIN LATERAL (
			SELECT ended_at AS at FROM source_run WHERE source = n.source AND ended_at IS NOT NULL AND error = '' ORDER BY id DESC LIMIT 1
		) ok ON true
		LEFT JOIN LATERAL (
			SELECT items FROM source_run WHERE source = n.source AND items IS NOT NULL ORDER BY id DESC LIMIT 1
		) last ON true
		LEFT JOIN LATERAL (
			SELECT json_agg(json_build_object('startedAt', started_at, 'endedAt', ended_at, 'items', items, 'error', error) ORDER BY id DESC) AS runs
			FROM (SELECT * FROM source_run WHERE source = n.source ORDER BY id DESC LIMIT $2) x
		) r ON true
		ORDER BY n.rank`, names, runs)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[SourceState])
}

// Late : une source restée trop longtemps sans passage réussi, puis relevée.
type Late struct {
	Source   string
	From, To time.Time
}

// LateSpans donne, depuis since, les retards terminés : plus de limits[source] entre deux réussites.
func (s *Store) LateSpans(ctx context.Context, since time.Time, limits map[string]time.Duration) ([]Late, error) {
	names, secs := make([]string, 0, len(limits)), make([]float64, 0, len(limits))
	for n, d := range limits {
		names, secs = append(names, n), append(secs, d.Seconds())
	}
	rows, err := s.db.Query(ctx, `
		SELECT r.source, r.prev + l.max AS late, r.at
		FROM (
			SELECT source, ended_at AS at, lag(ended_at) OVER (PARTITION BY source ORDER BY ended_at) AS prev
			FROM source_run WHERE ended_at IS NOT NULL AND error = ''
		) r
		JOIN (SELECT source, make_interval(secs => secs) AS max FROM unnest($1::text[], $2::float8[]) u(source, secs)) l USING (source)
		WHERE r.at > $3 AND r.at - r.prev > l.max
		ORDER BY late`, names, secs, since)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Late])
}

// SaveActivity ajoute les comptes d'une instance à la tranche en cours (activity.SlotSize), même
// s'ils sont nuls : la tranche prouve qu'une instance tournait. Rend les appels à Open-Meteo du jour
// (heure de Paris), toutes instances ensemble, ceux-ci compris.
func (s *Store) SaveActivity(ctx context.Context, c activity.Counts) (weatherToday int, err error) {
	// Le SELECT voit la table d'avant l'ajout : les appels de c s'ajoutent à la main.
	err = s.db.QueryRow(ctx, `
		WITH added AS (
			INSERT INTO activity AS a VALUES (date_bin('5 minutes', now(), 'epoch'), $1, $2, $3, $4, $5)
			ON CONFLICT (slot) DO UPDATE SET
				trips = a.trips + excluded.trips, fast = a.fast + excluded.fast,
				failed_trips = a.failed_trips + excluded.failed_trips, failed_reports = a.failed_reports + excluded.failed_reports,
				weather_calls = a.weather_calls + excluded.weather_calls
		)
		SELECT coalesce(sum(weather_calls), 0) + $5::int FROM activity
		WHERE slot >= date_trunc('day', now(), 'Europe/Paris')`,
		c.Trips, c.Fast, c.FailedTrips, c.FailedReports, c.WeatherCalls).Scan(&weatherToday)
	return weatherToday, err
}

// Sizes donne la taille de la base et de l'historique des bornes sur le disque, en octets.
func (s *Store) Sizes(ctx context.Context) (db, history int64, err error) {
	err = s.db.QueryRow(ctx, `SELECT pg_database_size(current_database()), pg_total_relation_size('charge_status_history')`).Scan(&db, &history)
	return db, history, err
}

// Activity donne les tranches depuis since, de la plus ancienne à la plus récente.
func (s *Store) Activity(ctx context.Context, since time.Time) ([]activity.Slot, error) {
	rows, err := s.db.Query(ctx, `SELECT slot, trips, fast, failed_trips, failed_reports, weather_calls FROM activity WHERE slot >= $1 ORDER BY slot`, since)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (x activity.Slot, err error) {
		err = row.Scan(&x.At, &x.Trips, &x.Fast, &x.FailedTrips, &x.FailedReports, &x.WeatherCalls)
		return x, err
	})
}

// PurgeStatus efface le journal de l'équipe après 6 mois (ADR 0033), l'état de Zelo après 60 jours
// (ADR 0034) et les connexions 60 jours après leur fin (ADR 0035).
func (s *Store) PurgeStatus(ctx context.Context) (int64, error) {
	var n int64
	var errs []error
	for _, q := range []string{
		`DELETE FROM admin_action WHERE at < now() - interval '6 months'`,
		`DELETE FROM source_run WHERE started_at < now() - interval '60 days'`,
		`DELETE FROM activity WHERE slot < now() - interval '60 days'`,
		`DELETE FROM admin_session WHERE ends_at < now() - interval '60 days'`,
	} {
		tag, err := s.db.Exec(ctx, q)
		n += tag.RowsAffected()
		errs = append(errs, err)
	}
	return n, errors.Join(errs...)
}
