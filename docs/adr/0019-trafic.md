# 0019. Trafic : les données publiques maintenant, les vitesses des utilisateurs plus tard

Statut : Acceptée le 12 décembre 2026, modifiée par la mesure de la couverture (#170) : vitesses Bison Futé reportées, flux des événements collecté
Date : 2026-11-30

## Contexte

Face à Waze, le trafic en direct est le seul point où Zelo perd clairement : dans le jury simulé de la revue de l'accueil (`docs/maquettes/accueil.html`), les fidèles de Waze, les VTC et les livreurs restent sur Waze pour cette seule raison. Waze et Google calculent le trafic à partir des vitesses envoyées par des millions de téléphones. Avec quelques dizaines d'utilisateurs à Reims, une rue ne serait mesurée que de temps en temps : la méthode ne marche qu'à partir de plusieurs voitures par tronçon toutes les quelques minutes.

Deux choses existent déjà :
- **Valhalla**, notre moteur d'itinéraires ([0009](0009-itineraires-valhalla.md)), prend en charge le trafic en direct et le trafic habituel dans toutes ses API, sauf le calcul multimodal ([documentation](https://valhalla.github.io/valhalla/mjolnir/historical_traffic)). Il lit des vitesses par tronçon dans un fichier `traffic.tar` qu'on peut mettre à jour sans le redémarrer.
- **Bison Futé** publie en open data l'état de circulation en temps réel du réseau national non concédé : vitesses moyennes et débits par station de comptage (`qtvDir.xml`), état du trafic autour des grandes agglomérations (Traficolor), et le référentiel des stations (`refDir.csv`), au format DATEX II, sous licence ouverte ([jeu de données](https://www.data.gouv.fr/datasets/626113a9e7a3010e25422e7f)). Il ne couvre ni les autoroutes concédées (A4) ni les rues de Reims.

L'API collecte déjà les fermetures de DiaLog (`internal/closure`), les prix des carburants, les bornes IRVE statiques et dynamiques, et la vigilance météo. Il ne lui manque que le trafic.

## Décision

1. **Maintenant : le trafic du réseau national.** Un paquet `internal/traffic` lit les vitesses DATEX II de Bison Futé toutes les 6 minutes, les rattache aux tronçons Valhalla des routes concernées (recalage par `trace_attributes`, comme la mémoire de la route) et les écrit dans `traffic.tar`. Les itinéraires tiennent alors compte des ralentissements sur ces axes, et l'app les colore sur le trajet.
2. **L'app dit d'où vient le trafic.** Trafic affiché seulement là où une mesure existe, avec son âge ; ailleurs, aucune couleur (jamais de « fluide » inventé).
3. **Plus tard : les vitesses des utilisateurs**, quand il y aura assez de voitures. Règles fixées dès maintenant :
   - le téléphone envoie une vitesse moyenne par tronçon, jamais un trajet ni une position brute ;
   - le serveur ne garde que des moyennes par tronçon et par tranche de 5 minutes, et n'affiche un tronçon que si au moins 5 voitures différentes y sont passées ;
   - les identifiants des téléphones changent chaque jour, pour qu'un trajet ne puisse pas être reconstitué ;
   - envoi désactivé par défaut, activé par l'utilisateur (RGPD, art. 25 ; voir #152).

## Conséquences

- Zelo a un premier trafic réel sans attendre de base d'utilisateurs, et la chaîne complète (collecte, recalage, Valhalla, affichage) est en place le jour où les vitesses des utilisateurs arrivent.
- Le volet « plus tard » est un vrai chantier pour les profils cyber : anonymisation, seuil de 5 voitures, résistance aux fausses vitesses envoyées en masse.
- Couverture autour de Reims : mesurée le 12 décembre 2026 (voir plus bas). **Aucune station** dans la Marne, l'Aisne ou les Ardennes : le point 1 n'apporte rien sur nos trajets.
- À surveiller : la fraîcheur du flux Bison Futé (servi en HTTP, sans garantie de disponibilité) ; si le flux manque, l'app retombe sur les temps de parcours sans trafic, et le dit.

## Mesure de la couverture, 12 décembre 2026 (#170)

Relevé fait avec `scripts/bison-fute-couverture.py` (bibliothèque standard, à relancer quand on veut).

| Flux | France | Marne, Aisne, Ardennes |
|---|---|---|
| `refDir.csv` (stations de comptage) | 1 191, dont 729 avec coordonnées | **0** |
| `qtvDir.xml` (vitesses et débits) | 1 191 stations publiées | **0** |
| `content.xml` (événements du réseau non concédé) | 302 enregistrements | **11** : RN31 vers Soissons (3), RN51 au nord de Reims, A34 vers Charleville (2), RN2 vers Laon, RN4 vers Vitry (4) |

- **Vitesses** : la DIR Est publie 72 stations, toutes en Meurthe-et-Moselle et en Moselle (codes `MZ?54`, `MZ?57`), et aucune n'a de coordonnées dans le référentiel. Ni la RN31, ni l'A34, ni la RN44 n'ont de station ouverte. Le trajet Reims–Bazancourt (routes départementales) et l'A4 (concédée à Sanef) ne sont de toute façon pas dans le périmètre.
- **Événements** : le flux couvre bien nos axes nationaux, avec des chantiers, des restrictions de voie et des fermetures, chacun avec une position et un numéro de route. Les trois enregistrements de la RN31 sont sur le trajet de référence Reims–Soissons.
- **Fraîcheur** : un seul relevé, sans valeur statistique. Les vitesses étaient mesurées 11 min avant le téléchargement (mise à jour toutes les 6 min) ; les événements étaient publiés depuis environ une heure. La disponibilité sur une semaine reste à mesurer, avec le même script lancé chaque heure.

### Ce que ça change (décidé le 12 décembre 2026)

1. Le point 1 de la décision (vitesses Bison Futé dans `traffic.tar`) **ne donne rien autour de Reims** : il est reporté jusqu'à ce que Zelo couvre un territoire avec des stations, ou jusqu'à ce que la DIR Est ouvre celles de Champagne-Ardenne.
2. On collecte à la place le **flux des événements** (`content.xml`, DATEX II, licence ouverte). Les chantiers et les fermetures des routes nationales rejoignent celles de DiaLog dans les itinéraires. Les accidents et les véhicules arrêtés alimentent l'alerte de #223, comme le prévoit sa case « sources ».
   - **Fait le 13 décembre 2026** (`internal/rrn`) : le flux est relu toutes les 10 min, et rien n'est plus servi après 1 h sans réponse (alerte `ZeloDonneesPerimees` à 30 min).
   - Les routes fermées excluent le début et la fin de leur tronçon des itinéraires, pas la ligne droite entre les deux, qui couperait d'autres routes dans les virages.
   - Tous les événements en cours sont servis par `GET /v1/road-events`.
   - Écartés, parce qu'ils ne concernent pas une voiture : limitations de vitesse temporaires, interdictions de doubler, restrictions de poids, déviations conseillées, et enregistrements suspendus.
3. Le trafic reste absent de la carte autour de Reims, et l'app ne dessine **aucune couleur** là où rien n'est mesuré (point 2, inchangé). Les vitesses des utilisateurs (point 3) deviennent la seule voie vers un vrai trafic local.
