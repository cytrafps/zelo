package toll

import (
	_ "embed"
	"encoding/json"
	"math"
)

// Stretch : un morceau du trajet, en mètres depuis le départ, et la position de son milieu.
type Stretch struct{ From, To, Lat, Lon float64 }

// Tarif moyen au kilomètre de chaque société (euros TTC, voiture) et place de ses gares, par
// scripts/toll-grid/societes.py. AUTRES : on y paie à une barrière et non au kilomètre. OUVRAGES : un prix
// fixe pour quelques kilomètres (tunnels). FIXES : pareil, mais l'arrêté donne le prix de la barrière (A63, A150,
// viaduc de Millau) : il est déjà compté, les kilomètres ne valent rien de plus.
//
//go:embed societes-2026.json
var companies []byte

type company struct {
	lat, lon float64
	perKm    float64 // 0 : inconnu
	fixed    bool    // ouvrage à prix fixe
	paid     bool    // barrière au prix connu, déjà comptée
}

var companyGates = func() []company {
	var f struct {
		PerKm map[string]float64      `json:"parKm"`
		Gares map[string][][2]float64 `json:"gares"`
	}
	if err := json.Unmarshal(companies, &f); err != nil {
		panic("toll: sociétés illisibles : " + err.Error())
	}
	var out []company
	for name, points := range f.Gares {
		for _, p := range points {
			out = append(out, company{p[0], p[1], f.PerKm[name], name == "OUVRAGES", name == "FIXES"})
		}
	}
	return out
}()

const (
	// motoShare : une moto (classe 5) paie 60 % du tarif d'une voiture dans les grilles APRR et AREA.
	motoShare = 0.6
	// maxUnknown : part des kilomètres payants sans tarif au-delà de laquelle on n'estime pas.
	maxUnknown = 0.1
	// maxFixedM (m) : le trajet emprunte un ouvrage à prix fixe, il ne passe pas seulement à côté.
	maxFixedM = 3000.0
)

// Guess estime le total quand il manque un tarif : les tickets connus, plus chaque kilomètre payant
// restant au tarif moyen de la société dont une gare est la plus proche. Erreur médiane de 10 % sur
// 19 trajets au prix connu, 24 % au pire : l'app écrit « environ ».
func (f *Fare) Guess(c Class, tolled []Stretch) {
	if f.Complete {
		return
	}
	share := 1.0
	if c == Moto {
		share = motoShare
	}
	var sum, all, unknown, fixed float64
	for _, t := range tolled {
		if f.covered((t.From + t.To) / 2) {
			continue
		}
		g, m := nearestCompany(t.Lat, t.Lon), t.To-t.From
		all += m
		switch {
		case g.paid:
		case g.fixed:
			fixed += m
		case g.perKm == 0:
			unknown += m
		default:
			sum += m / 1000 * g.perKm * share
		}
	}
	if fixed <= maxFixedM && unknown <= maxUnknown*all && f.Price+sum > 0 {
		f.Estimate = max(1, math.Round(f.Price+sum))
	}
}

func (f *Fare) covered(at float64) bool {
	for _, p := range f.paid {
		if at >= p.From && at <= p.To {
			return true
		}
	}
	return false
}

func nearestCompany(lat, lon float64) (nearest company) {
	best := math.Inf(1)
	shrink := math.Cos(lat * math.Pi / 180)
	for _, g := range companyGates {
		dy, dx := g.lat-lat, (g.lon-lon)*shrink
		if d := dx*dx + dy*dy; d < best {
			best, nearest = d, g
		}
	}
	return nearest
}
