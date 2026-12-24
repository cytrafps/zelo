package activity

import (
	"testing"
	"time"
)

func at(s string) time.Time {
	t, err := time.ParseInLocation("2006-01-02 15:04", s, Paris)
	if err != nil {
		panic(err)
	}
	return t
}

// fill : une tranche toutes les 5 min, de from à to exclu, chacune avec c.
func fill(from, to string, c Counts) (out []Slot) {
	for t := at(from); t.Before(at(to)); t = t.Add(SlotSize) {
		out = append(out, Slot{t, c})
	}
	return out
}

func TestSummarizeDay(t *testing.T) {
	fine := Counts{Trips: 2, Fast: 2}
	var slots []Slot
	slots = append(slots, fill("2026-12-16 08:00", "2026-12-16 09:00", Counts{Trips: 5, Fast: 5})...) // une semaine avant
	slots = append(slots, fill("2026-12-22 15:40", "2026-12-23 09:10", fine)...)
	slots = append(slots, fill("2026-12-23 09:30", "2026-12-23 12:00", fine)...) // arrêt de 9 h 10 à 9 h 30
	slots = append(slots, fill("2026-12-23 12:00", "2026-12-23 12:10", Counts{Trips: 10, Fast: 8})...)
	slots = append(slots, fill("2026-12-23 12:10", "2026-12-23 12:15", Counts{Trips: 10, Fast: 7, FailedTrips: 1})...)
	slots = append(slots, fill("2026-12-23 12:15", "2026-12-23 13:00", fine)...)
	slots = append(slots, fill("2026-12-23 13:00", "2026-12-23 13:05", Counts{Trips: 1, FailedTrips: 1, FailedReports: 1})...)
	slots = append(slots, fill("2026-12-23 13:05", "2026-12-23 15:40", fine)...)

	s := Summarize(at("2026-12-23 15:42"), 1, slots)
	if len(s.Trips) != 24 || s.Step != "hour" || !s.Trips[0].At.Equal(at("2026-12-23 00:00")) {
		t.Fatalf("trajets par heure : %d points, %s, dès %v", len(s.Trips), s.Step, s.Trips[0].At)
	}
	if p := s.Trips[8]; p.Trips != 24 || p.Before != 60 {
		t.Errorf("8 h : %+v, want 24 trajets et 60 une semaine avant", p)
	}
	if p := s.Trips[20]; p.Trips != 0 {
		t.Errorf("20 h n'est pas encore passé : %+v", p)
	}
	want := []struct {
		service, from, to string
		fast              int
	}{
		{ServiceAll, "09:10", "09:30", -1},
		{ServiceSpeed, "12:10", "12:15", 70}, // deux trajets lents par tranche avant : trop peu pour conclure
		{ServiceRoute, "13:00", "13:05", -1},
		{ServiceLive, "13:00", "13:05", -1},
	}
	if len(s.Incidents) != len(want) {
		t.Fatalf("incidents : %+v", s.Incidents)
	}
	for i, w := range want {
		g := s.Incidents[i]
		if g.Service != w.service || !g.From.Equal(at("2026-12-23 "+w.from)) || !g.To.Equal(at("2026-12-23 "+w.to)) {
			t.Errorf("incident %d : %+v, want %+v", i, g, w)
		}
		if w.fast >= 0 && (g.FastPct == nil || *g.FastPct != w.fast) {
			t.Errorf("incident %d : part rapide %v, want %d", i, g.FastPct, w.fast)
		}
	}
}

// Sur 30 jours, chaque jour fait face au même jour de la semaine, changement d'heure compris.
func TestSummarizeMonthAcrossClockChange(t *testing.T) {
	now := at("2026-11-10 12:00")
	slots := append(fill("2026-09-28 10:00", "2026-09-28 10:05", Counts{Trips: 3}), fill("2026-10-26 10:00", "2026-10-26 10:05", Counts{Trips: 7})...)
	s := Summarize(now, 30, slots)
	if len(s.Trips) != 30 || s.Step != "day" || !s.Trips[29].At.Equal(at("2026-11-10 00:00")) {
		t.Fatalf("%d jours, %s, jusqu'à %v", len(s.Trips), s.Step, s.Trips[len(s.Trips)-1].At)
	}
	for _, p := range s.Trips {
		if p.At.Equal(at("2026-10-26 00:00")) && (p.Trips != 7 || p.Before != 3) {
			t.Fatalf("lundi 26 octobre : %+v, want 7 trajets et 3 quatre semaines avant", p)
		}
	}
	if since := Since(now, 30); !since.Equal(at("2026-09-14 00:00")) {
		t.Fatalf("tranches lues depuis %v", since)
	}
}

// Avant le premier enregistrement, on ne sait rien : ni panne, ni part rapide.
func TestSummarizeStartsEmpty(t *testing.T) {
	if s := Summarize(at("2026-12-24 12:00"), 7, nil); len(s.Trips) != 7 || s.Incidents == nil || len(s.Incidents) != 0 || s.FastPct != nil {
		t.Fatalf("sans tranche : %+v", s)
	}
	s := Summarize(at("2026-12-24 12:00"), 7, fill("2026-12-24 11:00", "2026-12-24 12:00", Counts{}))
	if len(s.Incidents) != 0 {
		t.Fatalf("les jours d'avant la mise en service comptent comme une panne : %+v", s.Incidents)
	}
}
