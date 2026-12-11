# Événement anonyme et signé de la caméra (#125)

Proposition du 11 décembre 2026. Ce que le téléphone envoie à la carte quand la caméra repère des travaux, une place libre, une borne bloquée ou un obstacle (ADR 0013). La lecture et la vérification côté serveur sont codées et testées dans `services/api/internal/evenement`. Le point d'entrée de l'API, qui stocke et confirme les événements, reste à faire dans #128.

## Ce que le format doit garantir

- **Ne rien dire de plus que nécessaire** : pas d'image, pas de trajet, pas d'identifiant durable. Seulement un type, un endroit arrondi à ~11 m, une heure et une confiance.
- **Ne pas pouvoir être modifié en route** : une signature couvre tous les champs.
- **Ne pas relier les jours entre eux** : la clé change chaque jour. Le serveur peut compter « un téléphone, une voix » dans la journée, mais ne peut pas relier lundi à mardi.
- **Rester petit** : un événement part sur un réseau mobile faible, souvent en roulant.

## Format : 114 octets, en gros boutiste

| Octets | Champ | Encodage |
|---:|---|---|
| 0 | version | `1` |
| 1 | type | `1` travaux, `2` place libre, `3` borne bloquée, `4` obstacle. **Jamais** police ni radar (ADR 0003) |
| 2 | confiance | 0 à 255, soit 0 à 100 % (sortie du détecteur) |
| 3 | réservé | `0`, sinon l'événement est refusé |
| 4–7 | heure | secondes Unix, `uint32` |
| 8–11 | latitude | degrés × 10⁴, `int32`, arrondie sur le téléphone (~11 m) |
| 12–15 | longitude | degrés × 10⁴, `int32` |
| 16–17 | cap | 0 à 359°, `0xFFFF` si inconnu (à l'arrêt) |
| 18–49 | clé publique du jour | Ed25519, 32 octets |
| 50–113 | signature | Ed25519 de `"zelo-evenement-v1"` suivi des octets 0 à 49 |

L'ADR 0013 annonçait 222 octets : c'était une estimation, avant le choix de l'algorithme. Avec Ed25519, le format tient en 114 octets.

### Pourquoi Ed25519

| | Ed25519 | ECDSA P-256 | HMAC |
|---|---|---|---|
| Clé publique / signature | 32 / 64 octets | 33 / ~72 octets (DER) | — / 32 octets |
| Signature déterministe | oui (pas de mauvais aléa possible) | non | oui |
| Le serveur peut vérifier sans connaître de secret | oui | oui | **non** : le serveur garderait la clé de chaque téléphone |
| Sur le Pixel 9a | Android Keystore depuis Android 13, ou `java.security` (Conscrypt) | Keystore matériel | — |
| En Go | `crypto/ed25519` (bibliothèque standard) | `crypto/ecdsa` | — |

P-256 est mieux géré par le matériel des vieux téléphones. Mais la démo tourne sur un Pixel 9a récent, et une signature de taille fixe et déterministe simplifie le format et les tests. Une signature prend environ 50 µs sur un téléphone récent, à comparer aux 15 images par seconde de la caméra : c'est négligeable.

### La clé du jour

- Le téléphone tire une nouvelle paire de clés à **minuit UTC**. Il garde la clé privée en mémoire ou dans le Keystore, puis l'oublie le lendemain.
- Le serveur refuse un événement signé par une clé déjà vue un **autre jour** (UTC). Il garde pour cela, pendant 2 jours, l'empreinte de chaque clé avec son jour.
- Dans la journée, la clé sert de « voix » : deux événements d'une même clé ne comptent que pour une voiture. Un événement est confirmé par une deuxième clé **et** un deuxième réseau (même règle que les signalements, `store/reports.go`).

## Défenses à la lecture (`Parse`)

| Attaque | Réponse | Test |
|---|---|---|
| Octet modifié en route | Signature invalide | `position modifiée`, `signature modifiée` |
| Type inventé (police…) | Refusé, liste fermée | `type police` |
| Rejeu plus tard | Refusé au-delà de ±5 min d'écart d'horloge | `rejoué 10 min après`, `venu du futur` |
| Rejeu dans les 5 min | Doublon (même clé, même type, même case) : **à faire dans #128** | — |
| Taille ou version inattendue | Refusé avant toute vérification coûteuse | `trop court`, `version` |

Ce que la signature **ne prouve pas** : qu'il y a un vrai téléphone dans une vraie voiture. Un script peut tirer mille clés par jour. C'est le sujet de #126 (attestation de l'appareil, preuve de passage) et du point M1 du [modèle de menace](modele-de-menace.md).

## Vecteur de test

Clé privée : la graine du test 1 de la RFC 8032, `9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60`. Événement : borne bloquée, confiance 0,82, le 11/12/2026 à 09:30:00 UTC, à 49,25368 N et 4,02976 E, cap 135°.

```
01 03 d1 00                                       version, type, confiance (209), réservé
6b 1b c2 98                                       1796981400 s
00 07 83 f9                                       492537  → 49,2537
00 00 9d 6a                                       40298   → 4,0298
00 87                                             135°
d7 5a 98 01 82 b1 0a b7 d5 4b fe d3 c9 64 07 3a   clé publique du jour
0e e1 72 f3 da a6 23 25 af 02 1a 68 f7 07 51 1a
cf d8 67 9b 25 20 6d eb ce 0f 50 05 7b 31 b5 91   signature
46 1a 8a 45 bc 10 c5 f7 6f 8c 21 f0 48 71 37 c1
b2 ae c6 0b 0e 08 75 ba 49 38 4a 3c 58 e0 ec 9f
a4 05 f5 88 b1 83 c1 fc 50 ef a0 3c 18 0d 51 05
```

Le code Kotlin du téléphone doit produire exactement ces 114 octets à partir de la même graine (`TestVector` dans `evenement_test.go`).
