"""Lieux, adresses et trajets de la recherche. Sortie : lieux.json.gz.

Lieux et horaires : OpenStreetMap (ODbL). Adresses : Base Adresse Nationale (Licence Ouverte). Trajets : API de Zelo.
Le départ est toujours le même, donc les trajets forment un arbre : un trajet déjà relevé qui passe devant un lieu donne
aussi le sien. On ne demande que ceux qui manquent, une fois par seconde (la limite de l'API).
    python3 lieux.py <dossier de travail>      # reprend où il s'est arrêté ; --sans-reseau : réécrit seulement la sortie"""
import collections, csv, datetime as dt, gzip, json, math, pathlib, re, subprocess, sys, time, unicodedata, urllib.parse, urllib.request
from opening_hours import OpeningHours, State
H = pathlib.Path(__file__).parent; W = pathlib.Path(sys.argv[1]); ICI = (4.03010, 49.25165)
O, S, E, N = 4.0005, 49.2262, 4.0634, 49.2806      # la zone des tuiles de la maquette
JOUR = dt.datetime(2026, 12, 22)
MX, MY = 111320 * math.cos(math.radians(49.25)), 110574
ecart = lambda a, b: math.hypot((a[0] - b[0]) * MX, (a[1] - b[1]) * MY)

# Balise OSM : (catégorie, nom au singulier)
TYPES = {
    'amenity=restaurant': ('manger', 'Restaurant'), 'amenity=fast_food': ('manger', 'Restauration rapide'), 'amenity=cafe': ('cafe', 'Café'), 'amenity=bar': ('cafe', 'Bar'), 'amenity=pub': ('cafe', 'Bar'),
    'shop=supermarket': ('courses', 'Supermarché'), 'shop=convenience': ('courses', 'Épicerie'), 'shop=bakery': ('boulangerie', 'Boulangerie'), 'shop=pastry': ('boulangerie', 'Pâtisserie'),
    'amenity=pharmacy': ('pharmacie', 'Pharmacie'), 'amenity=bank': ('banque', 'Banque'), 'shop=car_repair': ('garage', 'Garage'), 'amenity=car_wash': ('lavage', 'Station de lavage'), 'tourism=hotel': ('hotel', 'Hôtel'),
    'amenity=hospital': ('sante', 'Hôpital'), 'amenity=clinic': ('sante', 'Clinique'), 'amenity=doctors': ('sante', 'Médecin'), 'amenity=dentist': ('sante', 'Dentiste'), 'healthcare=laboratory': ('sante', 'Laboratoire'), 'amenity=veterinary': ('sante', 'Vétérinaire'),
    'amenity=post_office': ('poste', 'Bureau de poste'), 'amenity=cinema': ('culture', 'Cinéma'), 'amenity=theatre': ('culture', 'Théâtre'), 'tourism=museum': ('culture', 'Musée'), 'amenity=library': ('culture', 'Médiathèque'), 'amenity=arts_centre': ('culture', 'Salle de spectacle'), 'amenity=nightclub': ('culture', 'Discothèque'),
    'amenity=townhall': ('public', 'Mairie'), 'amenity=police': ('public', 'Police'), 'amenity=courthouse': ('public', 'Tribunal'), 'amenity=school': ('ecole', 'École'), 'amenity=kindergarten': ('ecole', 'Crèche'), 'amenity=college': ('ecole', 'Établissement supérieur'), 'amenity=university': ('ecole', 'Université'), 'amenity=driving_school': ('ecole', 'Auto-école'),
    'leisure=park': ('parc', 'Parc'), 'leisure=stadium': ('sport', 'Stade'), 'leisure=sports_centre': ('sport', 'Salle de sport'), 'leisure=fitness_centre': ('sport', 'Salle de sport'), 'leisure=swimming_pool': ('sport', 'Piscine'), 'leisure=ice_rink': ('sport', 'Patinoire'), 'leisure=sports_hall': ('sport', 'Gymnase'),
    'railway=station': ('gare', 'Gare'), 'amenity=place_of_worship': ('culte', 'Lieu de culte'), 'tourism=attraction': ('culture', 'Monument'), 'amenity=marketplace': ('courses', 'Marché'), 'amenity=car_rental': ('garage', 'Location de voitures'),
    'shop=hairdresser': ('boutique', 'Coiffeur'), 'shop=optician': ('boutique', 'Opticien'), 'shop=florist': ('boutique', 'Fleuriste'), 'shop=butcher': ('courses', 'Boucherie'), 'shop=books': ('boutique', 'Librairie'), 'shop=clothes': ('boutique', 'Vêtements'), 'shop=shoes': ('boutique', 'Chaussures'), 'shop=jewelry': ('boutique', 'Bijouterie'),
    'shop=doityourself': ('boutique', 'Bricolage'), 'shop=furniture': ('boutique', 'Meubles'), 'shop=electronics': ('boutique', 'Électronique'), 'shop=mobile_phone': ('boutique', 'Téléphonie'), 'shop=beauty': ('boutique', 'Institut de beauté'), 'shop=alcohol': ('courses', 'Caviste'), 'shop=wine': ('courses', 'Caviste'), 'shop=confectionery': ('boulangerie', 'Confiserie'), 'shop=chocolate': ('boulangerie', 'Chocolaterie'), 'shop=tobacco': ('boutique', 'Tabac'), 'shop=newsagent': ('boutique', 'Presse'), 'shop=toys': ('boutique', 'Jouets'), 'shop=sports': ('boutique', 'Sport'), 'shop=car': ('garage', 'Concessionnaire'), 'shop=car_parts': ('garage', 'Pièces auto'), 'shop=tyres': ('garage', 'Pneus'), 'shop=mall': ('boutique', 'Centre commercial'), 'shop=department_store': ('boutique', 'Grand magasin'), 'shop=variety_store': ('boutique', 'Bazar'), 'shop=greengrocer': ('courses', 'Primeur'), 'shop=cheese': ('courses', 'Fromagerie'), 'shop=bicycle': ('boutique', 'Vélos'), 'shop=gift': ('boutique', 'Cadeaux'), 'shop=pet': ('boutique', 'Animalerie'), 'shop=perfumery': ('boutique', 'Parfumerie'), 'shop=laundry': ('boutique', 'Laverie'), 'shop=dry_cleaning': ('boutique', 'Pressing')}
CUISINE = {'french': 'Français', 'regional': 'Français', 'pizza': 'Pizza', 'italian': 'Italien', 'burger': 'Burger', 'kebab': 'Kebab', 'sushi': 'Japonais', 'japanese': 'Japonais', 'asian': 'Asiatique', 'chinese': 'Asiatique', 'vietnamese': 'Asiatique', 'thai': 'Asiatique', 'indian': 'Indien', 'sandwich': 'Sandwichs', 'crepe': 'Crêpes', 'couscous': 'Couscous', 'chicken': 'Poulet', 'tacos': 'Tacos', 'mexican': 'Tacos', 'lebanese': 'Libanais'}
plat = lambda s: re.sub(r"[-’']", ' ', unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower())

def horaires(txt):
    """Sept jours d'ouvertures à partir du 22/12/2026, en minutes, jours fériés compris. None si la valeur n'est pas lisible."""
    try: iv = list(OpeningHours(txt, country='FR').intervals(JOUR, JOUR + dt.timedelta(days=7)))
    except Exception: return None
    if any(i[2] == State.UNKNOWN for i in iv): return None
    return [[round((a - JOUR).total_seconds() / 60), round((b - JOUR).total_seconds() / 60)] for a, b, e, *_ in iv if e == State.OPEN]

# ————— adresses —————
rues = collections.defaultdict(list)
for a in csv.DictReader(gzip.open(W / 'ban51.csv.gz', 'rt'), delimiter=';'):
    x, y = float(a['lon']), float(a['lat'])
    if O < x < E and S < y < N and a['numero']: rues[(a['nom_voie'], a['nom_commune'])].append((int(a['numero']), a['rep'], x, y))
maille = collections.defaultdict(list)
for (rue, ville), l in rues.items():
    for n, r, x, y in l: maille[int(x * 1500), int(y * 2200)].append((x, y, rue, ville))
def rue_de(p):
    c = [(ecart(p, q), q[2], q[3]) for i in (-1, 0, 1) for j in (-1, 0, 1) for q in maille.get((int(p[0] * 1500) + i, int(p[1] * 2200) + j), ())]
    return min(c)[1:] if c and min(c)[0] < 60 else ('', '')

# ————— lieux —————
lieux, vus = [], collections.defaultdict(list)
for e in json.load(open(W / 'lieux-brut.json'))['elements']:
    t, c = e['tags'], e.get('center', e); p = (c['lon'], c['lat']); nom = t['name'].strip().replace('Boulagerie', 'Boulangerie')
    typ = next((f'{k}={t[k]}' for k in ('amenity', 'shop', 'tourism', 'leisure', 'railway', 'healthcare') if k in t and f'{k}={t[k]}' in TYPES), None)
    if not typ or not (O < p[0] < E and S < p[1] < N) or len(nom) < 2 or t.get('access') == 'private': continue
    if any(ecart(p, q) < 60 for q in vus[plat(nom)]): continue
    vus[plat(nom)].append(p); cat, lib = TYPES[typ]; voie, ville = rue_de(p); voie = t.get('addr:street') or voie; num = t.get('addr:housenumber', '') if t.get('addr:street') else ''
    tel = re.sub(r'^\+33\s*\(?0?\)?\s*', '0', (t.get('phone') or t.get('contact:phone') or '').split(';')[0]).strip(); tel = re.sub(r'\D', '', tel)
    cu = next((CUISINE[x.strip()] for x in t.get('cuisine', '').split(';') if x.strip() in CUISINE), '')
    lieux.append(dict(n=nom, c=cat, l=lib, x=round(p[0], 5), y=round(p[1], 5), a=(num + ' ' + voie).strip(), v=ville, h=horaires(t['opening_hours']) if 'opening_hours' in t else None, t=tel if len(tel) == 10 else '', u=cu, m=plat(t.get('brand', ''))))
print(len(lieux), 'lieux,', sum(l['h'] is not None for l in lieux), 'avec horaires,', len(rues), 'rues'); print(collections.Counter(l['c'] for l in lieux).most_common())

# ————— trajets —————
buts = []
for l in rues.values():
    pris = []
    for n, r, x, y in sorted(l):
        if all(ecart((x, y), q) > 90 for q in pris): pris.append((x, y))
    buts += pris
f = W / 'arbre.json'; arbre = json.loads(f.read_text()) if f.exists() else {'faits': [], 'r': []}
couvert = collections.defaultdict(set)
def couvre(c):
    for a, b in zip(c, c[1:]):
        k = max(1, math.ceil(ecart(a, b) / 8))
        for i in range(k + 1): x, y = (a[0] + (b[0] - a[0]) * i / k) * MX, (a[1] + (b[1] - a[1]) * i / k) * MY; couvert[int(x // 25), int(y // 25)].add((round(x, 1), round(y, 1)))
def pres(p, d):
    x, y = p[0] * MX, p[1] * MY; i, j = int(x // 25), int(y // 25)
    return any(math.hypot(q[0] - x, q[1] - y) < d for a in (-1, 0, 1) for b in (-1, 0, 1) for q in couvert.get((i + a, j + b), ()))
for r in arbre['r']: couvre(r['c'])
# Les lieux d'abord, à 12 m près : la rue d'à côté peut coûter un détour. Puis les adresses, à 24 m.
loin = lambda l: sorted(set(l), key=lambda p: -ecart(p, ICI)); faits = {tuple(p) for p in arbre['faits']}; buts = [(p, 12) for p in loin([(l['x'], l['y']) for l in lieux])] + [(p, 24) for p in loin(buts)]; t0 = time.time(); k = 0
for i, (p, marge) in enumerate(buts):
    if '--sans-reseau' in sys.argv or p in faits or pres(p, marge): continue
    if any(ecart(p, q) < marge / 2 for q in faits): continue   # même porte
    u = 'https://zelo.skadetweaks.com/v1/route?' + urllib.parse.urlencode({'from': f'{ICI[1]},{ICI[0]}', 'to': f'{p[1]},{p[0]}', 'mode': 'car', 'alternates': 0})
    for essai in range(4):
        try: r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'zelo-maquette'}), timeout=30))['routes'][0]; break
        except urllib.error.HTTPError as e: r = None; time.sleep(6 if e.code == 429 else 1.1)
        except Exception: r = None; time.sleep(3)
    faits.add(p); arbre['faits'].append(p); k += 1
    if r:
        q = dict(b=p, d=round(r['distance']), t=round(r['duration']), c=[[round(a, 5), round(b, 5)] for a, b in r['coordinates']], v=[[l['at'], l['kmh']] for l in r.get('limits') or []],
                 e=[[s['type'], s['shape'], round(s['distance']), round(s['duration']), s.get('street', ''), s['instruction'] if not s.get('street') else '', s.get('roundaboutExit') or 0, s.get('exit') or '', ', '.join(s.get('toward') or []), s.get('control') or ''] for s in r['steps']])
        arbre['r'].append(q); couvre(q['c'])
    if k % 50 == 0: f.write_text(json.dumps(arbre)); print(f'{i}/{len(buts)} buts, {k} demandes, {time.time() - t0:.0f} s', flush=True)
    time.sleep(1.05)
if '--sans-reseau' not in sys.argv: f.write_text(json.dumps(arbre))
print('fini', len(arbre['r']), 'trajets', flush=True)

# ————— sortie : tracés en écarts successifs (les débuts communs se compressent), textes en table —————
def trace(c):
    o, a, b = [], 0, 0
    for x, y in c: x, y = round(x * 1e5), round(y * 1e5); o += [x - a, y - b]; a, b = x, y
    return o
txt = {}; T = lambda s: txt.setdefault(s, len(txt)); T('')
ordre = sorted(arbre['r'], key=lambda r: r['c']); sien = {tuple(r['b']): n for n, r in enumerate(ordre)}
rr = [dict(t=r['t'], d=r['d'], c=trace(r['c']), v=r['v'], e=[[e[0], e[1], e[2], e[3], T(e[4]), T(e[5]), e[6], T(e[7]), T(e[8]), T(e[9])] for e in r['e']]) for r in ordre]
vr = []
for (rue, ville), l in sorted(rues.items()):
    l = sorted(set(l)); a = b = m = 0; o = []
    for n, r, x, y in l: x, y = round(x * 1e5), round(y * 1e5); o += [n - m, r or 0, x - a, y - b]; m, a, b = n, x, y
    vr.append([rue, ville, o])
s = json.dumps(dict(lieux=[[l['n'], l['c'], l['l'], l['x'], l['y'], l['a'], l['v'], l['h'], l['t'], l['u'], l['m'], sien.get((l['x'], l['y']), -1)] for l in lieux], rues=vr, r=rr, txt=list(txt)), ensure_ascii=False, separators=(',', ':')).encode()
g = gzip.compress(s, 9, mtime=0); (H / 'lieux.json.gz').write_bytes(g); print(f'{len(s) / 1e6:.2f} Mo, {len(g) / 1e3:.0f} Ko compressés')
