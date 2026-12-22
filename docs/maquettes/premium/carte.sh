#!/usr/bin/env bash
# Données brutes de carte.py. À lancer depuis le dossier de travail : ./carte.sh, puis python3 carte.py <dossier>.
#   IGN BD TOPO et LiDAR HD : Licence Ouverte 2.0. OpenStreetMap : ODbL.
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
# Hauteur au-dessus du sol, au pas de 1 m, par morceaux de 2 000 pixels au plus
python3 - <<'P'
import math, numpy as np, os, subprocess
for n, o, s, e, h in (('centre', 4.0195, 49.2440, 4.0405, 49.2625), ('sud', 3.9920, 49.2110, 4.0180, 49.2440)):
    w, l = round((e - o) * 72660), round((h - s) * 111240); kx, ky = math.ceil(w / 2000), math.ceil(l / 2000)
    for i in range(kx):
        for j in range(ky):
            f = f'mnh_{n}{i}{j}.npz'; a, b, c, d = o + (e - o) * i / kx, o + (e - o) * (i + 1) / kx, s + (h - s) * j / ky, s + (h - s) * (j + 1) / ky; W, H = round(w / kx), round(l / ky)
            if os.path.exists(f): continue
            subprocess.run(['curl', '-fsS', '-o', 't.bil', f'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=CRS:84&FORMAT=image/x-bil;bits=32&LAYERS=IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93&BBOX={a},{c},{b},{d}&WIDTH={W}&HEIGHT={H}'], check=True)
            np.savez_compressed(f, h=np.fromfile('t.bil', '<f4').reshape(H, W).astype('f2'), b=(a, c, b, d)); print(f, W, H)
P
