#!/usr/bin/env bash
# Exporte YOLO11n pour LiteRT, en float32 (GPU) et en INT8 (processeur, puce d'IA), dans app/src/main/assets.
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
ls -l ../app/src/main/assets
