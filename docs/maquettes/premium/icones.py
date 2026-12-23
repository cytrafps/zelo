"""Exporte les icônes de signalement vers l'app : 216 px pour les écrans, 36 pt (@2x, @3x) pour la carte.

    python3 icones.py            (playwright et pillow ; Chrome dans CHROME, sinon celui de playwright)
"""
import io
import os
import pathlib

from PIL import Image
from playwright.sync_api import sync_playwright

ICI = pathlib.Path(__file__).parent
APP = ICI.parents[2] / 'apps/mobile/assets'
# Nom dans la maquette, quand il diffère du type de l'API.
ALIAS = {'route_fermee': 'route', 'zone_danger': 'zone'}
TYPES = ['accident', 'bouchon', 'travaux', 'danger', 'vehicule', 'vehicule_bascote', 'route_fermee', 'voie', 'meteo', 'zone_danger', 'objet', 'animal', 'nid',
         'feu', 'verglas', 'neige', 'inondation', 'brouillard', 'place_liberee', 'borne_hs', 'borne_bloquee', 'station_sec']
# Une zone de danger n'a pas de repère sur la carte, seulement une section sur le tracé (ADR 0027).
SANS_REPERE = {'zone_danger'}

js = (ICI / 'panneaux.js').read_text().split('/** Type : nom,')[0] + (ICI / 'icones-lieux.js').read_text() + ';window.dessin = panneauR'

with sync_playwright() as p:
    page = p.chromium.launch(executable_path=os.environ.get('CHROME')).new_page(viewport={'width': 216, 'height': 216})
    page.set_content('<style>body{margin:0;background:none}#z svg{display:block;width:100%;height:100%}</style><div id="z"></div>')
    page.on('pageerror', lambda e: print('erreur', e))
    page.add_script_tag(content=js)

    def rendu(k, px):
        page.evaluate('([k, px]) => { z.style.cssText = `width:${px}px;height:${px}px`; z.innerHTML = dessin(k); }', [ALIAS.get(k, k), px])
        return Image.open(io.BytesIO(page.locator('#z').screenshot(omit_background=True)))

    for k in TYPES:
        rendu(k, 216).save(APP / f'signaler/{k}.webp', lossless=True, method=6)
        for n in () if k in SANS_REPERE else (2, 3):
            rendu(k, 36 * n).save(APP / f'map/signal-{k}@{n}x.png', optimize=True)
print(len(TYPES), 'icônes')
