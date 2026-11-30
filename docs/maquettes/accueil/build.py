# Assemble ../accueil.html : gabarit + script + données IGN + voiture, en un seul fichier autonome.
# Prérequis : `npm install && npm run three` dans ../reims-3d (three.js en un seul fichier).
import base64, pathlib
H = pathlib.Path(__file__).parent
R = H.parent / 'reims-3d'
b64 = lambda p: base64.b64encode((R / p).read_bytes()).decode()
js = (H / 'accueil.js').read_text()
js = js.replace('/*GROUND*/', 'data:image/jpeg;base64,' + b64('data/ground.jpg')).replace('/*M_ego*/', b64('modeles/car-concept.glb'))
s = (H / 'template.html').read_text()
s = s.replace('/*ACCUEIL_JS*/', js).replace('/*SCENE*/', (R / 'data/scene.json').read_text()).replace('/*THREE*/', (R / 'vendor/three.iife.js').read_text())
(H.parent / 'accueil.html').write_text(s)
print(f'accueil.html : {len(s) / 1e6:.2f} Mo')
