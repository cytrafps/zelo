"""Banc d'essai des lignes de la voie : fait tourner le code Kotlin de l'app (Voie.kt) sur des vidéos, sur ordinateur.

    python outils/evaluer_voie.py video.mp4 [autres.mp4…] [--variantes] [--planches dossier]
                                  [--modele twinlite_route_lignes.tflite | --voies ufld_culane.tflite]

Pour chaque vidéo : extraction en 640 × 360 (la taille du mode caméra), passage dans Voie.kt via un test JVM,
puis des chiffres (lignes trouvées, stabilité, largeur de voie) et, avec --planches, des planches d'images annotées.
--variantes ajoute deux versions dégradées : caméra décalée (horizon et point de fuite ailleurs, pour l'auto-réglage)
et « écran filmé » (contraste et luminosité en baisse, flou, bruit).
Avec --modele, les lignes viennent de TwinLiteNet (twinlite_route_lignes.tflite), suivies dans l'image par LignesImage.kt.
Avec --voies, les lignes viennent d'Ultra-Fast-Lane-Detection, déjà séparées gauche et droite (comme dans l'app).
Dépendances : opencv-python, numpy, ai-edge-litert (avec --modele) ; Gradle et le SDK Android comme pour construire l'app.
"""
import argparse, json, os, struct, subprocess, sys, tempfile
import cv2
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(ICI)
L, H = 640, 360


def variantes(img, nom):
    if nom == "decalee":                                   # caméra plus haute et tournée : horizon et fuite déplacés
        m = np.float32([[1.12, 0, -40], [0, 1.12, -70]])
        return cv2.warpAffine(img, m, (L, H), borderMode=cv2.BORDER_REPLICATE)
    if nom == "ecran":                                     # écran filmé : contraste écrasé, flou, bruit
        x = img.astype(np.float32) * 0.55 + 40
        x = cv2.GaussianBlur(x, (3, 3), 0) + np.random.default_rng(0).normal(0, 6, x.shape)
        return np.clip(x, 0, 255).astype(np.uint8)
    return img


def masques(images, modele, chemin):
    from ai_edge_litert.interpreter import Interpreter
    it = Interpreter(modele, num_threads=os.cpu_count())
    it.allocate_tensors()
    e, s = it.get_input_details()[0]["index"], it.get_output_details()[0]["index"]
    with open(chemin, "wb") as f:
        f.write(struct.pack(">iii", L, H, len(images)))
        for im in images:
            x = (cv2.cvtColor(im, cv2.COLOR_BGR2RGB).astype(np.float32) / 255).transpose(2, 0, 1)[None]
            it.set_tensor(e, x)
            it.invoke()
            f.write(((it.get_tensor(s)[0] > 0) * 255).astype(np.uint8).tobytes())   # 2 plans : route, lignes


ANCRES = np.array([121, 131, 141, 150, 160, 170, 180, 189, 199, 209, 219, 228, 238, 248, 258, 267, 277, 287]) / 288


def voies(images, modele, chemin, y_horizon=428 / 720):
    """Ultra-Fast-Lane-Detection, même bande et même décodage que DetecteurVoies.kt. Format : L, H, N puis, par image,
    4 lignes × 18 rangées × (x, y) normalisés en float32 (NaN : pas de point)."""
    from ai_edge_litert.interpreter import Interpreter
    it = Interpreter(modele, num_threads=os.cpu_count())
    it.allocate_tensors()
    e, s = it.get_input_details()[0]["index"], it.get_output_details()[0]["index"]
    hb = min(1.0, L / (1640 / 590) / H)
    y0 = min(max(y_horizon - 0.38 * hb, 0.0), 1.0 - hb)
    a, b = int(y0 * H), int(y0 * H) + min(int(L / (1640 / 590)), H - int(y0 * H))
    moy, ect = np.float32([0.485, 0.456, 0.406]), np.float32([0.229, 0.224, 0.225])
    with open(chemin, "wb") as f:
        f.write(struct.pack(">iii", L, H, len(images)))
        for im in images:
            x = cv2.resize(cv2.cvtColor(im[a:b], cv2.COLOR_BGR2RGB), (800, 288)).astype(np.float32) / 255
            it.set_tensor(e, np.ascontiguousarray(((x - moy) / ect).transpose(2, 0, 1)[None]))
            it.invoke()
            o = it.get_tensor(s)[0]                                   # (201, 18, 4)
            p = np.exp(o[:-1] - o[:-1].max(0)); p /= p.sum(0)
            loc = (p * np.arange(1, 201).reshape(-1, 1, 1)).sum(0)
            xs = (loc * (799 / 199) - 1) / 800
            ys = np.broadcast_to((a + ANCRES * (b - a)) / H, (4, 18)).T
            xs[np.argmax(o, 0) == 200] = np.nan
            pts = np.stack([xs.T, ys.T], -1).astype(">f4")            # (4, 18, 2)
            pts[np.isnan(pts[..., 0])] = np.nan
            f.write(pts.tobytes())


def extraire(video, nom, chemin, pas):
    cap = cv2.VideoCapture(video)
    images = []
    i = 0
    while True:
        ok, fr = cap.read()
        if not ok:
            break
        if i % pas == 0:
            images.append(variantes(cv2.resize(fr, (L, H), interpolation=cv2.INTER_AREA), nom))
        i += 1
    with open(chemin, "wb") as f:
        f.write(struct.pack(">iii", L, H, len(images)))
        for im in images:
            f.write(cv2.cvtColor(im, cv2.COLOR_BGR2RGB).tobytes())
    return images


def kotlin(chemin, sortie, masque=False, points=False):
    env = dict(os.environ, VOIE_IMAGES=chemin, VOIE_SORTIE=sortie, VOIE_MASQUES="1" if masque else "0",
               VOIE_POINTS="1" if points else "0")
    r = subprocess.run(["gradle", "--no-daemon", "-q", "testReleaseUnitTest", "--tests", "*EvaluationVoieTest*", "-i", "--rerun"],
                       cwd=APP, env=env, capture_output=True, text=True)
    ligne = [l for l in r.stdout.splitlines() if "VOIE " in l]
    if r.returncode or not ligne:
        sys.exit(r.stdout[-3000:] + r.stderr[-3000:])
    return ligne[0].split("VOIE ", 1)[1]


def ev(p, z):
    return (p[0] * z + p[1]) * z + p[2]


def chiffres(res):
    deux = sum(1 for r in res if r["l"][0] and r["l"][1]) / len(res)
    une = sum(1 for r in res if r["l"][0] or r["l"][1]) / len(res)
    sauts, larg = [], []
    for a, b in zip(res, res[1:]):
        for s in (0, 1):
            if a["l"][s] and b["l"][s]:
                sauts.append(abs(ev(a["l"][s], 10) - ev(b["l"][s], 10)))
    for r in res:
        if r["l"][0] and r["l"][1]:
            larg.append(ev(r["l"][1], 10) - ev(r["l"][0], 10))
    return dict(deux=deux, une=une, saut_med=float(np.median(sauts)) if sauts else None,
                saut_p95=float(np.percentile(sauts, 95)) if sauts else None,
                largeur=float(np.median(larg)) if larg else None, cam=res[-1]["cam"])


def planche(images, res, chemin, n=12):
    idx = np.linspace(0, len(images) - 1, n).astype(int)
    vignettes = []
    for i in idx:
        im = images[i].copy()
        c = res[i]["cam"]; e = L / c[4]
        f, h, yh, xf = c[0] * e, c[1], c[2] * e, c[3] * e
        cv2.line(im, (0, int(yh)), (L, int(yh)), (0, 200, 255), 1)
        for p in res[i]["l"]:
            if not p:
                continue
            pts = [(int(xf + ev(p, z) * f / z), int(yh + f * h / z)) for z in np.arange(5, 40.5, 0.5)]
            cv2.polylines(im, [np.array(pts)], False, (80, 220, 80), 2)
        cv2.putText(im, str(i), (6, 20), cv2.FONT_HERSHEY_SIMPLEX, .6, (255, 255, 255), 2)
        vignettes.append(cv2.resize(im, (320, 180)))
    rangs = [np.hstack(vignettes[j:j + 4]) for j in range(0, n, 4)]
    cv2.imwrite(chemin, np.vstack(rangs))


def main():
    a = argparse.ArgumentParser()
    a.add_argument("videos", nargs="+")
    a.add_argument("--variantes", action="store_true")
    a.add_argument("--planches")
    a.add_argument("--pas", type=int, default=2, help="une image sur N (2 : environ 15 images/s)")
    a.add_argument("--modele", help="TwinLiteNet (twinlite_route_lignes.tflite) : lignes suivies dans l'image")
    a.add_argument("--voies", help="modèle Ultra-Fast-Lane-Detection (.tflite) : lignes déjà séparées gauche et droite")
    o = a.parse_args()
    tmp = tempfile.mkdtemp()
    for v in o.videos:
        for nom in (["normale", "decalee", "ecran"] if o.variantes else ["normale"]):
            base = os.path.join(tmp, f"{os.path.basename(v)}-{nom}")
            images = extraire(v, nom, base + ".bin", o.pas)
            if o.voies:
                voies(images, o.voies, base + ".voies")
                temps = kotlin(base + ".voies", base + ".jsonl", points=True)
            else:
                if o.modele:
                    masques(images, o.modele, base + ".masques")
                temps = kotlin(base + ".masques" if o.modele else base + ".bin", base + ".jsonl", bool(o.modele))
            res = [json.loads(l) for l in open(base + ".jsonl")]
            c = chiffres(res)
            print(f"{os.path.basename(v):32} {nom:8} deux lignes {c['deux']:5.0%}  au moins une {c['une']:5.0%}  "
                  f"saut méd. {c['saut_med'] or 0:.3f} m  p95 {c['saut_p95'] or 0:.3f} m  largeur {c['largeur'] or 0:.2f} m  "
                  f"horizon {c['cam'][2]:.0f}  fuite {c['cam'][3]:.0f}  hauteur {c['cam'][1]:.2f} m  ({temps})")
            if o.planches:
                os.makedirs(o.planches, exist_ok=True)
                suffixe = "-voies" if o.voies else "-modele" if o.modele else ""
                planche(images, res, os.path.join(o.planches, f"{os.path.basename(v)}-{nom}{suffixe}.jpg"))


if __name__ == "__main__":
    main()
