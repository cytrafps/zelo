#!/usr/bin/env bash
# Modèles des panneaux (ADR 0017), entraînés par l'équipe (entrainement/) et publiés dans une release du dépôt.
# Empreintes figées ici : un nouveau modèle passe par une nouvelle release et une mise à jour de ce fichier.
# Release absente : l'APK se construit quand même, et l'app lit seulement la couleur des feux.
set -euo pipefail
cd "$(dirname "$0")/app/src/main/assets"
RELEASE=https://github.com/cytrafps/zelo/releases/download/modeles-panneaux-v1
EMPREINTES="4996ae79ce6afb021fd8cdaa79c4b987e9f6446ff7b04bfeca6b8a5817d7b517  panneaux_classifieur.tflite
bb3ce19b1d20328141c44fdf21eeee11013df5a934c7c7241dc8a0a1334ff08e  panneaux_classes.txt
5f0fd22ba93f5a4843068c45121bb0685186c2fb7e249d8d1938ec4d59570af2  panneaux_vitesses.tflite
b06160bbd63baa7575a62c5de03ec37d2e7f8e1f401de866aa2ca798c650d046  panneaux_vitesses.txt"
if echo "$EMPREINTES" | sha256sum -c --status - 2>/dev/null; then echo "Modèles des panneaux déjà là."; exit 0; fi
for f in $(echo "$EMPREINTES" | awk '{print $2}'); do
  if ! curl -sSfL -o "$f" "$RELEASE/$f"; then
    echo "Release modeles-panneaux-v1 absente : APK sans reconnaissance des panneaux."
    rm -f $(echo "$EMPREINTES" | awk '{print $2}'); exit 0
  fi
done
echo "$EMPREINTES" | sha256sum -c -
