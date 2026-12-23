package toll

import "time"

// Fare : péage d'un itinéraire, pour une classe de véhicule.
type Fare struct {
	// Price : somme des tarifs connus (euros TTC).
	Price float64 `json:"price"`
	// Complete : chaque passage a un tarif dans la grille ; sinon Price est un minimum (0 : le
	// trajet est à péage mais rien n'a pu être chiffré).
	Complete bool `json:"complete"`
	// Estimate : total estimé (euros entiers) quand il manque un tarif ; absent si Complete, ou si on ne sait
	// pas estimer (voir Guess).
	Estimate float64 `json:"estimate,omitempty"`
	// Gares : gares de la grille traversées, dans l'ordre.
	Gares []string `json:"gares"`
	// AsOf : date d'entrée en vigueur de la grille (AAAA-MM-JJ). Les tarifs changent chaque
	// 1er février : l'app prévient quand la grille a plus d'un an.
	AsOf string `json:"asOf"`
	// Stops : les péages du trajet, dans l'ordre, pour les montrer sur la carte et les annoncer.
	Stops []Stop `json:"stops,omitempty"`
	// paid : morceaux du trajet couverts par un ticket au tarif connu.
	paid []Stretch
}

// Stop : un péage du trajet et ce qu'on y fait.
type Stop struct {
	Lat float64 `json:"lat"`
	Lon float64 `json:"lon"`
	// Kind : Ticket (on prend un ticket), Payment (on paie), ou vide quand la grille ne le dit pas.
	Kind string `json:"kind,omitempty"`
	// Price : à payer ici (euros TTC), absent s'il n'est pas connu à coup sûr.
	Price float64 `json:"price,omitempty"`
}

const (
	Ticket  = "ticket"
	Payment = "paiement"
)

// samePlaza (m) : deux postes plus proches que ça sont les voies d'un même péage.
const samePlaza = 500.0

// Passage : un poste de péage franchi, dans l'ordre du trajet.
type Passage struct {
	// Gare : nom de la gare dans la grille ; vide pour un poste qu'on n'a pas su rattacher.
	Gare string
	// Break : le trajet a quitté l'autoroute depuis le poste précédent (nouveau ticket).
	Break bool
	// Along : mètres depuis le départ, le long du tracé.
	Along    float64
	Lat, Lon float64
}

// Compute : péage des postes franchis. Un ticket va d'une gare à la plus lointaine avec laquelle une
// grille lui connaît un prix, tant que le trajet reste sur l'autoroute : Fleury – Villefranche est
// un ticket APRR, et le suivant commence après. Un péage à prix fixe se paie seul. Un poste
// inconnu, une gare seule ou une paire sans tarif rendent le total incomplet (un minimum).
// nil si aucun poste n'est franchi. day : jour du passage, pour le tarif d'été de Millau.
func Compute(c Class, day time.Time, passed []Passage) *Fare {
	if len(passed) == 0 {
		return nil
	}
	f := &Fare{Complete: true, AsOf: GridDate}
	type crossed struct {
		*Gate
		stop  int // péage (indice dans Stops)
		along float64
	}
	var run []crossed // gares franchies sans quitter l'autoroute, sans répétition
	var plaza float64 // abscisse du dernier péage ajouté
	var fixed *Gate   // dernier péage à prix fixe
	stop := func(p Passage) int {
		if len(f.Stops) == 0 || p.Along-plaza > samePlaza {
			f.Stops = append(f.Stops, Stop{Lat: p.Lat, Lon: p.Lon})
			plaza = p.Along
		}
		return len(f.Stops) - 1
	}
	pay := func(at int, price float64) {
		f.Price += price
		f.Stops[at].Kind, f.Stops[at].Price = Payment, price
	}
	settle := func() {
		for i := 0; i < len(run); i++ {
			from, j := run[i], len(run)-1
			for ; j > i; j-- {
				if p, ok := from.price(c, run[j].Gate); ok {
					f.Stops[from.stop].Kind = Ticket
					pay(run[j].stop, p)
					f.paid = append(f.paid, Stretch{From: from.along, To: run[j].along})
					if j > i+1 {
						// Une gare au milieu (barrière de Thillois ou de Taissy) partage le prix : on ne sait pas comment.
						f.Stops[run[j].stop].Price = 0
					}
					break
				}
			}
			if j > i {
				i = j
			} else if p, _, ok := from.flat(c, day); ok {
				pay(from.stop, p)
			} else {
				f.Complete = false // son tarif dépend d'une gare hors des grilles
			}
		}
		run = run[:0]
	}
	for _, p := range passed {
		g, ok := Lookup(p.Gare)
		if !ok {
			settle()
			stop(p)
			f.Complete = false
			continue
		}
		if p.Break {
			settle()
		}
		if len(run) > 0 && run[len(run)-1].Gate == g {
			continue // le même poste vu deux fois (deux voies, deux chaussées)
		}
		if fixed == g && p.Along-plaza <= samePlaza {
			continue // une autre voie de la même barrière
		}
		at := stop(p)
		f.Gares = append(f.Gares, g.Name)
		if price, only, flat := g.flat(c, day); flat && only {
			settle()
			pay(at, price)
			fixed = g
			continue
		}
		run = append(run, crossed{g, at, p.Along})
	}
	settle()
	return f
}
