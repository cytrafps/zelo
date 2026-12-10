package store

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/cytrafps/zelo/services/api/internal/metrics"
)

// LiveChannel est le canal PostgreSQL LISTEN/NOTIFY des événements temps réel.
// Chaque instance de l'API l'écoute : un signalement reçu par l'une atteint les clients de toutes.
const LiveChannel = "zelo_live"

// LiveEvent est le message envoyé aux clients WebSocket.
// Type « report » : signalement nouveau ou mis à jour (votes) ; « report_removed » : retiré ;
// « resync » : des événements ont pu être perdus, le client recharge les signalements.
type LiveEvent struct {
	Type   string  `json:"type"`
	Report *Report `json:"report,omitempty"`
	ID     int64   `json:"id,omitempty"`
	// SentAt : heure d'envoi (ms Unix), posée par notify. Chaque instance mesure à la réception le
	// délai entre l'enregistrement et l'arrivée sur son flux (objectif : moins de 2 s). L'app l'ignore.
	SentAt int64 `json:"sent_at,omitempty"`
}

func notify(ctx context.Context, tx pgx.Tx, ev LiveEvent) error {
	ev.SentAt = time.Now().UnixMilli()
	payload, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `SELECT pg_notify($1, $2)`, LiveChannel, string(payload))
	return err
}

// Listen transmet chaque événement du canal à onEvent, jusqu'à l'annulation de ctx.
// La connexion est dédiée (LISTEN ne passe pas par le pool) et rétablie en cas de coupure.
func (s *Store) Listen(ctx context.Context, log *slog.Logger, onEvent func([]byte)) {
	backoff := time.Second
	first := true
	resync, _ := json.Marshal(LiveEvent{Type: "resync"})
	connected := func() {
		backoff = time.Second
		// NOTIFY n'est pas rejoué : ce qui est arrivé pendant la coupure n'a atteint aucun client.
		if !first {
			metrics.LiveReconnects.Inc()
			onEvent(resync)
		}
		first = false
	}
	for ctx.Err() == nil {
		err := s.listenOnce(ctx, onEvent, connected)
		if ctx.Err() != nil {
			return
		}
		log.Warn("flux temps réel coupé, reconnexion", "err", err, "dans", backoff.String())
		select {
		case <-ctx.Done():
			return
		case <-time.After(backoff):
		}
		backoff = min(2*backoff, 30*time.Second)
	}
}

func (s *Store) listenOnce(ctx context.Context, onEvent func([]byte), connected func()) error {
	conn, err := pgx.Connect(ctx, s.url)
	if err != nil {
		return err
	}
	defer conn.Close(context.WithoutCancel(ctx))
	if _, err := conn.Exec(ctx, "LISTEN "+LiveChannel); err != nil {
		return err
	}
	connected()
	for {
		n, err := conn.WaitForNotification(ctx)
		if err != nil {
			return err
		}
		observeDelay(n.Payload, time.Now())
		onEvent([]byte(n.Payload))
	}
}

// observeDelay ajoute à l'histogramme le délai entre l'envoi d'un événement et sa réception.
func observeDelay(payload string, now time.Time) {
	if d, ok := delayOf(payload, now); ok {
		metrics.LiveDelay.Observe(d)
	}
}

// delayOf : délai en secondes d'un événement daté. Un écart d'horloge entre deux machines peut le
// rendre négatif : compté comme nul. Un événement sans date (resync) ne compte pas.
func delayOf(payload string, now time.Time) (float64, bool) {
	var ev struct {
		SentAt int64 `json:"sent_at"`
	}
	if json.Unmarshal([]byte(payload), &ev) != nil || ev.SentAt == 0 {
		return 0, false
	}
	return max(0, now.Sub(time.UnixMilli(ev.SentAt)).Seconds()), true
}
