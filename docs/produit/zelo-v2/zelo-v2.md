# Zelo V2 — refonte de A à Z

Sources : document de cadrage (82 p.), dépôt `cytrafps/zelo`, `board.md`, `competitors.md`, `offer.md`.

## Ce qui change, en une ligne

**V1** : une app qui combine carburant, bornes, stationnement et « ma voiture ». Roole Map le fait déjà, gratuitement et sans pub.
**V2** : le moteur qui dit si l'information est vraie. Il fusionne le flux officiel avec la preuve terrain, résiste à la triche et prédit l'état à l'arrivée. Il tourne sur une plateforme auto-hébergée haute disponibilité. L'app reste grand public et soignée : c'est la vitrine.

On ne repart pas de zéro. Le socle actuel (API Go, collecte, Valhalla, K3s GitOps, supervision) est la fondation de la V2.

## Ce que voit le conducteur (périmètre figé)

| Écran | Ce qui est nouveau | Alpha mai | Juin |
|---|---|---|---|
| Carte | Chaque borne et parking porte un badge de confiance : vérifié, douteux, inconnu | ✓ | |
| Fiche borne | Libre à 88 % à l'arrivée · vu il y a 6 min · 3 confirmations · prix avec ton badge | ✓ | prédiction par créneau |
| Arrivée | « Elle marche ? » en un geste ou à la voix ; après une charge : chargé ? puissance ? prix ? | ✓ | |
| Station | Économie nette du détour (à coder : annoncée « existe » jusqu'au 30/11, mais aucun code), statut prix vérifié | ✓ | |
| Ma voiture | Hors ligne, étage, place, photo du panneau lue sur le téléphone | ✓ | |
| Zone Reims | Règles, minuteur, alerte avant FPS | ✓ | preuve de stationnement signée |
| Parkings | Confiance sur les places restantes | | ✓ |

Coupé jusqu'après la soutenance : navigation complète, CarPlay, montres, widgets, profils métiers, mode voyage, zones de danger, probabilité de place en rue, Zébullo, modes vélo. Tout reste dans le cadrage, rien n'est perdu, mais rien de cela n'est démontré en juillet.

## Architecture

```
 Flux ouverts                       Terrain
 (prix carburant 10 min,            (confirmations, sessions de charge,
  IRVE dynamique 5 min,              relevés de l'équipe = vérité de référence)
  OSM, tarifs, DiaLog, GTFS-RT)            │
        │                                  │  attestation appareil + preuve de présence
        ▼                                  ▼
  Collecteurs Go (existants) ──►  NATS JetStream (cluster 3) : flux d'événements
                                   │                │
                                   ▼                ▼
                     Moteur de confiance (Go)    Anti-abus (Go/Python)
                     fusion bayésienne,          réputation, limite de débit,
                     décroissance dans le temps  détection de grappes de faux comptes
                                   │                │
                                   ▼                ▼
                     PostgreSQL + PostGIS + TimescaleDB (CloudNativePG, 3 instances)
                                   │
                     Prédiction (worker Python) : référence heure × jour,
                     puis gradient boosting ; évalué chaque nuit
                                   │
            API REST + WebSocket (existants) ──► App Expo + MapLibre (tuiles PMTiles maison)
                                   └──────────► Tableau public de justesse + tableau ville (web)
```

**Le moteur de confiance, simplement.** Pour chaque borne, une loi bêta : « libre » ou « pas libre ».
- Le statut officiel apporte un a priori, pondéré par la fiabilité historique de l'opérateur, qui se mesure.
- Chaque confirmation ajoute de l'évidence, pondérée par la réputation de l'appareil.
- Tout décroît avec le temps.
- On affiche la probabilité, l'âge et le nombre de preuves.

Le modèle est explicable au jury en une minute, testable unitairement, et il n'exige pas de masse critique : sans confirmation, il retombe sur le statut officiel corrigé par l'historique.

**À faire tout de suite.** Aujourd'hui, l'état IRVE toutes les 5 min est collecté mais pas historisé. Le stocker dès cette semaine dans TimescaleDB donne 5 mois d'historique pour entraîner la prédiction avant l'alpha. Chaque semaine perdue est une semaine de données en moins.

**Plateforme (évolution de l'existant)**
- K3s sur 3 VM Proxmox, plus un nœud cloud bon marché relié en WireGuard. La démo coupe un site entier, pas seulement un pod. Budget du nœud cloud à chiffrer.
- CloudNativePG (bascule automatique, PITR), NATS en cluster de 3, Valhalla en 2 répliques.
- GitOps (existant) : signature des images cosign, SBOM, scan Trivy en CI, politiques Kyverno.
- SLO écrits (disponibilité, latence p99 d'un signalement) avec budget d'erreur. Chaos test planifié. Reconstruction complète chronométrée depuis Git.
- Sauvegardes : pgBackRest + copie chiffrée hors site (existe en partie), restauration testée chaque mois.

## Les quatre lots

| Qui | Lot | Ce qui se montre au jury |
|---|---|---|
| **Toi (SRC)** | Plateforme : HA multi-site, CNPG, NATS, GitOps, SLO, chaos, reconstruction IaC, pipeline de données historisées | Un site coupé en direct ; temps de bascule ; reconstruction en x min |
| **Cyber 1** | Confiance des contributions : attestation (Play Integrity, App Attest), preuve de présence, réputation, détection de faux comptes ; red team de notre propre moteur | Une attaque de faux signalements jouée en direct et neutralisée |
| **Cyber 2** | Sécurité de la plateforme et vie privée : chaîne d'approvisionnement, secrets, Kyverno, pentest de l'API, agrégation H3, seuil de k-anonymat, rapport de pisteurs, RGPD | Rapport de pentest, zéro pisteur prouvé, données ville non réidentifiables |
| **Dev** | App (fiche confiance, arrivée, ma voiture, zone) et moteur de confiance | Le parcours conducteur sans coupure |

La prédiction (« IA appliquée », au programme du B3) est à attribuer en groupe : le dev pour le modèle, toi pour le pipeline de données.

## Les chiffres à produire (ce que le jury retiendra)

| Indicateur | Ce qu'il prouve |
|---|---|
| Part des statuts officiels faux à Reims, comparée aux relevés terrain | Le problème existe (à mesurer **avant décembre**) |
| Délai médian de correction d'un statut faux | Le moteur sert à quelque chose |
| Score de Brier de la prédiction, comparé à la référence naïve | L'IA apporte quelque chose |
| Part des faux signalements bloqués en red team | Le lot cyber tient |
| Disponibilité sur l'année, RTO et RPO mesurés | Le lot SRC tient |
| Latence p99 d'un signalement jusqu'aux clients | Le temps réel |
| Testeurs actifs et confirmations par semaine | L'usage réel |

## Calendrier contre la grille de l'école

| Jalon | Ce qu'on livre |
|---|---|
| **Séance 2 (déc.)** : rapport de 4 à 6 pages | Le pitch V2, l'état de l'art avec Roole Map nommé, la mesure des 20 bornes, l'architecture ci-dessus, les 4 lots, ce calendrier |
| Présentation d'avancement (8 + 5 min) | Moteur de confiance v1 sur les bornes de Reims, historique IRVE en base, premiers testeurs |
| **Alpha mai** (démo 8/20) | Parcours complet, anti-abus v1, tableau public, site coupé en direct |
| **Dry run juin** (démo 10/20, rapport ≥ 15 p.) | Prédiction, parkings, red team, chiffres de 5 mois |
| **Soutenance juillet** (coef 5, rapport ≥ 20 p.) | Les vrais chiffres de l'année, le retour d'expérience, les pannes réelles et ce qu'on en a tiré |

## Les 10 prochains jours

1. **Rendez-vous avec le prof** : 10 minutes, le socle qui tourne, puis le pitch V2. Sans son oui, on ne construit rien de plus.
2. **Relevés terrain** : 20 bornes de Reims, 2 passages par jour pendant une semaine, statut officiel noté à chaque passage. On obtient le premier chiffre, ou la preuve que l'angle ne tient pas.
3. **Historiser l'IRVE dynamique** (TimescaleDB) dès maintenant.
4. **Corriger le cadrage** : Roole Map dans la concurrence, retrait de « aucun acteur ne combine », source du chiffre « un quart des statuts erronés » à retrouver ou retirer.
5. **Maquettes HTML** des trois écrans clés (carte avec badges de confiance, fiche borne, arrivée) avant tout code d'interface.
