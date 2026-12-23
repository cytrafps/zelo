package store

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/cytrafps/zelo/services/api/internal/lieu"
)

// Place : un lieu de la recherche (restaurant, commerce, service), d'après OpenStreetMap.
type Place struct {
	ID           string  `json:"id"`
	Name         string  `json:"name"`
	Category     string  `json:"category"`
	Kind         string  `json:"kind"`
	Cuisine      string  `json:"cuisine"`
	Address      string  `json:"address"`
	City         string  `json:"city"`
	OpeningHours string  `json:"openingHours"`
	Phone        string  `json:"phone"`
	Website      string  `json:"website"`
	Lat          float64 `json:"lat"`
	Lon          float64 `json:"lon"`
}

const placeColumns = `id, name, category, kind, cuisine, address, city, hours, phone, website, geom, key`

// SavePlaces remplace les lieux. D'une semaine à l'autre presque rien ne change : seules les lignes
// différentes sont réécrites, sinon la table doublerait de taille à chaque import.
func (s *Store) SavePlaces(ctx context.Context, places []lieu.Place) error {
	if len(places) == 0 {
		return errors.New("aucun lieu reçu : import ignoré pour ne pas vider la table")
	}
	return s.bulk(ctx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `CREATE TEMP TABLE tmp_place (id text, name text, category text, kind text, cuisine text,
			address text, city text, hours text, phone text, website text, lon float8, lat float8, key text) ON COMMIT DROP`); err != nil {
			return err
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_place"},
			[]string{"id", "name", "category", "kind", "cuisine", "address", "city", "hours", "phone", "website", "lon", "lat", "key"},
			pgx.CopyFromSlice(len(places), func(i int) ([]any, error) {
				p := places[i]
				return []any{p.ID, p.Name, p.Category, p.Kind, p.Cuisine, p.Address, p.City, p.Hours, p.Phone, p.Website, p.Lon, p.Lat, p.Key}, nil
			})); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `
			ANALYZE tmp_place;
			DELETE FROM place p WHERE NOT EXISTS (SELECT 1 FROM tmp_place t WHERE t.id = p.id);
			INSERT INTO place (`+placeColumns+`)
			SELECT DISTINCT ON (id) id, name, category, kind, cuisine, address, city, hours, phone, website,
				ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography, key
			FROM tmp_place
			ON CONFLICT (id) DO UPDATE SET (`+placeColumns+`) = ROW(EXCLUDED.*)
			WHERE place.* IS DISTINCT FROM EXCLUDED.*;`)
		return err
	})
}

// partial : un lieu trouvé par un début de mot compte comme trente fois plus loin qu'un lieu qui a les
// mots entiers. « super u » donne les Super U avant l'établissement supérieur d'à côté, et « boul »
// donne les boulangeries du quartier avant « Le Boul » à l'autre bout du pays.
const partial = 30

// Places cherche les lieux les plus proches du point. Une catégorie seule suit l'index
// géographique ; avec des mots, l'index du texte réduit d'abord la France à quelques milliers de
// lignes, triées ensuite par distance.
func (s *Store) Places(ctx context.Context, q lieu.Query, lat, lon float64, limit int) ([]Place, error) {
	args := []any{lon, lat, limit}
	arg := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	const text = "(' ' || key || ' ') LIKE "
	near := "geom <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography"
	const columns = `SELECT id, name, category, kind, cuisine, address, city, hours, phone, website, ST_Y(geom::geometry), ST_X(geom::geometry) `
	var query string
	switch {
	case q.Empty():
		return nil, nil
	case len(q.Words) == 0:
		query = columns + "FROM place WHERE category = " + arg(q.Category) + " ORDER BY " + near + " LIMIT $3"
	default:
		// « bp », « c&a » : sans un seul mot de trois lettres, un début de mot trouverait la moitié du pays.
		short := q.Category == "" && !slices.ContainsFunc(q.Words, func(w string) bool { return utf8.RuneCountInString(w) > 2 })
		var where, whole []string
		if q.Category != "" {
			where = append(where, "(category = "+arg(q.Category)+" OR "+text+arg("% "+q.Word+"%")+")")
		}
		for _, w := range q.Words {
			exact := text + arg("% "+w+" %")
			whole = append(whole, exact)
			if short {
				where = append(where, exact)
			} else {
				where = append(where, text+arg("% "+w+"%"))
			}
		}
		query = "WITH found AS MATERIALIZED (SELECT * FROM place WHERE " + strings.Join(where, " AND ") + ") " + columns +
			"FROM found ORDER BY (" + near + ") * CASE WHEN " + strings.Join(whole, " AND ") + " THEN 1 ELSE " + strconv.Itoa(partial) + " END LIMIT $3"
	}
	rows, err := s.db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Place])
}
