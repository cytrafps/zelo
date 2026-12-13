// Package rrn lit les événements du réseau routier national non concédé publiés par Bison Futé
// (DATEX II, licence ouverte) : chantiers, routes fermées, voies réduites, accidents, véhicules
// arrêtés, obstacles, animaux et neige sur la chaussée. Autour de Reims, il couvre la RN31, la
// RN51, l'A34, la RN2 et la RN4 (mesure du 12 décembre 2026, ADR 0019). Les autoroutes concédées
// (A4, A26) et les routes départementales n'y sont pas.
package rrn

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// FeedURL : événements de toutes les DIR, publiés en continu (environ 1,6 Mo).
const FeedURL = "http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml"

// Kinds : les mêmes mots que les signalements des conducteurs quand ils existent.
const (
	Closed   = "route_fermee"
	Works    = "travaux"
	Lanes    = "voie_reduite" // voie fermée, circulation alternée, voies rétrécies, basculement
	Accident = "accident"
	Vehicle  = "vehicule_arrete"
	Obstacle = "obstacle"
	Animal   = "animal"
	Snow     = "neige"
	Jam      = "bouchon"
)

// BBox : zone retenue, en degrés.
type BBox struct{ MinLon, MinLat, MaxLon, MaxLat float64 }

func (b BBox) has(p [2]float64) bool {
	return p[0] >= b.MinLon && p[0] <= b.MaxLon && p[1] >= b.MinLat && p[1] <= b.MaxLat
}

// Event : un événement de la route. Line : un point, ou le début et la fin d'un tronçon, [lon, lat].
type Event struct {
	ID      string
	Kind    string
	Detail  string // type DATEX II précis : « brokenDownVehicle », « laneClosures »…
	Road    string // « N31 »
	Comment string // texte de la DIR : arrêté, lieu précis
	Line    [][2]float64
	From    time.Time
	To      time.Time // zéro : fin non annoncée
}

// Active : l'événement s'applique à t.
func (e Event) Active(t time.Time) bool {
	return !t.Before(e.From) && (e.To.IsZero() || t.Before(e.To))
}

// Fetch lit le flux et garde les événements de la zone, sauf ceux que la DIR a suspendus.
func Fetch(ctx context.Context, client *http.Client, url string, box BBox) ([]Event, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("bison futé : HTTP %d", resp.StatusCode)
	}
	return Parse(io.LimitReader(resp.Body, 32<<20), box)
}

// Parse lit un document DATEX II (enveloppe SOAP comprise). Un document sans aucun
// enregistrement est une erreur : le format a changé ou le flux est vide.
func Parse(r io.Reader, box BBox) ([]Event, error) {
	dec := xml.NewDecoder(r)
	var out []Event
	seen := 0
	for {
		tok, err := dec.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("bison futé : %w", err)
		}
		se, ok := tok.(xml.StartElement)
		if !ok || se.Name.Local != "situationRecord" {
			continue
		}
		var rec record
		if err := dec.DecodeElement(&rec, &se); err != nil {
			return nil, fmt.Errorf("bison futé : enregistrement illisible : %w", err)
		}
		seen++
		rec.Type = xsiType(se)
		if e, ok := rec.event(); ok && e.in(box) {
			out = append(out, e)
		}
	}
	if seen == 0 {
		return nil, errors.New("bison futé : aucun événement dans le flux")
	}
	return out, nil
}

func (e Event) in(box BBox) bool {
	for _, p := range e.Line {
		if box.has(p) {
			return true
		}
	}
	return false
}

type record struct {
	ID       string    `xml:"id,attr"`
	Type     string    `xml:"-"`
	Status   string    `xml:"validity>validityStatus"`
	Start    string    `xml:"validity>validityTimeSpecification>overallStartTime"`
	End      string    `xml:"validity>validityTimeSpecification>overallEndTime"`
	Comments []comment `xml:"generalPublicComment"`
	Point    *point    `xml:"groupOfLocations>tpegPointLocation>point"`
	From     *point    `xml:"groupOfLocations>tpegLinearLocation>from"`
	To       *point    `xml:"groupOfLocations>tpegLinearLocation>to"`
	// Un seul de ces champs est rempli, selon le type de l'enregistrement.
	Management string `xml:"roadOrCarriagewayOrLaneManagementType"`
	Vehicle    string `xml:"vehicleObstructionType"`
	Weather    string `xml:"weatherRelatedRoadConditionType"`
	Obstacle   string `xml:"obstructionType"`
}

type comment struct {
	Text string `xml:"comment>values>value"`
	Type string `xml:"commentType"`
}

type point struct {
	Lat   float64 `xml:"pointCoordinates>latitude"`
	Lon   float64 `xml:"pointCoordinates>longitude"`
	Names []struct {
		Value string `xml:"descriptor>values>value"`
		Type  string `xml:"tpegOtherPointDescriptorType"`
	} `xml:"name"`
}

func (p *point) road() string {
	if p == nil {
		return ""
	}
	for _, n := range p.Names {
		if n.Type == "linkName" {
			return n.Value
		}
	}
	return ""
}

// xsiType : « ns2:Accident » → « Accident ».
func xsiType(se xml.StartElement) string {
	for _, a := range se.Attr {
		if a.Name.Local == "type" {
			_, t, _ := strings.Cut(a.Value, ":")
			if t == "" {
				return a.Value
			}
			return t
		}
	}
	return ""
}

// kind : la catégorie Zelo d'un enregistrement, "" s'il ne concerne pas le conducteur d'une
// voiture (limitation de vitesse, interdiction de doubler, restriction de poids, déviation
// conseillée, gestion du réseau).
func (r record) kind() (kind, detail string) {
	switch r.Type {
	case "RoadOrCarriagewayOrLaneManagement":
		switch r.Management {
		case "roadClosed", "closedPermanentlyForTheWinter", "carriagewayClosures":
			return Closed, r.Management
		case "laneClosures", "singleAlternateLineTraffic", "narrowLanes", "contraflow":
			return Lanes, r.Management
		}
	case "MaintenanceWorks", "ConstructionWorks":
		return Works, r.Type
	case "Accident":
		return Accident, r.Type
	case "VehicleObstruction":
		return Vehicle, r.Vehicle
	case "GeneralObstruction", "EnvironmentalObstruction", "InfrastructureDamageObstruction":
		return Obstacle, firstOf(r.Obstacle, r.Type)
	case "AnimalPresenceObstruction":
		return Animal, r.Type
	case "WeatherRelatedRoadConditions":
		if r.Weather == "snowOnTheRoad" {
			return Snow, r.Weather
		}
	case "AbnormalTraffic":
		return Jam, r.Type
	}
	return "", ""
}

func firstOf(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

func (r record) event() (Event, bool) {
	kind, detail := r.kind()
	if kind == "" || r.Status == "suspended" {
		return Event{}, false
	}
	from, err := time.Parse(time.RFC3339, r.Start)
	if err != nil {
		return Event{}, false
	}
	var to time.Time
	if r.End != "" {
		if to, err = time.Parse(time.RFC3339, r.End); err != nil {
			return Event{}, false
		}
	}
	e := Event{ID: r.ID, Kind: kind, Detail: detail, From: from, To: to}
	for _, p := range []*point{r.Point, r.From, r.To} {
		if p != nil && p.Lat != 0 && p.Lon != 0 {
			e.Line = append(e.Line, [2]float64{p.Lon, p.Lat})
			if e.Road == "" {
				e.Road = p.road()
			}
		}
	}
	if len(e.Line) == 0 {
		return Event{}, false
	}
	var parts []string
	for _, c := range r.Comments {
		if t := strings.TrimSpace(c.Text); t != "" && (c.Type == "description" || strings.HasPrefix(t, "Point particulier")) {
			parts = append(parts, t)
		}
	}
	e.Comment = strings.Join(parts, " ")
	return e, true
}
