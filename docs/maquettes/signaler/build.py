# Assemble ../signaler.html à partir du moteur du guidage : gabarit + script + scène du guidage + three.js + voiture.
# La scène est celle de l'arrivée (../arrivee/scene.json, versionnée) : elle va jusqu'au parking Boulingrin.
import base64, pathlib, sys
H = pathlib.Path(__file__).parent
R = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else H.parent / 'reims-3d'
js = (H / 'icones3d.js').read_text() + (H / 'signaler.js').read_text()   # objets 3D : icones3d/objets.py dans Blender, puis icones3d.js
for cle, f in (('ego', 'car-concept'), ('suv', 'suv'), ('utilitaire', 'utilitaire'), ('campingcar', 'camping-car'), ('camion', 'camion')):
    js = js.replace(f'/*M_{cle}*/', base64.b64encode((R / f'modeles/{f}.glb').read_bytes()).decode())
s = (H / 'template.html').read_text()
s = s.replace('/*SCENE*/', (H.parent / 'arrivee' / 'scene.json').read_text()).replace('/*THREE*/', (R / 'vendor/three.iife.js').read_text()).replace('/*GUIDAGE_JS*/', js)
(H.parent / 'signaler.html').write_text(s)
print(f'signaler.html : {len(s) / 1e6:.2f} Mo')
