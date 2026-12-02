package weather

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

// Conditions : le temps qu'il fait maintenant au point, pour expliquer ce que voit la caméra
// (ADR 0016) : la visibilité jugée par le téléphone décide, la météo dit pourquoi.
type Conditions struct {
	At          time.Time `json:"at"`
	WeatherCode int       `json:"weatherCode"` // code WMO
	// VisibilityM : absente quand aucun modèle ne la fournit au point.
	VisibilityM *float64 `json:"visibilityM"`
	Day         bool     `json:"day"`
	SnowfallCm  float64  `json:"snowfallCm"`
	PrecipMM    float64  `json:"precipitationMm"`
	TempC       float64  `json:"temperature"`
	// Labels : ce qui gêne la vue, dans l'ordre : brouillard, neige, pluie, nuit. Vide : rien.
	Labels []string `json:"labels"`
}

// FogM : en dessous de 1 km de visibilité, c'est du brouillard (définition météorologique).
const FogM = 1000

// FetchConditions lit les conditions actuelles. Sans paramètre models : Open-Meteo choisit les
// meilleurs modèles au point, et la visibilité n'existe pas dans ceux de Météo-France.
func FetchConditions(ctx context.Context, client *http.Client, base string, lat, lon float64) (Conditions, error) {
	q := url.Values{
		"latitude":  {strconv.FormatFloat(lat, 'f', 4, 64)},
		"longitude": {strconv.FormatFloat(lon, 'f', 4, 64)},
		"current":   {"weather_code,visibility,is_day,snowfall,precipitation,temperature_2m"},
		"timezone":  {"GMT"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"?"+q.Encode(), nil)
	if err != nil {
		return Conditions{}, err
	}
	res, err := client.Do(req)
	if err != nil {
		return Conditions{}, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return Conditions{}, fmt.Errorf("open-meteo: HTTP %d", res.StatusCode)
	}
	return ParseConditions(io.LimitReader(res.Body, 64<<10))
}

// ParseConditions lit le bloc current d'Open-Meteo (heure en GMT).
func ParseConditions(r io.Reader) (Conditions, error) {
	var body struct {
		C *struct {
			Time       string   `json:"time"`
			Code       *int     `json:"weather_code"`
			Visibility *float64 `json:"visibility"`
			IsDay      *int     `json:"is_day"`
			Snowfall   float64  `json:"snowfall"`
			Precip     float64  `json:"precipitation"`
			Temp       float64  `json:"temperature_2m"`
		} `json:"current"`
	}
	if err := json.NewDecoder(r).Decode(&body); err != nil {
		return Conditions{}, fmt.Errorf("open-meteo: %w", err)
	}
	if body.C == nil || body.C.Code == nil || body.C.IsDay == nil {
		return Conditions{}, fmt.Errorf("open-meteo: conditions actuelles absentes")
	}
	at, err := time.Parse("2006-01-02T15:04", body.C.Time)
	if err != nil {
		return Conditions{}, fmt.Errorf("open-meteo: heure %q", body.C.Time)
	}
	c := Conditions{At: at, WeatherCode: *body.C.Code, VisibilityM: body.C.Visibility, Day: *body.C.IsDay == 1,
		SnowfallCm: body.C.Snowfall, PrecipMM: body.C.Precip, TempC: body.C.Temp}
	c.Labels = labels(c)
	return c, nil
}

// labels : codes WMO 45 et 48 brouillard, 71 à 77 et 85-86 neige, 51 à 67, 80 à 82 et 95 à 99
// pluie (bruine, verglas et orage compris).
func labels(c Conditions) []string {
	code := c.WeatherCode
	out := []string{}
	if code == 45 || code == 48 || c.VisibilityM != nil && *c.VisibilityM < FogM {
		out = append(out, "brouillard")
	}
	if code >= 71 && code <= 77 || code == 85 || code == 86 || c.SnowfallCm > 0 {
		out = append(out, "neige")
	}
	if code >= 51 && code <= 67 || code >= 80 && code <= 82 || code >= 95 || c.PrecipMM > 0 && c.SnowfallCm == 0 {
		out = append(out, "pluie")
	}
	if !c.Day {
		out = append(out, "nuit")
	}
	return out
}
