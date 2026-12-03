package vma

import (
	"archive/zip"
	"bytes"
	"math"
	"strings"
	"testing"
)

// Lignes tirées telles quelles de sign_extract_GE_2025-11.csv (archive de novembre 2025).
const sample = `code,coords
"""EB20""=>NULL","48.9664, 6.9351"
"""B14""=>""30""","49.0176, 4.1276"
"""B14""=>""90"", ""M9z""=>""rappel""","49.3010, 4.0283"
"""C108""=>NULL","49.2804, 4.0094"
"""B14""=>""50"", ""M3a""=>""1""","49.6838, 4.9725"
"""B14""=>""70"", ""M1""=>""150 m""","49.2500, 4.0300"
"""B14""=>""50"", ""M4f""=>""3,5 t""","49.2501, 4.0301"
"""B33""=>""30""","49.2502, 4.0302"
"""B14""=>""abc""","49.2503, 4.0303"
"""M9z""=>""rappel""","49.2504, 4.0304"
"""B14""=>""50""","4.0305, 49.2505"
`

func TestParse(t *testing.T) {
	s, err := Parse(strings.NewReader(sample), BBox{})
	if err != nil {
		t.Fatal(err)
	}
	// Écartés : vitesse illisible, panonceau seul, coordonnées inversées.
	if len(s) != 8 {
		t.Fatalf("%d panneaux, attendu 8 : %+v", len(s), s)
	}
	if s[0].Kind != TownOut || s[0].Lat != 48.9664 || s[0].Lon != 6.9351 {
		t.Errorf("EB20 : %+v", s[0])
	}
	if s[2].Kind != Limit || s[2].Speed != 90 || !s[2].Reminder {
		t.Errorf("rappel 90 : %+v", s[2])
	}
	if s[3].Kind != ExpressOut {
		t.Errorf("C108 : %+v", s[3])
	}
	if s[5].AheadM != 150 {
		t.Errorf("M1 150 m : %+v", s[5])
	}
	if len(s[6].Vehicles) != 1 || s[6].Vehicles[0] != "m4f" {
		t.Errorf("M4f : %+v", s[6])
	}
	if s[7].Kind != LimitEnd || s[7].Speed != 30 {
		t.Errorf("B33 : %+v", s[7])
	}
}

func TestParseZone(t *testing.T) {
	reims := BBox{3.85, 49.15, 4.25, 49.35}
	s, err := Parse(strings.NewReader(sample), reims)
	if err != nil {
		t.Fatal(err)
	}
	for _, x := range s {
		if !reims.contains(x.Lon, x.Lat) {
			t.Errorf("hors zone : %+v", x)
		}
	}
	if len(s) != 5 {
		t.Errorf("%d panneaux dans la boîte de Reims, attendu 5", len(s))
	}
}

func TestParseZip(t *testing.T) {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for _, name := range []string{"sign_extract_GE_2025-11.csv", "sign_extract_HDF_2025-11.csv"} {
		w, _ := z.Create(name)
		w.Write([]byte(sample))
	}
	w, _ := z.Create("LISEZMOI.txt")
	w.Write([]byte("rien"))
	z.Close()
	s, err := ParseZip(b.Bytes(), BBox{})
	if err != nil || len(s) != 16 {
		t.Fatalf("%d panneaux, %v", len(s), err)
	}
	if _, err := Parse(strings.NewReader("a;b\n"), BBox{}); err == nil {
		t.Error("en-tête inattendu accepté")
	}
}

func TestMeters(t *testing.T) {
	for in, want := range map[string]int{"150 m": 150, "150M": 150, "1 km": 1000, "1,5 km": 1500, "1000m": 1000, "?": 0} {
		if got := meters(in); got != want {
			t.Errorf("%q : %d, attendu %d", in, got, want)
		}
	}
}

// Route droite vers le nord à Reims, 200 m ; un degré de longitude y vaut ~72,6 km.
func TestPlace(t *testing.T) {
	road := [][2]float64{{4.0300, 49.2500}, {4.0300, 49.2509}, {4.0300, 49.2518}}
	east := 10 / 72600.0 // 10 m à l'est
	along, off, side := Place(road, 49.2509, 4.0300+east)
	if side != Right || math.Abs(off-10) > 0.5 || math.Abs(along-100) > 1 {
		t.Errorf("à droite : %.1f m le long, écart %.1f, %s", along, off, side)
	}
	if _, off, side := Place(road, 49.2509, 4.0300-east); side != Left || math.Abs(off+10) > 0.5 {
		t.Errorf("à gauche : écart %.1f, %s", off, side)
	}
	// Dans l'arrondi des coordonnées : on ne tranche pas.
	if _, _, side := Place(road, 49.2509, 4.0300+3/72600.0); side != Unknown {
		t.Errorf("à 3 m : %s", side)
	}
	// Le même panneau, route parcourue vers le sud : il passe à gauche.
	south := [][2]float64{road[2], road[1], road[0]}
	if _, _, side := Place(south, 49.2509, 4.0300+east); side != Left {
		t.Errorf("sens inverse : %s", side)
	}
	if _, _, side := Place(road[:1], 49.25, 4.03); side != Unknown {
		t.Errorf("tracé d'un point : %s", side)
	}
}
