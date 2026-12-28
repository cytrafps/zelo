"""Génère les modèles 3D de la vue route (glb), d'après la maquette docs/maquettes/mode-camera.html.

Formes simples et matériaux PBR standard : Filament les affiche avec les matériaux tout prêts de gltfio
(UbershaderProvider), sans compilateur de matériaux. Repère glTF : y vers le haut, l'avant des véhicules vers −z.

    python outils/modeles3d.py android/src/main/assets/zelo3d
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np


def lineaire(hexa):
    c = np.array([(hexa >> 16) & 255, (hexa >> 8) & 255, hexa & 255]) / 255
    return list(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


class Piece:
    def __init__(self, pos, nor, idx, couleur, rugosite=0.85, metal=0.0, emissif=None):
        self.pos, self.nor, self.idx = np.asarray(pos, np.float32), np.asarray(nor, np.float32), np.asarray(idx, np.uint16)
        self.couleur, self.rugosite, self.metal, self.emissif = couleur, rugosite, metal, emissif

    def deplacer(self, x=0.0, y=0.0, z=0.0):
        self.pos = self.pos + np.float32([x, y, z])
        return self


def boite(l, h, p, couleur, **m):
    pos, nor, idx = [], [], []
    for axe in range(3):
        for s in (-1, 1):
            n = np.zeros(3); n[axe] = s
            u = np.zeros(3); u[(axe + 1) % 3] = 1
            v = np.cross(n, u)
            base = len(pos)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                pos.append((n + a * u + b * v) * 0.5 * np.array([l, h, p])); nor.append(n)
            idx += [(base, base + 1, base + 2), (base, base + 2, base + 3)]
    return Piece(pos, nor, idx, couleur, **m)


def quad(p0, c, p1, n=8):
    t = np.linspace(0, 1, n + 1)[1:, None]
    return list((1 - t) ** 2 * p0 + 2 * (1 - t) * t * np.array(c) + t ** 2 * np.array(p1))


def profil(chemin):
    """Chemin [(longueur, hauteur), ('q', contrôle, fin), ...] en polygone fermé."""
    pts = [np.array(chemin[0], float)]
    for e in chemin[1:]:
        if e[0] == 'q':
            pts += quad(pts[-1], e[1], e[2])
        else:
            pts.append(np.array(e, float))
    return np.array(pts[:-1] if np.allclose(pts[0], pts[-1]) else pts)


def extruder(pts, largeur, couleur, **m):
    """Profil latéral (longueur s vers l'avant, hauteur y), extrudé sur la largeur ; l'avant (s > 0) va vers −z."""
    pos, nor, idx = [], [], []
    n = len(pts)
    xs = (-largeur / 2, largeur / 2)
    centre = pts.mean(axis=0)
    for k, x in enumerate(xs):                                 # flancs, en éventail (profil convexe)
        base = len(pos)
        pos.append((x, centre[1], -centre[0])); nor.append((-1 if k == 0 else 1, 0, 0))
        for s, y in pts:
            pos.append((x, y, -s)); nor.append((-1 if k == 0 else 1, 0, 0))
        for i in range(n):
            a, b = base + 1 + i, base + 1 + (i + 1) % n
            idx.append((base, a, b) if k == 1 else (base, b, a))
    for i in range(n):                                         # pourtour
        (s0, y0), (s1, y1) = pts[i], pts[(i + 1) % n]
        e = np.array([0, y1 - y0, -(s1 - s0)])
        nrm = np.cross(e, [1, 0, 0]); nrm /= np.linalg.norm(nrm) or 1
        if np.dot(nrm, [0, y0 + y1 - 2 * centre[1], -(s0 + s1 - 2 * centre[0])]) < 0:
            nrm = -nrm
        base = len(pos)
        for x, s, y in ((xs[0], s0, y0), (xs[1], s0, y0), (xs[1], s1, y1), (xs[0], s1, y1)):
            pos.append((x, y, -s)); nor.append(nrm)
        t = [(base, base + 1, base + 2), (base, base + 2, base + 3)]
        a, b, c = (np.array(pos[j]) for j in t[0])
        if np.dot(np.cross(b - a, c - a), nrm) < 0:
            t = [(i0, i2, i1) for i0, i1, i2 in t]
        idx += t
    return Piece(pos, nor, idx, couleur, **m)


def roue(r, largeur, couleur, segments=20, **m):
    pos, nor, idx = [], [], []
    a = np.linspace(0, 2 * np.pi, segments, endpoint=False)
    for i, t in enumerate(a):                                 # bande
        t2 = a[(i + 1) % segments]
        base = len(pos)
        for x, tt in ((-largeur / 2, t), (largeur / 2, t), (largeur / 2, t2), (-largeur / 2, t2)):
            pos.append((x, r * np.cos(tt), r * np.sin(tt))); nor.append((0, np.cos(tt), np.sin(tt)))
        idx += [(base, base + 2, base + 1), (base, base + 3, base + 2)]
    for s in (-1, 1):                                          # flancs
        base = len(pos)
        pos.append((s * largeur / 2, 0, 0)); nor.append((s, 0, 0))
        for t in a:
            pos.append((s * largeur / 2, r * np.cos(t), r * np.sin(t))); nor.append((s, 0, 0))
        for i in range(segments):
            j, k = base + 1 + i, base + 1 + (i + 1) % segments
            idx.append((base, j, k) if s < 0 else (base, k, j))
    return Piece(pos, nor, idx, couleur, **m)


def sphere(r, couleur, n=12, **m):
    pos, nor, idx = [], [], []
    for i in range(n + 1):
        th = np.pi * i / n
        for j in range(2 * n + 1):
            ph = np.pi * j / n
            d = (np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph))
            pos.append(np.array(d) * r); nor.append(d)
    w = 2 * n + 1
    for i in range(n):
        for j in range(2 * n):
            a, b = i * w + j, (i + 1) * w + j
            idx += [(a, a + 1, b), (b, a + 1, b + 1)]
    return Piece(pos, nor, idx, couleur, **m)


def cylindre(r, h, couleur, **m):
    c = roue(r, h, couleur, **m)
    c.pos = c.pos[:, [1, 0, 2]]; c.nor = c.nor[:, [1, 0, 2]]   # axe x → axe y
    c.idx = c.idx[:, [0, 2, 1]]
    return c


# Couleurs de la maquette
VOITURE, EGO, VITRE, VITRE_EGO, PNEU, ALERTE = 0xDCD8D2, 0x2A2926, 0x8E8A84, 0x3A3936, 0x2C2B28, 0xC8361F
PERSONNE, CADRE, ROUTE, SOL, LIGNE = 0xA39E96, 0x5F5B54, 0xD3CFC8, 0xE4E1DB, 0xFFFFFF
TRAJET = 0x0B57D0   # bleu d'action du guidage V5 (maquette guidage-camera.html)


def voiture(couleur, ego=False):
    caisse = profil([(-2.2, .22), (2.2, .22), ('q', (2.32, .22), (2.3, .55)), ('q', (2.26, .82), (1.7, .86)),
                     (-1.8, .9), ('q', (-2.28, .9), (-2.28, .6)), ('q', (-2.3, .22), (-2.2, .22))])
    vitre = profil([(-1.35, .86), (1.05, .86), ('q', (.55, 1.32), (.15, 1.36)), (-.85, 1.36), ('q', (-1.25, 1.32), (-1.35, .86))])
    p = [extruder(caisse, 1.8, couleur, rugosite=.32 if ego else .5, metal=.2 if ego else 0),
         extruder(vitre, 1.52, VITRE_EGO if ego else VITRE, rugosite=.15, metal=.3)]
    p += [roue(.33, .22, PNEU, rugosite=.9).deplacer(x, .33, z) for x, z in ((-.86, 1.42), (.86, 1.42), (-.86, -1.38), (.86, -1.38))]
    if ego:
        p.append(boite(1.5, .07, .05, ALERTE, emissif=ALERTE).deplacer(0, .66, 2.3))
    return p


def camion():
    p = [boite(2.4, 2.4, 2.2, VOITURE, rugosite=.5).deplacer(0, 1.55, -3.4),
         boite(2.5, 3.0, 6.4, VOITURE, rugosite=.6).deplacer(0, 2.0, 1.2),
         boite(2.2, .8, .05, VITRE, rugosite=.15, metal=.3).deplacer(0, 2.2, -4.53)]
    p += [roue(.5, .3, PNEU, rugosite=.9).deplacer(x, .5, z) for x in (-1.05, 1.05) for z in (-3.2, 2.0, 3.4)]
    return p


def personne(echelle=1.0, y=0.0):
    e = echelle
    return [cylindre(.24 * e, .7 * e, PERSONNE, rugosite=.8).deplacer(0, y + .6 * e, 0),
            sphere(.24 * e, PERSONNE, rugosite=.8).deplacer(0, y + .95 * e, 0),
            sphere(.24 * e, PERSONNE, rugosite=.8).deplacer(0, y + .25 * e, 0),
            sphere(.19 * e, PERSONNE, rugosite=.8).deplacer(0, y + 1.35 * e, 0)]


def deux_roues():
    p = [boite(.12, .9, 1.7, CADRE).deplacer(0, .55, 0)]
    p += [roue(.33, .08, PNEU, rugosite=.9).deplacer(0, .33, z) for z in (-.7, .7)]
    return p + personne(.9, .55)


def ecrire(chemin, pieces):
    """Un glb : un nœud, un maillage, une primitive par pièce, un matériau par pièce."""
    binaire, vues, accesseurs, primitives, materiaux = bytearray(), [], [], [], []

    def ajouter(tab, cible, type_, comp):
        while len(binaire) % 4:
            binaire.append(0)
        vues.append({"buffer": 0, "byteOffset": len(binaire), "byteLength": tab.nbytes, "target": cible})
        binaire.extend(tab.tobytes())
        a = {"bufferView": len(vues) - 1, "componentType": comp, "count": len(tab), "type": type_}
        if type_ == "VEC3" and comp == 5126:
            a["min"] = tab.min(axis=0).tolist(); a["max"] = tab.max(axis=0).tolist()
        accesseurs.append(a)
        return len(accesseurs) - 1

    for pc in pieces:
        ip = ajouter(pc.pos, 34962, "VEC3", 5126)
        inn = ajouter(pc.nor / np.linalg.norm(pc.nor, axis=1, keepdims=True), 34962, "VEC3", 5126)
        ii = ajouter(pc.idx.reshape(-1), 34963, "SCALAR", 5123)
        mat = {"pbrMetallicRoughness": {"baseColorFactor": lineaire(pc.couleur) + [1.0],
                                        "metallicFactor": pc.metal, "roughnessFactor": pc.rugosite}}
        if pc.emissif is not None:
            mat["emissiveFactor"] = lineaire(pc.emissif)
        materiaux.append(mat)
        primitives.append({"attributes": {"POSITION": ip, "NORMAL": inn}, "indices": ii, "material": len(materiaux) - 1})
    while len(binaire) % 4:
        binaire.append(0)
    doc = {"asset": {"version": "2.0", "generator": "zelo modeles3d.py"}, "scene": 0, "scenes": [{"nodes": [0]}],
           "nodes": [{"mesh": 0}], "meshes": [{"primitives": primitives}], "materials": materiaux,
           "accessors": accesseurs, "bufferViews": vues, "buffers": [{"byteLength": len(binaire)}]}
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(chemin, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binaire)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(binaire), 0x004E4942)); f.write(binaire)


if __name__ == "__main__":
    sortie = Path(sys.argv[1] if len(sys.argv) > 1 else "android/src/main/assets/zelo3d")
    sortie.mkdir(parents=True, exist_ok=True)
    modeles = {
        "ego": voiture(EGO, ego=True), "voiture": voiture(VOITURE), "camion": camion(), "deux_roues": deux_roues(),
        "pieton": personne(), "route": [boite(1, 1, 1, ROUTE, rugosite=1)], "sol": [boite(1, 1, 1, SOL, rugosite=1)],
        "ligne": [boite(1, 1, 1, LIGNE, rugosite=.85)],
        "trajet": [boite(1, 1, 1, TRAJET, rugosite=.6, emissif=TRAJET)],
    }
    for nom, pieces in modeles.items():
        ecrire(sortie / f"{nom}.glb", pieces)
        print(f"{nom}.glb", (sortie / f"{nom}.glb").stat().st_size, "octets")
