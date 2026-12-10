package evenement

import (
	"bytes"
	"crypto/ed25519"
	"encoding/hex"
	"errors"
	"testing"
	"time"
)

// Clé de test fixe : le vecteur ci-dessous doit rester identique d'une version à l'autre, et le
// téléphone (Kotlin) doit produire exactement les mêmes octets.
var seed, _ = hex.DecodeString("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60")

var exemple = Event{
	Type:       BorneBloquee,
	Confidence: 0.82,
	At:         time.Date(2026, 12, 11, 9, 30, 0, 0, time.UTC),
	Lat:        49.25368,
	Lon:        4.02976,
	Heading:    135,
}

func TestSignThenParse(t *testing.T) {
	key := ed25519.NewKeyFromSeed(seed)
	b := Sign(exemple, key)
	if len(b) != Size {
		t.Fatalf("%d octets, attendu %d", len(b), Size)
	}
	got, err := Parse(b, exemple.At.Add(time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	// Arrondis du format : position au 1e-4 degré, confiance au 1/255.
	if got.Type != BorneBloquee || got.Lat != 49.2537 || got.Lon != 4.0298 || got.Heading != 135 ||
		!got.At.Equal(exemple.At) || got.Confidence < 0.819 || got.Confidence > 0.821 || !bytes.Equal(got.Key, key.Public().(ed25519.PublicKey)) {
		t.Fatalf("décodé : %+v", got)
	}
}

// Les 50 premiers octets du vecteur, champ par champ (la signature Ed25519 est déterministe :
// elle aussi est fixe, et vérifiée par TestVector).
func TestVector(t *testing.T) {
	b := Sign(exemple, ed25519.NewKeyFromSeed(seed))
	head := hex.EncodeToString(b[:18])
	if want := "01" + "03" + "d1" + "00" + "6b1bc298" + "000783f9" + "00009d6a" + "0087"; head != want {
		t.Errorf("en-tête %s, attendu %s", head, want)
	}
	if got := hex.EncodeToString(b[18:50]); got != "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a" {
		t.Errorf("clé publique %s", got)
	}
	const full = "0103d1006b1bc298000783f900009d6a0087" +
		"d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a" +
		"cfd8679b25206debce0f50057b31b591461a8a45bc10c5f76f8c21f0487137c1" +
		"b2aec60b0e0875ba49384a3c58e0ec9fa405f588b183c1fc50efa03c180d5105"
	if got := hex.EncodeToString(b); got != full {
		t.Errorf("vecteur complet :\n%s\nattendu :\n%s", got, full)
	}
}

func TestParseRejects(t *testing.T) {
	key := ed25519.NewKeyFromSeed(seed)
	now := exemple.At
	ok := Sign(exemple, key)
	mut := func(f func(b []byte)) []byte {
		b := bytes.Clone(ok)
		f(b)
		return b
	}
	for name, c := range map[string]struct {
		b   []byte
		now time.Time
		err error
	}{
		"trop court":          {ok[:100], now, ErrSize},
		"version":             {mut(func(b []byte) { b[0] = 2 }), now, ErrVersion},
		"position modifiée":   {mut(func(b []byte) { b[9] ^= 1 }), now, ErrSignature},
		"signature modifiée":  {mut(func(b []byte) { b[113] ^= 1 }), now, ErrSignature},
		"type police":         {Sign(Event{Type: 9, At: now, Heading: -1}, key), now, ErrType},
		"rejoué 10 min après": {ok, now.Add(10 * time.Minute), ErrClock},
		"venu du futur":       {ok, now.Add(-10 * time.Minute), ErrClock},
	} {
		if _, err := Parse(c.b, c.now); !errors.Is(err, c.err) {
			t.Errorf("%s : %v, attendu %v", name, err, c.err)
		}
	}
	// Cap inconnu : 0xFFFF devient -1.
	e := exemple
	e.Heading = -1
	if got, err := Parse(Sign(e, key), now); err != nil || got.Heading != -1 {
		t.Errorf("cap inconnu : %+v %v", got, err)
	}
}
