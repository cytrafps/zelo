package store

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestSession(t *testing.T) {
	s, ctx := testStore(t), context.Background()
	account := time.Now().UnixNano()
	t.Cleanup(func() { s.db.Exec(ctx, `DELETE FROM admin_session WHERE account = $1`, account) })
	open := func(secret string, ttl time.Duration) {
		t.Helper()
		if err := s.OpenSession(ctx, secret, account, ttl); err != nil {
			t.Fatal(err)
		}
	}
	a, b, old := t.Name()+"-a", t.Name()+"-b", t.Name()+"-vieille"
	for _, x := range []string{a, b, old} { // un essai précédent, coupé
		s.db.Exec(ctx, `DELETE FROM admin_session WHERE hash = $1`, sessionHash(x))
	}
	open(a, time.Hour)
	open(b, time.Hour)
	open(old, -time.Second)
	if got, err := s.Session(ctx, a); err != nil || got != account {
		t.Fatalf("%d, %v", got, err)
	}
	if err := s.CloseSession(ctx, a); err != nil {
		t.Fatal(err)
	}
	for _, x := range []string{a, old, "inconnue"} {
		if _, err := s.Session(ctx, x); !errors.Is(err, ErrNoSession) {
			t.Errorf("%s : %v, want ErrNoSession", x, err)
		}
	}
	if _, err := s.Session(ctx, b); err != nil {
		t.Fatalf("fermer une connexion en a fermé une autre : %v", err)
	}
	// Le dernier passage survit à la déconnexion.
	s.CloseSession(ctx, b)
	seen, err := s.LastSeen(ctx)
	if err != nil || time.Since(seen[account]).Abs() > time.Minute {
		t.Fatalf("%v, %v", seen[account], err)
	}
}
