"""Grilles de péage APRR et AREA, et place de chaque gare, pour l'API (services/api/internal/toll).

    python3 build.py <dossier avec gares.csv, aprr.csv, area.csv>      (pyproj)

Jeux de data.gouv.fr :
- gares.csv : « gares-de-peage-du-reseau-routier-national-concede » (ministère des Transports, ODC-BY), positions officielles ;
- aprr.csv, area.csv : « tarifs-autoroutes-aprr » (Licence Ouverte), tarifs au 1er février 2026.

Le fichier APRR coupe mal ses noms : « MACON » / « CENTRE ALLAINES » au lieu de « MACON CENTRE » / « ALLAINES ». On recolle les
deux colonnes et on recoupe sur les noms sûrs ; une ligne n'est gardée que si une seule coupe est possible.

Rien n'est deviné : une gare est placée si son nom est celui d'une gare officielle, ou par la table A_LA_MAIN ci-dessous,
relue une par une. Les autres sont affichées et restent sans position (leur tarif ne servira pas)."""
import csv, json, math, pathlib, re, sys, unicodedata
from collections import Counter, defaultdict
from pyproj import Transformer

SRC = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(__file__).parents[2] / 'services/api/internal/toll'
CLASSES = '12345'

# Nom dans la grille → nom officiel, quand ils diffèrent.
A_LA_MAIN = {
    'aprr': {
        'AMBOISE CH.RENAULT': 'Amboise Chateau Renault', 'BEAUMONT': 'Beaumont', 'CHALONS LA VEUVE': 'La Veuve', 'CHALONS MOURMELON': 'Mourmelon',
        'CHARMONT (LIM.CONC)': 'Charmont-s-Barbuise', 'REIMS OUEST (THILLOIS)': 'Thillois', 'REIMS EST (TAISSY)': 'Taissy', 'REIMS NORD (ORMES)': 'Ormes', 'REIMS SUD': 'Portes du Vignoble',
        'ST GERMAIN LES VERGNE': 'Saint Germain Les Vergnes', 'ST HILAIRE': 'Saint Hilaire les Andresis', 'TIL CHATEL': 'Tilchatel', 'TOURS-C/MONNAIE': 'Monnaie',
    },
    'area': {
        'CRUSEILLES A 410': 'Cruseilles A410', 'PONTCHARRA': 'Pontcharrat', 'ST QUENTIN FAL. BARRIERE': 'Saint Quentin Fallavier Barriere',
        'ST QUENTIN FAL. BRETELLE': 'Saint Quentin Fallavier Bretelle', 'VOIRON': 'Voiron (Champfeuillet)', 'MOIRANS': 'Moirans Sud',
        'ST MICHEL MAURIENNE BAR': 'St Michel Barriere', 'ST MICHEL MAURIENNE ECH': 'St Michel Echangeur',
    },
    'sanef': {
        "BOULOGNE EST (péage d'Herquelingue)": 'Herquelingue', 'BOULOGNE SUD N°28': 'Isques', "VALLÉE DE LA NIÈVRE N°21": 'Flixecourt', "L'ISLE-ADAM (péage d'Amblainville)": 'Amblainville',
        'REIMS (péage de Courcy)': 'Courcy', 'LA FÈRE N°12': 'Courbes', 'LAON N°13': 'Laon Chambry', 'GUIGNICOURT N°14': "Vallee de l'Aisne", 'CAMBRAI N°14': 'Fontaine Notre-Dame', 'ALBERT N°13.1': 'Maurepas', 'ARRAS EST (A1) N°15': "L'Arrageois", 'COMPIÈGNE OUEST N°10': 'Arsy', 'PONT-SAINTE-MAXENCE N°9': 'Chevrieres', 'SENLIS N°8': 'Senlis-Bonsecours',
        'GARE TGV N°53': 'Santerre', 'AIRE-SUR-LA-LYS N°4': 'Therouanne', 'ARRAS NORD (A26) N°7': 'Thelus', 'SAINT-QUENTIN NORD N°10': 'Saint Quentin La Vallee', 'SAINT-QUENTIN SUD N°11': 'Gauchy', 'REIMS SUD N°23': 'Portes du Vignoble', 'METZ (A31)': 'Beaumont',
        'PÉRONNE / VALLEE DE LA SOMME N°13': 'Vallee de la Somme', 'PARIS / ROISSY (péage de Chamant)': 'Senlis-Chamant', 'PARIS / NOISY-LE-GRAND (péage de Coutevroult)': 'Coutevroult',
        'REIMS OUEST (péage de Thillois) N°22': 'Thillois', "REIMS NORD (péage d'Ormes)": 'Ormes', 'REIMS EST (péage de Taissy)': 'Taissy', 'CHARMONT-SOUS-BARBUISE N°22': 'Charmont-s-Barbuise',
        'CHÂLONS-EN-CHAMPAGNE / LA VEUVE N°24': 'La Veuve', 'BÉTHUNE N°6': 'Le Bethunois', 'LIÉVIN N°6.2': 'Le Lievinois', 'SAINTE-MARIE-AUX-CHÊNES N°32': 'Sainte Marie',
        'LILLE / DOURGES (péage de Fresnes)': 'Fresnes', 'AMIENS SUD (péage de Dury)': 'Dury', 'AMIENS EST (péage de Jules Verne)': 'Jules Verne', 'CALAIS (péage de Setques)': 'Setques',
        "HORDAIN (péage d'Hordain)": 'Hordain', 'STRASBOURG (péage de Schwindratzheim)': 'Schwindratzheim', "NEUFCHÂTEL-EN-BRAY (A28) (péage d'Haudricourt)": 'Haudricourt',
        'COUTEVROULT N°15': '',  # l'échangeur, absent du fichier officiel : seule la barrière y est
        'BOULAY N°36': 'Boulay PSB', 'PUTTELANGE N°40': 'Puttelange',
    },
}
# Position officielle fausse : la barrière d'Ormes, à Reims, y est placée à Châlons. Le nom reste relié, sans position.
MAL_PLACEES = {'ORMES'}
PETITS = r'\b(DE|DU|D|LA|LE|LES|L|DES|SUR|EN|AUX?|ET|GARE|PEAGE)\b'


def cle(s):
    s = ''.join(c for c in unicodedata.normalize('NFD', s.upper().replace('Œ', 'OE')) if not unicodedata.combining(c))
    s = re.sub(r'\((LIM\.? ?CONC\.?|PEAGE[^)]*)\)|\bN°\s*[0-9.]+', ' ', s)
    s = re.sub(r'\bBPV\b.*$|\b(ENTREE|SORTIE)\b.*$|\bSENS \d$', ' ', s)
    s = re.sub(r'\bSTE\b', 'SAINTE', re.sub(r'\bST\b', 'SAINT', s)).replace('S/', ' SUR ')
    return ' '.join(re.sub(PETITS, ' ', re.sub(r'[^A-Z0-9]', ' ', s)).split())


def lire(nom, **k):
    return list(csv.DictReader(open(SRC / nom, encoding='utf-8-sig'), **k))


def metres(a, b):
    return math.hypot((a[0] - b[0]) * 110540, (a[1] - b[1]) * 111320 * math.cos(math.radians(a[0])))


# --- Gares officielles : toutes les voies de même nom, à moins de 3 km les unes des autres.
L93 = Transformer.from_crs(2154, 4326, always_xy=True)
officielles = defaultdict(list)
for r in lire('gares.csv', delimiter=';'):
    lon, lat = L93.transform(*(float(r[k].replace(',', '.')) for k in 'xy'))
    officielles[cle(r['nomGare'])].append(((round(lat, 5), round(lon, 5)), r['nomGare'].strip()))
doubles = {k for k, v in officielles.items() if max(metres(v[0][0], x[0]) for x in v) > 3000}


def grille(noms, paires, fixes):
    """Même forme que sanef-2026.json : gares, paires [i, j, prix] avec i < j, prix fixes."""
    noms = sorted(noms); rang = {n: i for i, n in enumerate(noms)}; out = {}
    for c in CLASSES:
        p = {}
        for (a, b), t in paires.items():
            i, j = sorted((rang[a], rang[b]))
            if p.setdefault((i, j), t[c]) != t[c]:
                sys.exit(f'prix différent selon le sens : {a} – {b}')
        out[c] = [{'gares': noms, 'pairs': [[i, j, v] for (i, j), v in sorted(p.items())], 'flat': {n: t[c] for n, t in sorted(fixes.items())}}]
    return {'classes': out}


prix = lambda r: {c: float(r[f'tarif_classe_{c}']) for c in CLASSES}
OUVERT = 'Système Ouvert'

# --- APRR : recoller, puis recouper sur les noms sûrs.
lignes = [(f"{r['gare_entree']} {r['gare_sortie']}", prix(r)) for r in lire('aprr.csv')]
E, S = Counter(r['gare_entree'] for r in lire('aprr.csv')), Counter(r['gare_sortie'] for r in lire('aprr.csv'))
surs = {k for k, n in S.items() if n >= 20} | (E.keys() & S.keys()) | {'VAL DE LOING-BARRIERE', 'VAL DE LOING-SOUPPES'}
paires, fixes, rates = {}, {}, []
for t, p in lignes:
    if t.endswith(OUVERT):
        fixes[t.removesuffix(OUVERT).strip()] = p
        continue
    m = t.split(' '); coupes = [c for c in ((' '.join(m[:i]), ' '.join(m[i:])) for i in range(1, len(m))) if surs >= set(c)]
    if len(coupes) == 1:
        paires[coupes[0]] = p
    else:
        rates.append(t)
print(f'APRR : {len(paires)} paires, {len(fixes)} prix fixes, {len(rates)} lignes sans coupe sûre {rates}')
aprr = grille({n for c in paires for n in c}, paires, fixes)

# --- AREA : noms entiers, sauf « CRUSEILLES A,410 », coupé par une virgule en trop.
paires, fixes = {}, {}
for r in lire('area.csv'):
    a, b, p = r['libelle_gare_entree'], r['libelle_gare_sortie'], prix(r)
    if a == 'CRUSEILLES A':
        a = 'CRUSEILLES A 410'
    if b.endswith(OUVERT):
        fixes[a] = p
    else:
        paires[a, b] = p
print(f'AREA : {len(paires)} paires, {len(fixes)} prix fixes')
area = grille({n for c in paires for n in c}, paires, fixes)

# --- Une gare officielle porte le nom qu'elle a dans chaque grille.
sanef = json.loads((OUT / 'sanef-2026.json').read_text())
gares, sans = defaultdict(dict), defaultdict(list)
for nom, g in (('sanef', sanef), ('aprr', aprr), ('area', area)):
    for n in {n for b in g['classes']['1'] for n in (*b['gares'], *b['flat'])}:
        k = cle(A_LA_MAIN[nom].get(n, n))
        if k not in officielles or k in doubles:
            sans[nom].append(n)
        elif nom in gares[k]:
            sys.exit(f'{nom} : « {n} » et « {gares[k][nom]} » désignent la même gare officielle')
        else:
            gares[k][nom] = n
for nom, l in sans.items():
    print(f'{nom} sans position ({len(l)}) :', sorted(l))
def voies(l):
    points = []
    for p, _ in l:
        if all(metres(p, q) > 40 for q in points):
            points.append(p)
    return points


sortie = [{'points': [] if k in MAL_PLACEES else voies(officielles[k]), **noms} for k, noms in sorted(gares.items())]
# Les gares sans tarif connu : un poste plus proche de l'une d'elles n'est pas à la gare voisine.
autres = sorted(p for k, l in officielles.items() if k not in gares for p in voies(l))
for f, x in (('aprr-2026.json', aprr), ('area-2026.json', area), ('gares-2026.json', {'gares': sortie, 'autres': autres})):
    (OUT / f).write_text(json.dumps(x, ensure_ascii=False, separators=(',', ':')) + '\n'); print(f, (OUT / f).stat().st_size // 1024, 'ko')
print(len(sortie), 'gares placées, dont', sum(len(g) > 2 for g in sortie), 'dans plusieurs grilles ;', len(autres), 'positions sans tarif')
