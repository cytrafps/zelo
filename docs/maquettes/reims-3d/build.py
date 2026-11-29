# Assemble ../reims-3d.html : gabarit + scène + données IGN + modèles, en un seul fichier autonome.
#   npm install && npm run build
import base64
import pathlib

H = pathlib.Path(__file__).parent
MODELES = dict(ego="car-concept", sport="car-concept-lite", berline="berline",
               suv="suv", utilitaire="utilitaire", camion="camion")


def b64(path):
    return base64.b64encode((H / path).read_bytes()).decode()


s = (H / "template.html").read_text()
s = s.replace("/*SCENE_JS*/", (H / "scene.js").read_text())  # en premier : scene.js porte les autres repères
s = s.replace("/*SCENE*/", (H / "data/scene.json").read_text())
s = s.replace("/*GROUND*/", "data:image/jpeg;base64," + b64("data/ground.jpg"))
s = s.replace("/*THREE*/", (H / "vendor/three.iife.js").read_text())
for repere, fichier in MODELES.items():
    s = s.replace(f"/*M_{repere}*/", b64(f"modeles/{fichier}.glb"))

out = H.parent / "reims-3d.html"
out.write_text(s)
print(f"{out} : {len(s) / 1e6:.2f} Mo")
