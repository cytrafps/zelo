"""Relevé des trois villes de la maquette sur l'API publique de Zelo : écrit donnees.json.
    python3 donnees.py        # une requête par seconde, la limite de l'API"""
import json, pathlib, re, subprocess, time
H = pathlib.Path(__file__).parent; API = 'https://zelo.skadetweaks.com/v1'
VILLES = {'reims': ('Reims', 'Marne', [4.034, 49.254], '3.965,49.205,4.105,49.300'), 'lyon': ('Lyon', 'Métropole de Lyon', [4.842, 45.757], '4.795,45.72,4.905,45.79'), 'strasbourg': ('Strasbourg', 'Bas-Rhin', [7.752, 48.580], '7.69,48.535,7.82,48.625')}
FUELS = ('Gazole', 'E10', 'SP98', 'E85')
def lire(chemin):
    r = subprocess.run(['curl', '-sf', '-m', '25', f'{API}/{chemin}'], capture_output=True, text=True, check=True).stdout; time.sleep(1.1); return json.loads(r)['items']
PETITS = {'de', 'du', 'des', 'la', 'le', 'les', 'et', 'à', 'au', 'aux', 'en', 'sur', 'rue', 'avenue', 'boulevard', 'route', 'place', 'quai', 'chemin', 'cours', 'impasse', 'bis', 'ter'}
SIGLES = {'RN', 'LPA', 'TGV', 'CHU', 'UGC', 'PEX', 'CCV', 'P+R', 'ZI', 'ZA', 'ZAC', 'KFC', 'IKEA', 'BP', 'P1', 'P2', 'P3', 'A4', 'N4'}
def casse(t):
    """Les sources écrivent en capitales : « 12, AVENUE BREBANT » devient « 12 avenue Brebant »."""
    t = re.sub(r'\s+', ' ', t).strip(' -/|').replace("' ", "'"); t = re.sub(r'^(\d+)(?: ?(BIS|TER|bis|ter))?,', r'\1 \2', t); t = re.sub(r'\bAV\.?\b', 'AVENUE', t); t = re.sub(r'\bB(?:VD|LD|D|d)\.?\b', 'BOULEVARD', t); t = re.sub(r'\bR(?:TE|te)\b', 'ROUTE', t); t = re.sub(r' - LPA$|^LPA (?=P)|^50five-S FR ', '', t); m = []
    for x in t.split():
        b = x.lower()
        m.append(x if x.upper().strip('()') in SIGLES or re.search(r'\d', x) else b if b in PETITS else re.sub(r"^(d'|l')?(\w)", lambda g: (g[1] or '') + g[2].upper(), b) if sum(c.isupper() for c in x) > len(x) / 2 and len(x) > 1 else b if b in PETITS and len(m) else x)
    t = ' '.join(m); return t[:1].upper() + t[1:]
def borne(s):
    n = re.sub(r'\s+', ' ', s['name']); n = re.sub(r'/[\w-]{5,}$', '', n); n = re.sub(r' - powered by .*| PDL\d.*|, France$', '', n); op = re.sub(r' France$', '', s['operator']).strip()
    for o in (s['operator'], op): n = re.sub(rf'^{re.escape(o)}\s*[-|/]\s*', '', n)
    return casse(op if len(n) < 6 or re.fullmatch(r'[A-Z0-9]{8,}', n) or n.lower() == s['operator'].lower() else n), casse(op)
out = {}
for cle, (nom, dep, centre, bbox) in VILLES.items():
    v = out[cle] = dict(nom=nom, dep=dep, c=centre)
    v['parking'] = [dict(n=casse(re.sub(r'^(Parking|Parc)( de stationnement)? (?!(?:du|de|des)\b)(?=\S)', '', p['name'])), lat=p['lat'], lon=p['lon'], places=p['capacity'], h=p['maxHeight'], gratuit=p['fee'] is False, pmr=p['disabled'], relais=p['parkRide'], op=p['operator'], prix=[[x['minutes'], x['cents']] for x in (p['tariff'] or {}).get('prices', [])], offert=(p['tariff'] or {}).get('free', 0)) for p in lire(f'parkings?bbox={bbox}')]
    vus = {}      # un même parking est parfois dessiné deux fois dans OpenStreetMap
    for p in sorted(v['parking'], key=lambda p: -(p['places'] or 0)): vus.setdefault((p['n'] or p['lat'], round(p['lat'], 2)), p)
    v['parking'] = list(vus.values())
    g = {}
    for s in lire(f'charge-stations?bbox={bbox}'):
        n, op = borne(s); k = (op, round(s['lat'], 3), round(s['lon'], 3)); q = g.setdefault(k, dict(n=n, op=op, lat=s['lat'], lon=s['lon'], kw=0, total=0, connus=0, libres=0, prix=None)); q['total'] += s['total']; q['kw'] = max(q['kw'], s['maxPowerKw'])
        if s['available'] is not None: q['connus'] += s['total']; q['libres'] += s['available']
        if s['price'] and not q['prix']: q['prix'] = 0 if s['price']['free'] else s['price']['kwh']
    v['recharge'] = list(g.values())
    v['carburant'] = [dict(n=casse(s['address']), ville=casse(s['city'].replace('-', ' - ')).replace(' - ', '-'), lat=s['lat'], lon=s['lon'], prix={f: [s['prices'][f], s['pricedAt'].get(f)] for f in FUELS if f in s['prices']}) for s in lire(f'fuel-stations?bbox={bbox}')]
    v['tendance'] = {f: round((t[-1]['avg'] - t[-8]['avg']) * 100) for f in FUELS if len(t := lire(f'fuel-trend?bbox={bbox}&fuel={f}&days=30')) > 8}
    r = {}
    for x in lire(f'closures?bbox={bbox}'): q = r.setdefault(x['name'], dict(n=x['name'].strip(), url=x['url'], de=x['from'], a=x['to'], heures=x['periodic'], ferme=x['active'], l=[])); q['l'] += [[[round(a, 5), round(b, 5)] for a, b in l] for l in x['lines']]
    v['rues'] = list(r.values())
out['releve'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
(H / 'donnees.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
