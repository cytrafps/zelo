package httpapi

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/store"
)

// Admin : une personne de l'équipe. Son nom signe ses actions dans le journal (ADR 0033).
type Admin struct{ Name, Token string }

// maxActions : actions du journal renvoyées, les plus récentes.
const maxActions = 200

// ParseAdmins lit « Luka:jeton, Alex:jeton ». Un jeton seul, sans nom, reste accepté : il signe « admin ».
func ParseAdmins(s string) ([]Admin, error) {
	var out []Admin
	for x := range strings.SplitSeq(s, ",") {
		if x = strings.TrimSpace(x); x == "" {
			continue
		}
		name, token, named := strings.Cut(x, ":")
		if !named {
			name, token = "admin", x
		}
		a := Admin{strings.TrimSpace(name), strings.TrimSpace(token)}
		if a.Name == "" || a.Token == "" {
			return nil, errors.New("format attendu : un jeton, ou nom:jeton séparés par des virgules")
		}
		out = append(out, a)
	}
	return out, nil
}

// admin réserve un point d'entrée à l'équipe et lui donne le nom de l'auteur : un jeton (ADR 0033)
// ou une connexion GitHub (ADR 0035). Pour les autres, le point d'entrée n'existe pas.
func (a *API) admin(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		a.allowPage(w)
		name := a.tokenOwner(r)
		if name == "" {
			var err error
			if name, err = a.member(r); errors.Is(err, errForeignPage) {
				httpError(w, http.StatusForbidden, err.Error())
				return
			} else if err != nil {
				a.serverError(w, r, err)
				return
			}
		}
		if name == "" {
			http.NotFound(w, r)
			return
		}
		next(w, r, name)
	}
}

func (a *API) tokenOwner(r *http.Request) string {
	if token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer "); ok {
		for _, m := range a.cfg.Admins {
			if subtle.ConstantTimeCompare([]byte(token), []byte(m.Token)) == 1 {
				return m.Name
			}
		}
	}
	return ""
}

// addOccultation : POST /v1/admin/occultations {"lat", "lon", "radiusM", "minutes", "agglo"} — une
// interdiction de rediffusion reçue de la préfecture (L130-11), saisie à la main en attendant le
// canal officiel (ADR 0027). Elle commence à la saisie. agglo est obligatoire : l'ordre dit si le
// contrôle est en agglomération, la carte ne le sait pas.
func (a *API) addOccultation(w http.ResponseWriter, r *http.Request, author string) {
	var in struct {
		Lat     float64 `json:"lat"`
		Lon     float64 `json:"lon"`
		RadiusM int     `json:"radiusM"`
		Minutes int     `json:"minutes"`
		Agglo   *bool   `json:"agglo"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 256))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil || !validLatLon(in.Lat, in.Lon) || in.Agglo == nil {
		httpError(w, http.StatusBadRequest, `JSON attendu : {"lat", "lon", "radiusM", "minutes", "agglo": true|false}`)
		return
	}
	id, err := a.store.AddOccultation(r.Context(), store.Occultation{Lat: in.Lat, Lon: in.Lon, RadiusM: in.RadiusM, Agglo: *in.Agglo, For: time.Duration(in.Minutes) * time.Minute, Author: author})
	switch {
	case errors.Is(err, store.ErrOccultation):
		httpError(w, http.StatusBadRequest, err.Error())
	case err != nil:
		a.serverError(w, r, err)
	default:
		a.log.Info("interdiction préfectorale", "id", id, "rayon_m", in.RadiusM, "agglo", *in.Agglo, "minutes", in.Minutes, "auteur", author)
		writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
	}
}

// occultations : GET /v1/admin/occultations — les interdictions en cours.
func (a *API) occultations(w http.ResponseWriter, r *http.Request, _ string) {
	list, err := a.store.Occultations(r.Context())
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": list})
}

// liftOccultation : DELETE /v1/admin/occultations/{id} — lève une interdiction avant sa fin.
func (a *API) liftOccultation(w http.ResponseWriter, r *http.Request, author string) {
	a.adminDelete(w, r, author, a.store.LiftOccultation, store.ErrOccultationNotFound)
}

// allReports : GET /v1/admin/reports — les signalements visibles partout, les plus récents d'abord. La
// lecture publique s'arrête à 1° de côté : l'équipe, elle, regarde la France.
func (a *API) allReports(w http.ResponseWriter, r *http.Request, _ string) {
	list, err := a.store.AllReports(r.Context(), maxResults)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": list})
}

// removeReport : DELETE /v1/admin/reports/{id} — retire un signalement de toutes les cartes.
func (a *API) removeReport(w http.ResponseWriter, r *http.Request, author string) {
	a.adminDelete(w, r, author, a.store.RemoveReport, store.ErrReportNotFound)
}

// adminDelete retire l'objet {id} ; 404 s'il n'existe plus.
func (a *API) adminDelete(w http.ResponseWriter, r *http.Request, author string, remove func(context.Context, int64, string) error, notFound error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpError(w, http.StatusNotFound, notFound.Error())
		return
	}
	switch err := remove(r.Context(), id, author); {
	case errors.Is(err, notFound):
		httpError(w, http.StatusNotFound, err.Error())
	case err != nil:
		a.serverError(w, r, err)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

// requestRun : POST /v1/admin/sources/{source}/runs — relance une collecte tout de suite. La réponse
// n'attend pas la fin : certaines durent plusieurs minutes, et une autre instance peut s'en charger.
func (a *API) requestRun(w http.ResponseWriter, r *http.Request, author string) {
	source := r.PathValue("source")
	if !slices.ContainsFunc(a.cfg.Sources, func(s Source) bool { return s.Name == source }) {
		httpError(w, http.StatusNotFound, "source inconnue")
		return
	}
	if err := a.store.RequestRun(r.Context(), source, author); err != nil {
		a.serverError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusAccepted)
}

// actions : GET /v1/admin/actions — le journal de l'équipe, l'action la plus récente d'abord.
func (a *API) actions(w http.ResponseWriter, r *http.Request, _ string) {
	list, err := a.store.Actions(r.Context(), maxActions)
	if err != nil {
		a.serverError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": list})
}
