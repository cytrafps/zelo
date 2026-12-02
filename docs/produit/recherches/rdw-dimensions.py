"""Hauteur et longueur par modèle depuis le registre néerlandais RDW (opendata.rdw.nl, jeu m9d7-ebf2, domaine public).

Regroupe par réception CE (case K de la carte grise) et variante (case D.2), garde la valeur la plus fréquente.
Usage : python3 rdw-dimensions.py VOLKSWAGEN POLO 20220101
Sans jeton d'application, l'API Socrata limite le débit : espacer les requêtes (un 403 = trop de requêtes).
"""
import json
import sys
import urllib.parse
import urllib.request

API = "https://opendata.rdw.nl/resource/m9d7-ebf2.json?"


def dimensions(merk, nom, depuis="19000101", limite=12):
    q = {
        "$select": "typegoedkeuringsnummer,variant,hoogte_voertuig,lengte,count(*) as n,"
                   "min(datum_eerste_toelating) as de,max(datum_eerste_toelating) as a",
        "$where": f"merk='{merk}' AND handelsbenaming like '%{nom}%' AND hoogte_voertuig>0 "
                  f"AND datum_eerste_toelating>='{depuis}'",
        "$group": "typegoedkeuringsnummer,variant,hoogte_voertuig,lengte",
        "$order": "n DESC",
        "$limit": limite,
    }
    with urllib.request.urlopen(API + urllib.parse.urlencode(q), timeout=60) as r:
        return json.load(r)


if __name__ == "__main__":
    merk, nom, depuis = (sys.argv[1:] + ["19000101"])[:3]
    for x in dimensions(merk.upper(), nom.upper(), depuis):
        print(x.get("typegoedkeuringsnummer"), x.get("variant"),
              f"{int(x['hoogte_voertuig']) / 100:.2f} m", f"{int(x.get('lengte') or 0) / 100:.2f} m",
              x["n"], x["de"][:4] + "-" + x["a"][:4])
