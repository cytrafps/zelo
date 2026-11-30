# Concurrents — couche caméra de Zelo

Relevé du 29/11/2026, sources publiques uniquement (liens dans `competitors.csv`). La concurrence sur le socle (Roole Map, Chargemap, Waze, Google) est dans `../founder-zelo/founder/competitors.md`.

## Le tableau (du plus direct au plus lointain)

| Acteur | Ce qu'il fait avec la caméra | Prix | Limite pour nous |
|---|---|---|---|
| **Navmii AI Dashcam** | Dashcam en boucle, lecture des panneaux de vitesse, alerte de collision avant (Android) | Gratuit, sans pub | 3,1/5 sur 8 avis (App Store US) ; ne fait ni carte, ni places, ni bornes |
| **Nexar** | Dashcam communautaire, reconstitution d'accident ; floute visages et plaques sur l'appareil avant d'envoyer ses données routières, mais garde les plaques dans les rapports d'accident | App gratuite + dashcams payantes | Américain ; vidéos stockées dans son cloud (fuite de plus de 130 To en 2025) |
| **Apps dashcam simples** (Smart Dash Cam, DashCam Recorder PiP, Car Camera Recorder…) | Enregistrement avec GPS et vitesse | Gratuit à 2,99 $/mois | Pas d'IA utile au conducteur |
| **Garmin Dash Cam X210** | Dashcam matérielle avec app | 243,63 € | Matériel à acheter |
| **ParkMaster** (recherche, 2017) | Compte les voitures garées vues par la caméra du téléphone, base temps réel des places libres | — | Prototype académique : la preuve que l'idée « places libres par caméra » marche |
| **Co-Park** | Places de rue libres « détectées automatiquement depuis la communauté » | Gratuit | États-Unis ; méthode de détection non précisée |
| **SpotAngels** | Places, règles, rappels de nettoyage, carburant | Gratuit + achats | États-Unis ; signalements manuels |
| **Upciti + PayByPhone** | Capteurs IA fixes en hauteur | Gratuit pour l'usager | Paris, en expérimentation ; demande d'installer des capteurs |
| **Electra** | Teste la détection des places « occupées » sur ses propres stations | — | Son seul réseau |
| **Tesla Reality View** | Vue drone générée par IA | Option FSD | Référence visuelle, pas un concurrent |

## Prix

- **Dashcam sur téléphone** : de gratuit (Navmii) à environ 3 $ par mois.
- **Dashcam matérielle** : environ 240 € pour la Garmin X210.
- **Places et bornes** : gratuit pour le conducteur.

Zelo reste gratuit.

## Positionnement

Axe horizontal : ce que la caméra produit (des images pour soi → une information pour tous).
Axe vertical : la vie privée (lit les plaques → aucune image ne sort).

```
 aucune image ne sort
        ▲
        │  Navmii, apps dashcam                       ○ zone libre
        │  (vidéo locale, pour soi)                   (information pour tous,
        │                                              sans image)
        │                     Upciti (capteurs fixes)
        │                     Co-Park, ParkMaster
        │
        │                                   Nexar (cloud, floute)
 plaques └──────────────────────────────────────────────►
         images pour soi                 information pour tous
```

## Les plaintes, classées

1. **Fluidité et chauffe des dashcams sur téléphone.** Peu d'avis, donc à lire comme un signal faible :
   - Navmii : l'image saccade, comme si la cadence ne suivait pas, et elle clignote en bleu à la résolution maximale ;
   - un autre utilisateur signale que la dernière vidéo n'est pas sauvegardée.
   C'est exactement le risque du test sur le Pixel 9a.
2. **Bornes bloquées par des voitures qui ne chargent pas.** Il y a peu de chiffres, mais beaucoup de témoignages. L'Argus cite un quart de bornes inutilisables, en panne ou occupées par un véhicule simplement garé. Electra teste une détection sur ses propres places. Aucune app grand public ne le détecte.
3. **Vie privée.** Nexar floute désormais visages et plaques sur l'appareil avant d'envoyer ses données routières ([getnexar.com](https://www.getnexar.com/EN-US)), mais il stocke des vidéos dans son cloud : une fuite de plus de 130 To a été révélée en 2025 ([Malwarebytes](https://www.malwarebytes.com/es/blog/news/2025/09/nexar-dashcam-video-database-hacked)). Zelo n'envoie aucune image. Pour toute vidéo publiée, la loi française impose le floutage (voir le board).
4. **Fonctions de base manquantes** (Navmii) : pas de surveillance au parking, peu de vision de nuit, pas d'itinéraire affiché.

## Le trou

1. **Personne ne détecte une borne bloquée en passant devant.** Electra le teste seulement sur son propre réseau. Les applis de places libres par caméra existent en recherche (ParkMaster) ou aux États-Unis (Co-Park), mais aucune ne fait les bornes, ni la France.
2. **Personne ne relie la caméra à la navigation et à la confiance.** Chez les autres, la vidéo sert seulement au conducteur. Chez Zelo, la caméra produit une information datée et fiable, utile à tous, et aucune image ne sort du téléphone.
3. **Personne n'a une vue 3D façon Tesla sur téléphone.** Tesla la réserve à ses voitures équipées du dernier matériel.

En une phrase pour le jury : *les dashcams filment pour toi, Zelo regarde pour tout le monde, sans jamais garder une image.*

## La menace

- **Roole Map**, qui a déjà l'audience et les bornes, pourrait ajouter une détection par caméra. Rien ne l'annonce.
- **Navmii ou Nexar** pourraient ajouter les places libres. Nexar a le réseau de caméras, mais pas en France.
- **Electra** pourrait généraliser sa détection de places occupées, mais seulement sur ses stations.

La défense la plus réaliste pour un projet d'école : l'historique des détections à Reims, et une précision mesurée et publiée.
