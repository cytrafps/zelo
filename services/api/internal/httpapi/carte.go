package httpapi

import (
	"net/http"
	"regexp"
)

// Version d'un plan OpenFreeMap, telle qu'elle figure dans l'adresse des tuiles (planet/20261227_080001_pt).
var versionTuiles = regexp.MustCompile(`^\d{8}_\d{6}_[a-z]{2}$`)

const tuiles = "https://tiles.openfreemap.org"

// styleCarte : GET /v1/carte/style?v=… — ce que l'app doit télécharger pour garder une zone hors ligne
// (ADR 0039). Le téléchargement de MapLibre veut l'adresse d'un style, pas un objet. Celui-ci ne sert pas
// à dessiner : il fixe la version des tuiles et cite les deux polices de map-style.ts, rien d'autre.
func styleCarte(w http.ResponseWriter, r *http.Request) {
	v := r.URL.Query().Get("v")
	if !versionTuiles.MatchString(v) {
		httpError(w, http.StatusBadRequest, "attendu : v=AAAAMMJJ_HHMMSS_xx, la version des tuiles")
		return
	}
	noms := func(id, police string) map[string]any {
		return map[string]any{
			"id": id, "type": "symbol", "source": "omt", "source-layer": "place",
			"layout": map[string]any{"text-field": []any{"get", "name"}, "text-font": []string{police}},
		}
	}
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	writeJSON(w, http.StatusOK, map[string]any{
		"version": 8,
		"name":    "Zelo hors ligne",
		"glyphs":  tuiles + "/fonts/{fontstack}/{range}.pbf",
		"sources": map[string]any{"omt": map[string]any{
			"type": "vector", "tiles": []string{tuiles + "/planet/" + v + "/{z}/{x}/{y}.pbf"}, "minzoom": 0, "maxzoom": 14,
		}},
		"layers": []any{noms("regular", "Noto Sans Regular"), noms("bold", "Noto Sans Bold")},
	})
}
