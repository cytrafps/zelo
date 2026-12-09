package store

import (
	"testing"
	"time"
)

func TestDelayOf(t *testing.T) {
	now := time.UnixMilli(1_765_000_000_000)
	cases := []struct {
		payload string
		want    float64
		ok      bool
	}{
		{`{"type":"report","sent_at":1764999999500}`, 0.5, true},
		{`{"type":"report","sent_at":1765000000300}`, 0, true}, // horloge de l'autre instance en avance
		{`{"type":"resync"}`, 0, false},
		{`pas du json`, 0, false},
	}
	for _, c := range cases {
		if got, ok := delayOf(c.payload, now); got != c.want || ok != c.ok {
			t.Errorf("%s : %v %v, attendu %v %v", c.payload, got, ok, c.want, c.ok)
		}
	}
}
