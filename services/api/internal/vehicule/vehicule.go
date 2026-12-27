// Package vehicule retrouve la fiche d'un modèle de voiture d'après deux cases de la carte grise :
// K (numéro de réception CE) et D.2 (type, variante, version). Source : le registre néerlandais RDW
// (opendata.rdw.nl, domaine public), où chaque voiture porte les mêmes K, variante et version que
// ses sœurs françaises. ADR 0038.
//
// Ni la plaque, ni le numéro de série, ni le titulaire n'entrent : K et D.2 désignent un modèle
// partagé par des milliers de voitures. Les plaques néerlandaises lues pour joindre les deux jeux
// RDW ne sortent jamais de ce paquet.
package vehicule

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Base : API Socrata de l'RDW. Voitures : m9d7-ebf2 ; carburant : 8ys7-d773.
const Base = "https://opendata.rdw.nl/resource/"

var (
	ErrInvalide = errors.New("vehicule: K attendu au format e1*2001/116*0510*25")
	ErrInconnu  = errors.New("vehicule: aucune voiture avec ce numéro de réception")
)

// Fiche : ce que Zelo sait du modèle. Zéro = inconnu.
type Fiche struct {
	Marque       string  `json:"marque"`
	Modele       string  `json:"modele"`
	Hauteur      float64 `json:"hauteur,omitempty"`     // m, la plus haute des versions retenues
	Longueur     float64 `json:"longueur,omitempty"`    // m
	Largeur      float64 `json:"largeur,omitempty"`     // m
	Empattement  float64 `json:"empattement,omitempty"` // m
	MasseVide    int     `json:"masseVide,omitempty"`   // kg
	PTAC         int     `json:"ptac,omitempty"`        // kg
	Places       int     `json:"places,omitempty"`
	Cylindree    int     `json:"cylindree,omitempty"` // cm³
	PuissanceKW  float64 `json:"puissanceKw,omitempty"`
	Energie      string  `json:"energie,omitempty"` // essence, diesel, hybride, electrique, gpl, gnv
	CO2          int     `json:"co2,omitempty"`     // g/km, mesure de réception
	Consommation float64 `json:"consommation,omitempty"`
	Euro         string  `json:"euro,omitempty"` // « 6 »
	// Exact : la variante et la version de D.2 ont été retrouvées ; sinon, fiche du numéro de réception.
	Exact bool `json:"exact"`
}

// Client interroge l'RDW et garde les fiches en mémoire.
type Client struct {
	HTTP  *http.Client
	Base  string // vide : Base
	Token string // jeton d'application Socrata, facultatif (relève la limite de débit)
	TTL   time.Duration

	mu    sync.Mutex
	fiche map[string]entree
}

type entree struct {
	f   *Fiche
	err error
	at  time.Time
}

const (
	maxFiches   = 5000
	echantillon = 12 // voitures lues dans le jeu carburant
	ttlErreur   = 10 * time.Minute
)

var (
	reK      = regexp.MustCompile(`^E[0-9]{1,2}\*[0-9]{2,4}/[0-9]{2,4}(\*[0-9]{2,4}/[0-9]{2,4})?\*[0-9]{3,5}(\*[0-9]{1,3})?$`)
	reAlnum  = regexp.MustCompile(`[^A-Z0-9]`)
	rePlaque = regexp.MustCompile(`^[A-Z0-9]{1,8}$`)
)

// Normaliser : K sans espaces, « e » minuscule comme dans l'RDW ; D.2 réduit aux lettres et chiffres.
func Normaliser(k, d2 string) (string, string, error) {
	k = strings.ToUpper(strings.Join(strings.Fields(k), ""))
	if !reK.MatchString(k) {
		return "", "", ErrInvalide
	}
	d2 = reAlnum.ReplaceAllString(strings.ToUpper(d2), "")
	if len(d2) > 60 {
		d2 = d2[:60]
	}
	return "e" + k[1:], d2, nil
}

// Chercher renvoie la fiche du modèle. k et d2 doivent venir de Normaliser.
func (c *Client) Chercher(ctx context.Context, k, d2 string) (*Fiche, error) {
	cle := k + "|" + d2
	c.mu.Lock()
	if e, ok := c.fiche[cle]; ok {
		ttl := cmp.Or(c.TTL, 30*24*time.Hour)
		if e.err != nil {
			ttl = ttlErreur
		}
		if time.Since(e.at) < ttl {
			c.mu.Unlock()
			return e.f, e.err
		}
	}
	c.mu.Unlock()

	f, err := c.chercher(ctx, k, d2)
	if err != nil && !errors.Is(err, ErrInconnu) {
		return nil, err // panne de l'RDW : ne rien garder
	}
	c.mu.Lock()
	if c.fiche == nil || len(c.fiche) >= maxFiches {
		c.fiche = map[string]entree{}
	}
	c.fiche[cle] = entree{f, err, time.Now()}
	c.mu.Unlock()
	return f, err
}

// voiture : un groupe de voitures identiques de m9d7-ebf2 (N voitures). Cotes en cm, masses en kg.
type voiture struct {
	N           string `json:"n"`
	Marque      string `json:"merk"`
	Nom         string `json:"handelsbenaming"`
	Variante    string `json:"variant"`
	Version     string `json:"uitvoering"`
	Hauteur     string `json:"hoogte_voertuig"`
	Longueur    string `json:"lengte"`
	Largeur     string `json:"breedte"`
	Empattement string `json:"wielbasis"`
	Cylindree   string `json:"cilinderinhoud"`
	MasseVide   string `json:"massa_ledig_voertuig"`
	PTAC        string `json:"toegestane_maximum_massa_voertuig"`
	Places      string `json:"aantal_zitplaatsen"`
}

// carburant : une ligne de 8ys7-d773 (une par carburant d'une voiture).
type carburant struct {
	Plaque       string `json:"kenteken"`
	Nom          string `json:"brandstof_omschrijving"`
	Consommation string `json:"brandstofverbruik_gecombineerd"`
	CO2          string `json:"co2_uitstoot_gecombineerd"`
	Euro         string `json:"emissiecode_omschrijving"`
	Puissance    string `json:"nettomaximumvermogen"`
	PuissanceEl  string `json:"netto_max_vermogen_elektrisch"`
}

const colonnes = "merk,handelsbenaming,hoogte_voertuig,lengte,breedte,wielbasis,cilinderinhoud,massa_ledig_voertuig,toegestane_maximum_massa_voertuig,aantal_zitplaatsen"

// chercher : 1. les couples variante et version du numéro de réception ; 2. ceux que D.2 désigne ;
// 3. leurs cotes, regroupées par l'RDW (aucune plaque) ; 4. le carburant d'un échantillon de voitures.
func (c *Client) chercher(ctx context.Context, k, d2 string) (*Fiche, error) {
	// K sans extension (« e1*2001/116*0510 ») : toutes ses extensions.
	where := fmt.Sprintf("typegoedkeuringsnummer='%s'", k)
	if strings.Count(k, "*") == 2 || strings.Count(k, "*") == 3 && strings.Count(k, "/") == 2 {
		where = fmt.Sprintf("starts_with(typegoedkeuringsnummer,'%s*')", k)
	}
	var couples []voiture
	if err := c.get(ctx, "m9d7-ebf2.json", url.Values{
		"$select": {"variant,uitvoering,count(*) as n"},
		"$where":  {where},
		"$group":  {"variant,uitvoering"},
		"$order":  {"n DESC"},
		"$limit":  {"5000"},
	}, &couples); err != nil {
		return nil, err
	}
	if len(couples) == 0 {
		return nil, ErrInconnu
	}
	couples, exact := retenir(couples, d2)
	if d2 != "" {
		where += " AND (" + strings.Join(conditions(couples), " OR ") + ")"
	}

	var groupes []voiture
	if err := c.get(ctx, "m9d7-ebf2.json", url.Values{
		"$select": {colonnes + ",count(*) as n"},
		"$where":  {where},
		"$group":  {colonnes},
		"$order":  {"n DESC"},
		"$limit":  {"500"},
	}, &groupes); err != nil {
		return nil, err
	}
	f := fiche(groupes)
	f.Exact = exact

	var plaques []struct {
		Plaque string `json:"kenteken"`
	}
	if err := c.get(ctx, "m9d7-ebf2.json", url.Values{
		"$select": {"kenteken"},
		"$where":  {where},
		"$limit":  {strconv.Itoa(echantillon)},
	}, &plaques); err != nil {
		return nil, err
	}
	var in []string
	for _, p := range plaques {
		if rePlaque.MatchString(p.Plaque) {
			in = append(in, "'"+p.Plaque+"'")
		}
	}
	if len(in) > 0 {
		var cs []carburant
		if err := c.get(ctx, "8ys7-d773.json", url.Values{
			"$where": {"kenteken in(" + strings.Join(in, ",") + ")"},
			"$limit": {"100"},
		}, &cs); err != nil {
			return nil, err
		}
		moteur(f, cs)
	}
	return f, nil
}

var reCode = regexp.MustCompile(`^[A-Za-z0-9]{1,40}$`)

// conditions : « (variant='ABCHZB' AND uitvoering='FM5…') » pour les couples les plus courants.
func conditions(couples []voiture) []string {
	var out []string
	for _, v := range couples {
		if len(out) == 20 {
			break
		}
		if !reCode.MatchString(v.Variante) {
			continue
		}
		if reCode.MatchString(v.Version) {
			out = append(out, fmt.Sprintf("(variant='%s' AND uitvoering='%s')", v.Variante, v.Version))
		} else {
			out = append(out, fmt.Sprintf("variant='%s'", v.Variante))
		}
	}
	if len(out) == 0 {
		return []string{"true"}
	}
	return out
}

// retenir garde les couples dont la variante et la version figurent dans D.2, sinon ceux dont la
// variante y figure, sinon tous : D.2 n'a pas le même découpage d'un constructeur à l'autre.
func retenir(vs []voiture, d2 string) ([]voiture, bool) {
	if d2 == "" {
		return vs, false
	}
	var deux, une []voiture
	for _, v := range vs {
		va, ve := reAlnum.ReplaceAllString(v.Variante, ""), reAlnum.ReplaceAllString(v.Version, "")
		switch {
		case va != "" && ve != "" && strings.Contains(d2, va) && strings.Contains(d2, ve):
			deux = append(deux, v)
		case va != "" && strings.Contains(d2, va):
			une = append(une, v)
		}
	}
	switch {
	case len(deux) > 0:
		return deux, true
	case len(une) > 0:
		return une, false
	}
	return vs, false
}

func fiche(gs []voiture) *Fiche {
	f := &Fiche{}
	// val : valeur -> nombre de voitures qui la portent.
	val := func(get func(voiture) string) map[int]int {
		out := map[int]int{}
		for _, g := range gs {
			if v, err := strconv.Atoi(get(g)); err == nil && v > 0 {
				out[v] += max(1, int(nombre(g.N)))
			}
		}
		return out
	}
	// Hauteur : la plus haute, jamais un parking trop bas. Le reste : la valeur la plus fréquente.
	if h := val(func(v voiture) string { return v.Hauteur }); len(h) > 0 {
		f.Hauteur = float64(slices.Max(slices.Collect(maps.Keys(h)))) / 100
	}
	f.Longueur = float64(mode(val(func(v voiture) string { return v.Longueur }))) / 100
	f.Largeur = float64(mode(val(func(v voiture) string { return v.Largeur }))) / 100
	f.Empattement = float64(mode(val(func(v voiture) string { return v.Empattement }))) / 100
	f.Cylindree = mode(val(func(v voiture) string { return v.Cylindree }))
	f.MasseVide = mode(val(func(v voiture) string { return v.MasseVide }))
	f.PTAC = mode(val(func(v voiture) string { return v.PTAC }))
	f.Places = mode(val(func(v voiture) string { return v.Places }))

	marques, noms := map[string]int{}, map[string]int{}
	for _, g := range gs {
		n := max(1, int(nombre(g.N)))
		marques[g.Marque] += n
		noms[strings.TrimSpace(strings.TrimPrefix(g.Nom, g.Marque))] += n
	}
	f.Marque, f.Modele = casse(plusFrequent(marques)), casse(plusFrequent(noms))
	return f
}

// moteur complète la fiche avec l'énergie, le CO2, la consommation et la norme Euro.
func moteur(f *Fiche, cs []carburant) {
	parVoiture := map[string][]carburant{}
	for _, c := range cs {
		parVoiture[c.Plaque] = append(parVoiture[c.Plaque], c)
	}
	energies, euros := map[string]int{}, map[string]int{}
	var conso, co2, kw []float64
	for _, lignes := range parVoiture {
		var noms []string
		for _, l := range lignes {
			noms = append(noms, l.Nom)
			if l.Euro != "" {
				euros[l.Euro]++
			}
			if l.Nom == "Elektriciteit" {
				if p := nombre(l.PuissanceEl); p > 0 && len(lignes) == 1 {
					kw = append(kw, p)
				}
				continue
			}
			if v := nombre(l.Consommation); v > 0 {
				conso = append(conso, v)
			}
			if v := nombre(l.CO2); v > 0 {
				co2 = append(co2, v)
			}
			if v := nombre(l.Puissance); v > 0 {
				kw = append(kw, v)
			}
		}
		energies[energie(noms)]++
	}
	f.Energie = plusFrequent(energies)
	f.Euro = plusFrequent(euros)
	if f.Euro == "Z" { // zéro émission
		f.Euro = ""
	}
	f.Consommation = mediane(conso)
	f.CO2 = int(mediane(co2) + .5)
	f.PuissanceKW = mediane(kw)
}

func energie(noms []string) string {
	el := slices.Contains(noms, "Elektriciteit")
	for _, n := range noms {
		switch n {
		case "Benzine":
			if el {
				return "hybride"
			}
			return "essence"
		case "Diesel":
			if el {
				return "hybride"
			}
			return "diesel"
		case "LPG":
			return "gpl"
		case "CNG", "LNG":
			return "gnv"
		}
	}
	if el {
		return "electrique"
	}
	return ""
}

func (c *Client) get(ctx context.Context, jeu string, q url.Values, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, cmp.Or(c.Base, Base)+jeu+"?"+q.Encode(), nil)
	if err != nil {
		return err
	}
	if c.Token != "" {
		req.Header.Set("X-App-Token", c.Token)
	}
	res, err := c.HTTP.Do(req)
	if err != nil {
		// Sans l'adresse : celle du jeu carburant porte des plaques néerlandaises.
		if ue, ok := errors.AsType[*url.Error](err); ok {
			err = ue.Err
		}
		return fmt.Errorf("vehicule: RDW %s : %w", jeu, err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("vehicule: RDW %s : HTTP %d", jeu, res.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(res.Body, 8<<20)).Decode(out)
}

func nombre(s string) float64 {
	v, err := strconv.ParseFloat(strings.TrimSpace(s), 64)
	if err != nil {
		return 0
	}
	return v
}

// mode : la valeur portée par le plus de voitures (la plus grande à égalité).
func mode(n map[int]int) int {
	best := 0
	for v, c := range n {
		if c > n[best] || c == n[best] && v > best {
			best = v
		}
	}
	return best
}

func plusFrequent(n map[string]int) string {
	best := ""
	for k, v := range n {
		if k != "" && (v > n[best] || v == n[best] && k < best) {
			best = k
		}
	}
	return best
}

func mediane(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	slices.Sort(xs)
	return xs[len(xs)/2]
}

// casse : « VOLKSWAGEN » → « Volkswagen », « MERCEDES-BENZ » → « Mercedes-Benz ». Les mots de trois
// lettres ou moins et ceux qui portent un chiffre restent tels quels (BMW, GTI, ID.3, C3).
func casse(s string) string {
	mots := strings.Fields(s)
	for i, m := range mots {
		parts := strings.Split(m, "-")
		for j, p := range parts {
			if len(p) > 3 && !strings.ContainsAny(p, "0123456789") {
				parts[j] = p[:1] + strings.ToLower(p[1:])
			}
		}
		mots[i] = strings.Join(parts, "-")
	}
	return strings.Join(mots, " ")
}
