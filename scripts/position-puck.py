"""Position de l'utilisateur hors guidage (maquette aperçu V14) : pastille et faisceau.

    python3 scripts/position-puck.py   # apps/mobile/assets/map/puck-{me,me-search,beam}-{android,ios}@2x/@3x.png

Pastille : anneau blanc épais, ombre douce, cœur bleu avec un reflet ; grise quand le GPS cherche.
Faisceau : cône dégradé vers le haut, centré sur la position, tourné par la boussole dans l'app.
Dessinés à 8× puis réduits.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "apps/mobile/assets/map"
BLEUS = {"android": (11, 87, 208), "ios": (0, 122, 255)}  # c.action clair de src/theme.ts
GRIS = (138, 133, 124)  # c.indisponible


def pastille(core, k=8):
    pt = 30
    s = pt * k
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    ombre = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    c = s / 2
    ImageDraw.Draw(ombre).ellipse((c - 11.5 * k, c - 10 * k, c + 11.5 * k, c + 13 * k), fill=(0, 0, 0, 90))
    im.alpha_composite(ombre.filter(ImageFilter.GaussianBlur(2 * k)))
    d = ImageDraw.Draw(im)
    d.ellipse((c - 11.5 * k, c - 11.5 * k, c + 11.5 * k, c + 11.5 * k), fill=(255, 255, 255, 255))
    d.ellipse((c - 8 * k, c - 8 * k, c + 8 * k, c + 8 * k), fill=core + (255,))
    reflet = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(reflet).ellipse((c - 6 * k, c - 6.5 * k, c + 1 * k, c + 0.5 * k), fill=(255, 255, 255, 80))
    im.alpha_composite(reflet.filter(ImageFilter.GaussianBlur(2.5 * k)))
    return im, pt


def faisceau(bleu, k=8):
    pt = 96
    s = pt * k
    c = s / 2
    # Dégradé radial depuis la position, découpé en cône de 50° vers le haut.
    grad = Image.new("L", (s, s), 0)
    gd = ImageDraw.Draw(grad)
    r = 44 * k
    for i in range(int(r), 0, -k):
        gd.ellipse((c - i, c - i, c + i, c + i), fill=int(190 * (1 - i / r) ** 1.4))
    masque = Image.new("L", (s, s), 0)
    ImageDraw.Draw(masque).pieslice((c - r, c - r, c + r, c + r), 240, 300, fill=255)
    alpha = Image.composite(grad, Image.new("L", (s, s), 0), masque).filter(ImageFilter.GaussianBlur(k))
    im = Image.new("RGBA", (s, s), bleu + (0,))
    im.putalpha(alpha)
    return im, pt


for os_, bleu in BLEUS.items():
    for nom, (im, pt) in {"puck-me": pastille(bleu), "puck-me-search": pastille(GRIS), "puck-beam": faisceau(bleu)}.items():
        for k in (2, 3):
            im.resize((pt * k, pt * k), Image.LANCZOS).save(OUT / f"{nom}-{os_}@{k}x.png", optimize=True)
