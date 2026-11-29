# Assemble ../parcours-android.html : gabarit + moteur + données de Reims + modèles, en un seul fichier.
#   (cd ../reims-3d && npm install && npm run three) && python3 build.py
import base64
import pathlib

H = pathlib.Path(__file__).parent
R = H.parent / "reims-3d"
MODELES = dict(ego="car-concept", sport="car-concept-lite", berline="berline",
               suv="suv", utilitaire="utilitaire", camion="camion")


def b64(path):
    return base64.b64encode(path.read_bytes()).decode()


s = (H / "template.html").read_text()
s = s.replace("/*PARCOURS_JS*/", (H / "parcours.js").read_text())  # en premier : le moteur porte les autres repères
s = s.replace("/*SCENE*/", (R / "data/scene.json").read_text())
s = s.replace("/*GROUND*/", "data:image/jpeg;base64," + b64(R / "data/ground.jpg"))
s = s.replace("/*CALIB*/", "data:image/jpeg;base64," + b64(H / "calibrage.jpg"))
s = s.replace("/*THREE*/", (R / "vendor/three.iife.js").read_text())
for repere, fichier in MODELES.items():
    s = s.replace(f"/*M_{repere}*/", b64(R / f"modeles/{fichier}.glb"))

out = H.parent / "parcours-android.html"
out.write_text(s)
print(f"{out} : {len(s) / 1e6:.2f} Mo")
