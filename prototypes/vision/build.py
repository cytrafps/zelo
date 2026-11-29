# Assemble la page de comparaison (vidéo, détections, vue 3D) en un seul fichier :
#   python build.py [détections.json] [vidéo.mp4]   → docs/maquettes/vision-test.html
import base64
import pathlib
import sys

H = pathlib.Path(__file__).parent
R = H.parents[1] / "docs/maquettes/reims-3d"
det = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else H / "exemple/det.json"
video = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else H / "travail/clip.mp4"
MODELES = dict(ego="car-concept", berline="berline", suv="suv", utilitaire="utilitaire", camion="camion")


def b64(path):
    return base64.b64encode(path.read_bytes()).decode()


s = (H / "template.html").read_text()
s = s.replace("/*DET*/", det.read_text())
s = s.replace("/*VIDEO*/", "data:video/mp4;base64," + b64(video))
s = s.replace("/*THREE*/", (R / "vendor/three.iife.js").read_text())
for repere, fichier in MODELES.items():
    s = s.replace(f"/*M_{repere}*/", b64(R / f"modeles/{fichier}.glb"))

out = H.parents[1] / "docs/maquettes/vision-test.html"
out.write_text(s)
print(f"{out} : {len(s) / 1e6:.1f} Mo")
