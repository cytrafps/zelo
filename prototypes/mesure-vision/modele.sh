#!/usr/bin/env bash
# Exporte les modèles dans app/src/main/assets : YOLO11n pour LiteRT, en float32 (GPU) et en INT8 (processeur),
# TwinLiteNet (segmentation) et Ultra-Fast-Lane-Detection (lignes de la voie).
# Versions figées : l'export LiteRT d'Ultralytics change souvent.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p modele app/src/main/assets
cd modele
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -q --index-url https://download.pytorch.org/whl/cpu torch==2.14.1 "torchvision==0.29.*"
  .venv/bin/pip install -q ultralytics==8.4.220 litert-torch==0.10.0 ai-edge-litert==2.3.0 ai-edge-quantizer==0.10.1
fi
.venv/bin/yolo export model=yolo11n.pt format=litert imgsz=640
.venv/bin/yolo export model=yolo11n.pt format=litert imgsz=640 quantize=8   # calibré sur coco8, téléchargé au besoin
cp yolo11n.tflite yolo11n_int8.tflite ../app/src/main/assets/

# Lignes de la voie : TwinLiteNet (licence MIT), version figée
if [ ! -d twinlitenet ]; then
  git clone -q https://github.com/chequanghuy/TwinLiteNet.git twinlitenet
  git -C twinlitenet checkout -q 524141821c373c886443cf4254e3e87787c2c55e
fi
.venv/bin/python ../outils/exporter_twinlite.py twinlitenet ../app/src/main/assets/twinlite_route_lignes.tflite

# Lignes de la voie : Ultra-Fast-Lane-Detection (licence MIT, ResNet18, CULane), conversion LiteRT de
# litert-community, version figée et vérifiée ; poids passés en entiers 8 bits
UFLD=https://huggingface.co/litert-community/Ultra-Fast-Lane-Detection-LiteRT/resolve/00279fd6c85a654452754f56021ce336fb70e38f/ufld.tflite
[ -f ufld.tflite ] || curl -sSfL -o ufld.tflite "$UFLD"
echo "b2e42bfb65c7d629d30744d5200d66e93f77e8c9fc5ed786f9dd041ef9c231b6  ufld.tflite" | sha256sum -c -
.venv/bin/python ../outils/quantifier_ufld.py ufld.tflite ../app/src/main/assets/ufld_culane.tflite

# Panneaux (ADR 0017) : modèles entraînés par l'équipe (entrainement/panneaux.ipynb), publiés dans une release du
# dépôt avec leurs empreintes. Absents : l'app lit seulement la couleur des feux.
PANNEAUX=https://github.com/cytrafps/zelo/releases/download/modeles-panneaux-v1
if curl -sSfL -o SHA256SUMS "$PANNEAUX/SHA256SUMS" 2>/dev/null; then
  for f in $(awk '{print $2}' SHA256SUMS); do curl -sSfL -o "$f" "$PANNEAUX/$f"; done
  sha256sum -c SHA256SUMS && cp $(awk '{print $2}' SHA256SUMS) ../app/src/main/assets/
else
  echo "Pas encore de release modeles-panneaux-v1 : panneaux non reconnus dans cet APK."
fi
ls -l ../app/src/main/assets
