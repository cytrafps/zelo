package fuel

import (
	"slices"
	"strconv"
	"strings"
	"time"
)

// Hours : horaires publiés par la station. Days[0] est le lundi. Un jour ni fermé ni pourvu
// d'une plage est inconnu : le flux en compte des milliers (formulaire laissé vide).
type Hours struct {
	// Automate : un automate 24/24 délivre le carburant, même boutique fermée.
	Automate bool   `json:"automate"`
	Days     [7]Day `json:"days"`
}

type Day struct {
	Closed bool `json:"closed,omitempty"`
	// Spans : plages en minutes depuis minuit ; Close peut dépasser 1 440 (ouvert après minuit).
	Spans [][2]int `json:"spans,omitempty"`
}

type xmlHoraires struct {
	Automate string `xml:"automate-24-24,attr"`
	Jours    []struct {
		ID       string `xml:"id,attr"`
		Ferme    string `xml:"ferme,attr"`
		Horaires []struct {
			Ouverture string `xml:"ouverture,attr"`
			Fermeture string `xml:"fermeture,attr"`
		} `xml:"horaire"`
	} `xml:"jour"`
}

func (x *xmlHoraires) hours() *Hours {
	if x == nil {
		return nil
	}
	h := &Hours{Automate: x.Automate == "1"}
	for _, j := range x.Jours {
		id, err := strconv.Atoi(j.ID)
		if err != nil || id < 1 || id > 7 {
			continue
		}
		d := &h.Days[id-1]
		d.Closed = j.Ferme == "1"
		for _, p := range j.Horaires {
			o, okO := minutes(p.Ouverture)
			c, okC := minutes(p.Fermeture)
			// Ouverture = fermeture (« 01.00-01.00 », plus de 6 000 plages) : valeur par défaut du
			// formulaire, pas « 24 h/24 » ; la plage ne dit rien.
			if !okO || !okC || o == c {
				continue
			}
			if c < o {
				c += 24 * 60 // « 09.12-00.00 », « 18.00-02.00 » : ferme après minuit
			}
			d.Spans = append(d.Spans, [2]int{o, c})
		}
		if len(d.Spans) > 0 {
			d.Closed = false
			slices.SortFunc(d.Spans, func(a, b [2]int) int { return a[0] - b[0] })
		}
	}
	return h
}

// minutes lit « 07.00 », « 7:30 » ; « 23.59 » vaut minuit.
func minutes(s string) (int, bool) {
	hh, mm, ok := strings.Cut(strings.Replace(strings.TrimSpace(s), ":", ".", 1), ".")
	if !ok {
		return 0, false
	}
	h, err1 := strconv.Atoi(hh)
	m, err2 := strconv.Atoi(mm)
	if err1 != nil || err2 != nil || h < 0 || h > 24 || m < 0 || m > 59 {
		return 0, false
	}
	if v := h*60 + m; v < 24*60-1 {
		return v, true
	}
	return 24 * 60, true
}

// State : la station délivre-t-elle du carburant à t ? known est faux quand les horaires du
// moment ne sont pas publiés. opens est la prochaine ouverture quand elle est fermée et connue.
func (h *Hours) State(t time.Time) (open, known bool, opens time.Time) {
	if h == nil {
		return false, false, time.Time{}
	}
	if h.Automate {
		return true, true, time.Time{}
	}
	t = t.In(paris)
	day := (int(t.Weekday()) + 6) % 7 // lundi = 0
	now := t.Hour()*60 + t.Minute()
	// La veille peut déborder après minuit.
	for _, s := range h.Days[(day+6)%7].Spans {
		if s[1] > 24*60 && now < s[1]-24*60 {
			return true, true, time.Time{}
		}
	}
	today := h.Days[day]
	if !today.Closed && len(today.Spans) == 0 {
		return false, false, time.Time{}
	}
	for _, s := range today.Spans {
		if now >= s[0] && now < s[1] {
			return true, true, time.Time{}
		}
	}
	// Fermée : prochaine plage connue, sans traverser un jour inconnu.
	for i := 0; i < 7; i++ {
		d := h.Days[(day+i)%7]
		if i > 0 && !d.Closed && len(d.Spans) == 0 {
			break
		}
		for _, s := range d.Spans {
			if i > 0 || s[0] > now {
				return false, true, time.Date(t.Year(), t.Month(), t.Day()+i, 0, s[0], 0, 0, paris)
			}
		}
	}
	return false, true, time.Time{}
}
