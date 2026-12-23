// Package reserve dit quels parkings se réservent aussi à l'avance, et où (maquette reserver.html).
//
// Zelo ne réserve pas et n'encaisse rien : il donne la page publique de la plateforme, sans
// affiliation ni suivi. La liste vit ici, à côté des tarifs relevés : ajouter un parking, c'est une
// ligne de reservables.json, pas une version de l'app. Sources : fiches publiques des plateformes
// (horaires, accès), relevées à la date de « checked ».
package reserve

import (
	_ "embed"
	"encoding/json"
)

// Booking : ce que la fiche du parking affiche dans « Place garantie à l'avance ».
type Booking struct {
	Platform string `json:"platform"`           // « Onepark »
	URL      string `json:"url"`                // page publique du parking sur la plateforme
	Hours    string `json:"hours,omitempty"`    // horaires, quand OpenStreetMap ne les donne pas
	Night    string `json:"night,omitempty"`    // fermeture de nuit : la voiture reste enfermée
	Entrance string `json:"entrance,omitempty"` // entrée, quand l'adresse de la plateforme trompe
	Checked  string `json:"checked"`
}

//go:embed reservables.json
var raw []byte

var table = func() map[string]Booking {
	var t struct {
		Checked  string             `json:"checked"`
		Parkings map[string]Booking `json:"parkings"`
	}
	if err := json.Unmarshal(raw, &t); err != nil {
		panic("reservables.json : " + err.Error())
	}
	for id, b := range t.Parkings {
		if b.Platform == "" || b.URL == "" {
			panic("reservables.json : plateforme ou lien manquant pour " + id)
		}
		b.Checked = t.Checked
		t.Parkings[id] = b
	}
	return t.Parkings
}()

// For renvoie la réservation du parking OSM `id` (« way/123 »), ou nil s'il ne se réserve pas.
func For(id string) *Booking {
	b, ok := table[id]
	if !ok {
		return nil
	}
	return &b
}
