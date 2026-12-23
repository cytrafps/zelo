// Package overpass interroge l'API Overpass d'OpenStreetMap (données © contributeurs
// OpenStreetMap, licence ODbL), source des parkings et des feux et stops.
package overpass

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// URL est l'instance publique ; à remplacer par une instance dédiée en production.
const URL = "https://overpass-api.de/api/interpreter"

// userAgent identifie le projet, comme le demande la politique d'usage d'Overpass.
const userAgent = "zelo/0.1 (+https://github.com/cytrafps/zelo)"

type BBox struct{ MinLon, MinLat, MaxLon, MaxLat float64 }

// Zone : où chercher. Prelude se place en tête de requête (vide pour une boîte), Filter après
// chaque sélecteur.
type Zone interface {
	Prelude() string
	Filter() string
}

// Empty : aucune zone. Overpass ne sert pas la France entière.
func Empty(z Zone) bool { return z == nil || z == Zone(BBox{}) }

func (BBox) Prelude() string { return "" }

// Filter : la zone au format Overpass QL, « (sud,ouest,nord,est) ».
func (b BBox) Filter() string {
	return fmt.Sprintf("(%g,%g,%g,%g)", b.MinLat, b.MinLon, b.MaxLat, b.MaxLon)
}

// Departement : un département entier, par son code INSEE (« 51 », « 02 », « 2A »), découpé
// sur son contour administratif OSM. Contrairement à une boîte, rien ne déborde chez le voisin
// (Île-de-France, Belgique, Allemagne). Le code doit être validé avant (ParseDepartements).
type Departement string

func (d Departement) Prelude() string {
	return `area["boundary"="administrative"]["admin_level"="6"]["ref:INSEE"="` + string(d) + `"]->.dep;`
}

func (Departement) Filter() string { return "(area.dep)" }

func (d Departement) String() string { return "département " + string(d) }

// ParseDepartements lit une liste de codes INSEE séparés par des virgules (« 02,51,59 ») ;
// « france » : tous, outre-mer compris.
func ParseDepartements(s string) ([]Departement, error) {
	if strings.EqualFold(strings.TrimSpace(s), "france") {
		return france(), nil
	}
	var out []Departement
	seen := map[Departement]bool{}
	for _, f := range strings.Split(s, ",") {
		d := Departement(strings.ToUpper(strings.TrimSpace(f)))
		if d == "" || seen[d] {
			continue
		}
		if !validDepartement(string(d)) {
			return nil, fmt.Errorf("code de département invalide : %q", d)
		}
		seen[d] = true
		out = append(out, d)
	}
	return out, nil
}

func france() []Departement {
	out := []Departement{"2A", "2B", "971", "972", "973", "974", "976"}
	for i := 1; i <= 95; i++ {
		if d := fmt.Sprintf("%02d", i); validDepartement(d) {
			out = append(out, Departement(d))
		}
	}
	return out
}

// validDepartement : 01 à 95, 2A, 2B, ou 971 à 976. Le code part tel quel dans la requête.
func validDepartement(d string) bool {
	switch {
	case d == "2A" || d == "2B":
		return true
	case len(d) == 2:
		return d[0] >= '0' && d[0] <= '9' && d[1] >= '0' && d[1] <= '9' && d != "00" && d != "20" && d <= "95"
	case len(d) == 3:
		return d >= "971" && d <= "976"
	}
	return false
}

type Element struct {
	Type   string                      `json:"type"`
	ID     int64                       `json:"id"`
	Lat    float64                     `json:"lat"`
	Lon    float64                     `json:"lon"`
	Center *struct{ Lat, Lon float64 } `json:"center"`
	Tags   map[string]string           `json:"tags"`
	// Geometry : sommets d'un chemin (« out geom »).
	Geometry []struct{ Lat, Lon float64 } `json:"geometry"`
}

// slot : une requête à la fois par processus. L'instance publique n'accorde que deux créneaux par
// adresse IP et répond 429 ou 502 au-delà ; les imports (parkings, feux, aires) partent ensemble
// au démarrage.
var slot = make(chan struct{}, 1)

// backoff : attentes entre les essais quand Overpass est saturé (429, 502, 503, 504) ou injoignable.
var backoff = []time.Duration{30 * time.Second, 2 * time.Minute, 5 * time.Minute}

// Fetch envoie la requête Overpass QL et renvoie ses éléments. Une saturation passagère est
// retentée plus tard (dans la limite du contexte) ; une autre erreur est renvoyée tout de suite.
func Fetch(ctx context.Context, client *http.Client, endpoint, query string) ([]Element, error) {
	for attempt := 0; ; attempt++ {
		els, retry, err := fetchOnce(ctx, client, endpoint, query)
		if err == nil || !retry || attempt == len(backoff) {
			return els, err
		}
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("%w (abandon : %v)", err, ctx.Err())
		case <-time.After(backoff[attempt]):
		}
	}
}

func fetchOnce(ctx context.Context, client *http.Client, endpoint, query string) (els []Element, retry bool, err error) {
	select {
	case slot <- struct{}{}:
		defer func() { <-slot }()
	case <-ctx.Done():
		return nil, false, ctx.Err()
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint,
		strings.NewReader(url.Values{"data": {query}}.Encode()))
	if err != nil {
		return nil, false, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", userAgent)
	resp, err := client.Do(req)
	if err != nil {
		return nil, ctx.Err() == nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		els, err = Parse(resp.Body)
		return els, false, err
	case http.StatusTooManyRequests, http.StatusBadGateway, http.StatusServiceUnavailable, http.StatusGatewayTimeout:
		retry = true
	}
	io.Copy(io.Discard, io.LimitReader(resp.Body, 1<<16))
	return nil, retry, fmt.Errorf("overpass: HTTP %d", resp.StatusCode)
}

// Parse lit une réponse Overpass JSON.
func Parse(r io.Reader) ([]Element, error) {
	var body struct {
		Remark   string    `json:"remark"`
		Elements []Element `json:"elements"`
	}
	if err := json.NewDecoder(r).Decode(&body); err != nil {
		return nil, fmt.Errorf("overpass: %w", err)
	}
	// Overpass répond 200 avec une remarque quand la requête a expiré : réponse incomplète.
	if strings.Contains(body.Remark, "runtime error") {
		return nil, fmt.Errorf("overpass: %s", body.Remark)
	}
	return body.Elements, nil
}
