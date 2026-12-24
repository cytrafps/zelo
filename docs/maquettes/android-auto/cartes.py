"""Cartes de la maquette Android Auto : le style de l'app (map-style.ts, compilé en style.js) rendu dans Chrome,
sur la surface que la voiture laisse à Zelo (800 × 400, au-dessus de la barre d'Android Auto).
À lancer dans un dossier de travail qui contient carte.html, maplibre-gl.js et .css (npm), style.js (esbuild, comme
../premium/build.py), r.json et r2.json. Trajets : API Zelo, gare de Reims vers gare de Bazancourt (r.json, r2.json, relevés le 24/12/2026)."""
import json, math, pathlib, sys
import requests
from playwright.sync_api import sync_playwright
R = json.load(open('r.json'))['routes'][0]; RR = json.load(open('r2.json'))['routes']; C = R['coordinates']
m = lambda a, b: math.hypot((b[0] - a[0]) * 72700, (b[1] - a[1]) * 111200)
cum = [0]
for a, b in zip(C, C[1:]): cum.append(cum[-1] + m(a, b))
k = cum[-1] / R['distance']; pas = [0]
for s in R['steps']: pas.append(pas[-1] + s['distance'])
def a(d):
    d = max(0, min(d * k, cum[-1])); i = next(i for i in range(1, len(C)) if cum[i] >= d); t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] or 1)
    return [C[i - 1][0] + (C[i][0] - C[i - 1][0]) * t, C[i - 1][1] + (C[i][1] - C[i - 1][1]) * t]
def conduite(etape, reste, z, devant=60, **o):
    """La voiture à `reste` mètres de la manœuvre `etape`, dans la partie de l'écran que rien ne couvre."""
    d = pas[etape] - reste; p, q = a(d), a(d + devant)
    return dict(c=p, z=z, p=60, b=math.degrees(math.atan2((q[0] - p[0]) * 72700, (q[1] - p[1]) * 111200)), pad=dict(top=210, bottom=0, left=344, right=72), r=[C], ici=1, **o)
ap = dict(top=60, bottom=36, left=376, right=48); T = [RR[2]['coordinates'], RR[0]['coordinates']]
V = dict(accueil=conduite(2, 130, 16.9, 80) | dict(r=[]),
         apercu0=dict(fit=ap, r=[T[1], T[0]], bout=1), apercu1=dict(fit=ap, r=[T[0], T[1]], bout=1),
         ville=conduite(2, 250, 17.6), voies=conduite(7, 430, 16.35, 150), rond=conduite(8, 90, 17.6, 40), travaux=conduite(7, 9000, 16.7, 200, pin=a(pas[7] - 8600)), arrivee=conduite(18, 40, 17.9, 20, pin=C[-1]))
JS = '''async ([v, dark, LARGE]) => { const m = window.m = new maplibregl.Map({ container: 'm', style: S.mapStyle(dark), center: v.c || [4.08, 49.31], zoom: v.z || 11, pitch: v.p || 0, bearing: v.b || 0, maxPitch: 60, preserveDrawingBuffer: true, fadeDuration: 0, attributionControl: false });
 await new Promise(r => m.on('load', r)); const lab = 'noms-rues'; // En roulant, aucun nom sur la carte : la carte de manœuvre les donne déjà.
 if (!v.fit) for (const l of m.getStyle().layers) if (l.type === 'symbol') m.setLayoutProperty(l.id, 'visibility', 'none');
 // Style de la voiture : l'écran se lit de plus loin, la chaussée s'élargit et le trajet tient dedans.
 if (!v.fit) for (const l of m.getStyle().layers) if (/^(rues|routes|axes|autoroutes)/.test(l.id)) { const e = l.paint['line-width']; m.setPaintProperty(l.id, 'line-width', [...e.slice(0, 3), ...e.slice(3).map((x, i) => i % 2 ? x * LARGE : x)]); }
 m.setLight({ anchor: 'viewport', color: '#FFFFFF', intensity: dark ? .3 : .22, position: [1.5, 200, 40] });
 const C = dark ? ['#0A2A66', '#5C9BFF', '#5B7699', '#3C5371'] : ['#083C94', '#1B6EF3', '#7C97BF', '#B4C7E4'];
 const W = (...a) => ['interpolate', ['linear'], ['zoom'], ...a], F = c => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } });
 v.r.map((c, i) => [c, i]).reverse().forEach(([c, i]) => { m.addSource('t' + i, { type: 'geojson', data: F(c) }); [[0, i ? [9, 6, 12, 8, 17, 24] : [9, 8, 12, 11, 17, 34]], [1, i ? [9, 4, 12, 6, 17, 20] : [9, 5.4, 12, 8, 17, 27]]].forEach(([k, w]) => m.addLayer({ id: `t${i}-${k}`, type: 'line', source: 't' + i, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C[(i ? 2 : 0) + k], 'line-width': W(...w) } }, lab)); });
 if (v.fit) { const b = new maplibregl.LngLatBounds(); v.r.flat().forEach(c => b.extend(c)); m.fitBounds(b, { padding: v.fit, duration: 0 }); } else m.jumpTo({ center: v.c, zoom: v.z, pitch: v.p, bearing: v.b, padding: v.pad });
 await new Promise(r => m.once('idle', r)); await new Promise(r => setTimeout(r, 300));
 const P = c => { const p = m.project(c); return [Math.round(p.x), Math.round(p.y)]; }; return { ici: v.ici ? P(v.c) : 0, pin: v.pin ? P(v.pin) : 0, bouts: v.bout ? [P(v.r[0][0]), P(v.r[0].at(-1))] : 0 }; }'''
s = requests.Session(); cache = {}
def h(route):
    u = route.request.url
    if not u.startswith('http'): return route.continue_()
    if u not in cache: r = s.get(u, timeout=30); cache[u] = (r.status_code, r.content, r.headers.get('content-type', 'application/octet-stream'))
    c, b, t = cache[u]; route.fulfill(status=c, body=b, headers={'content-type': t, 'access-control-allow-origin': '*'})
out = {}; n0 = sys.argv[1:]
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'])
    for n, v in V.items():
        if n0 and n not in n0: continue
        for d in (0, 1):
            pg = br.new_page(viewport=dict(width=800, height=400), device_scale_factor=2); pg.route('**/*', h); pg.on('console', lambda x: x.type == 'error' and print(x.text[:160]))
            pg.goto(pathlib.Path('carte.html').resolve().as_uri()); out[n] = pg.evaluate(JS, [v, bool(d), 1.9]); pg.screenshot(path=f'c-{n}{"-nuit" if d else ""}.jpg', type='jpeg', quality=80); pg.close()
        print(n, out[n], flush=True)
try: vieux = json.load(open('pos.json'))
except OSError: vieux = {}
json.dump(vieux | out, open('pos.json', 'w'))
