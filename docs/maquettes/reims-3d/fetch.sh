#!/usr/bin/env bash
# Télécharge les données IGN brutes autour de la cathédrale de Reims (Licence Ouverte Etalab 2.0).
# À lancer depuis un dossier de travail vide ; les scripts de prep/ se lancent ensuite depuis ce même dossier.
#   mkdir travail && cd travail && ../fetch.sh && python ../prep/1_batiments_routes.py && ...
set -euo pipefail

BBOX=4.0270,49.2490,4.0410,49.2580   # lon/lat (CRS:84), environ 1 km²
WFS="https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&COUNT=5000&BBOX=$BBOX,CRS:84"
WMS="https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=CRS:84&FORMAT=image/x-bil;bits=32"
MNH="IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93"   # hauteur au-dessus du sol, LiDAR HD

mkdir -p dl
curl -fsS -o bat.json    "$WFS&TYPENAMES=BDTOPO_V3:batiment"
curl -fsS -o routes.json "$WFS&TYPENAMES=BDTOPO_V3:troncon_de_route"
for t in zone_de_vegetation surface_hydrographique terrain_de_sport; do
  curl -fsS -o "dl/$t.json" "$WFS&TYPENAMES=BDTOPO_V3:$t"
done
# Cathédrale et parvis au pas de 50 cm, puis toute la zone (arbres)
curl -fsS -o dl/mnh.bil   "$WMS&LAYERS=$MNH&BBOX=4.031798,49.252867,4.035101,49.254495&WIDTH=480&HEIGHT=360"
curl -fsS -o dl/mnh1m.bil "$WMS&LAYERS=$MNH&BBOX=$BBOX&WIDTH=2034&HEIGHT=1990"
echo "ok : bat.json, routes.json, dl/"
