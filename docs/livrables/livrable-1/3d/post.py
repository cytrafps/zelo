"""Post-traitement des rendus Blender : recadrage, fondu des ombres au bord, pastilles 2D nettes."""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

OUT = str(__import__('pathlib').Path(__file__).resolve().parent / 'out') + '/'
BLUE, INK, LINE = (62, 106, 225, 255), (23, 26, 32, 255), (208, 209, 210, 255)
FONT = '/usr/share/fonts/opentype/inter/Inter-Medium.otf'


def crop(im, pad=30, thr=10):
    """Recadre sur ce qui est visible (alpha > thr), puis fond doux de l'alpha sur la marge."""
    a = im.getchannel('A').point(lambda v: 255 if v > thr else 0)
    l, t, r, b = a.getbbox()
    im = im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))
    # Fondu sur les bords : l'ombre ne s'arrête jamais net contre le cadre.
    w, h = im.size
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).rectangle((pad, pad, w - pad, h - pad), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(pad / 2))
    im.putalpha(ImageChops.multiply(im.getchannel('A'), m))
    return im


def badge(im, cx, cy, r, kind, text=None):
    """Pastille ronde : '?' (contour gris), 'ok' (bleu, coche blanche), 'txt' (bleu, texte blanc)."""
    s = 4
    big = Image.new('RGBA', (r * 2 * s + 8, r * 2 * s + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    box = (4, 4, 4 + r * 2 * s, 4 + r * 2 * s)
    f = ImageFont.truetype(FONT, int(r * s * 1.05))
    if kind == '?':
        d.ellipse(box, fill=(255, 255, 255, 255), outline=LINE, width=int(2.2 * s))
        d.text((box[2] / 2 + 2, box[3] / 2 + 2), '?', font=f, fill=(92, 94, 98, 255), anchor='mm')
    else:
        d.ellipse(box, fill=BLUE)
        if kind == 'ok':
            c = r * s
            pts = [(4 + c * 0.55, 4 + c * 1.02), (4 + c * 0.88, 4 + c * 1.33), (4 + c * 1.48, 4 + c * 0.7)]
            d.line(pts, fill=(255, 255, 255, 255), width=int(r * s * 0.2), joint='curve')
        else:
            f = ImageFont.truetype(FONT, int(r * s * (0.9 if len(text) < 3 else 0.62)))
            d.text((box[2] / 2 + 2, box[3] / 2 + 2), text, font=f, fill=(255, 255, 255, 255), anchor='mm')
    sm = big.resize((big.width // s, big.height // s), Image.LANCZOS)
    im.alpha_composite(sm, (int(cx - sm.width / 2), int(cy - sm.height / 2)))


def tag(im, cx, cy, text, h=44):
    """Étiquette de prix : rectangle arrondi blanc, filet gris, texte encre."""
    s = 4
    f = ImageFont.truetype(FONT, int(h * 0.5 * s))
    w = int(f.getlength(text) / s + h * 0.9)
    big = Image.new('RGBA', (w * s + 8, h * s + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    d.rounded_rectangle((4, 4, 4 + w * s, 4 + h * s), radius=h * s // 2, fill=(255, 255, 255, 255), outline=LINE, width=2 * s)
    d.text((4 + w * s / 2, 4 + h * s / 2), text, font=f, fill=INK, anchor='mm')
    sm = big.resize((big.width // s, big.height // s), Image.LANCZOS)
    im.alpha_composite(sm, (int(cx - sm.width / 2), int(cy - sm.height / 2)))


def load(n):
    return Image.open(OUT + n + '-hd.png').convert('RGBA')


if __name__ == '__main__':
    what = sys.argv[1:]
    for n in what:
        im = load(n)
        im.save(OUT + n + '-raw.png')
        print(n, im.size, im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox())
