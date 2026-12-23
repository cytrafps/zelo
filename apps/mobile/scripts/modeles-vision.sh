#!/usr/bin/env bash
# Modèles du détecteur (YOLO11n, LiteRT) pour le module zelo-vision (#294). Ils ne sont pas versionnés
# (*.tflite ignoré), donc ni EAS ni la CI ne les ont : ce script les prend dans la release du dépôt et
# vérifie leurs empreintes. Lancé par EAS avant chaque build (eas-build-pre-install) et par la CI.
# Échec bruyant : un APK sans modèle n'a pas de mode caméra, il ne doit pas partir.
# Un nouveau modèle (YOLO26n, #227) passe par une nouvelle release et une mise à jour de ce fichier.
# EAS copie le fichier tel qu'il est sur le PC : .gitattributes impose les fins de ligne LF, sans quoi bash s'arrête à « set ».
set -euo pipefail
[ "${EAS_BUILD_PLATFORM:-android}" = android ] || exit 0   # la vision n'existe que sur Android
cd "$(dirname "$0")/../modules/zelo-vision/android/src/main/assets"
RELEASE=https://github.com/cytrafps/zelo/releases/download/modeles-vision-v1
EMPREINTES="9eff7e8a3a79c191b976c887302153a6d27c0f842c2e60f72942191563f2bd90  yolo11n.tflite
d3b6a2cec4d4fa77f6abf31795da9568f036815834aca5746860e1cae86eaa3a  yolo11n_int8.tflite"
if echo "$EMPREINTES" | sha256sum -c --status - 2>/dev/null; then echo "Modèles de vision déjà là."; exit 0; fi
for f in $(echo "$EMPREINTES" | awk '{print $2}'); do
  curl -sSfL --retry 3 -o "$f" "$RELEASE/$f"
done
echo "$EMPREINTES" | sha256sum -c -
