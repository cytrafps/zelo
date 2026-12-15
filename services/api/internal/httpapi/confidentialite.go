package httpapi

import (
	_ "embed"
	"net/http"
)

// Politique de confidentialité (#246), servie par l'API : c'est la seule adresse publique de
// Zelo, celle que l'app connaît déjà. Liée depuis Réglages › Vie privée et la fiche du Play Store.
//
//go:embed confidentialite.html
var confidentialite []byte

func politique(w http.ResponseWriter, _ *http.Request) {
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "public, max-age=3600")
	// Page sans script ni ressource externe : rien d'autre n'est permis.
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
	w.Write(confidentialite)
}
