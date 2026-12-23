package overpass

import (
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
)

// ErrUnchanged : l'extrait n'a pas changé depuis le dernier import.
var ErrUnchanged = errors.New("extrait OSM inchangé")

// Extract lit un extrait préparé chaque semaine en CI (services/osm) : un objet par ligne, au format
// des réponses d'Overpass, compressé. Les objets passent par lots de `size` (0 : tous ensemble) : les
// parkings de la France entière ne tiennent pas en mémoire. etag est celui de la dernière lecture
// importée ; le nouveau est renvoyé, ou ErrUnchanged si rien n'a bougé.
func Extract(ctx context.Context, client *http.Client, url, etag string, size int, batch func([]Element)) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", userAgent)
	if etag != "" {
		req.Header.Set("If-None-Match", etag)
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
	case http.StatusNotModified:
		return "", ErrUnchanged
	default:
		return "", fmt.Errorf("extrait OSM: HTTP %d", resp.StatusCode)
	}
	z, err := gzip.NewReader(resp.Body)
	if err != nil {
		return "", fmt.Errorf("extrait OSM: %w", err)
	}
	var els []Element
	for dec := json.NewDecoder(z); ; {
		var e Element
		if err := dec.Decode(&e); errors.Is(err, io.EOF) {
			break
		} else if err != nil {
			return "", fmt.Errorf("extrait OSM: %w", err)
		}
		if els = append(els, e); len(els) == size {
			batch(els)
			els = els[:0]
		}
	}
	batch(els)
	return resp.Header.Get("ETag"), nil
}
