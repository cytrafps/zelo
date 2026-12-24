package store

import (
	"context"
	"crypto/sha256"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// ErrNoSession : connexion inconnue, fermée ou expirée.
var ErrNoSession = errors.New("aucune connexion")

// La base ne garde que l'empreinte du cookie : une sauvegarde volée n'ouvre aucune connexion.
func sessionHash(secret string) []byte {
	sum := sha256.Sum256([]byte(secret))
	return sum[:]
}

// OpenSession ouvre la connexion d'un compte GitHub au tableau de bord (ADR 0035).
func (s *Store) OpenSession(ctx context.Context, secret string, account int64, ttl time.Duration) error {
	_, err := s.db.Exec(ctx, `INSERT INTO admin_session (hash, account, ends_at) VALUES ($1, $2, now() + $3)`, sessionHash(secret), account, ttl)
	return err
}

// Session dit à quel compte appartient une connexion ouverte, et note son passage.
func (s *Store) Session(ctx context.Context, secret string) (account int64, err error) {
	err = s.db.QueryRow(ctx, `UPDATE admin_session SET seen_at = now() WHERE hash = $1 AND ends_at > now() RETURNING account`, sessionHash(secret)).Scan(&account)
	if errors.Is(err, pgx.ErrNoRows) {
		err = ErrNoSession
	}
	return account, err
}

// CloseSession ferme une connexion. Sa ligne reste : elle dit quand la personne est passée.
func (s *Store) CloseSession(ctx context.Context, secret string) error {
	_, err := s.db.Exec(ctx, `UPDATE admin_session SET ends_at = now() WHERE hash = $1 AND ends_at > now()`, sessionHash(secret))
	return err
}

// LastSeen donne le dernier passage de chaque compte.
func (s *Store) LastSeen(ctx context.Context) (map[int64]time.Time, error) {
	rows, err := s.db.Query(ctx, `SELECT account, max(seen_at) FROM admin_session GROUP BY account`)
	if err != nil {
		return nil, err
	}
	out := map[int64]time.Time{}
	var account int64
	var at time.Time
	_, err = pgx.ForEachRow(rows, []any{&account, &at}, func() error {
		out[account] = at
		return nil
	})
	return out, err
}
