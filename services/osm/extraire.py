"""Extraits d'OpenStreetMap pour l'API : parkings, feux et stops, aires d'autoroute, péages, lieux, pour toute la France.

    ./extraire.sh sortie             (télécharge les fichiers de Geofabrik, filtre, puis lance ce script)
    python3 extraire.py filtre.osm.pbf sortie

Un fichier compressé par thème, un objet OSM par ligne, au format des réponses d'Overpass (type, id, lat, lon, center,
geometry, tags) : l'API les lit avec le même code que les réponses d'Overpass.
"""
import gzip
import json
import math
import pathlib
import sys
from collections import Counter, defaultdict

import osmium

# Seules les étiquettes que l'API lit sont gardées.
PARKING = ('amenity', 'access', 'name', 'operator', 'parking', 'capacity', 'capacity:disabled', 'capacity:charging', 'fee',
           'maxheight', 'opening_hours', 'park_ride', 'covered')
FEU = ('highway', 'traffic_signals')
AIRE = ('highway', 'name', 'operator', 'toilets', 'shower', 'picnic_table', 'sanitary_dump_station')
DANS_AIRE = ('amenity', 'shop', 'leisure', 'tourism', 'motorhome')
PEAGE = ('barrier', 'highway', 'name', 'ref')
LIEU = ('amenity', 'shop', 'tourism', 'leisure', 'railway', 'healthcare', 'name', 'brand', 'cuisine', 'opening_hours',
        'phone', 'contact:phone', 'website', 'contact:website', 'addr:housenumber', 'addr:street', 'addr:postcode', 'addr:city')

PARKINGS = {'parking', 'motorcycle_parking', 'bicycle_parking'}
FEUX = {'traffic_signals', 'stop', 'give_way'}
AIRES = {'services', 'rest_area'}
AUTOROUTE = {'motorway', 'motorway_link'}
SERVICES = {'restaurant', 'fast_food', 'cafe', 'toilets', 'shower', 'sanitary_dump_station', 'water_point'}
# Lieux que la recherche propose : les catégories validées dans la maquette (docs/maquettes/premium/lieux.py). Le nom
# et la catégorie de chaque type sont dans l'API (internal/lieu).
LIEUX = {
    'amenity': {'arts_centre', 'bank', 'bar', 'cafe', 'car_rental', 'car_wash', 'cinema', 'clinic', 'college',
        'courthouse', 'dentist', 'doctors', 'driving_school', 'fast_food', 'hospital', 'kindergarten', 'library',
        'marketplace', 'nightclub', 'pharmacy', 'place_of_worship', 'police', 'post_office', 'pub', 'restaurant',
        'school', 'theatre', 'townhall', 'university', 'veterinary'},
    'shop': {'alcohol', 'bakery', 'beauty', 'bicycle', 'books', 'butcher', 'car', 'car_parts', 'car_repair', 'cheese',
        'chocolate', 'clothes', 'confectionery', 'convenience', 'department_store', 'doityourself', 'dry_cleaning',
        'electronics', 'florist', 'furniture', 'gift', 'greengrocer', 'hairdresser', 'jewelry', 'laundry', 'mall',
        'mobile_phone', 'newsagent', 'optician', 'pastry', 'perfumery', 'pet', 'shoes', 'sports', 'supermarket',
        'tobacco', 'toys', 'tyres', 'variety_store', 'wine'},
    'tourism': {'attraction', 'hotel', 'museum'},
    'healthcare': {'laboratory'},
    'leisure': {'fitness_centre', 'ice_rink', 'park', 'sports_centre', 'sports_hall', 'stadium', 'swimming_pool'},
    'railway': {'station'},
}
TYPES = {'n': 'node', 'w': 'way', 'r': 'relation'}
MAILLE = 50  # index des aires : cases de 1/50 de degré (environ 2 km)


def service(t):
    """L'objet peut être un service d'aire d'autoroute (mêmes choix que la requête Overpass de l'API)."""
    return (t.get('amenity') in SERVICES or 'shop' in t or t.get('leisure') in ('playground', 'picnic_table')
            or t.get('tourism') in ('picnic_site', 'caravan_site')
            or t.get('amenity') == 'parking' and t.get('motorhome') in ('yes', 'designated'))


def lieu(t):
    return 'name' in t and t.get('access') not in ('private', 'no') and any(t.get(k) in v for k, v in LIEUX.items())


def boite(points):
    lons, lats = zip(*points)
    return min(lons), min(lats), max(lons), max(lats)


def metres(a, b):
    return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians(b[1])), (a[1] - b[1]) * 110540)


def case(lon, lat):
    return int(lon * MAILLE // 1), int(lat * MAILLE // 1)


def dedans(anneau, x, y):
    dans = False
    for (ax, ay), (bx, by) in zip(anneau, anneau[1:]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            dans = not dans
    return dans


def lire(source):
    """Les objets utiles, par thème."""
    themes = {'parkings': [], 'feux_stops': [], 'aires': [], 'peages': [], 'lieux': []}
    # Chemins qui dessinent un parking ou un commerce en plusieurs morceaux : leur emprise sert à placer la relation.
    morceaux = {m.ref for r in osmium.FileProcessor(source, osmium.osm.RELATION) for m in r.members if m.type == 'w'}
    emprises, postes, sur_autoroute, services = {}, [], set(), []
    deja = defaultdict(list)  # places de chaque nom de lieu : un commerce est souvent saisi deux fois, en point et en bâtiment

    objets = osmium.FileProcessor(source).with_locations().with_filter(
        osmium.filter.EmptyTagFilter().enable_for(osmium.osm.NODE))
    for o in objets:
        t, genre = o.tags, o.type_str()
        if genre == 'n':
            lon, lat = o.location.lon, o.location.lat
            pos = {'lat': lat, 'lon': lon}
        else:
            if genre == 'w':
                points = [(n.location.lon, n.location.lat) for n in o.nodes if n.location.valid()]
                if points and o.id in morceaux:
                    emprises[o.id] = boite(points)
            else:
                points = [p for m in o.members if m.type == 'w' and m.ref in emprises
                          for p in (emprises[m.ref][:2], emprises[m.ref][2:])]
            if not points:
                continue
            x0, y0, x1, y1 = boite(points)
            lon, lat = round((x0 + x1) / 2, 7), round((y0 + y1) / 2, 7)
            pos = {'center': {'lat': lat, 'lon': lon}}

        def garder(cles):
            return {'type': TYPES[genre], 'id': o.id, **pos, 'tags': {k: t[k] for k in cles if k in t}}

        route = t.get('highway')
        if t.get('amenity') in PARKINGS:
            themes['parkings'].append(garder(PARKING))
        if genre == 'n':
            if route in FEUX:
                themes['feux_stops'].append(garder(FEU))
            elif route == 'motorway_junction' and 'ref' in t:
                themes['peages'].append(garder(PEAGE))
            if t.get('barrier') == 'toll_booth':
                postes.append(garder(PEAGE))
        elif genre == 'w':
            if route in AUTOROUTE:
                sur_autoroute.update(n.ref for n in o.nodes)
            elif route in AIRES:
                themes['aires'].append({'type': 'way', 'id': o.id, 'geometry': [{'lat': y, 'lon': x} for x, y in points],
                                        'tags': {k: t[k] for k in AIRE if k in t}})
        if lieu(t) and all(metres(p, (lon, lat)) > 60 for p in deja[t['name'].lower()]):
            deja[t['name'].lower()].append((lon, lat))
            themes['lieux'].append(garder(LIEU))
        if service(t):
            services.append((lon, lat, garder(DANS_AIRE)))

    # Un poste compte s'il est posé sur une autoroute ou une bretelle : pas la barrière d'un parking.
    themes['peages'] += [p for p in postes if p['id'] in sur_autoroute]

    aires = defaultdict(list)
    for a in themes['aires']:
        anneau = [(p['lon'], p['lat']) for p in a['geometry']]
        x0, y0, x1, y1 = boite(anneau)
        (i0, j0), (i1, j1) = case(x0, y0), case(x1, y1)
        for i in range(i0, i1 + 1):
            for j in range(j0, j1 + 1):
                aires[i, j].append(anneau)
    themes['aires'] += [s for lon, lat, s in services if any(dedans(a, lon, lat) for a in aires.get(case(lon, lat), ()))]
    return themes


def ecrire(themes, sortie):
    sortie.mkdir(parents=True, exist_ok=True)
    for nom, objets in themes.items():
        # Sans date dans l'en-tête : deux extraits identiques donnent le même fichier.
        with open(sortie / f'{nom}.ndjson.gz', 'wb') as f, gzip.GzipFile(filename='', mode='wb', fileobj=f, mtime=0) as z:
            for o in objets:
                z.write(json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode() + b'\n')


if __name__ == '__main__':
    themes = lire(sys.argv[1])
    sortie = pathlib.Path(sys.argv[2])
    ecrire(themes, sortie)
    for nom, objets in themes.items():
        taille = (sortie / f'{nom}.ndjson.gz').stat().st_size / 1e6
        print(f'{nom} : {len(objets)} objets, {taille:.1f} Mo', dict(Counter(o['type'] for o in objets)))
