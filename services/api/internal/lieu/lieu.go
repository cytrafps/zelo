// Package lieu : les lieux de la recherche (restaurants, commerces, santé, services…), tirés
// d'OpenStreetMap par services/osm, et la lecture de ce que l'utilisateur tape.
package lieu

import (
	"cmp"
	"regexp"
	"strconv"
	"strings"
	"unicode"

	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"

	"github.com/cytrafps/zelo/services/api/internal/overpass"
)

type Place struct {
	ID       string
	Name     string
	Category string // « manger », « courses », « pharmacie »…
	Kind     string // « Restaurant », « Boulangerie »
	Cuisine  string
	Address  string // « 12 rue de Vesle »
	City     string // « 51100 Reims »
	Hours    string // opening_hours d'OpenStreetMap
	Phone    string
	Website  string
	Lat, Lon float64
	// Key : nom, enseigne, type et cuisine, sans accents ni casse : c'est là que la recherche regarde.
	Key string
}

// tagKeys : les étiquettes qui donnent le type, de la plus parlante à la moins parlante.
var tagKeys = []string{"amenity", "shop", "tourism", "leisure", "railway", "healthcare"}

// FromElements : les lieux nommés dont le type est proposé par la recherche.
func FromElements(els []overpass.Element) []Place {
	out := make([]Place, 0, len(els))
	for _, e := range els {
		t := e.Tags
		lat, lon := e.Lat, e.Lon
		if e.Center != nil {
			lat, lon = e.Center.Lat, e.Center.Lon
		}
		if strings.TrimSpace(t["name"]) == "" || (lat == 0 && lon == 0) {
			continue
		}
		for _, k := range tagKeys {
			kind, ok := kinds[k+"="+t[k]]
			if !ok {
				continue
			}
			p := Place{
				ID:       e.Type + "/" + strconv.FormatInt(e.ID, 10),
				Name:     strings.TrimSpace(t["name"]),
				Category: kind.category,
				Kind:     kind.label,
				Cuisine:  cuisine(t["cuisine"]),
				Address:  strings.TrimSpace(t["addr:housenumber"] + " " + t["addr:street"]),
				City:     strings.TrimSpace(t["addr:postcode"] + " " + t["addr:city"]),
				Hours:    t["opening_hours"],
				Phone:    phone(cmp.Or(t["phone"], t["contact:phone"])),
				Website:  website(cmp.Or(t["website"], t["contact:website"])),
				Lat:      lat,
				Lon:      lon,
			}
			if t["addr:street"] == "" {
				p.Address = "" // un numéro sans rue ne dit rien
			}
			p.Key = Key(strings.Join([]string{p.Name, t["brand"], p.Kind, p.Cuisine}, " "))
			out = append(out, p)
			break
		}
	}
	return out
}

func cuisine(v string) string {
	for c := range strings.SplitSeq(v, ";") {
		if fr := cuisines[strings.TrimSpace(c)]; fr != "" {
			return fr
		}
	}
	return ""
}

var notDigit = regexp.MustCompile(`\D`)

// phone : un numéro français à dix chiffres (« 0326479645 »), sinon rien.
func phone(v string) string {
	v, _, _ = strings.Cut(v, ";")
	n := notDigit.ReplaceAllString(v, "")
	if strings.HasPrefix(strings.TrimSpace(v), "+33") {
		n = "0" + strings.TrimPrefix(strings.TrimPrefix(n, "33"), "0")
	}
	if len(n) != 10 || n[0] != '0' {
		return ""
	}
	return n
}

// website : une adresse web complète ; rien d'autre ne doit pouvoir être ouvert par l'app.
func website(v string) string {
	if !strings.HasPrefix(v, "https://") && !strings.HasPrefix(v, "http://") {
		return ""
	}
	return v
}

// possessive : l'apostrophe d'une enseigne anglaise. « McDonald's » se tape « mcdonalds » ou « mcdonald ».
var possessive = regexp.MustCompile(`(\pL)['’]s\b`)

// Key : le texte tel qu'on le compare, « L'Étoile d'Or » → « l etoile d or ».
func Key(s string) string {
	// Un transformateur garde un état : un par appel, plusieurs recherches tournent ensemble.
	s, _, _ = transform.String(transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC), possessive.ReplaceAllString(strings.ToLower(s), "${1}s"))
	s = strings.NewReplacer("œ", "oe", "æ", "ae").Replace(s)
	return strings.Join(strings.FieldsFunc(s, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }), " ")
}

// Query : ce que l'utilisateur cherche. « un restaurant italien » : catégorie manger, mot « italien ».
type Query struct {
	Category string
	// Word : le mot qui a donné la catégorie. Il peut aussi faire partie du nom : « Le Café du Palais »
	// est parfois un restaurant.
	Word  string
	Words []string // les autres mots, chacun au début d'un mot du lieu
}

func (q Query) Empty() bool { return q.Category == "" && len(q.Words) == 0 }

// Categories : les catégories qui existent.
var Categories = func() map[string]bool {
	m := map[string]bool{}
	for _, k := range kinds {
		m[k.category] = true
	}
	return m
}()

// maxWords : au-delà, la phrase n'est plus une recherche.
const maxWords = 6

// Parse lit le texte tapé.
func Parse(q string) Query {
	var out Query
	for w := range strings.FieldsSeq(Key(q)) {
		if empty[w] {
			continue
		}
		if c := words[w]; c != "" && out.Category == "" {
			out.Category, out.Word = c, w
			continue
		}
		if len(out.Words) < maxWords {
			out.Words = append(out.Words, w)
		}
	}
	return out
}
