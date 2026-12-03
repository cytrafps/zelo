// Package trust dit si un point de charge est vraiment libre, avec une probabilité, un âge et un
// nombre de preuves (ADR 0022).
//
// Deux lois bêta par point : « elle marche » (état) et « elle est libre » (occupation). Le statut
// officiel apporte une preuve pondérée par la fiabilité de son opérateur ; chaque preuve terrain
// (« elle marche ? », caméra, relevé) en apporte une entière, qui perd la moitié de son poids à
// chaque demi-vie. Libre = elle marche et personne n'y est : p_libre = p_marche × p_inoccupée.
package trust

import (
	"math"
	"time"
)

// Kind : ce qu'une preuve terrain affirme.
type Kind string

const (
	Works  Kind = "marche"   // elle charge
	Broken Kind = "en_panne" // elle ne charge pas
	// Refused : la borne n'a pas accepté le paiement. Elle n'a pas chargé, mais la cause peut venir
	// du badge ou de la carte du conducteur : la preuve compte moitié (PaymentWeight).
	Refused Kind = "paiement_refuse"
	Free    Kind = "libre"   // vue libre
	Taken   Kind = "occupee" // vue prise : voiture branchée, ou garée devant sans câble
)

// PaymentWeight : deux paiements refusés valent une panne constatée.
const PaymentWeight = 0.5

func (k Kind) Valid() bool {
	return k == Works || k == Broken || k == Refused || k == Free || k == Taken
}

// Ce que le conducteur lit. Incertain : pas de preuve, ou aucun état assez probable.
type State string

const (
	Libre     State = "libre"
	Occupee   State = "occupee"
	EnPanne   State = "en_panne"
	Incertain State = "incertain"
)

const (
	// Prior : poids de l'a priori uniforme sur chaque loi. Petit, pour qu'une seule preuve compte,
	// non nul, pour qu'aucune probabilité ne soit 0 ou 1.
	Prior = 0.1
	// OfficialMaxAge : au-delà, le statut officiel n'est plus une preuve (même règle que la carte).
	OfficialMaxAge = 24 * time.Hour
	// WorksHalfLife : une panne se répare en jours, pas en minutes.
	WorksHalfLife = 24 * time.Hour
	// FreeHalfLife : une recharge rapide dure de 20 à 45 minutes ; une place vue libre il y a
	// une demi-heure ne l'est plus qu'une fois sur deux.
	FreeHalfLife = 30 * time.Minute
	// MaxHalfLives : une preuve plus vieille (poids sous 1/16) ne compte plus, ni dans les lois ni
	// dans le nombre de preuves.
	MaxHalfLives = 4
	// Decide : on décide d'abord si elle marche, puis si elle est libre, chaque fois avec au moins
	// cette probabilité ; sinon « incertain ». Une preuve terrain seule contre le statut officiel
	// ne suffit pas, deux suffisent.
	Decide = 0.6
	// DefaultReliability : part des recharges qui aboutissent en Europe (P3, 2025), seule mesure
	// publiée de l'écart entre bornes annoncées et bornes qui marchent. Remplacée, opérateur par
	// opérateur, par les preuves terrain.
	DefaultReliability = 0.86
	// ReliabilityWeight : nombre de preuves que vaut cet a priori. Il faut une vingtaine de
	// preuves pour qu'un opérateur s'en écarte de moitié.
	ReliabilityWeight = 20
)

// Official : le dernier statut publié (IRVE dynamique).
type Official struct {
	State     string // en_service, hors_service, inconnu
	Occupancy string // libre, occupe, reserve, inconnu
	At        time.Time
}

// Check : une preuve terrain, déjà dédoublonnée (une par appareil et par réseau).
type Check struct {
	Kind Kind
	At   time.Time
}

type Assessment struct {
	PFree      float64    `json:"pFree"`
	PWorks     float64    `json:"pWorks"`
	State      State      `json:"state"`
	Evidence   int        `json:"evidence"`
	LastSeenAt *time.Time `json:"lastSeenAt"`
	// Checks, LastCheckAt : les seules preuves terrain (conducteurs, caméra), sans le statut
	// officiel. Le badge « vérifiée » de l'app en dépend (#161).
	Checks      int        `json:"checks"`
	LastCheckAt *time.Time `json:"lastCheckAt"`
}

// Reliability : part des preuves terrain d'un opérateur qui ont donné raison à son statut
// officiel, tirée vers DefaultReliability tant qu'elles sont peu nombreuses.
func Reliability(agree, total int) float64 {
	return (float64(agree) + DefaultReliability*ReliabilityWeight) / (float64(total) + ReliabilityWeight)
}

type beta struct{ yes, no float64 }

// add : une affirmation de poids w, juste avec la probabilité r.
func (b *beta) add(claim bool, w, r float64) {
	if !claim {
		r = 1 - r
	}
	b.yes += w * r
	b.no += w * (1 - r)
}

func (b beta) mean() float64 { return (b.yes + Prior) / (b.yes + b.no + 2*Prior) }

// Assess combine le statut officiel (nil s'il n'y en a pas), pondéré par la fiabilité de
// l'opérateur, et les preuves terrain.
func Assess(now time.Time, off *Official, reliability float64, checks []Check) Assessment {
	var works, free beta
	var a Assessment
	seen := func(t time.Time) {
		a.Evidence++
		if a.LastSeenAt == nil || t.After(*a.LastSeenAt) {
			a.LastSeenAt = &t
		}
	}
	if off != nil && now.Sub(off.At) <= OfficialMaxAge {
		switch off.State {
		case "en_service":
			works.add(true, 1, reliability)
			switch off.Occupancy {
			case "libre":
				free.add(true, 1, reliability)
			case "occupe", "reserve":
				free.add(false, 1, reliability)
			}
			seen(off.At)
		case "hors_service":
			works.add(false, 1, reliability)
			seen(off.At)
		}
	}
	for _, c := range checks {
		target, half := &works, WorksHalfLife
		if c.Kind == Free || c.Kind == Taken {
			target, half = &free, FreeHalfLife
		}
		age := max(now.Sub(c.At), 0)
		if !c.Kind.Valid() || age > MaxHalfLives*half {
			continue
		}
		w := math.Exp2(-age.Hours() / half.Hours())
		if c.Kind == Refused {
			w *= PaymentWeight
		}
		target.add(c.Kind == Works || c.Kind == Free, w, 1)
		at := now.Add(-age)
		seen(at)
		a.Checks++
		if a.LastCheckAt == nil || at.After(*a.LastCheckAt) {
			a.LastCheckAt = &at
		}
	}
	pw, pf := works.mean(), free.mean()
	a.PWorks, a.PFree = pw, pw*pf
	a.State = Incertain
	switch {
	case a.Evidence == 0 || (pw > 1-Decide && pw < Decide): // on ne sait pas si elle marche
	// Une panne demande plus d'une demi-preuve : un paiement refusé seul (le badge du conducteur
	// peut être en cause) ne suffit pas, même sans statut officiel.
	case pw <= 1-Decide && works.yes+works.no > PaymentWeight:
		a.State = EnPanne
	case pf >= Decide:
		a.State = Libre
	case pf <= 1-Decide:
		a.State = Occupee
	}
	a.round()
	return a
}

// Combine résume une station : la probabilité qu'au moins un point soit libre (les points sont
// supposés indépendants), et l'état du meilleur point.
func Combine(points []Assessment) Assessment {
	a := Assessment{State: Incertain}
	noneFree, noneWorks := 1.0, 1.0
	free, broken, taken := 0, 0, 0
	for _, p := range points {
		noneFree *= 1 - p.PFree
		noneWorks *= 1 - p.PWorks
		a.Evidence += p.Evidence
		if p.LastSeenAt != nil && (a.LastSeenAt == nil || p.LastSeenAt.After(*a.LastSeenAt)) {
			a.LastSeenAt = p.LastSeenAt
		}
		a.Checks += p.Checks
		if p.LastCheckAt != nil && (a.LastCheckAt == nil || p.LastCheckAt.After(*a.LastCheckAt)) {
			a.LastCheckAt = p.LastCheckAt
		}
		switch p.State {
		case Libre:
			free++
		case EnPanne:
			broken++
		case Occupee:
			taken++
		}
	}
	if len(points) > 0 {
		a.PFree, a.PWorks = 1-noneFree, 1-noneWorks
	}
	switch n := len(points); {
	case free > 0:
		a.State = Libre
	case n > 0 && broken == n:
		a.State = EnPanne
	case n > 0 && taken > 0 && taken+broken == n:
		a.State = Occupee
	}
	a.round()
	return a
}

func (a *Assessment) round() {
	a.PFree = math.Round(a.PFree*100) / 100
	a.PWorks = math.Round(a.PWorks*100) / 100
}
