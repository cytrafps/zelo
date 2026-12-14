package store

import (
	"context"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/cytrafps/zelo/services/api/internal/trust"
)

var ErrUnknownPoint = errors.New("point de charge inconnu")

// ChargePoint : un point de charge et ce qu'en dit le moteur de confiance (ADR 0022).
type ChargePoint struct {
	ID        string   `json:"id"`
	StationID string   `json:"-"`
	PowerKW   float32  `json:"powerKw"`
	Sockets   []string `json:"sockets"`
	// OperatorReliability : part des preuves terrain qui donnent raison au statut officiel de
	// l'opérateur, DefaultReliability tant qu'il n'y en a pas.
	OperatorReliability float64 `json:"operatorReliability"`
	// OperatorChecks : nombre de ces preuves. En dessous de ReliabilityWeight, OperatorReliability
	// reste surtout la moyenne européenne : l'app ne l'attribue pas à l'opérateur.
	OperatorChecks int              `json:"operatorChecks"`
	Trust          trust.Assessment `json:"trust"`
}

// checkRepeat : la même réponse du même appareil sur le même point, dans ce délai, est un renvoi
// (file d'envoi hors ligne, double appui) et n'est pas enregistrée une seconde fois.
const checkRepeat = 10 * time.Minute

// AddCheck enregistre une preuve terrain, avec le statut officiel du moment (moins de 24 h), et
// renvoie la station du point. created est faux si c'était un renvoi.
func (s *Store) AddCheck(ctx context.Context, pointID string, kind trust.Kind, v Voter) (station string, created bool, err error) {
	if !kind.Valid() {
		return "", false, fmt.Errorf("preuve inconnue : %q", kind)
	}
	device, net := v.For("point:" + pointID) // propres à ce point (ADR 0030)
	// Une seule requête : le point doit exister, et l'insertion n'a lieu que sans renvoi récent.
	err = s.db.QueryRow(ctx, `
		WITH p AS (
			SELECT c.id, c.station_id, st.state, st.occupancy
			FROM charge_point c
			LEFT JOIN charge_status st ON st.id = c.id AND st.observed_at > now() - interval '24 hours'
			WHERE c.id = $1
		), ins AS (
			INSERT INTO charge_check (point_id, kind, device, net, official_state, official_occupancy)
			SELECT id, $2, $3, $4, state, occupancy FROM p
			WHERE NOT EXISTS (
				SELECT 1 FROM charge_check
				WHERE point_id = $1 AND device = $3 AND kind = $2 AND created_at > now() - make_interval(secs => $5))
			RETURNING 1
		)
		SELECT station_id, EXISTS (SELECT 1 FROM ins) FROM p`,
		pointID, string(kind), device, net, checkRepeat.Seconds()).Scan(&station, &created)
	if errors.Is(err, pgx.ErrNoRows) {
		err = ErrUnknownPoint
	}
	return station, created, err
}

// RefreshReliability recalcule la fiabilité des opérateurs (vue operator_reliability), sans
// bloquer les lectures.
func (s *Store) RefreshReliability(ctx context.Context) error {
	_, err := s.db.Exec(ctx, `REFRESH MATERIALIZED VIEW CONCURRENTLY operator_reliability`)
	return err
}

// ChargePoints : les points d'une station, chacun avec son évaluation.
func (s *Store) ChargePoints(ctx context.Context, stationID string) ([]ChargePoint, error) {
	return s.chargePoints(ctx, []string{stationID})
}

// chargePoints évalue les points des stations données. Une preuve compte une fois par appareil et
// par réseau (la plus récente), séparément pour l'état et pour l'occupation.
func (s *Store) chargePoints(ctx context.Context, stations []string) ([]ChargePoint, error) {
	now := time.Now()
	rows, err := s.db.Query(ctx, `
		WITH pts AS (
			SELECT id, station_id, operator, power_kw, sockets FROM charge_point WHERE station_id = ANY($1)
		), latest AS (
			SELECT DISTINCT ON (point_id, net, occupancy) point_id, kind, created_at
			FROM (
				SELECT DISTINCT ON (point_id, device, occupancy) point_id, net, kind, created_at, occupancy
				FROM charge_check, LATERAL (SELECT kind IN ('libre', 'occupee') AS occupancy) d
				WHERE point_id IN (SELECT id FROM pts) AND created_at > $2
				ORDER BY point_id, device, occupancy, created_at DESC
			) by_device
			ORDER BY point_id, net, occupancy, created_at DESC
		), checks AS (
			SELECT point_id, array_agg(kind) AS kinds, array_agg(created_at) AS ats FROM latest GROUP BY point_id
		)
		SELECT p.id, p.station_id, p.power_kw, p.sockets, st.state, st.occupancy, st.observed_at,
			coalesce(r.agree, 0), coalesce(r.total, 0), coalesce(c.kinds, '{}'), coalesce(c.ats, '{}')
		FROM pts p
		LEFT JOIN charge_status st ON st.id = p.id
		LEFT JOIN operator_reliability r ON r.operator = p.operator
		LEFT JOIN checks c ON c.point_id = p.id
		ORDER BY p.station_id, p.power_kw DESC, p.id`,
		stations, now.Add(-trust.MaxHalfLives*trust.WorksHalfLife))
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (ChargePoint, error) {
		var p ChargePoint
		var state, occupancy *string
		var at *time.Time
		var agree, total int
		var kinds []string
		var ats []time.Time
		if err := r.Scan(&p.ID, &p.StationID, &p.PowerKW, &p.Sockets, &state, &occupancy, &at, &agree, &total, &kinds, &ats); err != nil {
			return p, err
		}
		var off *trust.Official
		if state != nil {
			off = &trust.Official{State: *state, Occupancy: *occupancy, At: *at}
		}
		checks := make([]trust.Check, len(kinds))
		for i, k := range kinds {
			checks[i] = trust.Check{Kind: trust.Kind(k), At: ats[i]}
		}
		reliability := trust.Reliability(agree, total)
		p.OperatorReliability = math.Round(reliability*100) / 100
		p.OperatorChecks = total
		p.Trust = trust.Assess(now, off, reliability, checks)
		return p, nil
	})
}

// StateDuration : durée des épisodes terminés d'un état de borne (libre, occupée, hors service).
type StateDuration struct {
	State    string
	P50, P90 time.Duration
	Episodes int
}

// ChargeStateDurations mesure, sur l'historique (ADR 0020), combien de temps un point reste libre,
// occupé ou hors service avant de changer. Sert à recaler les demi-vies du moteur de confiance
// (ADR 0022). Seuls les épisodes terminés comptent : une panne encore en cours n'y est pas.
func (s *Store) ChargeStateDurations(ctx context.Context, window time.Duration) ([]StateDuration, error) {
	rows, err := s.db.Query(ctx, `
		SELECT kind, percentile_cont(0.5) WITHIN GROUP (ORDER BY d), percentile_cont(0.9) WITHIN GROUP (ORDER BY d), count(*)
		FROM (
			SELECT CASE
					WHEN state = 'hors_service' THEN 'hors_service'
					WHEN state = 'en_service' AND occupancy = 'libre' THEN 'libre'
					WHEN state = 'en_service' AND occupancy IN ('occupe', 'reserve') THEN 'occupe'
				END AS kind,
				extract(epoch FROM lead(observed_at) OVER (PARTITION BY id ORDER BY observed_at) - observed_at) AS d
			FROM charge_status_history
			WHERE observed_at > now() - make_interval(secs => $1)
		) e
		WHERE kind IS NOT NULL AND d IS NOT NULL
		GROUP BY kind ORDER BY kind`, window.Seconds())
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (StateDuration, error) {
		var d StateDuration
		var p50, p90 float64
		err := r.Scan(&d.State, &p50, &p90, &d.Episodes)
		d.P50, d.P90 = time.Duration(p50*float64(time.Second)), time.Duration(p90*float64(time.Second))
		return d, err
	})
}
