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

// Budget : appels à Open-Meteo par jour (heure de Paris), partagé par tous les caches et, par Sync, par toutes les instances. L'offre
// gratuite s'arrête à 10 000 appels par jour (usage non commercial) ; au-delà, Open-Meteo refuse
// tout, y compris la météo du point d'arrivée. Mieux vaut s'arrêter avant, et le dire.
type Budget struct {
	PerDay int
	// OnCall : appelé à chaque appel accordé, avec le total du jour (métriques).
	OnCall func(today int)

	mu      sync.Mutex
	day     string
	count   int // total du jour connu, toutes instances ensemble
	pending int // dont ceux de cette instance, pas encore dans la base
}

// Sync recale le compte sur la base : total du jour, toutes instances ensemble, dont saved appels que
// celle-ci vient d'y ajouter. Entre deux recalages, chaque instance ne connaît que ses propres appels :
// PerDay garde donc une marge sous le quota.
func (b *Budget) Sync(now time.Time, total, saved int) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.today(now)
	b.pending = max(0, b.pending-saved)
	b.count = total + b.pending
}

// today repart de zéro à minuit, heure de Paris. À appeler avec le verrou.
func (b *Budget) today(now time.Time) {
	if d := now.In(paris).Format("2006-01-02"); d != b.day {
		b.day, b.count, b.pending = d, 0, 0
	}
}

// Take réserve un appel ; false au-delà du quota du jour.
func (b *Budget) Take(now time.Time) bool {
	if b == nil {
		return true
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.today(now)
	if b.count >= b.PerDay {
		return false
	}
	b.count++
	b.pending++
	if b.OnCall != nil {
		b.OnCall(b.count)
	}
	return true
}
