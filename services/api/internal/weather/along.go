package weather

import (
	"cmp"
	"context"
	"math"
	"slices"
	"sync"
)

// Dangers qu'une alerte de conduite annonce sur le trajet (#209). La pluie ordinaire et la nuit
// n'en sont pas : elles gênent la caméra, pas le conducteur au point d'être prévenu.
const (
	Fog       = "brouillard"
	Snow      = "neige"
	Ice       = "verglas"
	HeavyRain = "pluie forte"
)

// IceC : à 1 °C ou moins, la pluie ou la bruine peut geler en touchant la route.
const IceC = 1.0

// Hazards : les dangers des conditions au point, dans l'ordre brouillard, neige, verglas, pluie
// forte. Codes WMO : 56-57 et 66-67 bruine et pluie verglaçantes ; 65 pluie forte, 82 averses
// violentes, 95 à 99 orages.
func Hazards(c Conditions) []string {
	out := []string{}
	code := c.WeatherCode
	if slices.Contains(c.Labels, Fog) {
		out = append(out, Fog)
	}
	if slices.Contains(c.Labels, Snow) {
		out = append(out, Snow)
	}
	if code == 56 || code == 57 || code == 66 || code == 67 || c.TempC <= IceC && c.PrecipMM > 0 && c.SnowfallCm == 0 {
		out = append(out, Ice)
	}
	if code == 65 || code == 82 || code >= 95 {
		out = append(out, HeavyRain)
	}
	return out
}

// Segment : un tronçon du trajet où un danger a été vu. FromM et ToM sont comptés depuis le
// début du tracé ; From et To sont les points correspondants, en [lon, lat].
type Segment struct {
	Hazard string     `json:"hazard"`
	FromM  float64    `json:"fromM"`
	ToM    float64    `json:"toM"`
	From   [2]float64 `json:"from"`
	To     [2]float64 `json:"to"`
	Source string     `json:"source"`
}

// Along : ce qu'AlongRoute a trouvé. CheckedM : longueur du tracé lue ; Complete : chaque point
// lu a répondu (un point hors de la zone couverte compte comme sans réponse). Un point sans réponse ne porte aucun danger : rien n'est inventé.
type Along struct {
	Segments []Segment `json:"segments"`
	CheckedM float64   `json:"checkedM"`
	Complete bool      `json:"complete"`
}

// AlongRoute lit les conditions tous les stepM mètres du tracé coords ([lon, lat]) jusqu'à NearM,
// plus espacées ensuite, jusqu'à maxM mètres, et regroupe les points voisins qui partagent un
// danger en tronçons. Chaque point vaut pour la moitié de l'écart avant et après lui. inZone écarte les points où la météo n'est pas servie ; get
// est en général Cache.Get, qui partage une lecture par maille entre tous les conducteurs.
func AlongRoute(ctx context.Context, coords [][2]float64, stepM, maxM float64, inZone func(lat, lon float64) bool,
	get func(ctx context.Context, lat, lon float64) (Conditions, error)) Along {
	samples := sample(coords, stepM, maxM)
	if len(samples) == 0 {
		return Along{Segments: []Segment{}, Complete: true}
	}
	hazards := make([][]string, len(samples))
	ok := make([]bool, len(samples))
	var wg sync.WaitGroup
	sem := make(chan struct{}, 8)
	for i, s := range samples {
		if !inZone(s.p[1], s.p[0]) {
			continue
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			if c, err := get(ctx, s.p[1], s.p[0]); err == nil {
				hazards[i], ok[i] = Hazards(c), true
			}
		}()
	}
	wg.Wait()

	total := samples[len(samples)-1].d
	out := Along{Segments: []Segment{}, CheckedM: math.Round(total), Complete: !slices.Contains(ok, false)}
	for _, h := range []string{Fog, Snow, Ice, HeavyRain} {
		start := -1
		for i := 0; i <= len(samples); i++ {
			has := i < len(samples) && slices.Contains(hazards[i], h)
			if has && start < 0 {
				start = i
			}
			if !has && start >= 0 {
				from := max(samples[start].d-samples[start].half, 0)
				to := min(samples[i-1].d+samples[i-1].half, total)
				out.Segments = append(out.Segments, Segment{Hazard: h, FromM: math.Round(from), ToM: math.Round(to),
					From: round6(pointAt(coords, from)), To: round6(pointAt(coords, to)), Source: "meteo"})
				start = -1
			}
		}
	}
	slices.SortStableFunc(out.Segments, func(a, b Segment) int { return cmp.Compare(a.FromM, b.FromM) })
	return out
}

type sampled struct {
	p    [2]float64
	d    float64
	half float64 // ce que le point couvre avant et après lui
}

// Au-delà de NearM mètres, un point tous les FarFactor × stepM : la météo à une heure de route
// n'a pas besoin d'un point tous les 2 km, et un trajet de 300 km coûte deux fois moins d'appels à
// Open-Meteo (#370).
const (
	NearM     = 60_000
	FarFactor = 2.5
)

// stepAt : l'écart entre deux points à d mètres du départ.
func stepAt(d, stepM float64) float64 {
	if d >= NearM {
		return stepM * FarFactor
	}
	return stepM
}

// sample : le premier point, un point tous les stepM mètres (plus espacés au-delà de NearM), et le
// dernier (ou celui à maxM).
func sample(coords [][2]float64, stepM, maxM float64) []sampled {
	if len(coords) == 0 || stepM <= 0 {
		return nil
	}
	out := []sampled{{coords[0], 0, stepM / 2}}
	next, d := stepM, 0.0
	for i := 1; i < len(coords); i++ {
		a, b := coords[i-1], coords[i]
		seg := meters(a, b)
		for seg > 0 && next <= d+seg && next <= maxM {
			t := (next - d) / seg
			st := stepAt(next, stepM)
			out = append(out, sampled{lerp(a, b, t), next, st / 2})
			next += st
		}
		if d+seg >= maxM {
			if last := out[len(out)-1]; last.d < maxM {
				out = append(out, sampled{lerp(a, b, (maxM-d)/seg), maxM, stepAt(maxM, stepM) / 2})
			}
			return out
		}
		d += seg
	}
	if last := out[len(out)-1]; d > last.d {
		out = append(out, sampled{coords[len(coords)-1], d, stepAt(d, stepM) / 2})
	}
	return out
}

// pointAt : le point du tracé à d mètres du début.
func pointAt(coords [][2]float64, d float64) [2]float64 {
	acc := 0.0
	for i := 1; i < len(coords); i++ {
		seg := meters(coords[i-1], coords[i])
		if acc+seg >= d && seg > 0 {
			return lerp(coords[i-1], coords[i], (d-acc)/seg)
		}
		acc += seg
	}
	return coords[len(coords)-1]
}

func lerp(a, b [2]float64, t float64) [2]float64 {
	return [2]float64{a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t}
}

// round6 : 6 décimales, ≈ 10 cm, la précision des tracés de Valhalla.
func round6(p [2]float64) [2]float64 {
	return [2]float64{math.Round(p[0]*1e6) / 1e6, math.Round(p[1]*1e6) / 1e6}
}

// meters : distance entre deux points [lon, lat] (haversine).
func meters(a, b [2]float64) float64 {
	const r = 6371008.8
	la1, la2 := a[1]*math.Pi/180, b[1]*math.Pi/180
	dla, dlo := la2-la1, (b[0]-a[0])*math.Pi/180
	h := math.Sin(dla/2)*math.Sin(dla/2) + math.Cos(la1)*math.Cos(la2)*math.Sin(dlo/2)*math.Sin(dlo/2)
	return 2 * r * math.Asin(math.Sqrt(h))
}
