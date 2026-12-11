// Package evenement lit et vérifie les événements anonymes et signés que la caméra du téléphone
// envoie à la carte (ADR 0013, format décrit dans docs/securite/evenement-signe.md, #125).
//
// Un événement fait 114 octets, en gros boutiste :
//
//	0   1  version (1)
//	1   1  type
//	2   1  confiance (0 à 255, soit 0 à 100 %)
//	3   1  réservé, à 0
//	4   4  heure, secondes Unix (uint32)
//	8   4  latitude × 10⁴ (int32), arrondie à ~11 m sur le téléphone
//	12  4  longitude × 10⁴ (int32)
//	16  2  cap en degrés (0 à 359), 0xFFFF si inconnu
//	18  32 clé publique Ed25519 du jour
//	50  64 signature Ed25519 de « zelo-evenement-v1 » suivi des octets 0 à 49
package evenement

import (
	"crypto/ed25519"
	"encoding/binary"
	"errors"
	"math"
	"time"
)

const (
	Version = 1
	Size    = 114
	// Domaine de la signature : une signature d'événement ne vaut pour rien d'autre.
	domain = "zelo-evenement-v1"
	// Écart toléré entre l'horloge du téléphone et celle du serveur.
	MaxSkew = 5 * time.Minute
	// Position envoyée au dix-millième de degré (~11 m) : assez pour placer une borne bloquée,
	// pas assez pour suivre une voiture au mètre.
	scale = 1e4
	// noHeading : cap inconnu (voiture arrêtée).
	noHeading = 0xFFFF
)

// Type : ce que la caméra a repéré. Jamais la police ni un radar (ADR 0003).
type Type uint8

const (
	Travaux      Type = 1
	PlaceLibre   Type = 2
	BorneBloquee Type = 3 // voiture garée sans câble sur une place de recharge
	Obstacle     Type = 4
)

func (t Type) Valid() bool { return t >= Travaux && t <= Obstacle }

// Event : un événement décodé et vérifié.
type Event struct {
	Type       Type
	Confidence float64 // 0 à 1
	At         time.Time
	Lat, Lon   float64
	Heading    int // -1 si inconnu
	Key        ed25519.PublicKey
}

var (
	ErrSize      = errors.New("événement : 114 octets attendus")
	ErrVersion   = errors.New("événement : version inconnue")
	ErrType      = errors.New("événement : type inconnu")
	ErrField     = errors.New("événement : champ hors limites")
	ErrSignature = errors.New("événement : signature invalide")
	ErrClock     = errors.New("événement : heure trop éloignée de celle du serveur")
)

// Sign construit un événement signé. Il sert aux tests et décrit ce que fait le téléphone.
func Sign(e Event, key ed25519.PrivateKey) []byte {
	b := make([]byte, Size)
	b[0] = Version
	b[1] = byte(e.Type)
	b[2] = byte(math.Round(e.Confidence * 255))
	binary.BigEndian.PutUint32(b[4:], uint32(e.At.Unix()))
	binary.BigEndian.PutUint32(b[8:], uint32(int32(math.Round(e.Lat*scale))))
	binary.BigEndian.PutUint32(b[12:], uint32(int32(math.Round(e.Lon*scale))))
	h := uint16(noHeading)
	if e.Heading >= 0 {
		h = uint16(e.Heading % 360)
	}
	binary.BigEndian.PutUint16(b[16:], h)
	copy(b[18:50], key.Public().(ed25519.PublicKey))
	copy(b[50:], ed25519.Sign(key, signed(b)))
	return b
}

// Parse vérifie et décode un événement reçu à l'heure now. La signature prouve seulement que
// l'événement vient du détenteur de la clé du jour et n'a pas été modifié ; qu'il s'agit d'un vrai
// téléphone dans une vraie voiture relève d'autres défenses (#126).
func Parse(b []byte, now time.Time) (Event, error) {
	if len(b) != Size {
		return Event{}, ErrSize
	}
	if b[0] != Version {
		return Event{}, ErrVersion
	}
	key := ed25519.PublicKey(b[18:50])
	if !ed25519.Verify(key, signed(b), b[50:]) {
		return Event{}, ErrSignature
	}
	e := Event{
		Type:       Type(b[1]),
		Confidence: float64(b[2]) / 255,
		At:         time.Unix(int64(binary.BigEndian.Uint32(b[4:])), 0),
		Lat:        float64(int32(binary.BigEndian.Uint32(b[8:]))) / scale,
		Lon:        float64(int32(binary.BigEndian.Uint32(b[12:]))) / scale,
		Heading:    int(binary.BigEndian.Uint16(b[16:])),
		Key:        append(ed25519.PublicKey(nil), key...),
	}
	if !e.Type.Valid() {
		return Event{}, ErrType
	}
	if e.Heading == noHeading {
		e.Heading = -1
	}
	if b[3] != 0 || e.Lat < -90 || e.Lat > 90 || e.Lon < -180 || e.Lon > 180 || e.Heading > 359 {
		return Event{}, ErrField
	}
	if d := now.Sub(e.At); d > MaxSkew || d < -MaxSkew {
		return Event{}, ErrClock
	}
	return e, nil
}

func signed(b []byte) []byte {
	return append([]byte(domain), b[:50]...)
}
