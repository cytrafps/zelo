#!/usr/bin/env bash
# Construit les données routières de Valhalla pour le Grand Est et les Hauts-de-France.
#   ./build.sh [dossier de sortie]   (par défaut ./data)
# Construction complète du conteneur officiel (vitesses par défaut, fuseaux horaires),
# sans démarrer le service ; le Dockerfile n'embarque ensuite que ce que le service lit.
# Utilisé par la CI chaque semaine. Environ 720 Mo d'extraits : temps et mémoire à mesurer sur le
# runner (la Marne seule prenait ~30 s et moins de 600 Mo).
# EXTRACTS : régions Geofabrik à assembler. Geofabrik découpe encore la France selon les régions
#   d'avant 2016 : Grand Est = Alsace + Champagne-Ardenne + Lorraine, Hauts-de-France =
#   Nord-Pas-de-Calais + Picardie. Repli si le runner manque de mémoire :
#   EXTRACTS="champagne-ardenne picardie" (Reims, Soissons et leurs alentours).
# DOCKER_ARGS : options en plus pour `docker run` (proxy d'entreprise, par exemple).
set -euo pipefail

# Même image que le service (ligne FROM du Dockerfile) : avant, Dependabot ne mettait à jour que le Dockerfile, et le
# graphe était construit par une autre version de Valhalla que celle qui le sert.
IMAGE=$(sed -n 's/^FROM //p' "$(dirname "$0")/Dockerfile")
[ -n "$IMAGE" ] || { echo "build.sh : ligne FROM introuvable dans le Dockerfile" >&2; exit 1; }
BASE=https://download.geofabrik.de/europe/france
EXTRACTS=${EXTRACTS:-alsace champagne-ardenne lorraine nord-pas-de-calais picardie}
OUT=$(realpath -m "${1:-data}")
mkdir -p "$OUT"
cd "$OUT"

# Valhalla assemble tous les .pbf du dossier : un fichier par région, vérifié par son md5.
: > osm.state.txt
for r in $EXTRACTS; do
  f="$r-latest.osm.pbf"
  curl -fsSL -o "$f" "$BASE/$f"
  curl -fsSL -o "$f.md5" "$BASE/$f.md5"
  md5sum -c "$f.md5"
  # Date des données de chaque région, embarquée dans l'image pour savoir ce qui est servi.
  printf '%s %s\n' "$r" "$(curl -fsSL "$BASE/$r-updates/state.txt" | sed -n 's/^timestamp=//p' | tr -d '\\')" >> osm.state.txt
done
cat osm.state.txt

# Sens de circulation. Valhalla le lit dans la frontière du pays, or un extrait régional ne contient pas celle de la
# France : il se rabattait sur « à gauche ». Les sorties de rond-point étaient comptées du mauvais côté (presque toujours
# « 2e sortie ») et tourner à gauche coûtait moins cher que tourner à droite. Sans la base des pays, il roule à droite.
# À rétablir (build_admins) le jour où l'extrait couvre la France entière. Le conteneur complète ce fichier.
echo '{"mjolnir": {"data_processing": {"use_admin_db": false}}}' > valhalla.json

# shellcheck disable=SC2086
docker run --rm ${DOCKER_ARGS:-} -v "$OUT:/custom_files" \
  -e serve_tiles=False -e build_tar=True -e build_admins=False -e update_existing_config=True -e build_time_zones=True \
  -e use_default_speeds_config=True -e build_elevation=False -e force_rebuild=True \
  "$IMAGE" build_tiles

# Seuls ces fichiers servent au service ; le reste (pbf, tuiles éclatées) reste ici.
# Créés par root dans le conteneur mais lisibles par tous (644) : pas de chmod, interdit en CI.
for f in valhalla.json valhalla_tiles.tar timezones.sqlite default_speeds.json osm.state.txt; do
  test -s "$f" || { echo "manquant : $f" >&2; exit 1; }
done
ls -l "$OUT"
