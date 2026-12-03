# Pistes pour améliorer Zelo — 3ᵉ recherche (3 décembre 2026)

Cette recherche fait suite aux [deux du 2 décembre](pistes-decembre-2026.md) ([la 2ᵉ](pistes-decembre-2026-2.md)), sans en reprendre les pistes. Les sources ont été vérifiées le 03/12/2026. **Toutes les pistes sont validées par Luka.**

Déjà en place, donc écarté :
- le géocodage passe déjà par la Géoplateforme de l'IGN, avec l'autocomplétion ;
- la base nationale des lieux de stationnement est déjà lue par `internal/parking` ;
- Car App Library : la 1.8 n'est qu'en RC (26/08/2026), on reste sur la 1.7.0.

| Piste | Où | État |
|---|---|---|
| **Chauffe** : sur le Pixel 9a, la marge thermique monte de 0,67 à 0,81 en 4 min. Une cadence « Auto » descend avant le bridage, avec l'indice de performance d'Android (ADPF). | Zelo Mesure | #248, à mesurer |
| **Nuit** : Low Light Boost (Android 15) éclaircit le flux en continu. À essayer de nuit, et Zelo affiche quand l'image est éclaircie. | Zelo Mesure | #248, à mesurer |
| **Calques** : la barre d'outils flottante de Material 3 Expressive, native dans Expo UI (SDK 58), est faite pour « les calques d'une carte ». | accueil Android | #247 (maquette d'abord) |
| **OpenFreeMap** : sans garantie, peut s'arrêter sans préavis ; hors ligne, 3 000 tuiles et 50 Mo par zone, avec un User-Agent propre à l'app. | app ; cluster | #249 (User-Agent) ; [note sur #237](https://github.com/cytrafps/zelo/issues/237#issuecomment-7375314132) (auto-hébergement) |
| **MapLibre Tile (MLT)** : jusqu'à 6 fois plus compact, déjà lu par MapLibre ; pas encore servi par Martin. | tuiles | [note sur #229](https://github.com/cytrafps/zelo/issues/229#issuecomment-7375314565) |
| **CNIL** : recommandation du 30/06/2026 sur la localisation des véhicules connectés, et fiche du 07/07/2026 sur la géolocalisation des applis mobiles. Elles cadrent la politique de confidentialité et le consentement qui manquent. | vie privée | #246 |
| **Coyote** : 149,99 € par an (89 € au Black Friday 2026). | concurrence | [comparatif](comparatif.md) |

## Sources

- Chauffe : [API thermique d'Android](https://developer.android.com/games/optimize/adpf/thermal), [mesures sur le Pixel 9a](../../prototypes/mesure-vision/resultats/README.md).
- Nuit : [Low Light Boost](https://developer.android.com/media/camera/lowlight/low-light-boost-ae).
- Calques : [Expo UI `HorizontalFloatingToolbar`](https://docs.expo.dev/versions/latest/sdk/ui/jetpack-compose/horizontalfloatingtoolbar/), [barres d'outils Material 3](https://m3.material.io/components/toolbars/overview).
- OpenFreeMap : [conditions](https://openfreemap.org/tos/), [auto-hébergement](https://github.com/hyperknot/openfreemap/blob/main/docs/self_hosting.md).
- MLT : [annonce MapLibre](https://maplibre.org/news/2026-01-23-mlt-release/), [feuille de route de Martin](https://maplibre.org/roadmap/martin-tile-server/).
- CNIL : [recommandation](https://www.cnil.fr/fr/recommandation-vehicules-connectes-localisation), [fiche applications mobiles](https://www.cnil.fr/fr/geolocalisation-applications-mobiles-quelles-regles).
- Coyote : [L'Automobile Magazine](https://www.automobile-magazine.fr/toute-l-actualite/article/53901-black-friday-2026-coyote-baisse-le-prix-de-son-application-de-40).
