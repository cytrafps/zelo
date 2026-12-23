// Package departement trouve le département d'un point, sans appel réseau.
//
// departements.json vient de gregoiredavid/france-geojson (departements-version-simplifiee,
// tracés IGN Admin Express COG 2018, Licence Ouverte), réduit à 3 décimales (environ 100 m) :
// {"c": code INSEE, "p": polygones, chacun ses anneaux [lon, lat, lon, lat…] en millièmes de degré}.
// Un point à moins de 100 m d'une limite peut tomber chez le voisin : sans effet sur la vigilance.
package departement

import (
	_ "embed"
	"encoding/json"
	"sync"
)

//go:embed departements.json
var raw []byte

type dep struct {
	code   string
	polys  [][][]int32 // polygone → anneaux (le premier extérieur) → lon, lat alternés
	minLon int32
	minLat int32
	maxLon int32
	maxLat int32
}

var load = sync.OnceValue(func() []dep {
	var in []struct {
		C string      `json:"c"`
		P [][][]int32 `json:"p"`
	}
	if err := json.Unmarshal(raw, &in); err != nil {
		panic("departement: " + err.Error())
	}
	out := make([]dep, 0, len(in))
	for _, d := range in {
		x := dep{code: d.C, polys: d.P, minLon: 1 << 30, minLat: 1 << 30, maxLon: -1 << 30, maxLat: -1 << 30}
		for _, p := range d.P {
			r := p[0]
			for i := 0; i+1 < len(r); i += 2 {
				x.minLon, x.maxLon = min(x.minLon, r[i]), max(x.maxLon, r[i])
				x.minLat, x.maxLat = min(x.minLat, r[i+1]), max(x.maxLat, r[i+1])
			}
		}
		out = append(out, x)
	}
	return out
})

// tol : un point du littoral peut tomber hors du tracé simplifié (port, plage) ; à moins de
// 2 km (en millièmes de degré) d'un département, il en fait partie.
const tol = 20

// outreMer : une boîte par département. Ce sont des îles, sauf la Guyane, dont la boîte déborde sur
// des forêts sans route du Suriname et du Brésil.
var outreMer = []struct {
	code                           string
	minLon, minLat, maxLon, maxLat float64
}{
	{"971", -61.9, 15.8, -60.9, 16.6},
	{"972", -61.3, 14.3, -60.7, 14.95},
	{"973", -54.7, 2.1, -51.5, 5.9},
	{"974", 55.1, -21.5, 55.9, -20.8},
	{"976", 44.9, -13.1, 45.4, -12.5},
}

// At : code du département (« 51 », « 2A », « 974 »), ou "" hors de France.
func At(lat, lon float64) string {
	for _, d := range outreMer {
		if lon >= d.minLon && lon <= d.maxLon && lat >= d.minLat && lat <= d.maxLat {
			return d.code
		}
	}
	x, y := lon*1000, lat*1000
	if c := inside(x, y); c != "" {
		return c
	}
	best, code := float64(tol*tol), ""
	for _, d := range load() {
		if x < float64(d.minLon-tol) || x > float64(d.maxLon+tol) || y < float64(d.minLat-tol) || y > float64(d.maxLat+tol) {
			continue
		}
		for _, p := range d.polys {
			if v := dist2(p[0], x, y); v < best {
				best, code = v, d.code
			}
		}
	}
	return code
}

func inside(x, y float64) string {
	for _, d := range load() {
		if x < float64(d.minLon) || x > float64(d.maxLon) || y < float64(d.minLat) || y > float64(d.maxLat) {
			continue
		}
		for _, p := range d.polys {
			// Pair-impair sur tous les anneaux : un trou (enclave) ressort.
			in := false
			for _, r := range p {
				if inRing(r, x, y) {
					in = !in
				}
			}
			if in {
				return d.code
			}
		}
	}
	return ""
}

// dist2 : carré de la distance du point à l'anneau.
func dist2(r []int32, x, y float64) float64 {
	best := float64(1 << 62)
	n := len(r) / 2
	for i, j := 0, n-1; i < n; j, i = i, i+1 {
		ax, ay, bx, by := float64(r[2*j]), float64(r[2*j+1]), float64(r[2*i]), float64(r[2*i+1])
		dx, dy := bx-ax, by-ay
		t := 0.0
		if l := dx*dx + dy*dy; l > 0 {
			t = max(0, min(1, ((x-ax)*dx+(y-ay)*dy)/l))
		}
		px, py := ax+t*dx-x, ay+t*dy-y
		best = min(best, px*px+py*py)
	}
	return best
}

func inRing(r []int32, x, y float64) bool {
	in := false
	n := len(r) / 2
	for i, j := 0, n-1; i < n; j, i = i, i+1 {
		xi, yi, xj, yj := float64(r[2*i]), float64(r[2*i+1]), float64(r[2*j]), float64(r[2*j+1])
		if (yi > y) != (yj > y) && x < (xj-xi)*(y-yi)/(yj-yi)+xi {
			in = !in
		}
	}
	return in
}
