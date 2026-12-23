"""Pastilles des prix sur la carte (maquette prix-carte.html, #346) : plus larges que pin-fuel,
pour le prix à trois décimales (« 1,709 ») et le prix du plein (« 68,36 € »), et en vert pour la
station la moins chère.

    python3 scripts/pins-prix.py   # apps/mobile/assets/map/pin-fuel-{l,p}[-moins]-{light,dark}@2x/@3x.png

Partent de pin-fuel-*@3x.png (même ombre, même tuile) : la colonne du milieu est répétée pour
élargir. La version verte inverse la tuile (fond clair, pompe verte) sur une pastille verte ; les
proportions corps / tuile / pompe de chaque pixel sont lues sur la version sombre, où les trois
couleurs sont distinctes, puis repeintes.
"""

from pathlib import Path

import numpy as np
from PIL import Image

MAP = Path(__file__).resolve().parent.parent / "apps/mobile/assets/map"
BASE = 74  # largeur visible de pin-fuel (pt)
LARGEURS = {"l": 92, "p": 112}  # au litre, le plein
COUPE = 170  # colonne répétée (px à 3×), dans le corps uni, après la tuile
# Vert « Le moins cher » de la maquette, et la couleur de la tuile et du texte dessus.
VERT = {"light": ((11, 122, 97), (255, 255, 255)), "dark": ((95, 211, 176), (15, 17, 20))}
CORPS_SOMBRE, TUILE_SOMBRE, POMPE = (44, 44, 46), (249, 115, 22), (255, 255, 255)


def elargir(im: Image.Image, pt: int) -> np.ndarray:
    a = np.asarray(im.convert("RGBA"))
    n = (pt - BASE) * 3
    milieu = np.repeat(a[:, COUPE : COUPE + 1], n, axis=1)
    return np.concatenate([a[:, :COUPE], milieu, a[:, COUPE:]], axis=1)


def poids(sombre: np.ndarray) -> np.ndarray:
    """Part de corps, tuile et pompe de chaque pixel (moindres carrés, somme à 1)."""
    m = np.array([CORPS_SOMBRE, TUILE_SOMBRE, POMPE], float).T  # 3 couleurs en colonnes
    a = np.vstack([m, np.ones(3)])
    rgb = sombre[..., :3].reshape(-1, 3).astype(float)
    b = np.hstack([rgb, np.ones((len(rgb), 1))]).T
    w, *_ = np.linalg.lstsq(a, b, rcond=None)
    w = np.clip(w.T, 0, None)
    w /= np.maximum(w.sum(axis=1, keepdims=True), 1e-9)
    return w.reshape(*sombre.shape[:2], 3)


def verte(fond: np.ndarray, w: np.ndarray, theme: str) -> np.ndarray:
    vert, tuile = (np.array(x, float) for x in VERT[theme])
    out = fond.astype(float).copy()
    # Le corps et la pompe deviennent verts, la tuile prend la couleur du texte.
    couleur = (w[..., 0:1] + w[..., 2:3]) * vert + w[..., 1:2] * tuile
    # Seule la pastille est repeinte, pas l'ombre (noire, presque transparente).
    pastille = (fond[..., 3] > 0) & (fond[..., :3].astype(int).sum(axis=2) > 60)
    out[pastille, :3] = couleur[pastille]
    return out.round().astype(np.uint8)


def ecrire(a: np.ndarray, nom: str) -> None:
    im = Image.fromarray(a, "RGBA")
    im.save(MAP / f"{nom}@3x.png")
    im.resize((round(im.width * 2 / 3), round(im.height * 2 / 3)), Image.LANCZOS).save(MAP / f"{nom}@2x.png")


def main() -> None:
    for cle, pt in LARGEURS.items():
        w = poids(elargir(Image.open(MAP / "pin-fuel-dark@3x.png"), pt))
        for theme in ("light", "dark"):
            fond = elargir(Image.open(MAP / f"pin-fuel-{theme}@3x.png"), pt)
            ecrire(fond, f"pin-fuel-{cle}-{theme}")
            ecrire(verte(fond, w, theme), f"pin-fuel-{cle}-moins-{theme}")


if __name__ == "__main__":
    main()
