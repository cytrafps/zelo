package weather

import (
	"errors"
	"sync"
	"time"
)

var paris = func() *time.Location {
	l, err := time.LoadLocation("Europe/Paris")
	if err != nil {
		panic(err)
	}
	return l
}()

// ErrBudget : le quota du jour est atteint ; le point reste sans réponse, rien n'est inventé.
var ErrBudget = errors.New("météo : quota du jour atteint")

// Budget : appels à Open-Meteo par jour (heure de Paris), partagé par tous les caches. L'offre
// gratuite s'arrête à 10 000 appels par jour (usage non commercial) ; au-delà, Open-Meteo refuse
// tout, y compris la météo du point d'arrivée. Mieux vaut s'arrêter avant, et le dire.
type Budget struct {
	PerDay int
	// OnCall : appelé à chaque appel accordé, avec le total du jour (métriques).
	OnCall func(today int)

	mu    sync.Mutex
	day   string
	count int
}

// Take réserve un appel ; false au-delà du quota du jour.
func (b *Budget) Take(now time.Time) bool {
	if b == nil {
		return true
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if d := now.In(paris).Format("2006-01-02"); d != b.day {
		b.day, b.count = d, 0
	}
	if b.count >= b.PerDay {
		return false
	}
	b.count++
	if b.OnCall != nil {
		b.OnCall(b.count)
	}
	return true
}
