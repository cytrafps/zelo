# Exporte les rendus de objets.py (PNG 512 px) en WebP 216 px dans ../icones3d.js, avec l'ombre adoucie vers les bords.
#   OUT=/tmp/ic3d/ python3 objets.py && python3 exporter.py /tmp/ic3d/
import base64, io, json, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ic3d/'
NOMS = ['accident', 'bouchon', 'danger', 'travaux', 'route', 'meteo', 'zone_danger', 'objet', 'vehicule', 'vehicule_bascote', 'nid', 'animal', 'feu',
        'route_fermee', 'voie', 'verglas', 'inondation', 'neige', 'brouillard', 'place_liberee', 'borne_hs', 'borne_bloquee', 'station_sec']
N = 512
masque = Image.new('L', (N, N), 0)
ImageDraw.Draw(masque).rounded_rectangle((40, 40, N - 40, N - 40), radius=120, fill=255)
masque = masque.filter(ImageFilter.GaussianBlur(26))
out = {}
for n in NOMS:
    im = Image.open(f'{SRC}{n}.png').convert('RGBA')
    im.putalpha(ImageChops.multiply(im.split()[-1], masque))
    b = io.BytesIO(); im.resize((216, 216), Image.LANCZOS).save(b, 'WEBP', quality=88, method=6)
    out[n] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
open(__file__.replace('icones3d/exporter.py', 'icones3d.js'), 'w').write(
    '// Objets 3D des signalements, rendus dans Blender (icones3d/objets.py, puis icones3d/exporter.py), 216 px WebP\nconst IC3D = ' + json.dumps(out) + ';\n')
print(f'{sum(map(len, out.values())) // 1024} Kio')
