"""Assemble ../premium.html. Prérequis (npm, dans un dossier de travail passé en argument) : maplibre-gl@5, esbuild,
@material-symbols/svg-500, et tuiles.json (tuiles.mjs). Voitures : voitures.py ; données : donnees.py ;
lieux, adresses et trajets de la recherche : lieux.py ;
bâtiments, toits, arbres, rues : carte.sh puis carte.py."""
import base64, json, pathlib, re, subprocess, sys
H = pathlib.Path(__file__).parent; M = H.parent; R = M.parent.parent; W = pathlib.Path(sys.argv[1])
b = lambda p, m: f'data:{m};base64,' + base64.b64encode(pathlib.Path(p).read_bytes()).decode()
# Le vrai style de l'app, compilé tel quel : seuls les modules natifs sont remplacés.
(W / 'stub').mkdir(exist_ok=True); (W / 'stub/ml.js').write_text('export const TransformRequestManager={addHeader(){}};'); (W / 'stub/cst.js').write_text('export default {};')
style = subprocess.run([W / 'node_modules/.bin/esbuild', R / 'apps/mobile/src/screens/map/map-style.ts', '--bundle', '--format=iife', '--global-name=ZStyle', f'--alias:@maplibre/maplibre-react-native={W}/stub/ml.js', f'--alias:expo-constants={W}/stub/cst.js'], capture_output=True, text=True, check=True).stdout
sv = {}
for n, s in dict(search='', local_gas_station='-fill', local_parking='', ev_station='-fill', history='', warning='', my_location='', close='', chevron_right='', home='-fill', work='-fill', theaters='-fill', train='-fill', local_hospital='-fill', storefront='-fill', park='-fill', stadium='-fill', volume_up='-fill', volume_off='-fill', check_circle='-fill', directions_walk='', photo_camera='-fill', turn_right='', turn_left='', turn_slight_right='', turn_slight_left='', straight='', ramp_right='', ramp_left='', roundabout_right='', u_turn_left='', flag='-fill', merge='', menu='', settings='', bolt='-fill', notifications='-fill', keyboard_arrow_down='', mic='', bookmark='', call='-fill', add='', map='-fill', restaurant='-fill', local_cafe='-fill', bakery_dining='-fill', medication='-fill', shopping_cart='-fill', account_balance='-fill', build='-fill', local_car_wash='-fill', hotel='-fill', mail='-fill', school='-fill', fitness_center='-fill', church='-fill', location_on='-fill', local_mall='-fill', backspace='-fill', cancel='-fill', shift='').items():
    sv[n] = re.search(r' d="([^"]+)"', (W / f'node_modules/@material-symbols/svg-500/rounded/{n}{s}.svg').read_text()).group(1)
sv['bookmark_plein'] = re.search(r' d="([^"]+)"', (W / 'node_modules/@material-symbols/svg-500/rounded/bookmark-fill.svg').read_text()).group(1)
def cadre(p):
    """Icône recadrée sur son dessin, au carré."""
    from PIL import Image; import io
    i = Image.open(p).convert('RGBA'); i = i.crop(i.getchannel('A').point(lambda a: 255 * (a > 24)).getbbox()); c = max(i.size); q = Image.new('RGBA', (c, c)); q.paste(i, ((c - i.width) // 2, (c - i.height) // 2)); q.thumbnail((200, 200)); f = io.BytesIO(); q.save(f, 'WEBP', quality=90); return 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()
sig = {n: cadre(R / f'apps/mobile/assets/signaler/{n}.webp') for n in 'accident bouchon travaux danger vehicule route_fermee meteo zone_danger'.split()}
gl = {f'{n}/{r}': base64.b64encode((W / f'{n.replace(" ", "_")}_{r}.pbf').read_bytes()).decode() for n in ('Noto Sans Regular', 'Noto Sans Bold') for r in ('0-255', '256-511')}
t = (H / 'template.html').read_text()
for k, v in {'%FONT%': b(W / 'f.woff2', 'font/woff2'), '%MLCSS%': re.sub(r'url\("?data:[^)]*\)', 'none', (W / 'node_modules/maplibre-gl/dist/maplibre-gl.css').read_text()),
             '%ML%': (W / 'node_modules/maplibre-gl/dist/maplibre-gl.js').read_text().replace('</script', '<\\/script'), '%THREE%': (M / 'reims-3d/vendor/three.iife.js').read_text().replace('</script', '<\\/script'),
             '%STYLE%': style, '%DATA%': (H / 'donnees.json').read_text(), '%VOITURES%': (H / 'voitures.json').read_text(), '%FLECHE%': (H / 'fleche.json').read_text(), '%TUILES%': (W / 'tuiles.json').read_text(), '%GLYPHES%': json.dumps(gl), '%VILLE%': (W / 'ville.json').read_text(), '%SVG%': json.dumps(sv), '%IMG%': json.dumps(sig), '%BASE%': base64.b64encode((H / 'lieux.json.gz').read_bytes()).decode(), '%JS%': (H / 'premium.js').read_text() + '\n' + (H / 'recherche.js').read_text()}.items():
    t = t.replace(k, v)
(M / 'premium.html').write_text(t); print(f'{len(t) / 1e6:.2f} Mo')
