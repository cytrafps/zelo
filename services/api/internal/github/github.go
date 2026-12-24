// Package github dit quel compte GitHub se connecte (OAuth avec PKCE). Aucune permission n'est
// demandée, et le jeton reçu sert à lire le numéro du compte, puis il est oublié.
package github

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	siteURL = "https://github.com"
	apiURL  = "https://api.github.com"
	timeout = 10 * time.Second
)

// App : l'application OAuth déclarée sur GitHub. GitHub renvoie toujours le navigateur à l'adresse
// de retour déclarée là-bas, donc rien ici ne permet de la détourner.
type App struct {
	ID, Secret string
	Client     *http.Client
	Site, API  string // vides : github.com ; les tests y mettent leur serveur
}

// AuthorizeURL est la page de GitHub où la personne accepte. Seul qui a verifier pourra échanger
// le code qui en revient. choose propose de changer de compte.
func (a App) AuthorizeURL(state, verifier string, choose bool) string {
	sum := sha256.Sum256([]byte(verifier))
	q := url.Values{
		"client_id":             {a.ID},
		"state":                 {state},
		"code_challenge":        {base64.RawURLEncoding.EncodeToString(sum[:])},
		"code_challenge_method": {"S256"},
		"allow_signup":          {"false"},
	}
	if choose {
		q.Set("prompt", "select_account")
	}
	return cmp.Or(a.Site, siteURL) + "/login/oauth/authorize?" + q.Encode()
}

// Account échange le code contre le numéro du compte. Le numéro, et non le pseudo : un pseudo se
// change, et quelqu'un d'autre peut alors le reprendre.
func (a App) Account(ctx context.Context, code, verifier string) (int64, error) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	form := url.Values{"client_id": {a.ID}, "client_secret": {a.Secret}, "code": {code}, "code_verifier": {verifier}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, cmp.Or(a.Site, siteURL)+"/login/oauth/access_token", strings.NewReader(form.Encode()))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var token struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"` // GitHub répond 200 même pour un code refusé
	}
	if err := a.do(req, &token); err != nil {
		return 0, fmt.Errorf("échange du code : %w", err)
	}
	if token.AccessToken == "" {
		return 0, fmt.Errorf("échange du code : %s", cmp.Or(token.Error, "réponse sans jeton"))
	}
	if req, err = http.NewRequestWithContext(ctx, http.MethodGet, cmp.Or(a.API, apiURL)+"/user", nil); err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+token.AccessToken)
	var user struct {
		ID int64 `json:"id"`
	}
	if err := a.do(req, &user); err != nil {
		return 0, fmt.Errorf("lecture du compte : %w", err)
	}
	if user.ID == 0 {
		return 0, errors.New("lecture du compte : réponse sans numéro")
	}
	return user.ID, nil
}

func (a App) do(req *http.Request, out any) error {
	req.Header.Set("Accept", "application/json")
	res, err := a.Client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("code %d", res.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(out)
}
