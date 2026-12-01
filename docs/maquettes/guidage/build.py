# Assemble ../guidage.html : gabarit + script + scène (scene.json, produit par prep_guidage.py) + three.js + voiture.
import base64, pathlib, sys
H = pathlib.Path(__file__).parent
R = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else H.parent / 'reims-3d'
js = (H / 'guidage.js').read_text().replace('/*M_ego*/', base64.b64encode((R / 'modeles/car-concept.glb').read_bytes()).decode())
s = (H / 'template.html').read_text()
s = s.replace('/*SCENE*/', (H / 'scene.json').read_text()).replace('/*THREE*/', (R / 'vendor/three.iife.js').read_text()).replace('/*GUIDAGE_JS*/', js)
(H.parent / 'guidage.html').write_text(s)
print(f'guidage.html : {len(s) / 1e6:.2f} Mo')
