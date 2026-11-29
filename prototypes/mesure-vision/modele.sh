#!/usr/bin/env bash
# Exporte les modèles dans app/src/main/assets : YOLO11n pour LiteRT, en float32 (GPU) et en INT8 (processeur),
# et TwinLiteNet pour les lignes de la voie.
# Versions figées : l'export LiteRT d'Ultralytics change souvent.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p modele app/src/main/assets
cd modele
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -q --index-url https://download.pytorch.org/whl/cpu torch==2.14.1 "torchvision==0.29.*"
  .venv/bin/pip install -q ultralytics==8.4.220 litert-torch==0.10.0 ai-edge-litert==2.3.0
fi
.venv/bin/yolo export model=yolo11n.pt format=litert imgsz=640
.venv/bin/yolo export model=yolo11n.pt format=litert imgsz=640 quantize=8   # calibré sur coco8, téléchargé au besoin
cp yolo11n.tflite yolo11n_int8.tflite ../app/src/main/assets/

# Lignes de la voie : TwinLiteNet (licence MIT), version figée
if [ ! -d twinlitenet ]; then
  git clone -q https://github.com/chequanghuy/TwinLiteNet.git twinlitenet
  git -C twinlitenet checkout -q 524141821c373c886443cf4254e3e87787c2c55e
fi
.venv/bin/python ../outils/exporter_twinlite.py twinlitenet ../app/src/main/assets/twinlite_voie.tflite
ls -l ../app/src/main/assets
