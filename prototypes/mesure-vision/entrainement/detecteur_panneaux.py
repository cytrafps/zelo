"""Entraîne le détecteur de panneaux (YOLO11n, une seule classe « panneau ») sur la European Traffic Sign Collection.

Données : ETSC (huggingface.co/datasets/dsilbermann/european_traffic_signs, licence CC BY-NC-SA 4.0, usage non
commercial : valable pour le projet d'école) : 22 130 images de 6 pays européens, 38 828 panneaux, 157 classes.
On fusionne les 157 classes en une : le détecteur trouve les panneaux, le classifieur entraîné sur Panoramax dit
lesquels (signalisation française). Il faut un GPU : Colab ou Kaggle (voir panneaux.ipynb), environ 2 h.

    python detecteur_panneaux.py dossier_etsc_yolo [--imgsz 960] [--epochs 80] [--device 0]
"""
import argparse
import shutil
from pathlib import Path

import yaml
from ultralytics import YOLO

a = argparse.ArgumentParser()
a.add_argument("etsc", help="dossier etsc_yolo (images/, labels/)")
a.add_argument("--imgsz", type=int, default=960)        # un panneau à 40 m ne fait que quelques pixels : plus que 640
a.add_argument("--epochs", type=int, default=80)
a.add_argument("--batch", type=int, default=32)
a.add_argument("--device", default="0")
a.add_argument("--sortie", default=str(Path(__file__).resolve().parent.parent / "app/src/main/assets"))
o = a.parse_args()

src = Path(o.etsc)
dst = src.parent / "etsc_une_classe"
for split in ("train", "val", "test"):                   # étiquettes recopiées avec la classe 0 pour tous les panneaux
    for f in (src / "labels" / split).rglob("*.txt"):
        g = dst / "labels" / split / f.relative_to(src / "labels" / split)
        g.parent.mkdir(parents=True, exist_ok=True)
        g.write_text("".join("0" + l[l.index(" "):] for l in f.read_text().splitlines(keepends=True) if l.strip()))
    if not (dst / "images" / split).exists():
        (dst / "images").mkdir(parents=True, exist_ok=True)
        (dst / "images" / split).symlink_to((src / "images" / split).resolve(), target_is_directory=True)
config = dst / "panneaux.yaml"
config.write_text(yaml.safe_dump({"path": str(dst.resolve()), "train": "images/train", "val": "images/val",
                                  "test": "images/test", "names": {0: "panneau"}}))

m = YOLO("yolo11n.pt")                                   # poids officiels d'Ultralytics (COCO)
m.train(data=str(config), imgsz=o.imgsz, epochs=o.epochs, batch=o.batch, device=o.device, project="runs-panneaux",
        name="detecteur", exist_ok=True, fliplr=0.0, mosaic=1.0, scale=0.5)
meilleur = YOLO("runs-panneaux/detecteur/weights/best.pt")
print(meilleur.val(data=str(config), imgsz=o.imgsz, split="test").box.map50)
shutil.copy(meilleur.export(format="litert", imgsz=o.imgsz), Path(o.sortie) / "panneaux_detecteur.tflite")
