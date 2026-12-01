package route

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// Tileset : date de construction du graphe chargé par Valhalla (/status, tileset_last_modified).
// Le graphe est reconstruit chaque semaine : une date qui vieillit dit que le déploiement est bloqué.
func (c *Client) Tileset(ctx context.Context) (time.Time, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/status", nil)
	if err != nil {
		return time.Time{}, err
	}
	res, err := c.http.Do(req)
	if err != nil {
		return time.Time{}, fmt.Errorf("valhalla: %w", err)
	}
	defer res.Body.Close()
	var out struct {
		Modified int64 `json:"tileset_last_modified"`
		HasTiles *bool `json:"has_tiles"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 64<<10)).Decode(&out); err != nil || res.StatusCode != http.StatusOK {
		return time.Time{}, fmt.Errorf("valhalla /status : HTTP %d, %v", res.StatusCode, err)
	}
	if out.Modified <= 0 || out.HasTiles != nil && !*out.HasTiles {
		return time.Time{}, fmt.Errorf("valhalla /status : aucun graphe chargé")
	}
	return time.Unix(out.Modified, 0), nil
}
