#!/usr/bin/env bash
# Extraits d'OpenStreetMap de la France entière pour l'API (parkings, feux et stops, aires, péages, lieux).
#   ./extraire.sh [dossier de sortie] [dossier de travail]   (par défaut ./sortie et ./travail)
# Télécharge les fichiers de Geofabrik (environ 5 Go), les filtre avec osmium-tool, puis écrit un fichier par thème.
# Utilisé par la CI chaque semaine : l'API ne demande plus rien à Overpass, qui ne sert pas un pays entier.
# EXTRACTS : fichiers à lire, chemins sous europe/ (essai rapide : EXTRACTS="france/champagne-ardenne").
set -euo pipefail

BASE=https://download.geofabrik.de/europe
EXTRACTS=${EXTRACTS:-france france/guadeloupe france/guyane france/martinique france/mayotte france/reunion}
ICI=$(cd "$(dirname "$0")" && pwd)
OUT=$(realpath -m "${1:-sortie}")
TRAVAIL=$(realpath -m "${2:-travail}")
mkdir -p "$OUT" "$TRAVAIL"

: > "$OUT/etat.txt"
filtres=()
for r in $EXTRACTS; do
  nom=$(basename "$r")
  # Toujours le même nom : chaque fichier remplace le précédent, il n'y en a jamais deux sur le disque.
  # Sous 100 Ko/s pendant une minute, le téléchargement est figé : on abandonne et on recommence.
  curl -fsSL --retry 3 --speed-limit 100000 --speed-time 60 -o "$TRAVAIL/brut.osm.pbf" "$BASE/$r-latest.osm.pbf"
  attendu=$(curl -fsSL --retry 3 "$BASE/$r-latest.osm.pbf.md5" | cut -d' ' -f1)
  echo "$attendu  $TRAVAIL/brut.osm.pbf" | md5sum -c -
  printf '%s %s\n' "$nom" "$(curl -fsSL "$BASE/$r-updates/state.txt" | sed -n 's/^timestamp=//p' | tr -d '\\')" >> "$OUT/etat.txt"
  # Le premier tri, en C++ : il ne reste que les objets utiles et les points qui les dessinent.
  osmium tags-filter --overwrite -o "$TRAVAIL/$nom.filtre.osm.pbf" "$TRAVAIL/brut.osm.pbf" -e "$ICI/filtres.txt"
  filtres+=("$TRAVAIL/$nom.filtre.osm.pbf")
done
osmium merge --overwrite -o "$TRAVAIL/tout.osm.pbf" "${filtres[@]}"
ls -l "$TRAVAIL"
python3 "$ICI/extraire.py" "$TRAVAIL/tout.osm.pbf" "$OUT"
cat "$OUT/etat.txt"
