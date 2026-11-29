"""Entraîne le classifieur des panneaux français (YOLO11n-cls) sur le jeu de Panoramax, puis l'exporte pour LiteRT.

Données : Panoramax « classified_fr_road_signs » (licence Etalab 2.0) : 258 types officiels (B14-50 = limitation à 50,
AB4 = stop, AB3 = cédez le passage, AK5 = travaux…) et des classes « fausses détections » (z…, Bzz…).

    python classifieur_panneaux.py dossier_avec_train_et_val [--imgsz 64] [--epochs 30] [--device cpu|0] [--sortie ../app/src/main/assets]

Écrit panneaux_classifieur.tflite et panneaux_classes.txt (une classe par ligne, dans l'ordre des sorties du modèle).

Sur le processeur d'un portable, compter une à quelques heures ; sur un GPU gratuit (Colab, Kaggle), quelques minutes.
"""
import argparse
import shutil
from pathlib import Path

from ultralytics import YOLO

a = argparse.ArgumentParser()
a.add_argument("donnees")
a.add_argument("--imgsz", type=int, default=64)        # un panneau lointain fait 20 à 60 px : 64 suffit
a.add_argument("--epochs", type=int, default=30)
a.add_argument("--batch", type=int, default=128)
a.add_argument("--device", default="cpu")
a.add_argument("--projet", default="runs-panneaux")
a.add_argument("--sortie", default=str(Path(__file__).resolve().parent.parent / "app/src/main/assets"))
o = a.parse_args()

m = YOLO("yolo11n-cls.pt")                               # poids officiels d'Ultralytics (ImageNet)
m.train(data=str(Path(o.donnees).resolve()), imgsz=o.imgsz, epochs=o.epochs, batch=o.batch, device=o.device,
        workers=2, project=o.projet, name="classifieur", exist_ok=True,
        fliplr=0.0,                                      # pas de miroir : un panneau inversé n'est plus le même
        hsv_h=0.01, degrees=5, translate=0.1, scale=0.3, erasing=0.2)
meilleur = YOLO(m.trainer.best)                          # chemin réel (Ultralytics le range sous runs/)
print(meilleur.val(data=str(Path(o.donnees).resolve()), imgsz=o.imgsz, device=o.device).top1)
tflite = meilleur.export(format="litert", imgsz=o.imgsz)
sortie = Path(o.sortie)
shutil.copy(tflite, sortie / "panneaux_classifieur.tflite")
(sortie / "panneaux_classes.txt").write_text("\n".join(meilleur.names[i] for i in range(len(meilleur.names))) + "\n")
print("écrit dans", sortie)
