package toll

import (
	"cmp"
	_ "embed"
	"encoding/json"
	"math"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"
)

// Gare : une gare de la grille, désignée par son réseau et son indice.
type Gare struct{ Net, Index int }

var (
	plazaRe = regexp.MustCompile(`(?i)\(p[ée]age d(?:e |')([^)]+)\)`)
	exitRe  = regexp.MustCompile(`N°\s*([0-9.]+)`)
	noise   = regexp.MustCompile(`\b(GARE|BARRIERE|PEAGE|DE|DU|D|LA|LE|LES|DES|SUR|EN|AUX?|ET|A\d+|N)\b`)
)

var unaccent = transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC)

// key : nom réduit à ses mots porteurs, sans accents ni casse (« Péage de Thillois » → « THILLOIS »).
func key(s string) string {
	s, _, _ = transform.String(unaccent, strings.ToUpper(s))
	s = strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return r
		}
		return ' '
	}, s)
	return strings.Join(strings.Fields(noise.ReplaceAllString(s, " ")), " ")
}

type gareKeys struct {
	Gare
	plaza, main, exit string
}

//go:embed gares-2026.json
var placed []byte

// Gate : une gare sur le terrain. La même peut figurer dans plusieurs grilles, sous un autre nom.
type Gate struct {
	// Name : son nom dans la grille Sanef, à défaut APRR, à défaut AREA ; unique (TestGateNamesUnique).
	Name string
	// Points : positions officielles de ses voies [lat, lon] ; vide pour une gare qu'on n'a pas su placer.
	Points [][2]float64
	in     []Gare
}

// Gates : toutes les gares des grilles. unpriced : positions des gares officielles sans tarif connu.
var Gates, unpriced = func() (out []*Gate, others [][2]float64) {
	byGrid := map[Gare]bool{}
	var raw struct {
		Gares []struct {
			Points            [][2]float64
			Sanef, APRR, Area string
		}
		Autres [][2]float64
	}
	if err := json.Unmarshal(placed, &raw); err != nil {
		panic("toll: gares illisibles : " + err.Error())
	}
	find := func(nets []*Network, offset int, name string) (Gare, bool) {
		for n, net := range nets {
			if i := slices.Index(net.Gares, name); i >= 0 {
				return Gare{offset + n, i}, true
			}
		}
		return Gare{}, false
	}
	sanefs := len(Sanef)
	for _, r := range raw.Gares {
		g := &Gate{Name: cmp.Or(r.Sanef, r.APRR, r.Area), Points: r.Points}
		for _, x := range []struct {
			from, to int
			name     string
		}{{0, len(Sanef), r.Sanef}, {sanefs, sanefs + 1, r.APRR}, {sanefs + 1, sanefs + 2, r.Area}} {
			if x.name == "" {
				continue
			}
			gare, ok := find(Networks[x.from:x.to], x.from, x.name)
			if !ok {
				panic("toll: gare placée mais absente de la grille : " + x.name)
			}
			g.in = append(g.in, gare)
			byGrid[gare] = true
		}
		out = append(out, g)
	}
	// Celles de l'arrêté portent leurs positions, que le fichier des gares donne comme sans tarif.
	var decree struct{ Points map[string][][2]float64 }
	if err := json.Unmarshal(arrete, &decree); err != nil {
		panic("toll: gares de l'arrêté illisibles : " + err.Error())
	}
	for n, net := range Networks[sanefs+2:] {
		for i, name := range net.Gares {
			gare := Gare{sanefs + 2 + n, i}
			out = append(out, &Gate{Name: name, Points: decree.Points[name], in: []Gare{gare}})
			byGrid[gare] = true
			raw.Autres = slices.DeleteFunc(raw.Autres, func(p [2]float64) bool {
				return near(Booth{Lat: p[0], Lon: p[1]}, decree.Points[name], gateReach) < 50
			})
		}
	}
	// Les gares sans position restent reconnues par leur nom.
	for n, net := range Networks {
		for i, name := range net.Gares {
			if gare := (Gare{n, i}); !byGrid[gare] {
				out = append(out, &Gate{Name: name, in: []Gare{gare}})
			}
		}
	}
	return out, raw.Autres
}()

var (
	byName = func() map[string]*Gate {
		m := make(map[string]*Gate, len(Gates))
		for _, g := range Gates {
			m[g.Name] = g
		}
		return m
	}()
	byGare = func() map[Gare]*Gate {
		m := map[Gare]*Gate{}
		for _, g := range Gates {
			for _, x := range g.in {
				m[x] = g
			}
		}
		return m
	}()
)

// Lookup : la gare de ce nom.
func Lookup(name string) (*Gate, bool) {
	g, ok := byName[name]
	return g, ok
}

// price : tarif d'une gare à l'autre, dans la grille qui a les deux.
func (g *Gate) price(c Class, to *Gate) (float64, bool) {
	for _, a := range g.in {
		for _, b := range to.in {
			if a.Net != b.Net {
				continue
			}
			if p, ok := Networks[a.Net].Price(c, a.Index, b.Index); ok {
				return p, true
			}
		}
	}
	return 0, false
}

// flat : prix fixe de la gare ; only : elle n'en a pas d'autre, on n'y prend jamais de ticket.
func (g *Gate) flat(c Class, day time.Time) (price float64, only, ok bool) {
	for _, a := range g.in {
		net := Networks[a.Net]
		if p, found := net.Flat(c, net.Gares[a.Index], day); found {
			return p, !net.paired[a.Index], true
		}
	}
	return 0, false, false
}

const (
	// gateReach (m) : le poste est à la gare officielle la plus proche, jusqu'à cette distance. Les
	// grandes barrières sont parfois saisies à plusieurs centaines de mètres de leur position officielle.
	gateReach = 1000.0
	// sameName (m) : au-delà, un nom identique désigne une autre gare.
	sameName = 5000.0
)

// near : distance de la position [lat, lon] la plus proche du poste, à concurrence de most.
func near(b Booth, points [][2]float64, most float64) float64 {
	for _, p := range points {
		if math.Abs(p[0]-b.Lat) < 0.1 { // 11 km : évite le calcul pour le reste du pays
			most = min(most, meters(b.Lat, b.Lon, p[0], p[1]))
		}
	}
	return most
}

// at : la gare la plus proche du poste, si son tarif est connu.
func at(b Booth) (best *Gate) {
	least := near(b, unpriced, gateReach)
	for _, g := range Gates {
		if d := near(b, g.Points, least); d < least {
			best, least = g, d
		}
	}
	return best
}

var index = func() (out []gareKeys) {
	for n, net := range Sanef {
		for i, g := range net.Gares {
			k := gareKeys{Gare: Gare{n, i}}
			if m := plazaRe.FindStringSubmatch(g); m != nil {
				k.plaza = key(m[1])
			}
			if m := exitRe.FindStringSubmatch(g); m != nil {
				k.exit = m[1]
			}
			k.main = key(plazaRe.ReplaceAllString(exitRe.ReplaceAllString(g, ""), ""))
			out = append(out, k)
		}
	}
	return out
}()

// byKey : gares par nom complet, dans toutes les grilles (« Chignin Barrière », « CHIGNIN BARRIERE »).
var byKey = func() map[string][]*Gate {
	m := map[string][]*Gate{}
	for _, g := range Gates {
		for _, x := range g.in {
			if k := fullKey(Networks[x.Net].Gares[x.Index]); !slices.Contains(m[k], g) {
				m[k] = append(m[k], g)
			}
		}
	}
	return m
}()

// fullKey : key, avec « St » et « Ste » en toutes lettres.
func fullKey(s string) string {
	return strings.TrimSpace(strings.NewReplacer(" ST ", " SAINT ", " STE ", " SAINTE ").Replace(" " + key(s) + " "))
}

// Match : la gare d'un poste de péage. D'abord par son nom, relevé sur place ; à défaut par sa position.
func Match(b Booth) (*Gate, bool) {
	var named []*Gate
	if x, ok := matchName(b); ok {
		named = append(named, byGare[x])
	}
	if same := byKey[fullKey(b.Name)]; len(same) == 1 {
		named = append(named, same[0])
	}
	for _, g := range named {
		if len(g.Points) == 0 || b.Lat == 0 || near(b, g.Points, sameName) < sameName {
			return g, true
		}
	}
	g := at(b)
	return g, g != nil
}

// matchName : la gare Sanef que désigne le poste. D'abord par son nom (« Péage de
// Thillois », « Reims Sud »), puis par la sortie toute proche : son numéro, départagé par son nom
// quand deux autoroutes ont le même. Rien de sûr : pas de gare.
func matchName(b Booth) (Gare, bool) {
	// Une gare « REIMS (péage de Courcy) » ne se reconnaît qu'à « Courcy » : « Reims » seul
	// désigne aussi Reims Nord, Sud, Ouest, Est. Un nom de sortie de plusieurs mots (« Reims Est »
	// pour « REIMS EST (péage de Taissy) », nom donné par OSM) est assez précis pour suffire.
	accepts := func(k gareKeys, name string, prefix bool) bool {
		eq := func(a string) bool { return a != "" && (a == name || prefix && strings.HasPrefix(a+" ", name+" ")) }
		return eq(k.plaza) || (k.plaza == "" || strings.Contains(k.main, " ")) && eq(k.main)
	}
	if name := key(b.Name); name != "" {
		var exact []Gare
		for _, k := range index {
			if accepts(k, name, false) {
				exact = append(exact, k.Gare)
			}
		}
		if len(exact) == 1 {
			return exact[0], true
		}
		if len(exact) > 1 {
			return Gare{}, false
		}
		// Début de nom (« Châlons-en-Champagne » pour « … / La Veuve ») : seulement si une seule
		// gare de toute la grille commence ainsi, nom de ville ou de péage.
		var starts []gareKeys
		for _, k := range index {
			if strings.HasPrefix(k.main+" ", name+" ") || k.plaza != "" && strings.HasPrefix(k.plaza+" ", name+" ") {
				starts = append(starts, k)
			}
		}
		if len(starts) == 1 && accepts(starts[0], name, true) {
			return starts[0].Gare, true
		}
		// Un poste nommé que la grille ne connaît pas n'est pas rattaché par la sortie voisine :
		// le nom dit justement que c'est autre chose.
		return Gare{}, false
	}
	if b.Exit == "" {
		return Gare{}, false
	}
	var found []gareKeys
	for _, k := range index {
		if k.exit == b.Exit {
			found = append(found, k)
		}
	}
	// Le numéro seul ne suffit jamais : le nom de la sortie doit aussi désigner la gare.
	words := strings.Fields(key(b.ExitName))
	var named []gareKeys
	for _, k := range found {
		for _, w := range words {
			if len(w) > 2 && strings.Contains(" "+k.main+" "+k.plaza+" ", " "+w+" ") {
				named = append(named, k)
				break
			}
		}
	}
	if len(named) == 1 {
		return named[0].Gare, true
	}
	return Gare{}, false
}
