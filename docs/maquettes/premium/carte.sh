#!/usr/bin/env bash
# Données brutes de carte.py. À lancer depuis le dossier de travail : ./carte.sh, puis python3 carte.py <dossier>.
#   IGN BD TOPO : Licence Ouverte 2.0. OpenStreetMap : ODbL.
set -euo pipefail
mkdir -p ign && cd ign
W="https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature"
for zone in "a 4.0005,49.2262,4.0634,49.2806" "b 3.9850,49.2105,4.0200,49.2450"; do read -r nom B <<< "$zone"
  for t in batiment troncon_de_route zone_de_vegetation; do
    n=$(curl -fsS "$W&TYPENAMES=BDTOPO_V3:$t&RESULTTYPE=hits&BBOX=$B,CRS:84" | grep -o 'numberMatched="[0-9]*"' | grep -o '[0-9]*')
    for ((i = 0; i < n; i += 5000)); do f="$t-$nom$i.json"; [ -s "$f" ] || curl -fsS -m 180 -o "$f" "$W&OUTPUTFORMAT=application/json&TYPENAMES=BDTOPO_V3:$t&COUNT=5000&STARTINDEX=$i&SORTBY=cleabs&BBOX=$B,CRS:84"; done
    echo "$nom $t $n"
  done
done
[ -s osm.json ] || curl -fsS -m 90 -A "zelo-maquette/1.0" -o osm.json https://maps.mail.ru/osm/tools/overpass/api/interpreter --data-urlencode 'data=[out:json][timeout:60];node["highway"="crossing"](49.238,4.008,49.264,4.042);out;'
