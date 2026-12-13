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

**Mise à jour du 2 décembre 2026 : ce que les concurrents ont sorti en 2026** (les notes ne changent pas ; détails et sources dans [pistes-decembre-2026.md](pistes-decembre-2026.md))

- **Chargemap (juin 2026)** affiche « Dernière recharge il y a 12 heures » et les recharges récentes datées, réussies ou non. C'est notre « vue fonctionner il y a… », mais ces données ne viennent que des recharges faites avec son badge. Zelo croise le statut publié, les conducteurs et la caméra, et donne une probabilité et un nombre de preuves : la colonne « Confiance » reste notre avance. Chargemap s'est fait voler des données le 8 novembre 2026 (e-mails, téléphones, dates de naissance). Zelo ne demande pas de compte, ce qui renforce la colonne « Vie privée », à condition de publier la politique de confidentialité.
- **Google Maps (mars 2026)**, avec Immersive Navigation : 3D, voies, passages piétons, feux, stops, parking conseillé, entrée du bâtiment et côté de la rue. La vue 3D ne distingue donc plus Zelo. Ce qui le distingue : ce qui est vu par la caméra (vu, mémorisé, estimé) et les statuts vérifiés.
- **Waze (juillet 2026)** : itinéraires appris des trajets passés, recherche Gemini (« parking près de… », « carburant le moins cher »), mode « moins bavard », corrections de carte à la voix.
- **Roole Map (fin 2026)** : 1,5 million de téléchargements et 500 000 utilisateurs par mois (L'Automobile Magazine, 30/11/2026). Depuis avril, les conducteurs y font des signalements, contrôles compris. Zelo le fait aussi, sous forme de « zone de danger » sans position précise ([ADR 0027](../adr/0027-zones-de-danger.md)). Son planificateur électrique tient compte du relief et de la météo. Il promet une position gardée sur le téléphone et pas de publicité. Il ne recale pas l'état des bornes en temps réel, et la colonne « Confiance » reste donc notre avance.
- **Apple Plans (iOS 27, en France)** : guidage par voie, ZFE, et sur CarPlay, partage d'itinéraire et arrêts de recharge ([Apple](https://www.apple.com/ios/feature-availability/)). Plans n'est pas dans le tableau, car Zelo sort d'abord sur Android. C'est la barre du jour où il sortira sur iOS.

Détails et sources de ces deux points : [pistes-decembre-2026-2.md](pistes-decembre-2026-2.md).

**3 décembre 2026** : **Coyote** reste payant, 149,99 € par an et 89 € pendant le Black Friday 2026 ([L'Automobile Magazine](https://www.automobile-magazine.fr/toute-l-actualite/article/53901-black-friday-2026-coyote-baisse-le-prix-de-son-application-de-40)). Zelo est gratuit et sans compte. Les notes ne changent pas. Voir [pistes-decembre-2026-3.md](pistes-decembre-2026-3.md).
