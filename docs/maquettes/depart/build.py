"""Construit ../depart.html. Cartes : style de l'app (map-style.ts) rendu dans Chrome, tracés de l'API Zelo (24/12/2026)."""
import base64, json, pathlib
H = pathlib.Path(__file__).parent
b = lambda f: base64.b64encode((H / f).read_bytes()).decode()
pos = json.loads((H / 'pos.json').read_text())
v = {'%FONT%': b('f.woff2'), '%ICONES%': b('ic.woff2'), '%IC%': (H / 'ic.json').read_text(), '%POS%': json.dumps(pos),
     '%IMG%': json.dumps({k + n: 'data:image/jpeg;base64,' + b(f'c-{k}{n}.jpg') for k in pos for n in ('', '-nuit')}),
     '%ETAPES%': (H / 'etapes.json').read_text()}
s = (H / 'template.html').read_text()
for k, x in v.items(): s = s.replace(k, x)
(H.parent / 'depart.html').write_text(s)
