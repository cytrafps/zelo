# Vidéo de conduite → objets détectés placés au sol (repère voiture) + lignes de la voie, image par image.
#   python detect.py video.mp4 out.json
# Modèle de caméra en sténopé, sol plat : un point de l'image sous l'horizon donne
#   Z (devant, m) = F·H / (y − Y_HORIZON)      X (à droite, m) = (x − X_FUITE)·Z / F
# Réglages pour la vidéo Udacity (1280×720, caméra à environ 1,18 m) ; à recaler pour chaque montage.
import json
import sys

import cv2
import numpy as np
from ultralytics import YOLO

F, H, Y_HORIZON, X_FUITE = 1150.0, 1.18, 428.0, 610.0
Y_CAPOT = 668                       # en dessous : le capot
CLASSES = {0: "pieton", 1: "velo", 2: "voiture", 3: "moto", 5: "bus", 7: "camion", 9: "feu", 11: "stop"}
DEMI_LONGUEUR = {"voiture": 2.3, "camion": 4.0, "bus": 5.0, "moto": 1.0, "velo": 0.9, "pieton": 0.2}


def sol(x, y):
    dy = y - Y_HORIZON
    if dy <= 2:
        return None
    z = F * H / dy
    return (x - X_FUITE) * z / F, z


def voie(frame):
    """Lignes de la voie : pixels jaunes et blancs projetés au sol, un polynôme X(Z) de chaque côté."""
    hls = cv2.cvtColor(frame, cv2.COLOR_BGR2HLS)
    jaune = cv2.inRange(hls, (15, 80, 90), (35, 220, 255))
    blanc = cv2.inRange(hls, (0, 195, 0), (180, 255, 255))
    masque = (jaune | blanc)[int(Y_HORIZON) + 20:Y_CAPOT]
    ys, xs = np.nonzero(masque)
    ys = ys + int(Y_HORIZON) + 20
    z = F * H / (ys - Y_HORIZON)
    x = (xs - X_FUITE) * z / F
    keep = (z > 6) & (z < 45)
    x, z = x[keep], z[keep]
    lignes = []
    for cote in (-1, 1):
        m = (x * cote > .6) & (x * cote < 3.4)
        if m.sum() < 150:
            lignes.append(None)
            continue
        p = np.polyfit(z[m], x[m], 2)
        r = np.abs(np.polyval(p, z[m]) - x[m]) < .35        # second passage sans les points aberrants
        if r.sum() > 100:
            p = np.polyfit(z[m][r], x[m][r], 2)
        lignes.append([round(float(c), 5) for c in p])
    return lignes


def main(src, out):
    model = YOLO("yolo11s.pt")
    cap = cv2.VideoCapture(src)
    fps = cap.get(cv2.CAP_PROP_FPS)
    w, h = cap.get(cv2.CAP_PROP_FRAME_WIDTH), cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
    frames, i = [], 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        res = model.track(frame, persist=True, classes=list(CLASSES), conf=.35, imgsz=960,
                          tracker="bytetrack.yaml", verbose=False)[0]
        objs = []
        for b in res.boxes:
            if b.id is None:
                continue
            x1, y1, x2, y2 = (float(v) for v in b.xyxy[0])
            cls = CLASSES[int(b.cls)]
            boite = [round(x1 / w, 4), round(y1 / h, 4), round(x2 / w, 4), round(y2 / h, 4)]
            p = None if cls in ("feu", "stop") else sol((x1 + x2) / 2, min(y2, Y_CAPOT))
            if p and p[1] < 90:
                p = (p[0], p[1] + DEMI_LONGUEUR[cls])           # du pare-chocs au centre du véhicule
            objs.append([int(b.id), cls, round(float(b.conf), 2), boite,
                         [round(p[0], 2), round(p[1], 2)] if p else None])
        frames.append({"o": objs, "l": voie(frame)})
        i += 1
        if i % 100 == 0:
            print(i, "images", file=sys.stderr)
    json.dump({"fps": fps, "camera": {"F": F, "H": H, "yHorizon": Y_HORIZON, "xFuite": X_FUITE, "w": w, "h": h},
               "frames": frames}, open(out, "w"), separators=(",", ":"))
    print(len(frames), "images,", sum(len(f["o"]) for f in frames), "détections", file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:3])
