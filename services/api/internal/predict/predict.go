// Package predict estime la probabilité qu'un point de charge soit libre à une heure donnée (#165).
//
// C'est la référence naïve du ticket : la part du temps où le point a été vu libre, par jour de la
// semaine et par heure, sur l'historique des changements d'état (ADR 0020). Un modèle plus riche
// (gradient boosting, météo, vacances) ne sera utilisé que s'il bat cette référence au score de Brier.
package predict

import "time"

// Change : une ligne de charge_status_history, réduite à ce qui sert ici.
type Change struct {
	At        time.Time
	Occupancy string // libre, occupe, reserve, inconnu
}

// free : 1 libre, 0 occupé ou réservé, -1 inconnu (ignoré, ni pour ni contre).
func free(occupancy string) int {
	switch occupancy {
	case "libre":
		return 1
	case "occupe", "reserve":
		return 0
	}
	return -1
}

// Model : secondes vues libres et secondes connues, par jour de la semaine (dimanche = 0) et heure,
// à l'heure locale du lieu : une borne de Reims se remplit à 8 h de Paris, pas à 8 h UTC.
type Model struct {
	loc         *time.Location
	free, known [7][24]float64
}

// Fit apprend sur les changements d'un point, triés du plus ancien au plus récent, entre from et to.
// L'état d'un changement vaut jusqu'au suivant ; le dernier vaut jusqu'à to.
func Fit(changes []Change, from, to time.Time, loc *time.Location) Model {
	m := Model{loc: loc}
	for i, c := range changes {
		v := free(c.Occupancy)
		if v < 0 {
			continue
		}
		start, end := c.At, to
		if i+1 < len(changes) {
			end = changes[i+1].At
		}
		if start.Before(from) {
			start = from
		}
		if end.After(to) {
			end = to
		}
		m.add(start, end, v)
	}
	return m
}

// add répartit [start, end) entre les cases heure par heure.
func (m *Model) add(start, end time.Time, v int) {
	for start.Before(end) {
		t := start.In(m.loc)
		next := t.Truncate(time.Hour).Add(time.Hour)
		if next.After(end) {
			next = end
		}
		d := next.Sub(t).Seconds()
		m.known[t.Weekday()][t.Hour()] += d
		if v == 1 {
			m.free[t.Weekday()][t.Hour()] += d
		}
		start = next
	}
}

// PFree : probabilité d'être libre à t. Lissage de Laplace avec 5 minutes de chaque état comme
// a priori : sans donnée, 0,5 ; une seule heure observée pèse déjà 12 fois plus que l'a priori, et
// la probabilité ne vaut jamais tout à fait 0 ou 1 (une borne toujours prise peut se libérer).
func (m Model) PFree(t time.Time) float64 {
	t = t.In(m.loc)
	const prior = 300.0
	return (m.free[t.Weekday()][t.Hour()] + prior) / (m.known[t.Weekday()][t.Hour()] + 2*prior)
}

// Overall : part du temps libre, toutes heures confondues. C'est la référence la plus bête, que la
// référence par heure doit déjà battre pour mériter son nom.
func (m Model) Overall() float64 {
	var f, k float64
	for d := range 7 {
		for h := range 24 {
			f += m.free[d][h]
			k += m.known[d][h]
		}
	}
	if k == 0 {
		return 0.5
	}
	return f / k
}

// Brier : erreur quadratique moyenne de predict, comparé à l'état réel tous les step entre from et
// to (0 parfait, 0,25 pour qui répond toujours 0,5). Les instants à l'état inconnu ne comptent pas.
func Brier(predict func(time.Time) float64, changes []Change, from, to time.Time, step time.Duration) (score float64, n int) {
	i := -1
	for t := from; t.Before(to); t = t.Add(step) {
		for i+1 < len(changes) && !changes[i+1].At.After(t) {
			i++
		}
		if i < 0 {
			continue
		}
		y := free(changes[i].Occupancy)
		if y < 0 {
			continue
		}
		d := predict(t) - float64(y)
		score += d * d
		n++
	}
	if n == 0 {
		return 0, 0
	}
	return score / float64(n), n
}
