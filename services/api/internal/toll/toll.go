// Package toll : tarifs des péages en système fermé, par gare d'entrée et de sortie.
//
// Grille Sanef au 1er février 2026 (A1, A2, A4, A16, A26, A29), tirée du PDF officiel
// (www.autoroutes.sanef.com/fr/grilles-tarifs-de-peage) par scripts/sanef-grid/extract.py.
// Une paire absente de la grille n'a pas de tarif : section gratuite (Verdun, Sarreguemines),
// trajet impossible, ou colonne que la grille ne permet pas d'attribuer sans deviner.
//
// Grilles APRR et AREA à la même date (data.gouv.fr, Licence Ouverte), et place officielle des
// gares, par scripts/toll-grid/build.py. La grille APRR va aussi jusqu'aux gares des réseaux
// voisins : Reims – Dijon se paie d'un seul ticket.
//
// Prix de l'arrêté du 28 janvier 2026 pour l'A28 (Alis), l'A65 (A'liénor) et les barrières de l'A63, de
// l'A150 et du viaduc de Millau, par scripts/toll-grid/arrete.py.
package toll

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"slices"
	"time"
)

var (
	//go:embed sanef-2026.json
	sanef []byte
	//go:embed aprr-2026.json
	aprr []byte
	//go:embed area-2026.json
	area []byte
	//go:embed arrete-2026.json
	arrete []byte
)

// GridDate : entrée en vigueur des grilles embarquées. À changer avec les fichiers -AAAA.json.
const GridDate = "2026-02-01"

// Class : classe de péage (1 véhicule léger, 2 intermédiaire, 3 et 4 poids lourds, 5 moto).
type Class int

const (
	Car  Class = 1
	Moto Class = 5
)

// Network : un réseau d'une grille (Sanef A4 – A26 Sud, Sanef A16 – A29, APRR, AREA…).
type Network struct {
	Name  string
	Gares []string
	// prices[class][[2]int{i, j}] avec i < j : tarif TTC en euros.
	prices map[Class]map[[2]int]float64
	// flat[class][gare] : péage à prix fixe (bretelle sans ticket).
	flat map[Class]map[string]float64
	// summer : le même du 15 juin au 15 septembre, quand il change (viaduc de Millau).
	summer map[Class]map[string]float64
	// paired : gares (indices) où l'on peut prendre un ticket.
	paired map[int]bool
}

// Price : tarif entre deux gares du réseau (indices dans Gares), dans un sens ou dans l'autre.
func (n *Network) Price(c Class, a, b int) (float64, bool) {
	if a > b {
		a, b = b, a
	}
	p, ok := n.prices[c][[2]int{a, b}]
	return p, ok
}

// Flat : tarif d'un péage à prix fixe, le jour du passage.
func (n *Network) Flat(c Class, gare string, day time.Time) (float64, bool) {
	if md := int(day.Month())*100 + day.Day(); md >= 615 && md <= 915 {
		if p, ok := n.summer[c][gare]; ok {
			return p, true
		}
	}
	p, ok := n.flat[c][gare]
	return p, ok
}

// Sanef : les réseaux de la grille Sanef. Networks : tous, ceux de Sanef d'abord.
var (
	Sanef    = mustLoad(sanef)
	Networks = slices.Concat(Sanef, mustLoad(aprr), mustLoad(area), mustLoad(arrete))
)

func mustLoad(raw []byte) []*Network {
	var f struct {
		Classes map[string][]struct {
			Gares  []string           `json:"gares"`
			Pairs  [][3]float64       `json:"pairs"`
			Flat   map[string]float64 `json:"flat"`
			Summer map[string]float64 `json:"summer"`
		} `json:"classes"`
	}
	if err := json.Unmarshal(raw, &f); err != nil {
		panic(fmt.Sprintf("toll: grille illisible : %v", err))
	}
	var nets []*Network
	for key, blocks := range f.Classes {
		var c Class
		if _, err := fmt.Sscan(key, &c); err != nil {
			panic("toll: classe " + key)
		}
		for i, b := range blocks {
			if len(nets) <= i {
				nets = append(nets, &Network{Gares: b.Gares, prices: map[Class]map[[2]int]float64{}, flat: map[Class]map[string]float64{}, summer: map[Class]map[string]float64{}, paired: map[int]bool{}})
			}
			n := nets[i]
			n.prices[c] = make(map[[2]int]float64, len(b.Pairs))
			for _, p := range b.Pairs {
				a, z := int(p[0]), int(p[1])
				if a > z {
					a, z = z, a
				}
				n.prices[c][[2]int{a, z}] = p[2]
				n.paired[a], n.paired[z] = true, true
			}
			n.flat[c], n.summer[c] = b.Flat, b.Summer
		}
	}
	for _, n := range nets {
		// Les péages à prix fixe sont des gares comme les autres pour le rattachement des postes.
		known := len(n.Gares)
		for g := range n.flat[Car] {
			if !slices.Contains(n.Gares[:known], g) {
				n.Gares = append(n.Gares, g)
			}
		}
		slices.Sort(n.Gares[known:])
		n.Name = n.Gares[0] + " – " + n.Gares[len(n.Gares)-1]
	}
	return nets
}
