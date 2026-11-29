#!/usr/bin/env bash
# Télécharge la vidéo d'exemple (jeu de test public Udacity, licence MIT) et la réduit pour la page.
set -euo pipefail
cd "$(dirname "$0")" && mkdir -p travail
curl -fsSL -o travail/project_video.mp4 https://raw.githubusercontent.com/udacity/CarND-Vehicle-Detection/master/project_video.mp4
ffmpeg -v error -i travail/project_video.mp4 -vf scale=960:540 -c:v libx264 -preset veryfast -crf 27 -movflags +faststart -an -y travail/clip.mp4
echo "ok : travail/project_video.mp4 (détection), travail/clip.mp4 (page)"
