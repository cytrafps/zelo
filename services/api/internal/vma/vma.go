// Package vma lit les panneaux qui fixent la vitesse maximale autorisée, publiés par la Délégation à la
// sécurité routière (data.gouv.fr, « Données de signalisation routière déterminant la Vitesse Maximale
// Autorisée », Licence Ouverte 2.0) : 86 départements, mis à jour une fois par an.
//
// Le jeu ne donne ni l'orientation du panneau ni la route : seulement sa position, arrondie à 4 décimales
// (±6 m en latitude, ±4 m en longitude à Reims), et la liste des panneaux du poteau. Le sens se déduit du
// côté de la route (Side), quand l'écart le permet. Ce n'est qu'un a priori : la caméra a le dernier mot
// (ADR 0025). Rien sur les radars ni les contrôles (ADR 0003) : le jeu n'en contient pas.
package vma

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"strings"
)

// FeedURL : l'archive de novembre 2025 (une ressource par millésime ; à changer à la publication suivante).
const FeedURL = "https://www.data.gouv.fr/api/1/datasets/r/fe1f3d97-f016-412a-ad2d-cf8730897850"

// Kind : ce que le panneau principal impose.
const (
	Limit       = "limite"        // B14 : limitation à Speed
	LimitEnd    = "fin_limite"    // B33 : fin de la limitation à Speed
	AllEnd      = "fin_interdits" // B31 : fin de toutes les interdictions
	TownIn      = "agglo_entree"  // EB10 : 50 par défaut
	TownOut     = "agglo_sortie"  // EB20
	ExpressIn   = "voie_express"  // C107 : route à accès réglementé
	ExpressOut  = "fin_express"   // C108
	MotorwayIn  = "autoroute"     // C207 : 130 par défaut
	MotorwayOut = "fin_autoroute" // C208
)

var kinds = map[string]string{
	"B14": Limit, "B33": LimitEnd, "B31": AllEnd, "EB10": TownIn, "EB20": TownOut,
	"C107": ExpressIn, "C108": ExpressOut, "C207": MotorwayIn, "C208": MotorwayOut,
}

// Sign : un poteau, avec son panneau principal et ses panonceaux utiles.
type Sign struct {
	Lat, Lon float64
	Kind     string
	Speed    int  // km/h pour limite et fin_limite, sinon 0
	Reminder bool // panonceau « Rappel » (M9z) : la limitation continue
	// AheadM : panonceau de distance (M1), la limitation commence à tant de mètres ; 0 : ici.
	AheadM int
	// Vehicles : panonceaux de catégorie (M4a, M4f…) en minuscules ; vide : tous les véhicules.
	Vehicles []string
}

// BBox limite l'import à une zone (minLon, minLat, maxLon, maxLat). Zéro : tout.
type BBox struct{ MinLon, MinLat, MaxLon, MaxLat float64 }

func (b BBox) contains(lon, lat float64) bool {
	return b == (BBox{}) || lon >= b.MinLon && lon <= b.MaxLon && lat >= b.MinLat && lat <= b.MaxLat
}

// Fetch télécharge l'archive (un CSV par région) et garde les panneaux de la zone.
func Fetch(ctx context.Context, client *http.Client, url string, box BBox) ([]Sign, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("vma: HTTP %d", res.StatusCode)
	}
	// ~3,5 Mo : lu en mémoire, zip a besoin d'un accès direct.
	b, err := io.ReadAll(io.LimitReader(res.Body, 64<<20))
	if err != nil {
		return nil, err
	}
	return ParseZip(b, box)
}

// ParseZip lit tous les CSV de l'archive.
func ParseZip(b []byte, box BBox) ([]Sign, error) {
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		return nil, fmt.Errorf("vma: archive : %w", err)
	}
	var all []Sign
	for _, f := range z.File {
		if !strings.HasSuffix(strings.ToLower(f.Name), ".csv") {
			continue
		}
		r, err := f.Open()
		if err != nil {
			return nil, err
		}
		s, err := Parse(r, box)
		r.Close()
		if err != nil {
			return nil, fmt.Errorf("vma: %s : %w", f.Name, err)
		}
		all = append(all, s...)
	}
	if len(all) == 0 {
		return nil, errors.New("vma: aucun panneau dans l'archive")
	}
	return all, nil
}

// Une entrée de la colonne code : "B14"=>"70" ou "EB20"=>NULL.
var entry = regexp.MustCompile(`"([A-Za-z0-9]+)"=>(?:"([^"]*)"|NULL)`)

// Parse lit un CSV « code,coords ». La notice annonce le point-virgule ; les fichiers de 2025 sont en
// virgules, avec la liste des panneaux entre guillemets. Les lignes illisibles sont ignorées.
func Parse(r io.Reader, box BBox) ([]Sign, error) {
	cr := csv.NewReader(r)
	cr.FieldsPerRecord = -1
	head, err := cr.Read()
	if err != nil {
		return nil, err
	}
	if len(head) < 2 || strings.TrimPrefix(head[0], "\ufeff") != "code" || head[1] != "coords" {
		return nil, fmt.Errorf("en-tête inattendu %q", head)
	}
	var out []Sign
	for {
		rec, err := cr.Read()
		if err == io.EOF {
			return out, nil
		}
		if err != nil {
			return nil, err
		}
		if len(rec) < 2 {
			continue
		}
		lat, lon, ok := coords(rec[1])
		if !ok || !box.contains(lon, lat) {
			continue
		}
		if s, ok := sign(rec[0]); ok {
			s.Lat, s.Lon = lat, lon
			out = append(out, s)
		}
	}
}

func coords(s string) (lat, lon float64, ok bool) {
	a, b, found := strings.Cut(s, ",")
	if !found {
		return 0, 0, false
	}
	lat, err1 := strconv.ParseFloat(strings.TrimSpace(a), 64)
	lon, err2 := strconv.ParseFloat(strings.TrimSpace(b), 64)
	// France métropolitaine seulement : une inversion lat/lon ou un zéro ne passe pas.
	return lat, lon, err1 == nil && err2 == nil && lat > 41 && lat < 52 && lon > -6 && lon < 10
}

func sign(code string) (Sign, bool) {
	var s Sign
	for _, m := range entry.FindAllStringSubmatch(code, -1) {
		typ, val := strings.ToUpper(m[1]), strings.TrimSpace(m[2])
		switch {
		case kinds[typ] != "" && s.Kind == "":
			s.Kind = kinds[typ]
			if typ == "B14" || typ == "B33" {
				v, err := strconv.Atoi(val)
				if err != nil || v < 5 || v > 130 {
					return Sign{}, false
				}
				s.Speed = v
			}
		case typ == "M9Z":
			s.Reminder = true
		case typ == "M1":
			s.AheadM = meters(val)
		case strings.HasPrefix(typ, "M4"):
			s.Vehicles = append(s.Vehicles, strings.ToLower(typ))
		}
	}
	return s, s.Kind != ""
}

// meters : « 150 m », « 150M », « 1 km », « 1,5 km » ; 0 si illisible.
func meters(s string) int {
	s = strings.ToLower(strings.ReplaceAll(strings.ReplaceAll(s, " ", ""), ",", "."))
	mult := 1.0
	switch {
	case strings.HasSuffix(s, "km"):
		s, mult = strings.TrimSuffix(s, "km"), 1000
	case strings.HasSuffix(s, "m"):
		s = strings.TrimSuffix(s, "m")
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || v <= 0 {
		return 0
	}
	return int(math.Round(v * mult))
}

// Côté d'un panneau par rapport au sens de la route.
const (
	Right   = "droite"
	Left    = "gauche"
	Unknown = "incertain"
)

// MinOffsetM : en deçà, l'arrondi des coordonnées (±6 m) ne permet pas de dire de quel côté est le panneau.
const MinOffsetM = 6.0

// Place situe un panneau par rapport à un tracé orienté dans le sens de la voiture ([lon, lat]) : la
// distance le long du tracé jusqu'à son pied, l'écart au tracé (positif à droite) et le côté qui en
// découle. En France, un panneau à droite s'adresse à la voiture ; à gauche, au sens opposé, sauf
// panneau doublé sur une route à chaussées séparées.
func Place(shape [][2]float64, lat, lon float64) (alongM, offsetM float64, side string) {
	if len(shape) < 2 {
		return 0, 0, Unknown
	}
	// Projection locale équirectangulaire autour du panneau : assez juste à l'échelle d'un tronçon.
	const r = 6371008.8
	k := math.Cos(lat * math.Pi / 180)
	xy := func(p [2]float64) (float64, float64) {
		return (p[0] - lon) * math.Pi / 180 * r * k, (p[1] - lat) * math.Pi / 180 * r
	}
	best, run := math.Inf(1), 0.0
	for i := 1; i < len(shape); i++ {
		ax, ay := xy(shape[i-1])
		bx, by := xy(shape[i])
		dx, dy := bx-ax, by-ay
		l2 := dx*dx + dy*dy
		t := 0.0
		if l2 > 0 {
			t = math.Max(0, math.Min(1, -(ax*dx+ay*dy)/l2)) // le panneau est l'origine
		}
		px, py := ax+t*dx, ay+t*dy
		if d := math.Hypot(px, py); d < best {
			best = d
			l := math.Sqrt(l2)
			alongM = run + t*l
			// Produit vectoriel (segment × panneau) : négatif quand le panneau est à droite.
			offsetM = d
			if dx*(-ay)-dy*(-ax) > 0 {
				offsetM = -d
			}
		}
		run += math.Sqrt(l2)
	}
	switch {
	case math.Abs(offsetM) < MinOffsetM:
		side = Unknown
	case offsetM > 0:
		side = Right
	default:
		side = Left
	}
	return alongM, offsetM, side
}
