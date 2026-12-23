"""Assemble ../admin.html. Premier dossier : maplibre-gl@5, esbuild, @material-symbols/svg-500, f.woff2 et glyphes (comme
premium/build.py) ; second dossier : tuiles-admin.json (tuiles.mjs)."""
import base64, io, json, pathlib, re, subprocess, sys
from PIL import Image
H = pathlib.Path(__file__).parent; R = H.parents[2]; W, WT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[-1])
b = lambda d, m: f'data:{m};base64,' + base64.b64encode(d).decode()
(W / 'stub').mkdir(exist_ok=True); (W / 'stub/ml.js').write_text('export const TransformRequestManager={addHeader(){}};'); (W / 'stub/cst.js').write_text('export default {};')
style = subprocess.run([W / 'node_modules/.bin/esbuild', R / 'apps/mobile/src/screens/map/map-style.ts', '--bundle', '--format=iife', '--global-name=ZStyle', f'--alias:@maplibre/maplibre-react-native={W}/stub/ml.js', f'--alias:expo-constants={W}/stub/cst.js'], capture_output=True, text=True, check=True).stdout
PLEIN = 'speed database warning dns restaurant local_gas_station ev_station bolt rest_area do_not_disturb_on check_circle error dark_mode light_mode'.split()
TRAIT = 'local_parking traffic toll route close open_in_new logout'.split()
sv = {n: re.search(r' d="([^"]+)"', (W / f'node_modules/@material-symbols/svg-500/rounded/{n}{s}.svg').read_text())[1] for l, s in ((PLEIN, '-fill'), (TRAIT, '')) for n in l}
def icone(n):      # les icônes de signalement de l'app, réduites
    i = Image.open(R / f'apps/mobile/assets/signaler/{n}.webp').convert('RGBA'); i.thumbnail((160, 160)); o = io.BytesIO(); i.save(o, 'WEBP', quality=88); return b(o.getvalue(), 'image/webp')
ic = {n: icone(n) for n in ('accident', 'bouchon', 'travaux', 'objet', 'zone_danger')}
gl = {f'{n}/{r}': base64.b64encode((W / f'{n.replace(" ", "_")}_{r}.pbf').read_bytes()).decode() for n in ('Noto Sans Regular', 'Noto Sans Bold') for r in ('0-255', '256-511')}
t = (H / 'template.html').read_text()
for k, v in {'%FONT%': b((W / 'f.woff2').read_bytes(), 'font/woff2'), '%MLCSS%': re.sub(r'url\("?data:[^)]*\)', 'none', (W / 'node_modules/maplibre-gl/dist/maplibre-gl.css').read_text()), '%ML%': (W / 'node_modules/maplibre-gl/dist/maplibre-gl.js').read_text().replace('</script', '<\\/script'), '%STYLE%': style,
             '%TUILES%': (WT / 'tuiles-admin.json').read_text(), '%GLYPHES%': json.dumps(gl), '%SVG%': json.dumps(sv), '%ICONES%': json.dumps(ic), '%LOGO%': b((R / 'apps/web/src/assets/icons/zelo-symbole.svg').read_bytes(), 'image/svg+xml'), '%JS%': (H / 'admin.js').read_text()}.items(): t = t.replace(k, v)
(H.parent / 'admin.html').write_text(t); print(f'{len(t) / 1e6:.2f} Mo')
