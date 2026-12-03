package trust

import (
	"testing"
	"time"
)

var now = time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)

func official(state, occupancy string, ago time.Duration) *Official {
	return &Official{State: state, Occupancy: occupancy, At: now.Add(-ago)}
}

func check(k Kind, ago time.Duration) Check { return Check{Kind: k, At: now.Add(-ago)} }

// Sans preuve terrain, le statut officiel décide, corrigé par la fiabilité de l'opérateur.
func TestOfficialOnly(t *testing.T) {
	r := Reliability(0, 0)
	for _, c := range []struct {
		name             string
		off              *Official
		state            State
		minFree, maxFree float64
	}{
		{"libre", official("en_service", "libre", 5*time.Minute), Libre, 0.6, 0.7},
		{"occupée", official("en_service", "occupe", 5*time.Minute), Occupee, 0, 0.2},
		{"hors service", official("hors_service", "inconnu", 5*time.Minute), EnPanne, 0, 0.15},
		{"occupation inconnue", official("en_service", "inconnu", 5*time.Minute), Incertain, 0.35, 0.45},
		{"trop vieux", official("en_service", "libre", 25*time.Hour), Incertain, 0.2, 0.3},
		{"aucun", nil, Incertain, 0.2, 0.3},
	} {
		a := Assess(now, c.off, r, nil)
		if a.State != c.state || a.PFree < c.minFree || a.PFree > c.maxFree {
			t.Errorf("%s : %s, p_libre %.2f", c.name, a.State, a.PFree)
		}
	}
	if a := Assess(now, official("en_service", "libre", time.Hour), r, nil); a.Evidence != 1 || !a.LastSeenAt.Equal(now.Add(-time.Hour)) {
		t.Errorf("preuves %d, vu %v", a.Evidence, a.LastSeenAt)
	}
	if a := Assess(now, nil, r, nil); a.Evidence != 0 || a.LastSeenAt != nil {
		t.Errorf("sans rien : preuves %d, vu %v", a.Evidence, a.LastSeenAt)
	}
}

// Les preuves terrain se comptent à part du statut officiel : « vérifiée » dans l'app en dépend.
func TestChecksExcludeOfficial(t *testing.T) {
	r := DefaultReliability
	off := official("en_service", "libre", 2*time.Minute)
	if a := Assess(now, off, r, nil); a.Checks != 0 || a.LastCheckAt != nil {
		t.Errorf("statut officiel seul : %d preuves terrain, vu %v", a.Checks, a.LastCheckAt)
	}
	a := Assess(now, off, r, []Check{check(Free, 6*time.Minute), check(Works, 20*time.Minute)})
	if a.Checks != 2 || a.Evidence != 3 || !a.LastCheckAt.Equal(now.Add(-6*time.Minute)) || !a.LastSeenAt.Equal(now.Add(-2*time.Minute)) {
		t.Errorf("deux preuves terrain : %d (%d en tout), terrain %v, vu %v", a.Checks, a.Evidence, a.LastCheckAt, a.LastSeenAt)
	}
	if c := Combine([]Assessment{a, Assess(now, off, r, nil)}); c.Checks != 2 || !c.LastCheckAt.Equal(*a.LastCheckAt) {
		t.Errorf("station : %d preuves terrain, vu %v", c.Checks, c.LastCheckAt)
	}
}

// Une preuve terrain contraire rend l'état incertain ; deux le renversent.
func TestContraryChecks(t *testing.T) {
	off := official("en_service", "libre", 5*time.Minute)
	r := Reliability(0, 0)
	one := Assess(now, off, r, []Check{check(Broken, 10*time.Minute)})
	if one.State != Incertain || one.Evidence != 2 {
		t.Errorf("une panne signalée : %s, %d preuves", one.State, one.Evidence)
	}
	two := Assess(now, off, r, []Check{check(Broken, 10*time.Minute), check(Broken, 20*time.Minute)})
	if two.State != EnPanne || two.PFree >= one.PFree {
		t.Errorf("deux pannes signalées : %s, p_libre %.2f", two.State, two.PFree)
	}
	taken := Assess(now, off, r, []Check{check(Taken, 2*time.Minute), check(Taken, 3*time.Minute)})
	if taken.State != Occupee || taken.PWorks < 0.75 {
		t.Errorf("bloquée par une voiture : %s, p_marche %.2f", taken.State, taken.PWorks)
	}
	confirmed := Assess(now, off, r, []Check{check(Works, time.Hour), check(Free, time.Minute)})
	if confirmed.State != Libre || confirmed.PFree <= Assess(now, off, r, nil).PFree {
		t.Errorf("confirmée : %s, p_libre %.2f", confirmed.State, confirmed.PFree)
	}
}

// Une preuve vieillit à sa demi-vie : l'occupation en minutes, la panne en jours.
func TestOldChecks(t *testing.T) {
	off := official("en_service", "libre", 5*time.Minute)
	r := Reliability(0, 0)
	if a := Assess(now, off, r, []Check{check(Taken, 3*time.Hour), check(Taken, 3*time.Hour)}); a.State != Libre || a.Evidence != 1 {
		t.Errorf("occupée il y a 3 h : %s, %d preuves", a.State, a.Evidence)
	}
	if a := Assess(now, off, r, []Check{check(Broken, 3*time.Hour), check(Broken, 3*time.Hour)}); a.State != EnPanne {
		t.Errorf("en panne il y a 3 h : %s", a.State)
	}
	if a := Assess(now, off, r, []Check{check(Broken, 5*24*time.Hour), check(Broken, 5*24*time.Hour)}); a.State != Libre || a.Evidence != 1 {
		t.Errorf("en panne il y a 5 jours : %s, %d preuves", a.State, a.Evidence)
	}
	recent := Assess(now, off, r, []Check{check(Broken, time.Hour), check(Broken, time.Hour)})
	older := Assess(now, off, r, []Check{check(Broken, 30*time.Hour), check(Broken, 30*time.Hour)})
	if older.PWorks <= recent.PWorks {
		t.Errorf("p_marche : %.2f il y a 30 h, %.2f il y a 1 h", older.PWorks, recent.PWorks)
	}
	if a := Assess(now, nil, r, []Check{check(Free, -time.Minute)}); a.Evidence != 1 || a.PFree < 0.4 {
		t.Errorf("horloge du téléphone en avance : %d preuves, p_libre %.2f", a.Evidence, a.PFree)
	}
}

// Un opérateur que le terrain contredit souvent ne suffit plus à rendre une borne libre.
func TestUnreliableOperator(t *testing.T) {
	if r := Reliability(0, 0); r != DefaultReliability {
		t.Errorf("sans mesure : %.2f", r)
	}
	bad := Reliability(10, 40)
	if bad > 0.5 || bad < 0.4 {
		t.Errorf("10 sur 40 : %.2f", bad)
	}
	off := official("en_service", "libre", 5*time.Minute)
	good := Assess(now, off, Reliability(40, 40), nil)
	poor := Assess(now, off, bad, nil)
	if good.State != Libre || poor.State != Incertain || poor.PFree >= good.PFree {
		t.Errorf("fiable : %s %.2f ; peu fiable : %s %.2f", good.State, good.PFree, poor.State, poor.PFree)
	}
}

func TestCombine(t *testing.T) {
	r := Reliability(0, 0)
	libre := Assess(now, official("en_service", "libre", time.Minute), r, nil)
	prise := Assess(now, official("en_service", "occupe", 2*time.Minute), r, nil)
	panne := Assess(now, official("hors_service", "inconnu", 3*time.Minute), r, nil)
	rien := Assess(now, nil, r, nil)
	for _, c := range []struct {
		name   string
		points []Assessment
		state  State
	}{
		{"une libre", []Assessment{prise, libre, panne}, Libre},
		{"toutes en panne", []Assessment{panne, panne}, EnPanne},
		{"prises ou en panne", []Assessment{prise, panne}, Occupee},
		{"une inconnue", []Assessment{prise, rien}, Incertain},
		{"aucun point", nil, Incertain},
	} {
		if a := Combine(c.points); a.State != c.state {
			t.Errorf("%s : %s", c.name, a.State)
		}
	}
	a := Combine([]Assessment{libre, libre})
	if a.PFree <= libre.PFree || a.Evidence != 2 || !a.LastSeenAt.Equal(now.Add(-time.Minute)) {
		t.Errorf("deux libres : p_libre %.2f, %d preuves, vu %v", a.PFree, a.Evidence, a.LastSeenAt)
	}
}

// Un paiement refusé compte moitié d'une panne : deux pannes font basculer une borne, il faut trois
// paiements refusés ; un paiement refusé pèse moins qu'une panne, deux autant.
func TestPaymentRefused(t *testing.T) {
	off := official("en_service", "libre", 5*time.Minute)
	r := Reliability(0, 0)
	refused := func(n int) Assessment {
		var checks []Check
		for range n {
			checks = append(checks, check(Refused, 10*time.Minute))
		}
		return Assess(now, off, r, checks)
	}
	broken := Assess(now, off, r, []Check{check(Broken, 10*time.Minute)})
	if a := refused(1); a.State != Incertain || a.PWorks <= broken.PWorks || a.Evidence != 2 {
		t.Errorf("un paiement refusé : %s, p_marche %.2f (une panne : %.2f)", a.State, a.PWorks, broken.PWorks)
	}
	if a := refused(2); a.State != Incertain || a.PWorks != broken.PWorks {
		t.Errorf("deux paiements refusés : %s, p_marche %.2f (une panne : %.2f)", a.State, a.PWorks, broken.PWorks)
	}
	if a := refused(3); a.State != EnPanne {
		t.Errorf("trois paiements refusés : %s", a.State)
	}
	// Sans statut officiel (ou trop vieux), un refus seul laisse la borne incertaine ; deux suffisent.
	for _, off := range []*Official{nil, official("en_service", "libre", 25*time.Hour)} {
		if a := Assess(now, off, r, []Check{check(Refused, 10*time.Minute)}); a.State != Incertain {
			t.Errorf("un paiement refusé, statut %v : %s", off, a.State)
		}
		if a := Assess(now, off, r, []Check{check(Refused, 10*time.Minute), check(Refused, 20*time.Minute)}); a.State != EnPanne {
			t.Errorf("deux paiements refusés, statut %v : %s", off, a.State)
		}
	}
}
