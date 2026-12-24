package httpapi

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/cytrafps/zelo/services/api/internal/store"
)

const (
	// __Host- : le navigateur refuse ces cookies sans HTTPS, et aucun autre sous-domaine ne peut les poser.
	sessionCookie = "__Host-zelo"
	loginCookie   = "__Host-zelo-connexion"
	sessionTTL    = 7 * 24 * time.Hour
	loginTTL      = 10 * time.Minute // durée de vie d'un code chez GitHub
)

// GitHub dit quel compte se connecte.
type GitHub interface {
	AuthorizeURL(state, verifier string, choose bool) string
	Account(ctx context.Context, code, verifier string) (int64, error)
}

// Member : une personne de l'équipe et le numéro de son compte GitHub.
type Member struct {
	Name    string
	Account int64
}

// Login : la connexion au tableau de bord avec un compte GitHub (ADR 0035).
type Login struct {
	github GitHub
	team   []Member
	page   string
	origin *http.CrossOriginProtection
}

// NewLogin réserve la connexion aux comptes de team (« Luka:123, Alex:456 »). page est l'adresse du
// tableau de bord, « https://hôte » : la seule qui peut lire l'administration depuis un navigateur.
func NewLogin(gh GitHub, team, page string) (*Login, error) {
	l := &Login{github: gh, page: page, origin: http.NewCrossOriginProtection()}
	if err := l.origin.AddTrustedOrigin(page); err != nil {
		return nil, err
	}
	members, err := ParseAdmins(team)
	if err != nil || len(members) == 0 {
		return nil, errors.New("équipe attendue : nom:numéro du compte GitHub, séparés par des virgules")
	}
	for _, m := range members {
		id, err := strconv.ParseInt(m.Token, 10, 64)
		if err != nil {
			return nil, errors.New("équipe : le numéro du compte GitHub est attendu, pas son pseudo (api.github.com/users/pseudo, champ id)")
		}
		l.team = append(l.team, Member{m.Name, id})
	}
	return l, nil
}

func (l *Login) name(account int64) string {
	for _, m := range l.team {
		if m.Account == account {
			return m.Name
		}
	}
	return ""
}

// allowPage laisse la page, hébergée ailleurs, lire la réponse : même un 404, qui lui dit de
// proposer la connexion.
func (a *API) allowPage(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-store")
	if a.cfg.Login != nil {
		w.Header().Set("Access-Control-Allow-Origin", a.cfg.Login.page)
		w.Header().Set("Access-Control-Allow-Credentials", "true")
	}
}

// preflight : OPTIONS /v1/admin/… — la question que pose le navigateur avant une action.
func (a *API) preflight(w http.ResponseWriter, _ *http.Request) {
	a.allowPage(w)
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	w.Header().Set("Access-Control-Max-Age", "600")
	w.WriteHeader(http.StatusNoContent)
}

var errForeignPage = errors.New("action demandée depuis une autre page")

// member donne le nom de la personne connectée, vide si ce n'est pas l'équipe. L'équipe est relue à
// chaque requête : retirer quelqu'un ferme aussi ses connexions en cours.
func (a *API) member(r *http.Request) (string, error) {
	c, err := r.Cookie(sessionCookie)
	if a.cfg.Login == nil || err != nil {
		return "", nil
	}
	// Le navigateur joint le cookie à toute requête venue d'un sous-domaine voisin : seule la page agit.
	if a.cfg.Login.origin.Check(r) != nil {
		return "", errForeignPage
	}
	account, err := a.store.Session(r.Context(), c.Value)
	if errors.Is(err, store.ErrNoSession) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return a.cfg.Login.name(account), nil
}

// login : GET /v1/admin/login[?compte=autre] — envoie vers GitHub. Rien n'est gardé côté serveur :
// l'instance qui recevra le retour n'est pas forcément celle-ci.
func (a *API) login(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if a.cfg.Login == nil {
		http.NotFound(w, r)
		return
	}
	if !a.logins.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, nouvel essai possible dans un instant")
		return
	}
	state, verifier := rand.Text(), rand.Text()+rand.Text() // PKCE demande 43 caractères au moins
	// Lax : le retour de GitHub vient d'un autre site.
	setCookie(w, loginCookie, state+"."+verifier, loginTTL, http.SameSiteLaxMode)
	http.Redirect(w, r, a.cfg.Login.github.AuthorizeURL(state, verifier, r.URL.Query().Get("compte") == "autre"), http.StatusSeeOther)
}

// loginDone : GET /v1/admin/callback — le retour de GitHub. Ramène toujours à la page, avec
// ?connexion=refus pour un compte hors de l'équipe, ou ?connexion=echec.
func (a *API) loginDone(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if a.cfg.Login == nil {
		http.NotFound(w, r)
		return
	}
	if !a.logins.allow(limitKey(a.clientIP(r))) {
		httpError(w, http.StatusTooManyRequests, "trop de requêtes, nouvel essai possible dans un instant")
		return
	}
	setCookie(w, loginCookie, "", 0, http.SameSiteLaxMode)
	var result string
	switch secret, err := a.openSession(r); {
	case err == nil:
		setCookie(w, sessionCookie, secret, sessionTTL, http.SameSiteStrictMode)
	case errors.Is(err, errCancelled):
	case errors.Is(err, errNotTeam):
		result = "?connexion=refus"
	default:
		result = "?connexion=echec"
		a.log.Warn("connexion GitHub", "err", err)
	}
	http.Redirect(w, r, a.cfg.Login.page+"/"+result, http.StatusSeeOther)
}

var (
	errNotTeam   = errors.New("compte hors de l'équipe")
	errCancelled = errors.New("connexion annulée sur GitHub")
)

func (a *API) openSession(r *http.Request) (string, error) {
	q := r.URL.Query()
	var state, verifier string
	if c, err := r.Cookie(loginCookie); err == nil {
		state, verifier, _ = strings.Cut(c.Value, ".")
	}
	// Sans cet accord, un lien piégé connecterait quelqu'un au compte d'un autre.
	if state == "" || subtle.ConstantTimeCompare([]byte(state), []byte(q.Get("state"))) != 1 {
		return "", errors.New("demande inconnue ou expirée")
	}
	if q.Get("error") == "access_denied" {
		return "", errCancelled
	}
	account, err := a.cfg.Login.github.Account(r.Context(), q.Get("code"), verifier)
	if err != nil {
		return "", err
	}
	name := a.cfg.Login.name(account)
	if name == "" {
		// Le numéro à ajouter à l'équipe, si la personne doit y entrer.
		a.log.Warn("connexion refusée", "compte", account)
		return "", errNotTeam
	}
	secret := rand.Text() + rand.Text()
	if err := a.store.OpenSession(r.Context(), secret, account, sessionTTL); err != nil {
		return "", err
	}
	a.log.Info("connexion", "auteur", name)
	return secret, nil
}

// session : GET /v1/admin/session — qui est connecté, et le dernier passage de chacun.
func (a *API) session(w http.ResponseWriter, r *http.Request, name string) {
	type member struct {
		Name   string     `json:"name"`
		SeenAt *time.Time `json:"seenAt"`
	}
	team := []member{}
	if a.cfg.Login != nil {
		seen, err := a.store.LastSeen(r.Context())
		if err != nil {
			a.serverError(w, r, err)
			return
		}
		for _, m := range a.cfg.Login.team {
			x := member{Name: m.Name}
			if at, ok := seen[m.Account]; ok {
				x.SeenAt = &at
			}
			team = append(team, x)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"name": name, "team": team})
}

// logout : DELETE /v1/admin/session — ferme la connexion côté serveur, pas seulement le cookie.
func (a *API) logout(w http.ResponseWriter, r *http.Request, _ string) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		if err := a.store.CloseSession(r.Context(), c.Value); err != nil {
			a.serverError(w, r, err)
			return
		}
		setCookie(w, sessionCookie, "", 0, http.SameSiteStrictMode)
	}
	w.WriteHeader(http.StatusNoContent)
}

// setCookie pose un cookie que la page ne peut pas lire ; ttl nul l'efface.
func setCookie(w http.ResponseWriter, name, value string, ttl time.Duration, site http.SameSite) {
	age := int(ttl.Seconds())
	if age == 0 {
		age = -1
	}
	http.SetCookie(w, &http.Cookie{Name: name, Value: value, Path: "/", MaxAge: age, Secure: true, HttpOnly: true, SameSite: site})
}
