"""Construit ../android-auto.html. Cartes : cartes.py (style de l'app rendu dans Chrome). Flèches : ../premium/bandeau.js.
Icônes : @material-symbols/svg-500 (npm), dans le dossier passé en argument."""
import base64, json, pathlib, re, sys
H = pathlib.Path(__file__).parent; M = H.parent; S = M.parent.parent / 'apps/mobile/assets/signaler'; N = pathlib.Path(sys.argv[1]) / '@material-symbols/svg-500/rounded'
b = lambda p, m: f'data:{m};base64,' + base64.b64encode(pathlib.Path(p).read_bytes()).decode()
sv = {n: re.search(r' d="([^"]+)"', (N / f'{n}{s}.svg').read_text()).group(1) for n, s in dict(signal_cellular_alt='-fill', battery_full='-fill', apps='', music_note='-fill', skip_previous='-fill', pause='-fill', skip_next='-fill', notifications='', mic='', warning='-fill', volume_up='-fill', volume_off='-fill', close='', add='', remove='', history='', home='-fill', work='-fill', near_me='-fill', search='', arrow_back='', flag='-fill', local_parking='').items()}
# Le dessin des manœuvres et des voies est celui du bandeau du téléphone, sans copie.
js = (M / 'premium/bandeau.js').read_text(); glyphe = js[js.index('const vec'):js.index("/* Panneaux de la route")]
glyphe = "const borne = (x, a, b) => Math.min(b, Math.max(a, x));\nlet trip = null;\n" + glyphe
s = (H / 'template.html').read_text()
for k, v in {'%FONT%': base64.b64encode((H / 'f.woff2').read_bytes()).decode(), '%SVG%': json.dumps(sv), '%FLECHE%': b(H / 'fleche.webp', 'image/webp'), '%POS%': (H / 'pos.json').read_text(), '%GLYPHE%': glyphe,
             '%IMG%': json.dumps({p.stem[2:]: b(p, 'image/jpeg') for p in sorted(H.glob('c-*.jpg'))}),
             '%ICO%': json.dumps({k: b(S / f'{k}.webp', 'image/webp') for k in ('accident', 'bouchon', 'danger', 'vehicule', 'travaux', 'route_fermee', 'meteo', 'zone_danger')})}.items(): s = s.replace(k, v)
(M / 'android-auto.html').write_text(s); print(f'{len(s) / 1e6:.2f} Mo')
