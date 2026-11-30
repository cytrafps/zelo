#!/usr/bin/env bash
# Télécharge les données IGN BD TOPO autour d'Opéraims et de la cathédrale (Licence Ouverte Etalab 2.0).
#   cd docs/maquettes/apercu && ./fetch.sh && python3 prep_carte.py ign && python3 build.py
set -euo pipefail
BBOX=4.0150,49.2500,4.0420,49.2650   # lon/lat (CRS:84)
WFS="https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&COUNT=5000&BBOX=$BBOX,CRS:84"
mkdir -p ign
curl -fsS -o ign/routes.json "$WFS&TYPENAMES=BDTOPO_V3:troncon_de_route"
for i in 0 5000; do curl -fsS -o "ign/bat$i.json" "$WFS&TYPENAMES=BDTOPO_V3:batiment&STARTINDEX=$i&PROPERTYNAME=geometrie"; done
for t in zone_de_vegetation surface_hydrographique; do curl -fsS -o "ign/$t.json" "$WFS&TYPENAMES=BDTOPO_V3:$t"; done
echo "ok : ign/"
