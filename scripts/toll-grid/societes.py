"""Tarif moyen au kilomètre de chaque société d'autoroute, et ses gares, pour estimer un péage sans grille ouverte.

    python3 societes.py <dossier avec gares.csv>      (pyproj)

Les grilles de Vinci sont publiques mais leurs conditions interdisent de les reprendre : on n'en utilise aucune. À la place :
- gares.csv : « gares-de-peage-du-reseau-routier-national-concede » (ministère des Transports, ODC-BY) ;
- tarif moyen par kilomètre parcouru, hors taxes, classe 1, au 1er février 2024 : Autorité de régulation des transports, « Synthèse
  des comptes des sociétés concessionnaires d'autoroutes, exercice 2024 », figure 3 (information publique, source citée) ;
- hausses de 2025 (0,92 % en moyenne) et de 2026 (arrêtés du 28 et du 30 janvier 2026).

Le tarif moyen compte des trajets courts et gratuits : sur 19 trajets au prix connu (grilles ouvertes APRR et AREA, Sanef), le vrai
prix vaut 1,09 fois (médiane) les kilomètres payants × ce tarif. Une société où l'on paie à une barrière et non au kilomètre (A13,
A40 des Alpes…) va dans AUTRES, un ouvrage à prix fixe dans OUVRAGES : l'estimation y serait fausse. Une barrière dont on connaît le
prix (arrete.py) va dans FIXES."""
import csv, json, pathlib, re, sys
from collections import defaultdict
from pyproj import Transformer

SRC = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(__file__).parents[2] / 'services/api/internal/toll/societes-2026.json'
TVA, HAUSSE_2025, MESURE = 1.2, 1.0092, 1.09
ART_2024 = {'ASF': (.0863, .624), 'COFIROUTE': (.0986, 1.21), 'ESCOTA': (.1013, .624), 'APRR': (.0787, .939), 'AREA': (.1092, .953), 'SANEF': (.0801, .701),
            'ALIS': (.1852, .9), 'ALIENOR': (.1485, .9), 'ARCOUR': (.1812, .9)}      # euros HT par km, hausse de 2026 en %


def societe(a, dep, nom):
    """La société qui exploite l'autoroute `a` dans ce département. None : tarif au kilomètre sans objet."""
    if a in (1, 2, 4, 16, 344): return 'SANEF'
    if a == 34: return 'SANEF'
    if a == 26: return 'APRR' if nom == 'Thennelieres' else 'SANEF'
    if a in (5, 6, 31, 36, 39, 42, 46, 77, 311, 391, 404, 406, 432, 719): return 'APRR'
    if a in (7, 9, 20, 54, 61, 62, 64, 66, 68, 72, 83, 87, 89, 709, 837): return 'ASF'
    if a in (8, 50, 51, 52, 57, 500, 520): return 'ESCOTA'
    if a in (11, 81, 85): return 'COFIROUTE'
    if a == 10: return 'ASF' if dep in ('17', '33', '79') else 'COFIROUTE'
    if a == 19: return 'ARCOUR'
    if a == 28: return 'ALIS' if dep in ('27', '61') else 'COFIROUTE'
    if a == 29 and (dep == '80' or nom.startswith(('Aumale', 'Haudricourt'))): return 'SANEF'
    if a == 40 and (dep != '74' or nom == 'Eloise'): return 'APRR'
    if a in (41, 48, 49, 410, 430): return 'AREA'
    if a == 43 and not re.search('Aiton|Hermillon|Michel|Julien|Helene', nom): return 'AREA'
    if a == 63: return 'FIXES' if re.search('SAUGNAC|CASTETS', nom) else 'ASF'
    if a == 65: return 'ALIENOR'
    if a == 71: return 'COFIROUTE' if dep in ('41', '45') or nom.startswith(('Vierzon', 'Bourges')) else 'APRR'
    if a == 75: return 'ASF' if nom == 'Beziers Cabrials' else 'FIXES'      # le viaduc de Millau
    if a == 150 and nom == 'Bouville': return 'FIXES'
    if a in (0, 14, 86): return 'OUVRAGES'      # ponts, tunnels, A14, duplex de l'A86 : un prix fixe


L93 = Transformer.from_crs(2154, 4326, always_xy=True)
gares = defaultdict(set)
for r in csv.DictReader(open(SRC / 'gares.csv', encoding='utf-8-sig', errors='replace'), delimiter=';'):
    lon, lat = L93.transform(*(float(r[k].replace(',', '.')) for k in 'xy'))
    m = re.match(r'(\d\d)?A(\d{4})', r['route'])       # « A0010 », ou « 01A904005CD » : une bretelle de l'A40, dans l'Ain
    n = int(m[2]) % 9000 if m else 0
    gares[societe(n, m and m[1] or r['depPr'].zfill(2), r['nomGare'].strip())].add((round(lat, 4), round(lon, 4)))
# Prix d'un bout à l'autre fixé par l'arrêté (arrete.py), sur la longueur de l'autoroute : plus juste que la moyenne.
EXACTS = {'ALIS': 34.80 / 125, 'ALIENOR': 28.90 / 150}
par_km = {k: round(EXACTS.get(k) or ht * TVA * HAUSSE_2025 * (1 + h / 100) * MESURE, 4) for k, (ht, h) in ART_2024.items()}
OUT.write_text(json.dumps({'parKm': par_km, 'gares': {k or 'AUTRES': sorted(v) for k, v in sorted(gares.items(), key=lambda x: x[0] or '~')}}, separators=(',', ':')) + '\n')
print(par_km, {k or 'AUTRES': len(v) for k, v in gares.items()}, OUT.stat().st_size // 1024, 'ko')
