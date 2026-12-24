package store

import (
	"context"
	"errors"
	"log/slog"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

// Ce que l'équipe peut faire depuis le tableau de bord (ADR 0033). Chaque action est signée dans la
// transaction qui la fait : rien ne change sans laisser le nom de son auteur.
const (
	ActionBan          = "interdiction"
	ActionLift         = "interdiction_levee"
	ActionRemoveReport = "signalement_retire"
	ActionRun          = "source_relancee"
)

// Action : une ligne du journal de l'équipe. Jamais de position : une interdiction préfectorale ne
// se garde pas après sa fin (ADR 0027), un signalement pas plus d'un jour après la sienne.
type Action struct {
	At     time.Time      `json:"at"`
	Author string         `json:"author"`
	Action string         `json:"action"`
	Target string         `json:"target"` // nom de la source, ou identifiant du signalement ou de l'interdiction
	Detail map[string]any `json:"detail"`
}

// ActiveOccultation : une interdiction en cours, telle que l'équipe la voit.
type ActiveOccultation struct {
	ID        int64     `json:"id"`
	Lat       float64   `json:"lat"`
	Lon       float64   `json:"lon"`
	RadiusM   int       `json:"radiusM"`
	CreatedAt time.Time `json:"createdAt"`
	EndsAt    time.Time `json:"endsAt"`
	Author    string    `json:"author"`
}

var ErrOccultationNotFound = errors.New("interdiction introuvable ou terminée")

func sign(ctx context.Context, tx pgx.Tx, author, action, target string, detail map[string]any) error {
	if detail == nil {
		detail = map[string]any{}
	}
	_, err := tx.Exec(ctx, `INSERT INTO admin_action (author, action, target, detail) VALUES ($1, $2, $3, $4)`, author, action, target, detail)
	return err
}

// Actions donne les dernières actions de l'équipe, la plus récente d'abord.
func (s *Store) Actions(ctx context.Context, limit int) ([]Action, error) {
	rows, err := s.db.Query(ctx, `SELECT at, author, action, target, detail FROM admin_action ORDER BY id DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Action])
}

// AllReports donne les signalements visibles partout en France, le plus récent d'abord.
func (s *Store) AllReports(ctx context.Context, limit int) ([]Report, error) {
	rows, err := s.db.Query(ctx, `SELECT `+reportColumns+` FROM report r WHERE expires_at > now() AND `+visible+` ORDER BY created_at DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Report])
}

// RemoveReport retire un signalement de toutes les cartes, sans attendre les votes.
func (s *Store) RemoveReport(ctx context.Context, id int64, author string) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		var kind string
		// Expiré depuis sa création, et non depuis maintenant : un vote commencé juste avant, qui
		// attend cette ligne, le verrait encore actif et le prolongerait.
		err := tx.QueryRow(ctx, `UPDATE report SET expires_at = created_at WHERE id = $1 AND expires_at > now() RETURNING kind`, id).Scan(&kind)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrReportNotFound
		}
		if err != nil {
			return err
		}
		if err := notify(ctx, tx, LiveEvent{Type: "report_removed", ID: id}); err != nil {
			return err
		}
		return sign(ctx, tx, author, ActionRemoveReport, strconv.FormatInt(id, 10), map[string]any{"kind": kind})
	})
}

// Occultations donne les interdictions en cours, celle qui finit le plus tôt d'abord.
func (s *Store) Occultations(ctx context.Context) ([]ActiveOccultation, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, ST_Y(center::geometry), ST_X(center::geometry), radius_m, created_at, ends_at, author
		FROM occultation WHERE ends_at > now() ORDER BY ends_at`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[ActiveOccultation])
}

// LiftOccultation lève une interdiction avant sa fin. Les signalements qu'elle cachait, et qu'aucune
// autre ne cache, reviennent aussitôt sur les cartes ouvertes.
func (s *Store) LiftOccultation(ctx context.Context, id int64, author string) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		hidden, err := hiddenBy(ctx, tx, id)
		if err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `DELETE FROM occultation WHERE id = $1 AND ends_at > now()`, id)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return ErrOccultationNotFound
		}
		for _, rid := range hidden {
			r, err := getReport(ctx, tx, rid)
			if err != nil {
				return err
			}
			if err := notifyReport(ctx, tx, r); err != nil {
				return err
			}
		}
		return sign(ctx, tx, author, ActionLift, strconv.FormatInt(id, 10), nil)
	})
}

// RequestRun demande une collecte tout de suite. Le journal porte la demande : l'instance qui la
// reçoit n'est pas forcément celle qui fait les collectes, et celle-ci le lit (WatchRuns).
func (s *Store) RequestRun(ctx context.Context, source, author string) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		return sign(ctx, tx, author, ActionRun, source, nil)
	})
}

// WatchRuns appelle run pour chaque collecte demandée, jusqu'à l'annulation de ctx. Les demandes
// d'avant l'appel sont ignorées : une instance qui devient meneuse lance déjà toutes les collectes.
func (s *Store) WatchRuns(ctx context.Context, log *slog.Logger, every time.Duration, run func(source string)) {
	last := int64(-1) // pas encore lu
	for {
		if err := s.newRuns(ctx, &last, run); err != nil && ctx.Err() == nil {
			log.Warn("collectes demandées", "err", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(every):
		}
	}
}

func (s *Store) newRuns(ctx context.Context, last *int64, run func(string)) error {
	if *last < 0 {
		return s.db.QueryRow(ctx, `SELECT coalesce(max(id), 0) FROM admin_action`).Scan(last)
	}
	rows, err := s.db.Query(ctx, `SELECT id, target FROM admin_action WHERE id > $1 AND action = $2 ORDER BY id`, *last, ActionRun)
	if err != nil {
		return err
	}
	var source string
	_, err = pgx.ForEachRow(rows, []any{last, &source}, func() error {
		run(source)
		return nil
	})
	return err
}
