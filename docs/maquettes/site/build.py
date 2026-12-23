"""Assemble ../site.html. Dossier de travail en argument : maplibre-gl@5, esbuild, @material-symbols/svg-500, la police
f.woff2 et les glyphes (comme premium/build.py), et tuiles-site.json (tuiles.mjs). Données : donnees.py."""
import base64, json, pathlib, re, subprocess, sys
H = pathlib.Path(__file__).parent; R = H.parents[2]; W, WT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[-1])
b = lambda d, m: f'data:{m};base64,' + base64.b64encode(d).decode()
(W / 'stub').mkdir(exist_ok=True); (W / 'stub/ml.js').write_text('export const TransformRequestManager={addHeader(){}};'); (W / 'stub/cst.js').write_text('export default {};')
style = subprocess.run([W / 'node_modules/.bin/esbuild', R / 'apps/mobile/src/screens/map/map-style.ts', '--bundle', '--format=iife', '--global-name=ZStyle', f'--alias:@maplibre/maplibre-react-native={W}/stub/ml.js', f'--alias:expo-constants={W}/stub/cst.js'], capture_output=True, text=True, check=True).stdout
sv = {n: re.search(r' d="([^"]+)"', (W / f'node_modules/@material-symbols/svg-500/rounded/{n}{s}.svg').read_text())[1] for n, s in dict(local_parking='', ev_station='-fill', local_gas_station='-fill', do_not_disturb_on='-fill', close='', search='', add='', remove='', keyboard_arrow_down='', download='', code='', dark_mode='-fill', light_mode='-fill', content_copy='', check='').items()}
gl = {f'{n}/{r}': base64.b64encode((W / f'{n.replace(" ", "_")}_{r}.pbf').read_bytes()).decode() for n in ('Noto Sans Regular', 'Noto Sans Bold') for r in ('0-255', '256-511')}
t = (H / 'template.html').read_text()
for k, v in {'%FONT%': b((W / 'f.woff2').read_bytes(), 'font/woff2'), '%MLCSS%': re.sub(r'url\("?data:[^)]*\)', 'none', (W / 'node_modules/maplibre-gl/dist/maplibre-gl.css').read_text()), '%ML%': (W / 'node_modules/maplibre-gl/dist/maplibre-gl.js').read_text().replace('</script', '<\\/script'), '%STYLE%': style,
             '%DATA%': (H / 'donnees.json').read_text().replace('</', '<\\/'), '%TUILES%': (WT / 'tuiles-site.json').read_text(), '%GLYPHES%': json.dumps(gl), '%SVG%': json.dumps(sv), '%LOGO%': b((R / 'apps/web/src/assets/icons/zelo-symbole.svg').read_bytes(), 'image/svg+xml'), '%JS%': (H / 'site.js').read_text()}.items(): t = t.replace(k, v)
(H.parent / 'site.html').write_text(t); print(f'{len(t) / 1e6:.2f} Mo')
