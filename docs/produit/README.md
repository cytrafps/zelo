# Produit

## La direction retenue : la vue Tesla sur n'importe quelle voiture

Un téléphone fixé derrière le rétroviseur voit la route, puis guide et prévient. Il ne conduit jamais. La décision est décrite dans l'[ADR 0013](../adr/0013-vision-embarquee.md) et la maquette est dans [`docs/maquettes`](../maquettes/README.md).

| Brique | Version 1 (le téléphone seul) | Plus tard |
|---|---|---|
| Voir | Voitures, piétons, feux, lignes, travaux, places libres, bornes bloquées | Angles morts et arrière avec 2 à 3 caméras et un boîtier embarqué (environ 300 à 400 €) |
| Guider | GPS temps réel avec Valhalla, recalage sur la route, voie détectée par la caméra | Android Auto, puis Android Automotive |
| Prévenir | Véhicule devant qui freine, feu passé au vert, limitation, zones de danger légales | Animaux sauvages la nuit |
| Partager | Événements anonymes signés, confirmés par une deuxième voiture, avec expiration | Données de la voiture en lecture seule (OBD, CAN) |

## Le cœur retenu : la mémoire de la route

La nuit ou dans le brouillard, Zelo réaffiche les lignes et les voies déjà vues par temps clair sur tes trajets, avec leur âge, et dit toujours si ce qu'il montre est *vu*, *mémorisé* ou *estimé*. En bonus, il s'en sert pour dire la bonne file. Décision : [ADR 0018](../adr/0018-memoire-de-la-route.md).

## Dossiers

- [`idees-camera/`](idees-camera/) : 5 idées passées dans l'analyse des concurrents, l'offre et le comité (mémoire de la route, feux, replay signé, guidage humain, carte qui se corrige).
- [`guidage-humain/`](guidage-humain/) : le guidage humain seul repassé devant les trois outils, et pourquoi la mémoire de la route l'emporte.
- [`revue-ux.md`](revue-ux.md) : revue des maquettes, problèmes classés et priorités.
- [`vision/`](vision/) : idée, [feuille de route de la « Tesla maison » complète](vision/feuille-de-route.md) (caméras, créneau, place, état de la voiture), comité des trois lentilles, concurrents (Navmii, Nexar, comma.ai, Mobileye…), offre, pitch et [plan de test sur Pixel 9a](vision/test-pixel9a.md).
- [`zelo-v2/`](zelo-v2/) : la refonte de Zelo « fin de trajet » (moteur de confiance, architecture, lots, indicateurs). Son socle reste la couche carte et données.

Ces documents datent de novembre 2026. Les chiffres sur les concurrents sont sourcés dans les fichiers `competitors.md`.
