// Command prediction-bornes évalue la référence naïve de #165 sur l'historique réel des bornes :
// apprentissage sur les semaines passées, score de Brier sur la dernière, comparé à deux références
// plus bêtes (0,5 partout, et la part libre globale de chaque point).
//
//	DATABASE_URL=postgres://… go run ./cmd/prediction-bornes -semaines 4
package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata" // heure de Paris même dans une image sans fuseaux

	"github.com/jackc/pgx/v5"

	"github.com/cytrafps/zelo/services/api/internal/predict"
)

func main() {
	bbox := flag.String("bbox", "3.95,49.20,4.12,49.30", "zone : minLon,minLat,maxLon,maxLat (Reims par défaut)")
	semaines := flag.Int("semaines", 4, "semaines d'apprentissage")
	pas := flag.Duration("pas", 15*time.Minute, "intervalle entre deux instants évalués")
	flag.Parse()
	if err := run(context.Background(), *bbox, *semaines, *pas); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(ctx context.Context, bbox string, semaines int, pas time.Duration) error {
	var b [4]float64
	parts := strings.Split(bbox, ",")
	if len(parts) != 4 {
		return fmt.Errorf("bbox : 4 nombres attendus")
	}
	for i, p := range parts {
		f, err := strconv.ParseFloat(strings.TrimSpace(p), 64)
		if err != nil {
			return fmt.Errorf("bbox : %w", err)
		}
		b[i] = f
	}
	paris, err := time.LoadLocation("Europe/Paris")
	if err != nil {
		return err
	}
	db, err := pgx.Connect(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Close(ctx)

	// Dernière semaine complète pour le test, les précédentes pour l'apprentissage. L'état en vigueur
	// au début de la période (dernier changement avant from) est repris, sinon la première ligne
	// arriverait sans contexte.
	to := time.Now().In(paris).Truncate(time.Hour)
	split := to.AddDate(0, 0, -7)
	from := split.AddDate(0, 0, -7*semaines)
	rows, err := db.Query(ctx, `
		WITH pts AS (
			SELECT id FROM charge_point WHERE ST_Intersects(geom, ST_MakeEnvelope($1, $2, $3, $4, 4326)::geography)
		)
		(SELECT DISTINCT ON (h.id) h.id, h.occupancy, h.observed_at FROM charge_status_history h JOIN pts USING (id)
		 WHERE h.observed_at < $5 ORDER BY h.id, h.observed_at DESC)
		UNION ALL
		(SELECT h.id, h.occupancy, h.observed_at FROM charge_status_history h JOIN pts USING (id)
		 WHERE h.observed_at >= $5 AND h.observed_at < $6)
		ORDER BY 1, 3`, b[0], b[1], b[2], b[3], from, to)
	if err != nil {
		return err
	}
	byPoint := map[string][]predict.Change{}
	var order []string
	for rows.Next() {
		var id string
		var c predict.Change
		if err := rows.Scan(&id, &c.Occupancy, &c.At); err != nil {
			return err
		}
		if _, ok := byPoint[id]; !ok {
			order = append(order, id)
		}
		byPoint[id] = append(byPoint[id], c)
	}
	if err := rows.Err(); err != nil {
		return err
	}

	var sumHourly, sumOverall, sumCoin float64
	var n, points int
	for _, id := range order {
		ch := byPoint[id]
		m := predict.Fit(ch, from, split, paris)
		h, k := predict.Brier(m.PFree, ch, split, to, pas)
		if k == 0 {
			continue
		}
		o, _ := predict.Brier(func(time.Time) float64 { return m.Overall() }, ch, split, to, pas)
		c, _ := predict.Brier(func(time.Time) float64 { return 0.5 }, ch, split, to, pas)
		sumHourly += h * float64(k)
		sumOverall += o * float64(k)
		sumCoin += c * float64(k)
		n += k
		points++
	}
	fmt.Printf("Apprentissage : %s → %s (%d semaines), test : %s → %s\n",
		from.Format("02/01 15h"), split.Format("02/01 15h"), semaines, split.Format("02/01 15h"), to.Format("02/01 15h"))
	if n == 0 {
		fmt.Println("Aucun point avec un état connu pendant la semaine de test.")
		return nil
	}
	fmt.Printf("%d points, %d instants évalués (un tous les %s)\n\n", points, n, pas)
	fmt.Printf("%-34s %s\n", "Prédiction", "Brier (plus bas = mieux)")
	fmt.Printf("%-34s %.4f\n", "0,5 partout", sumCoin/float64(n))
	fmt.Printf("%-34s %.4f\n", "Part libre du point", sumOverall/float64(n))
	fmt.Printf("%-34s %.4f\n", "Par jour et heure (référence #165)", sumHourly/float64(n))
	return nil
}
