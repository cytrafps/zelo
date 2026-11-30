# Zelo face au marché, aspect par aspect

Notes sur 10, données le 30/11/2026. C'est un jugement, pas une mesure : il s'appuie sur les relevés des concurrents ([`zelo-v2/competitors.md`](zelo-v2/competitors.md), [`vision/competitors.md`](vision/competitors.md)) et sur l'[étude d'ABRP](zelo-v2/abrp.md). 0 signifie que l'aspect est absent. Zelo apparaît deux fois : ce qui existe aujourd'hui dans le dépôt (rien n'est mesuré sur la route, aucun utilisateur), et ce qu'il vaudrait si le MVP de fin février était livré.

| | Carburant | Recharge | Station­nement | Ma voiture | Guidage | Caméra | Confiance | Vie privée | Design | Maturité | Moyenne |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Zelo aujourd'hui** | 4 | 4 | 3 | 3 | 4 | 3 | 2 | 6 | 5 | 1 | **3,5** |
| **Zelo fin février (objectif)** | 7 | 8 | 6 | 7 | 5 | 6 | 8 | 9 | 8 | 3 | **6,7** |
| Roole Map | 8 | 7 | 7 | 7 | 7 | 0 | 3 | 6 | 7 | 8 | 6,0 |
| Google Maps | 5 | 6 | 4 | 5 | 10 | 0 | 4 | 2 | 8 | 10 | 5,4 |
| Waze | 6 | 4 | 3 | 4 | 9 | 0 | 4 | 3 | 6 | 10 | 4,9 |
| ABRP | 0 | 9 | 0 | 1 | 6 | 0 | 5 | 3 | 6 | 8 | 3,8 |
| Chargemap | 0 | 8 | 0 | 0 | 3 | 0 | 5 | 5 | 6 | 8 | 3,5 |
| EasyPark | 0 | 0 | 8 | 2 | 1 | 0 | 5 | 4 | 6 | 8 | 3,4 |
| Fuel Flash | 8 | 0 | 0 | 0 | 1 | 0 | 4 | 4 | 6 | 6 | 2,9 |
| Nexar | 0 | 0 | 0 | 0 | 1 | 7 | 4 | 2 | 6 | 6 | 2,6 |
| Navmii Dashcam | 0 | 0 | 0 | 0 | 1 | 5 | 1 | 7 | 3 | 2 | 1,9 |

**Ce que dit le tableau**

- La moyenne pénalise les apps spécialisées, qui ne cherchent pas à tout couvrir. Il faut lire Zelo colonne par colonne, contre le meilleur de chaque colonne.
- Aujourd'hui, Zelo est derrière Roole Map, Google Maps et Waze. Ses points faibles : la maturité (aucun utilisateur, aucune mesure), la confiance (le moteur, #158, n'est pas encore codé), « Ma voiture » (position et heure seulement) et la caméra (mesurée sur le prototype, jamais sur route, et le fil rouge n'est pas codé).
- **Notes corrigées le 30/11/2026** après l'inventaire des défauts, aspect par aspect : six notes de « Zelo aujourd'hui » baissent (carburant 6→4, recharge 5→4, stationnement 4→3, caméra 5→3, vie privée 9→6, design 6→5), aucune ne monte. La vie privée, par exemple, était notée sur l'intention : le dépôt n'a ni licence, ni politique de confidentialité, ni écran de consentement. L'objectif de fin février suppose ces manques comblés.
- Si le MVP est livré, Zelo passe devant Roole Map grâce à deux colonnes : **la confiance** (8, alors que le meilleur concurrent est à 5) et **la vie privée** (9). Ce sont ses vrais différenciateurs.
- Il ne faut pas se battre sur le guidage (Google 10, Waze 9) : Zelo renvoie vers Waze ou Maps. Ni sur la maturité : le jury jugera une preuve mesurée à Reims, pas une audience.
- La caméra seule ne se démarque pas (Nexar fait mieux en dashcam). Ce qui est unique, c'est de la relier aux bornes et aux places : ça se voit dans la colonne « Confiance ».
