# Pistes pour améliorer Zelo — 2ᵉ recherche du 2 décembre 2026

Cette recherche, faite le même jour que [la première](pistes-decembre-2026.md), porte sur le design, les performances, l'API et la concurrence, sans en reprendre les pistes. Les sources ont été vérifiées le 02/12/2026. **Toutes les pistes sont validées par Luka.** Chacune renvoie à la PR ou au ticket qui la porte.

## Vision et performances

| Piste | Où | État |
|---|---|---|
| **La puce d'IA du Pixel n'est pas accessible** : le service EdgeTPU refuse les apps qui ne sont pas sur sa liste. LiteRT bascule alors en silence sur le GPU, avec le modèle int8. Les mesures « Puce d'IA » de Zelo Mesure étaient donc fausses. | `Detecteur.kt`, [ADR 0014](../adr/0014-chaine-de-vision-native.md) | #226 |
| **YOLO26n** : sortie sans NMS `(1, 300, 6)` en float et w8a32, 15,9 ms sur le GPU d'un Galaxy S26. Entrée en NCHW. La même famille a des modèles de profondeur et de segmentation. | `Detecteur.kt` | #227 |
| **Brouillard synthétique Clear2Fog** : avec des densités mélangées, 75 % des données valent 100 % à densité fixe. Pour l'affinage sur du vrai brouillard, prendre un taux d'apprentissage multiplié par 10. | réentraînement | [commentaire sur #139](https://github.com/cytrafps/zelo/issues/139#issuecomment-7349429207) |

Sources :
- puce d'IA et YOLO26 : [export LiteRT d'Ultralytics](https://docs.ultralytics.com/integrations/litert), [YOLO26](https://docs.ultralytics.com/models/yolo26) ;
- brouillard : [Clear2Fog, arXiv 2605.12608](https://arxiv.org/abs/2605.12608).

## Design

| Piste | Où | État |
|---|---|---|
| **Carte inclinée au-delà de 60°** : MapLibre Android plafonne à 60°. La PR qui monte à 85° est ouverte, mais pas fusionnée. On garde 60° et on prépare une maquette « horizon ». | maquettes du guidage | #228 |
| **Apple Plans, iOS 27, en France** : guidage par voie, ZFE, et sur CarPlay, partage d'itinéraire et arrêts de recharge. C'est la barre le jour où Zelo sort sur iOS. | [comparatif](comparatif.md) | noté |
| **Expo** : le SDK 59 n'existe qu'en canary (27/11). On reste sur le SDK 58 jusqu'au MVP. Expo UI (Compose et SwiftUI) est stable depuis le SDK 56. | `apps/mobile` | décision : rien à faire avant mars |

Sources :
- carte : [maplibre-native#4962](https://github.com/maplibre/maplibre-native/pull/4962), issues [#1909](https://github.com/maplibre/maplibre-native/issues/1909) et [#4530](https://github.com/maplibre/maplibre-native/issues/4530) ;
- Apple Plans : [disponibilité des fonctions d'iOS](https://www.apple.com/ios/feature-availability/).

## API et serveur

| Piste | Où | État |
|---|---|---|
| **Valhalla** : la version servie n'était pas connue, et le graphe était construit par une autre image que celle du service. Passage à la 3.9.3, épinglée par tag et empreinte. | `services/valhalla` | #230 |
| **Go 1.27** : `encoding/json` tourne sur la v2 (lecture plus rapide sans rien changer) ; `testing/synctest` pour tester le code qui dépend de l'heure. | `services/api` | #229, après le MVP |
| **PostgreSQL 18** : lectures asynchrones, jusqu'à 3 fois plus rapides à froid. | base | #229, après le MVP |
| **Tuiles vectorielles** (Martin sur PostGIS) au lieu de listes GeoJSON. Utile à l'échelle de la France, pas pour Reims. | API | #229, à décider avant d'ouvrir le Grand Est |

Sources : [Valhalla](https://github.com/valhalla/valhalla/releases), [Go 1.27](https://go.dev/blog/go1.27), [PostgreSQL 18](https://www.postgresql.org/about/news/postgresql-18-released-3142/).

## Concurrence

**Roole Map** est le vrai rival français ([comparatif](comparatif.md)) :
- 1,5 million de téléchargements et 500 000 utilisateurs par mois (L'Automobile Magazine, 30/11/2026) ;
- signalements des conducteurs depuis avril 2026, contrôles compris. Zelo les propose en « zone de danger » sans position précise ([ADR 0027](../adr/0027-zones-de-danger.md)) ;
- planificateur pour voitures électriques qui tient compte du relief et de la météo ;
- promet que la position reste sur le téléphone, sans publicité ;
- **ne recale pas l'état des bornes en temps réel**.

La différence de Zelo reste les statuts vérifiés et la caméra. Sur la vie privée, Zelo fait jeu égal avec Roole Map, à condition de publier sa politique de confidentialité.
