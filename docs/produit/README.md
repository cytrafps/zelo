# Produit

## Zelo couvre tout le trajet : avant, pendant, après

Zelo accompagne le trajet du début à la fin. **Avant**, il aide à choisir où aller et où s'arrêter. **Pendant**, il voit la route par la caméra. **Après**, il aide à se garer, à recharger et à retrouver sa voiture.

Le fil qui relie les trois : ce que la caméra voit en roulant (une place libre, une borne bloquée) devient un statut vérifié et daté pour le conducteur suivant, avant et après son propre trajet.

Pour le MVP de fin février, le fil rouge se limite aux bornes : la caméra signale une borne bloquée (#164). Les places libres viennent après, avec le même circuit.

| | Ce que fait Zelo | Où c'est |
|---|---|---|
| **Avant** | Carburant au meilleur prix (mis à jour toutes les 10 min) ; l'économie nette du détour est prévue, pas encore codée. Bornes avec leur état et leur prix. Parkings et parkings relais. Jusqu'à trois itinéraires, avec l'heure d'arrivée marche comprise, les péages, la ZFE et les signalements sur le chemin. | API Go (`fuel`, `irve`, `parking`, `toll`, `zfe`, `vigilance`), Valhalla, écrans carte et aperçu du trajet. Statuts vérifiés : [`zelo-v2/`](zelo-v2/zelo-v2.md) |
| **Pendant** | Guidage GPS recalé sur la route. Vue 3D façon Tesla des voitures, piétons, feux et lignes vus par la caméra. Limitations et panneaux (dans le prototype Zelo Mesure, pas encore dans l'app). Mémoire de la route quand on voit mal ([ADR 0018](../adr/0018-memoire-de-la-route.md)). Consigne de file en bonus. Signalements en temps réel. | Module natif `zelo-vision`, prototype `prototypes/mesure-vision`, [ADR 0013](../adr/0013-vision-embarquee.md) à 0018 |
| **Après** | Le stationnement est proposé avant d'arriver, puis la voiture est enregistrée au parking (étage, place, hors ligne) et le trajet continue à pied. Minuteur et règles de la zone. Retour sur la borne (« elle marche ? »). Retrouver sa voiture. | Écrans guidage et « Ma voiture », `use-parked-car`, `use-parking-memory`. Badges de confiance : [`zelo-v2/`](zelo-v2/zelo-v2.md) |

Rien de la V1 n'est abandonné : le carburant, les bornes, le stationnement et « Ma voiture » restent dans le code et dans l'app. La caméra ne les remplace pas, elle les rend plus fiables. C'est elle qui répond au refus du prof (« trop classique ») : les autres apps affichent ce que déclarent les opérateurs, Zelo vérifie sur le terrain.

## La caméra en détail

Un téléphone fixé derrière le rétroviseur voit la route, puis guide et prévient. Il ne conduit jamais. La décision est décrite dans l'[ADR 0013](../adr/0013-vision-embarquee.md) et les maquettes sont dans [`docs/maquettes`](../maquettes/README.md).

| Brique | Version 1 (le téléphone seul) | Plus tard |
|---|---|---|
| Voir | Voitures, piétons, feux, lignes, travaux, places libres, bornes bloquées | Angles morts et arrière avec 2 à 3 caméras et un boîtier embarqué (environ 300 à 400 €) |
| Guider | GPS temps réel avec Valhalla, recalage sur la route, voie détectée par la caméra | Android Auto, puis Android Automotive |
| Prévenir | Véhicule devant qui freine, feu passé au vert, limitation, zones de danger légales | Animaux sauvages la nuit |
| Partager | Événements anonymes signés, confirmés par une deuxième voiture, avec expiration | Données de la voiture en lecture seule (OBD, CAN) |

## Le cœur du pendant : la mémoire de la route

La nuit ou dans le brouillard, Zelo réaffiche les lignes et les voies déjà vues par temps clair sur tes trajets, avec leur âge, et dit toujours si ce qu'il montre est *vu*, *mémorisé* ou *estimé*. En bonus, il s'en sert pour dire la bonne file. Décision : [ADR 0018](../adr/0018-memoire-de-la-route.md).

## Dossiers

- [`idees-camera/`](idees-camera/) : 5 idées passées dans l'analyse des concurrents, l'offre et le comité (mémoire de la route, feux, replay signé, guidage humain, carte qui se corrige).
- [`guidage-humain/`](guidage-humain/) : le guidage humain seul repassé devant les trois outils, et pourquoi la mémoire de la route l'emporte.
- [`revue-ux.md`](revue-ux.md) : revue des maquettes, problèmes classés et priorités.
- [`comparatif.md`](comparatif.md) : Zelo face au marché, noté sur 10 aspect par aspect.
- [`sources-parkings-vehicules.md`](sources-parkings-vehicules.md) : quelles données pour les parkings (hauteur, tarifs, places libres) et pour les dimensions des véhicules ; notes de recherche dans [`recherches/`](recherches/), décision dans l'[ADR 0024](../adr/0024-dimensions-vehicules-et-sources-parkings.md).
- [`jury/`](jury/) : jurys simulés de 1 000 profils par maquette (composition, notes, défauts).
- [`benchmark-roole-map.md`](benchmark-roole-map.md) : Roole Map passé au crible (captures du 1er décembre 2026), tarif réel d'Erlon.
- [`pistes-decembre-2026.md`](pistes-decembre-2026.md) : pistes de la recherche du 2 décembre 2026 (ruptures de carburant, base IRVE v3, stationnement de Reims, panneaux de vitesse, alertes de secours), avec leurs PR et tickets.
- [`pistes-decembre-2026-2.md`](pistes-decembre-2026-2.md) : la 2ᵉ recherche du même jour (puce d'IA du Pixel, YOLO26, carte inclinée, Valhalla, Go 1.27, PostgreSQL 18, Roole Map, Apple Plans), avec leurs PR et tickets.
- [`pistes-decembre-2026-3.md`](pistes-decembre-2026-3.md) : la 3ᵉ recherche, du 3 décembre (chauffe et nuit dans Zelo Mesure, barre d'outils Material 3, OpenFreeMap, MLT, CNIL, Coyote), avec ses PR et tickets.
- [`zelo-v2/`](zelo-v2/) : l'avant et l'après (dont l'[étude d'ABRP](zelo-v2/abrp.md) et les [sources du stationnement payant à Reims](zelo-v2/stationnement-reims.md)), c'est-à-dire carburant, bornes, stationnement et « Ma voiture » avec des statuts vérifiés et datés (moteur de confiance, architecture, lots, indicateurs).
- [`vision/`](vision/) : le pendant, avec l'idée, la [feuille de route de la « Tesla maison » complète](vision/feuille-de-route.md) (caméras, créneau, place, état de la voiture), le comité des trois lentilles, les concurrents (Navmii, Nexar, comma.ai, Mobileye…), l'offre, le pitch et le [plan de test sur Pixel 9a](vision/test-pixel9a.md).
- [`lieux-et-horaires.md`](lieux-et-horaires.md) : toutes les sources de lieux et d'horaires pour la France (bases ouvertes, API payantes, open data, avis), avec licences, coûts et un plan en 4 étapes.

Ces documents datent de novembre 2026. Les chiffres sur les concurrents sont sourcés dans les fichiers `competitors.md`.
