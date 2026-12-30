package route

import (
	"math"
	"slices"
	"testing"
)

// Une route droite de 20 km vers l'est, un point tous les 200 m environ.
func straight() Route {
	r := Route{}
	for i := range 101 {
		r.Coordinates = append(r.Coordinates, [2]float64{4 + float64(i)*0.00275, 49.25})
	}
	r.motorway = make([]bool, len(r.Coordinates))
	return r
}

func TestPlaceDangers(t *testing.T) {
	mid := DangerSite{Lat: 49.2501, Lon: 4.1375, Kmh: 80, Shift: 0.3} // 11 m au nord, à 10 km
	const at = 9990.0                                                 // m, à 30 m près
	with := func(f func(*DangerSite)) DangerSite { s := mid; f(&s); return s }

	for name, c := range map[string]struct {
		site     DangerSite
		motorway bool
		limit    int
		length   int // 0 : aucune zone
	}{
		"route":                      {site: mid, length: ZoneRural},
		"ville":                      {site: with(func(s *DangerSite) { s.Kmh = 50 }), length: ZoneTown},
		"autoroute limitée à 90":     {site: with(func(s *DangerSite) { s.Kmh = 90 }), motorway: true, length: ZoneMotorway},
		"voie rapide":                {site: with(func(s *DangerSite) { s.Kmh = 110 }), length: ZoneMotorway},
		"vitesse inconnue, en ville": {site: with(func(s *DangerSite) { s.Kmh = 0 }), limit: 50, length: ZoneTown},
		"vitesse inconnue partout":   {site: with(func(s *DangerSite) { s.Kmh = 0 }), length: ZoneRural},
		"autre route":                {site: with(func(s *DangerSite) { s.Lat += 0.0005 })},
		"arrondi large : même route": {site: with(func(s *DangerSite) { s.Lat += 0.0005; s.ErrM = 56 }), length: ZoneRural},
		"loin du trajet":             {site: with(func(s *DangerSite) { s.Lon = 5 })},
	} {
		t.Run(name, func(t *testing.T) {
			r := straight()
			for i := range r.motorway {
				r.motorway[i] = c.motorway
			}
			if c.limit > 0 {
				r.Limits = []Limit{{At: 0, Kmh: c.limit}}
			}
			PlaceDangers(&r, []DangerSite{c.site})
			if c.length == 0 {
				if len(r.Dangers) != 0 {
					t.Fatalf("%+v", r.Dangers)
				}
				return
			}
			if len(r.Dangers) != 1 {
				t.Fatalf("%+v", r.Dangers)
			}
			d := r.Dangers[0]
			if math.Abs(float64(d.ToM-d.FromM-c.length)) > 1 {
				t.Errorf("longueur %d, attendu %d", d.ToM-d.FromM, c.length)
			}
			if float64(d.FromM) > at+30 || float64(d.ToM) < at-30 {
				t.Errorf("la section %+v ne contient pas l'emplacement", d)
			}
			if c.length == ZoneRural && math.Abs(float64(d.FromM+d.ToM)/2-at) < 300 {
				t.Errorf("section centrée sur l'emplacement : %+v", d)
			}
		})
	}
}

// Aller et retour montrent la même portion de route : deux sections différentes, croisées, donneraient
// la position.
func TestPlaceDangersSameBothWays(t *testing.T) {
	site := []DangerSite{{Lat: 49.25, Lon: 4.1, Kmh: 80, Shift: 0.35}}
	out, back := straight(), straight()
	slices.Reverse(back.Coordinates)
	PlaceDangers(&out, site)
	PlaceDangers(&back, site)
	end := 0.0
	for i := 1; i < len(out.Coordinates); i++ {
		end += meters(out.Coordinates[i-1], out.Coordinates[i])
	}
	if math.Abs(end-float64(back.Dangers[0].ToM)-float64(out.Dangers[0].FromM)) > 2 {
		t.Errorf("aller %+v, retour %+v sur %.0f m", out.Dangers, back.Dangers, end)
	}
}

func TestPlaceDangersOrderAndEnds(t *testing.T) {
	r := straight()
	PlaceDangers(&r, []DangerSite{{Lat: 49.25, Lon: 4.274, Kmh: 80}, {Lat: 49.25, Lon: 4.001, Kmh: 80}})
	if len(r.Dangers) != 2 || r.Dangers[0].FromM != 0 || r.Dangers[1].FromM < 10_000 {
		t.Errorf("%+v", r.Dangers)
	}
	PlaceDangers(&Route{}, []DangerSite{{Lat: 49.25, Lon: 4}}) // tracé vide : rien, sans panique
}

// Une ligne droite de 20 km sans point intermédiaire : le quadrillage ne doit pas sauter de case.
func TestPlaceDangersLongSegment(t *testing.T) {
	r := Route{Coordinates: [][2]float64{{4, 49.25}, {4.275, 49.25}}}
	PlaceDangers(&r, []DangerSite{{Lat: 49.25, Lon: 4.07, Kmh: 80}, {Lat: 49.25, Lon: 4.21, Kmh: 80}})
	if len(r.Dangers) != 2 {
		t.Errorf("%+v", r.Dangers)
	}
}
