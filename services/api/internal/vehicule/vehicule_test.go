package vehicule

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
)

// rdw sert les réponses enregistrées de l'RDW (plaques remplacées) pour une voiture de testdata.
func rdw(t *testing.T, voiture string, wheres *[]string) (*Client, *atomic.Int32) {
	t.Helper()
	var n atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n.Add(1)
		q := r.URL.Query()
		if wheres != nil {
			*wheres = append(*wheres, q.Get("$where"))
		}
		var nom string
		switch {
		case strings.HasSuffix(r.URL.Path, "8ys7-d773.json"):
			nom = "carburant"
		case q.Get("$group") == "variant,uitvoering":
			nom = "couples"
		case q.Get("$select") == "kenteken":
			nom = "plaques"
		default:
			nom = "groupes"
		}
		b, err := os.ReadFile("testdata/" + voiture + "-" + nom + ".json")
		if err != nil {
			w.Write([]byte("[]"))
			return
		}
		w.Write(b)
	}))
	t.Cleanup(srv.Close)
	return &Client{HTTP: srv.Client(), Base: srv.URL + "/"}, &n
}

func TestNormaliser(t *testing.T) {
	for _, c := range []struct{ k, d2, wk, wd2 string }{
		{"e1*2001/116*0510*25", "6R ABCHZB FM5FM5DF002E2VR67MM64", "e1*2001/116*0510*25", "6RABCHZBFM5FM5DF002E2VR67MM64"},
		{" E1 * 2001/116*0510*25 ", "6r/abchzb", "e1*2001/116*0510*25", "6RABCHZB"},
		{"e4*2007/46*1293", "", "e4*2007/46*1293", ""},
	} {
		k, d2, err := Normaliser(c.k, c.d2)
		if err != nil || k != c.wk || d2 != c.wd2 {
			t.Errorf("Normaliser(%q, %q) = %q, %q, %v", c.k, c.d2, k, d2, err)
		}
	}
	// Une plaque, un numéro de série ou une injection SoQL ne passent pas.
	for _, k := range []string{"AB-123-CD", "WVWZZZ6RZGY123456", "e1*2001/116*0510' OR 1=1", ""} {
		if _, _, err := Normaliser(k, ""); !errors.Is(err, ErrInvalide) {
			t.Errorf("Normaliser(%q) : %v, attendu ErrInvalide", k, err)
		}
	}
}

func TestChercherPolo(t *testing.T) {
	var wheres []string
	c, n := rdw(t, "polo", &wheres)
	k, d2, _ := Normaliser("e1*2001/116*0510*25", "6R ABCHZB FM5FM5DF002E2VR67MM64")
	f, err := c.Chercher(context.Background(), k, d2)
	if err != nil {
		t.Fatal(err)
	}
	want := Fiche{Marque: "Volkswagen", Modele: "Polo", Hauteur: 1.46, Longueur: 3.97, Largeur: 1.68, Empattement: 2.46,
		MasseVide: 1011, PTAC: 1560, Places: 5, Cylindree: 999, PuissanceKW: 70, Energie: "essence", CO2: 94, Consommation: 4.1, Euro: "6", Exact: true}
	if *f != want {
		t.Errorf("fiche\n got %+v\nwant %+v", *f, want)
	}
	if !strings.Contains(wheres[1], "variant='ABCHZB' AND uitvoering='FM5FM5DF002E2VR67MM64'") {
		t.Errorf("cotes non restreintes à la version de D.2 : %s", wheres[1])
	}
	// Deuxième demande : servie par le cache.
	before := n.Load()
	if _, err := c.Chercher(context.Background(), k, d2); err != nil || n.Load() != before {
		t.Errorf("cache : %d requêtes de plus, err %v", n.Load()-before, err)
	}
}

func TestChercherElectrique(t *testing.T) {
	c, _ := rdw(t, "tesla", nil)
	k, d2, _ := Normaliser("e4*2007/46*1293*19", "E6LR PQB1S5N")
	f, err := c.Chercher(context.Background(), k, d2)
	if err != nil {
		t.Fatal(err)
	}
	if f.Energie != "electrique" || f.Euro != "" || f.CO2 != 0 || f.Hauteur != 1.44 || f.PuissanceKW != 239 || !f.Exact {
		t.Errorf("fiche %+v", *f)
	}
}

func TestChercherInconnuEtPanne(t *testing.T) {
	c, n := rdw(t, "absente", nil)
	k, _, _ := Normaliser("e9*2007/46*9999*01", "")
	if _, err := c.Chercher(context.Background(), k, ""); !errors.Is(err, ErrInconnu) {
		t.Fatalf("err %v, attendu ErrInconnu", err)
	}
	if _, _ = c.Chercher(context.Background(), k, ""); n.Load() != 1 {
		t.Errorf("modèle inconnu redemandé à l'RDW (%d requêtes)", n.Load())
	}

	var appels atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		appels.Add(1)
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer srv.Close()
	p := &Client{HTTP: srv.Client(), Base: srv.URL + "/"}
	for range 2 {
		if _, err := p.Chercher(context.Background(), k, ""); err == nil || errors.Is(err, ErrInconnu) {
			t.Fatalf("panne : err %v", err)
		}
	}
	if appels.Load() != 2 {
		t.Errorf("une panne de l'RDW est gardée en cache (%d appels)", appels.Load())
	}
	// Serveur injoignable : l'erreur ne recopie pas l'adresse (et ses plaques).
	srv.Close()
	if _, err := p.Chercher(context.Background(), k, ""); err == nil || strings.Contains(err.Error(), "http") {
		t.Errorf("erreur réseau : %v", err)
	}
}

func TestRetenir(t *testing.T) {
	vs := []voiture{{Variante: "ABCHZB", Version: "FM5FM5DF002E2VR67MM64"}, {Variante: "ABCHZB", Version: "AUTRE"}, {Variante: "ABCJZC", Version: "X"}}
	if got, exact := retenir(vs, "6RABCHZBFM5FM5DF002E2VR67MM64"); len(got) != 1 || !exact {
		t.Errorf("variante et version : %v %v", got, exact)
	}
	if got, exact := retenir(vs, "6RABCHZB"); len(got) != 2 || exact {
		t.Errorf("variante seule : %v %v", got, exact)
	}
	if got, exact := retenir(vs, "INCONNU"); len(got) != 3 || exact {
		t.Errorf("rien : %v %v", got, exact)
	}
}

func TestCasse(t *testing.T) {
	for in, want := range map[string]string{"VOLKSWAGEN": "Volkswagen", "MERCEDES-BENZ": "Mercedes-Benz", "BMW": "BMW", "GOLF GTI": "Golf GTI", "ID.3": "ID.3", "MODEL 3": "Model 3"} {
		if got := casse(in); got != want {
			t.Errorf("casse(%q) = %q, attendu %q", in, got, want)
		}
	}
}
