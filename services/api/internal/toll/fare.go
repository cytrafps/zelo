package toll

// Fare : péage d'un itinéraire, pour une classe de véhicule.
type Fare struct {
	// Price : somme des tarifs connus (euros TTC).
	Price float64 `json:"price"`
	// Complete : chaque passage a un tarif dans la grille ; sinon Price est un minimum (0 : le
	// trajet est à péage mais rien n'a pu être chiffré).
	Complete bool `json:"complete"`
	// Gares : gares de la grille traversées, dans l'ordre.
	Gares []string `json:"gares"`
	// AsOf : date d'entrée en vigueur de la grille (AAAA-MM-JJ). Les tarifs changent chaque
	// 1er février : l'app prévient quand la grille a plus d'un an.
	AsOf string `json:"asOf"`
	// Stops : les péages du trajet, dans l'ordre, pour les montrer sur la carte et les annoncer.
	Stops []Stop `json:"stops,omitempty"`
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

// Compute : péage des postes franchis. Un ticket va d'une gare à la suivante sur un même réseau,
// tant que le trajet reste sur l'autoroute ; on paie de la première gare du ticket à la dernière.
// Un péage à prix fixe se paie seul. Un poste inconnu, une gare seule ou une paire sans tarif
// rendent le total incomplet (un minimum). nil si aucun poste n'est franchi.
func Compute(c Class, passed []Passage) *Fare {
	if len(passed) == 0 {
		return nil
	}
	f := &Fare{Complete: true, AsOf: GridDate}
	var ticket []Gare   // gares du ticket en cours, sans répétition
	var first, last int // péages (indices dans Stops) où le ticket commence et finit
	var plaza float64   // abscisse du dernier péage ajouté
	stop := func(p Passage) int {
		if len(f.Stops) == 0 || p.Along-plaza > samePlaza {
			f.Stops = append(f.Stops, Stop{Lat: p.Lat, Lon: p.Lon})
			plaza = p.Along
		}
		return len(f.Stops) - 1
	}
	close := func() {
		switch {
		case len(ticket) == 1:
			f.Complete = false // barrière seule : son tarif dépend d'une gare hors de la grille
		case len(ticket) > 1:
			f.Stops[first].Kind, f.Stops[last].Kind = Ticket, Payment
			net := Sanef[ticket[0].Net]
			if p, ok := net.Price(c, ticket[0].Index, ticket[len(ticket)-1].Index); ok {
				f.Price += p
				// Une gare au milieu (barrière de Thillois ou de Taissy) partage le prix : on ne sait pas comment.
				if len(ticket) == 2 {
					f.Stops[last].Price = p
				}
			} else {
				f.Complete = false
			}
		}
		ticket = ticket[:0]
	}
	for _, p := range passed {
		g, ok := Lookup(p.Gare)
		if !ok {
			close()
			stop(p)
			f.Complete = false
			continue
		}
		net := Sanef[g.Net]
		name := net.Gares[g.Index]
		if price, flat := net.Flat(c, name); flat {
			close()
			f.Price += price
			at := stop(p)
			f.Stops[at].Kind, f.Stops[at].Price = Payment, price
			f.Gares = append(f.Gares, name)
			continue
		}
		if len(ticket) > 0 && (p.Break || ticket[0].Net != g.Net) {
			close()
		}
		if len(ticket) > 0 && ticket[len(ticket)-1] == g {
			continue // le même poste vu deux fois (deux voies, deux chaussées)
		}
		last = stop(p)
		if len(ticket) == 0 {
			first = last
		}
		ticket = append(ticket, g)
		f.Gares = append(f.Gares, name)
	}
	close()
	return f
}
