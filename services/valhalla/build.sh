#!/usr/bin/env bash
# Construit les données routières de Valhalla pour la France entière, outre-mer compris.
#   ./build.sh [dossier de sortie]   (par défaut ./data)
# Construction complète du conteneur officiel (vitesses par défaut, fuseaux horaires),
# sans démarrer le service ; le Dockerfile n'embarque ensuite que ce que le service lit.
# Utilisé par la CI chaque semaine. Environ 5 Go d'extraits.
# EXTRACTS : extraits Geofabrik à assembler, chemins sous europe/. « france » est la métropole et la Corse ; l'outre-mer
#   a un extrait par département. Pour essayer sur une petite zone : EXTRACTS="france/champagne-ardenne".
# DOCKER_ARGS : options en plus pour `docker run` (proxy d'entreprise, par exemple).
set -euo pipefail

# Même image que le service (ligne FROM du Dockerfile) : avant, Dependabot ne mettait à jour que le Dockerfile, et le
# graphe était construit par une autre version de Valhalla que celle qui le sert.
IMAGE=$(sed -n 's/^FROM //p' "$(dirname "$0")/Dockerfile")
[ -n "$IMAGE" ] || { echo "build.sh : ligne FROM introuvable dans le Dockerfile" >&2; exit 1; }
BASE=https://download.geofabrik.de/europe
EXTRACTS=${EXTRACTS:-france france/guadeloupe france/guyane france/martinique france/mayotte france/reunion}
OUT=$(realpath -m "${1:-data}")
mkdir -p "$OUT"
cd "$OUT"

# Valhalla assemble tous les .pbf du dossier : un fichier par extrait, vérifié par son md5.
: > osm.state.txt
for r in $EXTRACTS; do
  f="$(basename "$r")-latest.osm.pbf"
  curl -fsSL --retry 5 --retry-delay 30 --retry-connrefused -o "$f" "$BASE/$r-latest.osm.pbf"
  curl -fsSL --retry 3 -o "$f.md5" "$BASE/$r-latest.osm.pbf.md5"
  md5sum -c "$f.md5"
  # Date des données de chaque extrait, embarquée dans l'image pour savoir ce qui est servi.
  printf '%s %s\n' "$(basename "$r")" "$(curl -fsSL "$BASE/$r-updates/state.txt" | sed -n 's/^timestamp=//p' | tr -d '\\')" >> osm.state.txt
done
cat osm.state.txt

# Sens de circulation. Valhalla le lit dans la frontière du pays ; quand l'extrait ne la contient pas en entier, il se
# rabat sur « à gauche » : les sorties de rond-point sont comptées du mauvais côté (presque toujours « 2e sortie ») et
# tourner à gauche coûte moins cher que tourner à droite. Sans la base des pays, il roule à droite, ce qui est vrai dans
# toute la France, outre-mer compris.
# À moto, Valhalla refuse par défaut un trajet de plus de 500 km : même limite qu'en voiture, 5 000 km.
# Le conteneur complète ce fichier sans changer ces valeurs.
echo '{"mjolnir": {"data_processing": {"use_admin_db": false}}, "service_limits": {"motorcycle": {"max_distance": 5000000}}}' > valhalla.json

# Vitesses : la limitation d'OpenStreetMap, à défaut une valeur par type de route. use_default_speeds_config les remplace
# toutes par des moyennes mondiales, même quand la limitation est connue : une nationale y vaut 51 km/h, et Soissons – Reims
# durait 81 min au lieu de 52. L'API ajoute l'écart entre la limitation et la vitesse réelle (route.drivingPace).
# shellcheck disable=SC2086
docker run --rm ${DOCKER_ARGS:-} -v "$OUT:/custom_files" \
  -e serve_tiles=False -e build_tar=True -e build_admins=False -e update_existing_config=True -e build_time_zones=True \
  -e use_default_speeds_config=False -e build_elevation=False -e force_rebuild=True \
  "$IMAGE" build_tiles

# Seuls ces fichiers servent au service ; le reste (pbf, tuiles éclatées) reste ici.
# Créés par root dans le conteneur mais lisibles par tous (644) : pas de chmod, interdit en CI.
for f in valhalla.json valhalla_tiles.tar timezones.sqlite osm.state.txt; do
  test -s "$f" || { echo "manquant : $f" >&2; exit 1; }
done
ls -l "$OUT"
df -h "$OUT"
