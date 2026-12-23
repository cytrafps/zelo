# 0012. Couvrir le Grand Est et les Hauts-de-France, découpés par département

Statut : Remplacée par la [0032](0032-france-entiere.md)
Date : 2026-11-29

## Contexte

L'équipe roule hors de la Marne (Soissons, dans l'Aisne, et au-delà). Le graphe routier et les imports OSM s'arrêtaient à la Marne ([0009](0009-itineraires-valhalla.md)). Une simple boîte autour des deux régions déborderait sur l'Île-de-France, la Belgique, le Luxembourg et l'Allemagne : des milliers de bornes, parkings et feux hors zone à importer et à rafraîchir pour rien.

## Décision

La zone couverte se décrit par une liste de départements (`IMPORT_DEPARTEMENTS`, codes INSEE). Les bornes sont gardées selon le code de leur commune ; parkings, feux, aires et péages sont importés département par département, sur leur contour administratif OSM (une requête Overpass par département, résultats fusionnés sans doublon). Le graphe Valhalla est construit à partir des cinq extraits Geofabrik qui couvrent les deux régions (Alsace, Champagne-Ardenne, Lorraine, Nord-Pas-de-Calais, Picardie). `IMPORT_BBOX` reste pour les flux sans département (rues fermées, ZFE) et comme repli.

## Conséquences

- Environ 720 Mo d'extraits au lieu d'un seul département : temps de construction du graphe, mémoire de Valhalla et taille de l'image sont à mesurer au premier lancement. Repli prévu : `EXTRACTS="champagne-ardenne picardie"`.
- 15 requêtes Overpass par import au lieu d'une, sur l'instance publique : à remplacer par une instance dédiée, ou par une extraction depuis les fichiers du graphe.
- Ajouter une région = ajouter des codes de département et un extrait, sans toucher au code.
- La vigilance météo suit le département du point demandé (contours IGN embarqués, `internal/departement`, #361) ; `VIGILANCE_DEPARTMENT` n'existe plus.
- 21/12/2026 : zone confirmée pour la démo. La VM Compose (`infra/compose.yaml`) sert désormais la même zone que le cluster, avec l'image Valhalla construite en CI au lieu d'un graphe de la Marne construit au démarrage. `GET /v1/zone` et l'erreur `hors_zone` des itinéraires disent à l'app où Zelo s'arrête (`ZONE_NOM`).
