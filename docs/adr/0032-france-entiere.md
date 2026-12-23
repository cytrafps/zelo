# 0032. Couvrir la France entière

Statut : Proposée le 23 décembre 2026 (#361)
Date : 2026-12-23

## Contexte

Zelo s'arrêtait au Grand Est et aux Hauts-de-France ([0012](0012-couverture-par-departement.md)). Dans les faits, il s'arrêtait même à Reims : les parkings, feux, aires et péages étaient demandés à Overpass un département après l'autre, et cet import n'aboutissait pas. Le 23 décembre, l'API en production ne rendait aucun parking à Strasbourg, à Lille ni à Amiens. Cent départements par jour sur un serveur public gratuit ne sont pas une option.

## Décision

**Tout ce qui vient d'OpenStreetMap est préparé une fois par semaine par la CI, pour tout le pays.** Le serveur ne fait que lire le résultat.
- Le graphe routier (`services/valhalla`) couvre la métropole, la Corse et les cinq départements d'outre-mer. Il reste embarqué dans l'image.
- Les parkings, feux et stops, aires, péages et lieux (`services/osm`) sont publiés en fichiers compressés dans la version GitHub `osm-france`. L'API les relit chaque jour et ne réimporte que ce qui a changé.
- `IMPORT_DEPARTEMENTS=france` désigne les 101 départements.

Les autres sources (carburants, bornes, rues fermées, routes nationales, ZFE, panneaux de vitesse) étaient déjà nationales : seul le filtre de zone les limitait.

## Conséquences

Mesuré le 23 décembre 2026, en CI et sur un poste de développement, pas encore sur le serveur :

| | France entière |
|---|---|
| Construction du graphe | 21 min sur un runner gratuit ; 4,5 Go sur le disque, plus 2 Go d'image compressée |
| Moteur d'itinéraires | 190 Mo de mémoire, Brest – Nice en 0,2 s |
| Extraction des données | 13 min, 64 Mo à télécharger par l'API |
| Parkings, feux et stops, aires, points de charge | 191 329, 895 117, 1 916, 181 805 |
| Restaurants, commerces et services | 792 863, trouvés en moins de 0,3 s |
| Import complet, toutes sources ensemble | 74 s, 474 Mo de mémoire au plus pour l'API |
| Base de données | environ 1 Go, sans l'historique des bornes |

- La mémoire de l'API passe de 512 à 768 Mo, le disque de la VM de 40 à 80 Go.
- Deux réglages de PostgreSQL et une requête ont dû changer : les feux le long d'un trajet de 1 000 km demandaient 7 s, ils en demandent 0,2 au plus. Les péages et les aires sont cherchés de la même façon, sur un tracé coupé en petits morceaux.
- Les limitations de vitesse et les kilomètres payants d'un long trajet sont relus par parts de 6 000 points. Valhalla refuse un tracé de plus de 16 000 points ou de 1 000 km, et relever ces limites le ferait planter : il suit le tracé par récursion et sa pile déborde vers 11 600 arêtes (Brest – Menton sans autoroute).
- L'historique des bornes ([0020](0020-historique-des-bornes.md)) écrirait de l'ordre de 100 Mo par jour : il est gardé 90 jours au lieu de 400.
- Restent propres à Reims : les horaires du tram et des bus, et les tarifs relevés des parkings du centre.
- Les prix exacts des péages couvrent Sanef, APRR, AREA et, d'après l'arrêté du 28 janvier 2026, l'A28 de Rouen à Alençon, les gares de l'A65 et les barrières de l'A63, de l'A150 et du viaduc de Millau. Vinci publie les siens en PDF, mais ses conditions interdisent de les reprendre : Zelo les estime d'après les kilomètres payants et la recette moyenne au kilomètre de chaque société, publiée par l'Autorité de régulation des transports. Sur 19 trajets au prix connu, l'erreur médiane est de 10 % et la plus forte de 24 % ; l'app écrit « environ » et ne s'en sert pas pour désigner l'itinéraire le moins cher. Pas d'estimation sur l'A13, l'A29 et l'A88 en Normandie, vers Chamonix ni en Maurienne, où elle serait fausse (#369).
