"""Prix des péages fixés par l'arrêté du 28 janvier 2026, pour l'API (services/api/internal/toll/arrete-2026.json).

    python3 arrete.py <dossier avec arrete.md et gares.csv>      (pyproj)

- arrete.md : texte de l'arrêté (JORFTEXT000053417592, Légifrance) converti en Markdown, tableaux compris ;
- gares.csv : « gares-de-peage-du-reseau-routier-national-concede » (ministère des Transports, ODC-BY), positions officielles.

On ne garde que les prix qu'on sait rattacher à une gare : l'A28 (Alis), l'A65 (A'liénor) entre ses gares, et les barrières à prix
fixe de l'A63 (Atlandes), de l'A150 (Albéa) et du viaduc de Millau. Laissés de côté : l'A40 et l'A43 des Alpes et l'A88, où le tableau
ne dit pas à quelle barrière on paie, l'A355 (prix selon l'heure), l'A79 (sans barrière), l'A19 et l'A41 (déjà dans les grilles APRR et AREA)."""
import csv, json, pathlib, re, sys
from collections import defaultdict
from pyproj import Transformer

SRC = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(__file__).parents[2] / 'services/api/internal/toll/arrete-2026.json'
CLASSES = '15'      # voiture et moto : les seules que l'app demande

# Nom de l'arrêté → noms officiels des gares. Les deux bouts de l'A65 (A62 et A64) n'ont pas de barrière.
RESEAUX = {
    'IV': {'Alençon': ['Alencon Nord'], 'Sées': ['Sees Argentan 1'], 'Gacé': ['Gace 1', 'Gace 2'], 'Broglie': ['Orbec 1', 'Orbec 2'], 'Bernay': ['Bernay'],
           'Brionne': ['Brionne'], 'A13': ['Roumois']},
    'VII': {'Langon (A62)': [], 'Bazas': ['Gare de peage Bazas'], 'Captieux': ['Gare de peage Captieux'], 'Roquefort': ['Gare de peage Roquefort'],
            'Mont- de-Marsan': ['Gare de peage Le Caloy'], "Aire-sur-l'Adour centre": ["Gare de peage Aire sur l'Adour Nord"],
            "Aire-sur-l'Adour Sud": ["Gare de peage Aire sur l'Adour Sud"], 'Garlin': ['Gare de peage Garlin'], 'Thèze': ['Gare de peage Theze'], 'Pau (A64)': []},
}
FIXES = {'Saugnac-et-Muret (A63)': ['BPV Nord S1 (SAUGNACQ ET MURET)', 'BPV Nord S2 (SAUGNACQ ET MURET)'], 'Castets (A63)': ['BPV Sud S1 (CASTETS)', 'BPV Sud S2 (CASTETS)'],
         'Viaduc de Millau': ['Gares de peage de saint germain'], 'Bouville (A150)': ['Bouville']}
AUTOROUTE = {'IV': 'A28', 'VII': 'A65'}

texte = (SRC / 'arrete.md').read_text()
annexes = dict(re.findall(r'^\s+ANNEXE ([IVX]+)\s*$(.*?)(?=^\s+(?:- )?ANNEXE [IVX]+\s*$|\Z)', texte.replace('- ANNEXE', '  ANNEXE'), re.M | re.S))
lignes = lambda t: [[' '.join(re.sub(r'<br>', ' ', c).split()) for c in l.strip().strip('|').split('|')] for l in t.splitlines() if l.strip().startswith('|') and '---' not in l]
prix = lambda s: float(s.replace(',', '.'))


def triangle(annexe, classe):
    """Le tableau d'une classe : chaque ligne donne ses prix vers les gares du dessus, puis son nom."""
    t = re.search(rf'Véhicules de classe {classe}\s*$(.*?)(?=Véhicules de classe|\Z)', annexes[annexe], re.M | re.S)[1]
    noms, paires = [], []
    for l in filter(any, lignes(t)):
        n = len(noms)
        paires += [(j, n, prix(c)) for j, c in enumerate(l[:n]) if re.fullmatch(r'\d+,\d\d', c)]
        noms.append(l[n])
    if noms != list(RESEAUX[annexe]):
        sys.exit(f'annexe {annexe}, classe {classe} : gares inattendues {noms}')
    return noms, paires


def fixes(classe):
    k, millau = int(classe), lignes(annexes['III'])
    ligne = lambda nom: next(l for l in millau if l[0] == nom)
    simple = lambda a: prix(next(l for l in lignes(annexes[a]) if l[0] == f'Classe {classe}')[1])
    ete = prix(ligne('Tarifs été')[k])
    hors = ligne('Tarifs hors été')      # classes 1 et 2 seulement : les autres paient le même prix toute l'année
    return ({'Saugnac-et-Muret (A63)': simple('IX'), 'Castets (A63)': simple('IX'), 'Bouville (A150)': simple('X'), 'Viaduc de Millau': prix(hors[k]) if k < len(hors) else ete},
            {'Viaduc de Millau': ete})


L93 = Transformer.from_crs(2154, 4326, always_xy=True)
officielles = defaultdict(list)
for r in csv.DictReader(open(SRC / 'gares.csv', encoding='utf-8-sig'), delimiter=';'):
    lon, lat = L93.transform(*(float(r[k].replace(',', '.')) for k in 'xy'))
    officielles[r['nomGare'].strip()].append((round(lat, 5), round(lon, 5)))

out, places = {}, {}
for c in CLASSES:
    out[c] = []
    for a in RESEAUX:
        noms, paires = triangle(a, c)
        garde = [i for i, n in enumerate(noms) if RESEAUX[a][n]]
        nom = {i: f'{noms[i].replace("Mont- de", "Mont-de")} ({AUTOROUTE[a]})' if noms[i] != 'A13' else 'Roumois (A28)' for i in garde}
        out[c].append({'gares': [nom[i] for i in garde], 'pairs': [[garde.index(i), garde.index(j), p] for i, j, p in paires if i in nom and j in nom], 'flat': {}})
        places |= {nom[i]: RESEAUX[a][noms[i]] for i in garde}
    fixe, ete = fixes(c)
    out[c].append({'gares': [], 'pairs': [], 'flat': fixe, 'summer': ete})
places |= FIXES
points = {n: sorted({p for o in l for p in officielles[o]}) for n, l in places.items()}
if vides := [n for n, l in points.items() if not l]:
    sys.exit(f'sans position officielle : {vides}')
OUT.write_text(json.dumps({'classes': out, 'points': points}, ensure_ascii=False, separators=(',', ':')) + '\n')
print(OUT.name, OUT.stat().st_size, 'octets,', [len(b['pairs']) for b in out['1']], 'paires')
