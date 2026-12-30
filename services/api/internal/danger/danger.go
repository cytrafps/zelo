// Package danger lit la liste publique des radars fixes (ministère de l'Intérieur, data.gouv.fr, Licence
// Ouverte 2.0) pour en faire des zones de danger (ADR 0027, point 3). La position lue ici ne quitte
// jamais le serveur : route.PlaceDangers n'en garde que le début et la fin d'une section.
package danger

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/binary"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"strconv"
	"strings"

	"github.com/cytrafps/zelo/services/api/internal/route"
)

// FeedURL : la liste de décembre 2025 (une ressource par millésime ; à changer à la publication suivante).
const FeedURL = "https://www.data.gouv.fr/api/1/datasets/r/17f7cfd9-a5fe-4b6a-9f5d-3625feaa396e"

// minSites : la liste en compte plus de 3 000. Un fichier presque vide est une erreur de publication :
// mieux vaut garder la liste précédente.
const minSites = 1000

// maxShift : décalage de la section, en part de sa longueur. En deçà de 0,5, elle contient toujours le
// danger ; c'est la même marge que pour les signalements (store.AddReport).
const maxShift = 0.4

// Fetch télécharge la liste. key fixe le décalage de chaque section, voir shift.
func Fetch(ctx context.Context, client *http.Client, url string, key []byte) ([]route.DangerSite, error) {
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
		return nil, fmt.Errorf("danger: HTTP %d", res.StatusCode)
	}
	sites, err := Parse(io.LimitReader(res.Body, 8<<20), key)
	if err != nil {
		return nil, err
	}
	if len(sites) < minSites {
		return nil, fmt.Errorf("danger: %d lignes lues, liste incomplète", len(sites))
	}
	return sites, nil
}

// Parse lit le CSV « numéro;type;mise en service;VMA;latitude;longitude ». Le fichier est en latin-1 :
// seules des colonnes en ASCII sont lues. Une ligne illisible, hors de métropole ou placée à plus de
// 500 m près est ignorée.
func Parse(r io.Reader, key []byte) ([]route.DangerSite, error) {
	cr := csv.NewReader(r)
	cr.Comma, cr.FieldsPerRecord = ';', -1
	head, err := cr.Read()
	if err != nil {
		return nil, fmt.Errorf("danger: %w", err)
	}
	if len(head) < 6 || strings.TrimSpace(head[3]) != "VMA" || strings.TrimSpace(head[4]) != "Latitude" || strings.TrimSpace(head[5]) != "Longitude" {
		return nil, fmt.Errorf("danger: en-tête inattendu %q", head)
	}
	var out []route.DangerSite
	for {
		rec, err := cr.Read()
		if errors.Is(err, io.EOF) {
			return out, nil
		}
		if err != nil {
			return nil, fmt.Errorf("danger: %w", err)
		}
		if len(rec) < 6 {
			continue
		}
		lat, latErr, ok1 := coord(rec[4])
		lon, lonErr, ok2 := coord(rec[5])
		if !ok1 || !ok2 || lat < 41 || lat > 52 || lon < -6 || lon > 10 {
			continue
		}
		kmh, err := strconv.Atoi(strings.TrimSpace(rec[3]))
		if err != nil || kmh < 0 || kmh > 130 {
			kmh = 0 // « NA » : inconnue
		}
		out = append(out, route.DangerSite{Lat: lat, Lon: lon, Kmh: kmh, ErrM: math.Max(latErr, lonErr), Shift: shift(key, rec[0])})
	}
}

// coord lit « +49.2478 » et l'erreur d'arrondi (m) que laisse son nombre de décimales.
func coord(s string) (deg, errM float64, ok bool) {
	s = strings.TrimSpace(s)
	deg, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return 0, 0, false
	}
	_, decimals, _ := strings.Cut(s, ".")
	errM = 111_320 / 2 * math.Pow10(-len(decimals))
	return deg, errM, errM < 500
}

// shift : décalage de la section, entre -maxShift et maxShift. Toujours le même pour un même
// emplacement : tiré à chaque demande, il laisserait retrouver la position en faisant la moyenne.
func shift(key []byte, id string) float64 {
	m := hmac.New(sha256.New, key)
	m.Write([]byte("danger:" + id))
	u := float64(binary.BigEndian.Uint32(m.Sum(nil))) / math.MaxUint32
	return (2*u - 1) * maxShift
}
