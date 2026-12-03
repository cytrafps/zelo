"""Badges de confiance posés sur le repère d'une borne (#161) : vérifiée, douteuse, inconnue.

    python3 scripts/trust-badges.py   # écrit apps/mobile/assets/map/badge-*-{light,dark}@2x.png et @3x.png

Un glyphe par badge (coche, point d'exclamation, point d'interrogation) : la couleur ne porte
jamais seule l'information. Dessinés à 8× puis réduits, 20 pt, cerclés de la couleur de la carte.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PT = 20
OUT = Path(__file__).resolve().parent.parent / "apps/mobile/assets/map"
# Couleurs de src/theme.ts (recharge, doute, indisponible), glyphe blanc en clair, encre en sombre.
FILL = {
    "light": {"ok": "#0B7A61", "doute": "#8F5300", "inc": "#5F5B54"},
    "dark": {"ok": "#2BD46A", "doute": "#F5B041", "inc": "#BDB8AE"},
}
FONT = "/usr/share/fonts/opentype/inter/Inter-Black.otf"
RING = {"light": "#FFFFFF", "dark": "#1C1C1E"}
GLYPH = {"light": "#FFFFFF", "dark": "#1C1B19"}


def draw(kind, theme, s):
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    u = s / PT
    d.ellipse((0, 0, s - 1, s - 1), fill=RING[theme])
    d.ellipse((2 * u, 2 * u, s - 1 - 2 * u, s - 1 - 2 * u), fill=FILL[theme][kind])
    g, w = GLYPH[theme], round(2.2 * u)
    if kind == "ok":
        d.line([(6 * u, 10.4 * u), (8.8 * u, 13.2 * u), (14.2 * u, 7.4 * u)], fill=g, width=w, joint="curve")
    elif kind == "doute":
        d.line([(10 * u, 5.6 * u), (10 * u, 11.4 * u)], fill=g, width=w)
        d.ellipse((8.7 * u, 13 * u, 11.3 * u, 15.6 * u), fill=g)
    else:
        d.text((10 * u, 10.4 * u), "?", font=ImageFont.truetype(FONT, int(13 * u)), fill=g, anchor="mm")
    return im


for theme in FILL:
    for kind in FILL[theme]:
        big = draw(kind, theme, PT * 8)
        for k in (2, 3):
            big.resize((PT * k, PT * k), Image.LANCZOS).save(OUT / f"badge-{kind}-{theme}@{k}x.png", optimize=True)
