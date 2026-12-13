#!/usr/bin/env python3
"""Couverture des flux Bison Futé autour de Reims (#170, ADR 0019).

    python3 scripts/bison-fute-couverture.py

Lit les trois flux ouverts du réseau national non concédé et dit ce qu'ils contiennent pour la
Marne, l'Aisne et les Ardennes :
  - refDir.csv : stations de comptage (le département est dans le code, M??DD.xx) ;
  - qtvDir.xml : vitesses et débits publiés, avec l'heure de mesure ;
  - content.xml : événements (chantiers, accidents, bouchons, fermetures), avec leur position.
Bibliothèque standard seulement.
"""
import csv
import io
import re
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timezone

BASE = "http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR"
DEPS = {"51": "Marne", "02": "Aisne", "08": "Ardennes"}
# Marne, Aisne et Ardennes tiennent dans ce cadre (lat 48,5 à 50,1 ; lon 3,0 à 5,1).
CADRE = (48.5, 50.1, 3.0, 5.1)


def lire(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read().decode("utf-8", "replace")


def dep(code):
    m = re.match(r"M..(\d\d)\.", code)
    return m.group(1) if m else "?"


def main():
    maintenant = datetime.now(timezone.utc).isoformat(timespec="seconds")
    print(f"Relevé du {maintenant}\n")

    stations = list(csv.DictReader(io.StringIO(lire(f"{BASE}/QTV-DIR/refDir.csv")), delimiter=";"))
    par_dep = Counter(dep(s["code_pme"]) for s in stations)
    print(f"refDir.csv : {len(stations)} stations, dont {sum(1 for s in stations if s['x_deb'])} avec coordonnées")
    for d, nom in DEPS.items():
        print(f"  {nom} ({d}) : {par_dep.get(d, 0)} station(s)")
    est = [s for s in stations if s["source"] == "DIRE"]
    print(f"  DIR Est : {len(est)} stations ({', '.join(sorted({dep(s['code_pme']) for s in est}))}), "
          f"{sum(1 for s in est if s['x_deb'])} avec coordonnées")

    qtv = lire(f"{BASE}/QTV-DIR/qtvDir.xml")
    sites = re.findall(r'measurementSiteReference[^>]*id="([^"]+)"', qtv)
    heures = sorted(set(re.findall(r"<measurementTimeDefault>([^<]+)", qtv)))
    proches = [s for s in sites if dep(s) in DEPS]
    print(f"\nqtvDir.xml : {len(sites)} stations publiées, {len(proches)} dans les trois départements ; "
          f"mesures de {heures[0] if heures else '?'} à {heures[-1] if heures else '?'}")

    ev = lire(f"{BASE}/Evenementiel-DIR/grt/RRN/content.xml")
    pub = re.search(r"<ns2:publicationTime>([^<]+)", ev)
    recs = re.findall(r"<ns2:situationRecord .*?</ns2:situationRecord>", ev, re.S)
    ici = []
    for r in recs:
        la, lo = re.findall(r"<ns2:latitude>([\d.\-]+)", r), re.findall(r"<ns2:longitude>([\d.\-]+)", r)
        if la and CADRE[0] <= float(la[0]) <= CADRE[1] and CADRE[2] <= float(lo[0]) <= CADRE[3]:
            route = re.findall(r"<ns2:roadNumber>([^<]+)", r)
            ici.append((re.search(r'xsi:type="ns2:([^"]+)"', r).group(1), route[0] if route else "?", float(la[0]), float(lo[0])))
    print(f"\ncontent.xml : {len(recs)} enregistrements en France, publiés à {pub.group(1) if pub else '?'} ; "
          f"{len(ici)} dans le cadre Marne-Aisne-Ardennes :")
    for t, route, la, lo in sorted(ici, key=lambda x: x[1]):
        print(f"  {route:6} {t:40} {la:.3f}, {lo:.3f}")


if __name__ == "__main__":
    sys.exit(main())
