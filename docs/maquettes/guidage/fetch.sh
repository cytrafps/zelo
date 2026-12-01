#!/usr/bin/env bash
# Données du guidage, de la cathédrale à Opéraims.
#   IGN BD TOPO (Licence Ouverte Etalab 2.0) : bâtiments avec hauteur, tronçons de route, végétation.
#   OpenStreetMap (ODbL, © les contributeurs OpenStreetMap) : voies, sens uniques, limitations,
#   passages piétons, stops, cédez-le-passage, feux.
#   cd docs/maquettes/guidage && ./fetch.sh && python3 prep_guidage.py ign trajet.json && python3 build.py
set -euo pipefail
BBOX=4.0215,49.2490,4.0315,49.2590   # lon/lat (CRS:84)
WFS="https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&COUNT=5000&BBOX=$BBOX,CRS:84"
mkdir -p ign
curl -fsS -o ign/bat0.json "$WFS&TYPENAMES=BDTOPO_V3:batiment&PROPERTYNAME=geometrie,hauteur,nature"
curl -fsS -o ign/routes.json "$WFS&TYPENAMES=BDTOPO_V3:troncon_de_route"
curl -fsS -o ign/veg.json "$WFS&TYPENAMES=BDTOPO_V3:zone_de_vegetation"
# Overpass : le serveur principal est souvent saturé, on essaie aussi un miroir
Q='[out:json][timeout:60];(node["highway"~"crossing|traffic_signals|stop|give_way"](49.2490,4.0215,49.2590,4.0315);node["crossing"](49.2490,4.0215,49.2590,4.0315);way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|service|trunk)"](49.2490,4.0215,49.2590,4.0315););out tags geom;'
for srv in https://overpass-api.de/api/interpreter https://maps.mail.ru/osm/tools/overpass/api/interpreter; do
  curl -fsS -m 120 -o ign/osm.json --data-urlencode "data=$Q" "$srv" && break
done
echo "ok : ign/"
