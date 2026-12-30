package route

import (
	"cmp"
	"math"
	"slices"
)

// Danger : une section de zone de danger, en mètres depuis le départ (ADR 0027). Jamais un point : c'est
// tout ce que l'API dit de la liste publique.
type Danger struct {
	FromM int `json:"fromM"`
	ToM   int `json:"toM"`
}

// DangerSite : un emplacement de la liste publique. Reste sur le serveur.
type DangerSite struct {
	Lat, Lon float64
	Kmh      int     // vitesse autorisée ; 0 : inconnue
	ErrM     float64 // erreur d'arrondi des coordonnées
	Shift    float64 // décalage de la section, en part de sa longueur (-0,5 à 0,5 exclus)
}

// Longueurs minimales d'une section selon la route (protocole AFFTAC 2011).
const (
	ZoneMotorway = 4000
	ZoneRural    = 2000
	ZoneTown     = 300
)

// dangerReach (m) : au-delà de cet écart au tracé (plus l'arrondi), le site est sur une autre route. La
// liste ne donne pas le sens : la chaussée d'en face compte aussi.
const dangerReach = 30.0

// PlaceDangers convertit les sites du tracé en sections, dans l'ordre de passage. À appeler après
// Edges, dont les limitations disent si l'on est en ville quand la liste ne le dit pas.
func PlaceDangers(r *Route, sites []DangerSite) {
	r.Dangers = nil
	if len(r.Coordinates) < 2 || len(sites) == 0 {
		return
	}
	cum := make([]float64, len(r.Coordinates))
	for i := 1; i < len(cum); i++ {
		cum[i] = cum[i-1] + meters(r.Coordinates[i-1], r.Coordinates[i])
	}
	end := cum[len(cum)-1]
	near := cellsAlong(r.Coordinates)
	for _, s := range sites {
		if !near[cellOf(s.Lon, s.Lat)] {
			continue
		}
		reach := dangerReach + s.ErrM
		along, off := project(r.Coordinates, cum, [2]float64{s.Lon, s.Lat}, 0, end)
		if off > reach {
			continue
		}
		i, _ := slices.BinarySearch(cum, along)
		i = min(max(i-1, 0), len(cum)-2) // le segment qui porte along
		length := zoneLength(r, s.Kmh, i, along)
		// Le décalage suit la route, pas le sens de la voiture : sinon l'aller et le retour montreraient
		// deux sections symétriques, et leur milieu commun donnerait la position.
		shift := s.Shift * length
		if a, b := r.Coordinates[i], r.Coordinates[i+1]; b[0] < a[0] || b[0] == a[0] && b[1] < a[1] {
			shift = -shift
		}
		from, to := along+shift-length/2, along+shift+length/2
		r.Dangers = append(r.Dangers, Danger{FromM: int(math.Max(0, from)), ToM: int(math.Min(end, to))})
	}
	slices.SortFunc(r.Dangers, func(a, b Danger) int { return cmp.Or(cmp.Compare(a.FromM, b.FromM), cmp.Compare(a.ToM, b.ToM)) })
}

// cellDeg : côté des cases (environ 2 km) qui écartent d'emblée les sites loin du tracé. Sans elles, un
// Paris – Nice compare la moitié de la liste à chacun de ses 10 000 segments (0,35 s).
const cellDeg = 0.02

type cell struct{ x, y int }

func cellOf(lon, lat float64) cell {
	return cell{int(math.Floor(lon / cellDeg)), int(math.Floor(lat / cellDeg))}
}

// cellsAlong : les cases que le tracé traverse, et leurs voisines.
func cellsAlong(pts [][2]float64) map[cell]bool {
	out := map[cell]bool{}
	last := cell{math.MinInt, 0}
	for i := 1; i < len(pts); i++ {
		a, b := pts[i-1], pts[i]
		dx, dy := b[0]-a[0], b[1]-a[1]
		// Un long segment droit est relevé toutes les demi-cases : aucune n'est sautée.
		n := int(max(math.Abs(dx), math.Abs(dy))/(cellDeg/2)) + 1
		for k := range n + 1 {
			t := float64(k) / float64(n)
			c := cellOf(a[0]+t*dx, a[1]+t*dy)
			if c == last {
				continue
			}
			last = c
			for x := c.x - 1; x <= c.x+1; x++ {
				for y := c.y - 1; y <= c.y+1; y++ {
					out[cell{x, y}] = true
				}
			}
		}
	}
	return out
}

// zoneLength : longueur de la section sur le segment i. Dans le doute, la plus longue : une section trop
// courte ne respecterait pas le protocole.
func zoneLength(r *Route, kmh, i int, along float64) float64 {
	if kmh == 0 {
		for _, l := range r.Limits {
			if float64(l.At) > along {
				break
			}
			kmh = l.Kmh
		}
	}
	switch {
	case i < len(r.motorway) && r.motorway[i], kmh >= 110:
		return ZoneMotorway
	case kmh > 0 && kmh <= 50:
		return ZoneTown
	}
	return ZoneRural
}
