"""python3 -m unittest, depuis services/osm."""
import gzip
import json
import pathlib
import tempfile
import unittest

from extraire import ecrire, lire

# Un carré d'aire d'autoroute, ce qu'elle contient et ce qui est juste dehors ; un péage sur l'autoroute et une
# barrière de parking ; un parking dessiné par une relation.
OSM = """<osm version="0.6">
<node id="1" lat="49.000" lon="4.000"/><node id="2" lat="49.000" lon="4.010"/>
<node id="3" lat="49.010" lon="4.010"/><node id="4" lat="49.010" lon="4.000"/>
<node id="5" lat="49.005" lon="4.005"><tag k="amenity" v="restaurant"/><tag k="name" v="Le Relais"/></node>
<node id="6" lat="49.020" lon="4.005"><tag k="amenity" v="restaurant"/></node>
<node id="7" lat="49.100" lon="4.100"><tag k="barrier" v="toll_booth"/><tag k="name" v="Péage de Thillois"/></node>
<node id="8" lat="49.101" lon="4.100"/>
<node id="9" lat="49.200" lon="4.200"><tag k="barrier" v="toll_booth"/></node>
<node id="10" lat="49.102" lon="4.100"><tag k="highway" v="motorway_junction"/><tag k="ref" v="22"/><tag k="name" v="Tinqueux"/></node>
<node id="11" lat="49.300" lon="4.300"><tag k="highway" v="traffic_signals"/><tag k="crossing" v="yes"/></node>
<node id="12" lat="-21.000" lon="55.000"><tag k="highway" v="stop"/></node>
<node id="13" lat="49.400" lon="4.400"><tag k="shop" v="bakery"/><tag k="name" v="Au bon pain"/><tag k="opening_hours" v="Tu-Su 07:00-19:30"/><tag k="wheelchair" v="yes"/></node>
<node id="16" lat="49.4002" lon="4.400"><tag k="shop" v="bakery"/><tag k="name" v="Au Bon Pain"/></node>
<node id="14" lat="49.401" lon="4.400"><tag k="amenity" v="cafe"/></node>
<node id="15" lat="49.402" lon="4.400"><tag k="amenity" v="cafe"/><tag k="name" v="Foyer du personnel"/><tag k="access" v="private"/></node>
<way id="100"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/><tag k="highway" v="services"/><tag k="name" v="Aire de test"/></way>
<way id="101"><nd ref="7"/><nd ref="8"/><tag k="highway" v="motorway_link"/></way>
<way id="102"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/></way>
<way id="103"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="1"/><tag k="amenity" v="parking"/><tag k="capacity" v="40"/><tag k="surface" v="asphalt"/></way>
<relation id="200"><member type="way" ref="102" role="outer"/><tag k="type" v="multipolygon"/><tag k="amenity" v="parking"/><tag k="name" v="Parking en morceaux"/></relation>
</osm>"""


class Extraire(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dossier = pathlib.Path(tempfile.mkdtemp())
        (cls.dossier / 'test.osm').write_text(OSM)
        cls.themes = lire(str(cls.dossier / 'test.osm'))

    def test_parkings(self):
        centre = {'lat': 49.005, 'lon': 4.005}
        self.assertEqual(self.themes['parkings'], [
            {'type': 'way', 'id': 103, 'center': centre, 'tags': {'amenity': 'parking', 'capacity': '40'}},
            {'type': 'relation', 'id': 200, 'center': centre, 'tags': {'amenity': 'parking', 'name': 'Parking en morceaux'}},
        ])

    def test_feux_outre_mer_compris(self):
        self.assertEqual(self.themes['feux_stops'], [
            {'type': 'node', 'id': 11, 'lat': 49.3, 'lon': 4.3, 'tags': {'highway': 'traffic_signals'}},
            {'type': 'node', 'id': 12, 'lat': -21.0, 'lon': 55.0, 'tags': {'highway': 'stop'}},
        ])

    def test_peages_poses_sur_une_autoroute(self):
        self.assertEqual([(p['id'], p['tags'].get('name')) for p in self.themes['peages']], [(10, 'Tinqueux'), (7, 'Péage de Thillois')])

    def test_aires_et_ce_qu_elles_contiennent(self):
        aire, resto = self.themes['aires']
        self.assertEqual((aire['id'], len(aire['geometry']), aire['geometry'][0]), (100, 5, {'lat': 49.0, 'lon': 4.0}))
        self.assertEqual((resto['id'], resto['tags']), (5, {'amenity': 'restaurant'}))

    def test_lieux_nommes_et_ouverts_au_public(self):
        self.assertEqual([(x['id'], x['tags']) for x in self.themes['lieux']], [
            (5, {'amenity': 'restaurant', 'name': 'Le Relais'}),
            (13, {'shop': 'bakery', 'name': 'Au bon pain', 'opening_hours': 'Tu-Su 07:00-19:30'}),
        ])

    def test_fichiers_identiques_d_une_fois_sur_l_autre(self):
        for d in ('a', 'b'):
            ecrire(self.themes, self.dossier / d)
        a, b = ((self.dossier / d / 'parkings.ndjson.gz').read_bytes() for d in ('a', 'b'))
        self.assertEqual(a, b)
        self.assertEqual([json.loads(x) for x in gzip.decompress(a).splitlines()], self.themes['parkings'])


if __name__ == '__main__':
    unittest.main()
