"""Relève les données de la maquette sur l'API de Zelo : trajets, stations, parkings et bornes. Sortie : donnees.json."""
import json, math, pathlib, urllib.parse, urllib.request
H = pathlib.Path(__file__).parent
API = 'https://zelo.skadetweaks.com/v1/'
def api(p, **q): return json.load(urllib.request.urlopen(urllib.request.Request(API + p + '?' + urllib.parse.urlencode(q), headers={'User-Agent': 'zelo-maquette'}), timeout=40))
ICI = (4.03010, 49.25165)          # rue Hincmar, près de la cathédrale
LIEUX = [  # lieux publics ; Maison et Travail sont des exemples
    ('operaims', 'Cinéma Opéraims', "72 place Drouet-d'Erlon", 'theaters', 4.0265756, 49.2566),
    ('gare', 'Gare de Reims', 'Boulevard Joffre', 'train', 4.0245, 49.2587),
    ('chu', 'Hôpital Robert-Debré', 'Avenue du Général-Koenig', 'local_hospital', 4.0262, 49.2297),
    ('halles', 'Halles du Boulingrin', 'Rue de Mars', 'storefront', 4.0326, 49.2611),
    ('champagne', 'Parc de Champagne', 'Avenue du Général-Giraud', 'park', 4.0560, 49.2405),
    ('stade', 'Stade Auguste-Delaune', 'Chaussée Bocquaine', 'stadium', 4.0247, 49.2466),
    ('maison', 'Maison', "Avenue d'Épernay", 'home', 4.0118, 49.2402),
    ('travail', 'Travail', 'Bezannes', 'work', 3.9945, 49.2155),
]
def trajet(r):
    return dict(d=round(r['distance']), t=round(r['duration']), c=[[round(a, 6), round(b, 6)] for a, b in r['coordinates']],
                v=[[l['at'], l['kmh']] for l in r.get('limits') or []],
                e=[dict(k=s['type'], d=round(s['distance'], 1), i=s['shape'], r=s.get('street', ''), n=s['instruction'], x=s.get('roundaboutExit'), s=s.get('exit'), p=s.get('toward'), v=s.get('lanes'), f=s.get('control')) for s in r['steps']])
out = {'ici': ICI, 'lieux': []}
def routes(lon, lat, alt=1): return [trajet(r) for r in api('route', **{'from': f'{ICI[1]},{ICI[0]}', 'to': f'{lat},{lon}', 'mode': 'car', 'alternates': alt})['routes'][:2]]
for k, n, a, i, lon, lat in LIEUX:
    out['lieux'].append(dict(id=k, nom=n, adr=a, ico=i, r=routes(lon, lat))); print(n, [(r['t'], r['d']) for r in out['lieux'][-1]['r']])
# Le matin chez soi, le soir au travail : les mêmes lieux, vus de là-bas.
def moment(de):
    a = next(l for l in out['lieux'] if l['id'] == de)['r'][0]['c'][-1]; o = {}
    for l in out['lieux']:
        if l['id'] in ('maison', 'travail', 'gare', 'halles', 'stade', 'champagne') and l['id'] != de:
            z = l['r'][0]['c'][-1]; o[l['id']] = [trajet(r) for r in api('route', **{'from': f'{a[1]},{a[0]}', 'to': f'{z[1]},{z[0]}', 'mode': 'car', 'alternates': int(l['id'] in ('maison', 'travail'))})['routes'][:2]]
    return {'de': de, 'p': o['gare'][0]['c'][0], 'r': o}
out['moments'] = {'matin': moment('maison'), 'soir': moment('travail')}
w = api('route', **{'from': '49.25664,4.02628', 'to': '49.25637,4.02672', 'mode': 'walk'})['routes'][0]
out['pied'] = dict(c=w['coordinates'], d=round(w['distance']), t=round(w['duration']))
st = [s for s in api('fuel-stations', bbox='3.975,49.222,4.088,49.29')['items'] if 'E10' in s['prices']]
st.sort(key=lambda s: math.hypot((s['lon'] - ICI[0]) * 72700, (s['lat'] - ICI[1]) * 111200))
out['stations'] = [dict(id=s['id'], lon=round(s['lon'], 5), lat=round(s['lat'], 5), adr=s['address'], p=s['prices'], le=s['pricedAt']['E10'][:10], r=routes(s['lon'], s['lat'], 0)[:1]) for s in st[:12]]
for s in out['stations']: print(s['adr'], s['p']['E10'], s['r'][0]['t'])
out['parkings'] = [dict(id=p['id'], nom=p['name'].replace('Parking ', ''), lon=p['lon'], lat=p['lat'], places=p['capacity'], offert=p['tariff']['free'], t=p['tariff'].get('stays') or p['tariff']['prices'], type=p['kind'], r=routes(p['lon'], p['lat'], 0)[:1]) for p in api('parkings', bbox='4.015,49.247,4.045,49.263')['items'] if p['tariff']]
print([(p['nom'], p['t']) for p in out['parkings']])
b = api('charge-stations', bbox='4.01,49.243,4.05,49.267')['items']; print(len(b), json.dumps(b[0])[:900])
out['bornes'] = b
json.dump(out, open(H / 'donnees.json', 'w'), ensure_ascii=False, separators=(',', ':'))
