"""Classifieur dédié aux limitations de vitesse (B14-xx) et à leurs fins (B33-xx), en plus fine résolution.

À 64 px, le classifieur général reconnaît bien qu'un panneau est une limitation (93 % sur le jeu de validation de
Panoramax) mais confond les chiffres (50 lu 90, 30 lu 80…) : 70 % de bonnes valeurs seulement. Ce second modèle ne
voit que les limitations, en 96 px, et n'est appelé que quand le premier a reconnu une limitation.

    python classifieur_vitesses.py dossier_panoramax [--imgsz 96] [--epochs 30] [--device cpu|0]
"""
import argparse
import shutil
import tempfile
from pathlib import Path

from ultralytics import YOLO

a = argparse.ArgumentParser()
a.add_argument("donnees", help="dossier du jeu de Panoramax (train/ et val/)")
a.add_argument("--imgsz", type=int, default=96)
a.add_argument("--epochs", type=int, default=30)
a.add_argument("--device", default="cpu")
a.add_argument("--sortie", default=str(Path(__file__).resolve().parent.parent / "app/src/main/assets"))
o = a.parse_args()

src = Path(o.donnees).resolve()
dst = Path(tempfile.mkdtemp(prefix="vitesses-"))
for split in ("train", "val"):                           # seulement les limitations et leurs fins (quelques Mo)
    for d in (src / split).iterdir():
        if d.name.startswith(("B14-", "B33-")):
            shutil.copytree(d, dst / split / d.name)

m = YOLO("yolo11n-cls.pt")
m.train(data=str(dst), imgsz=o.imgsz, epochs=o.epochs, batch=64, device=o.device, workers=2, project="runs-panneaux",
        name="vitesses", exist_ok=True, fliplr=0.0, hsv_h=0.01, degrees=5, translate=0.1, scale=0.3, erasing=0.1)
meilleur = YOLO(m.trainer.best)
print(meilleur.val(data=str(dst), imgsz=o.imgsz, device=o.device).top1)
sortie = Path(o.sortie)
shutil.copy(meilleur.export(format="litert", imgsz=o.imgsz), sortie / "panneaux_vitesses.tflite")
(sortie / "panneaux_vitesses.txt").write_text("\n".join(meilleur.names[i] for i in range(len(meilleur.names))) + "\n")
