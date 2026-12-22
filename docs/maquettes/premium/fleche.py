"""La flèche de Zelo : deux facettes de verre bleu pliées sur une arête, cernées d'un filet de céramique blanche.
Géométrie calculée ici (aucun modèle importé). Sortie : fleche.json, même format que voitures.json."""
import base64, json, math
import numpy as np
from shapely.geometry import Polygon

N = 420                                             # points du contour
NEZ, AILE, CREUX = (0, 1.50), (.90, -.94), (0, -.46)
RC, FILET, EP, H, ARR = .125, .088, .100, .35, .048  # rayon des coins, largeur du filet, tranche, pli, arrondi de la tranche
def courbe(a, b, f, n=60):
    a, b = np.array(a), np.array(b); d = b - a; m = (a + b) / 2 + np.array([d[1], -d[0]]) * f
    t = np.linspace(0, 1, n, endpoint=False)[:, None]; return (1 - t) ** 2 * a + 2 * t * (1 - t) * m + t * t * b
g = lambda p: (-p[0], p[1])
base = Polygon(np.r_[courbe(AILE, NEZ, .040), courbe(NEZ, g(AILE), .040), courbe(g(AILE), CREUX, -.018), courbe(CREUX, AILE, -.018)])
forme = base.buffer(-RC, quad_segs=64).buffer(RC, quad_segs=64).buffer(.13, quad_segs=64).buffer(-.13, quad_segs=64)
L = forme.exterior; P = np.array([L.interpolate(i / N, normalized=True).coords[0] for i in range(N)])
if not L.is_ccw: P = P[::-1]
def lisse(a, s): k = np.exp(-.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2); k /= k.sum(); r = 3 * s; return np.stack([np.convolve(np.r_[a[-r:, i], a[:, i], a[:r, i]], k, 'valid') for i in range(2)], 1)
P = lisse(P, 2); T = np.roll(P, -1, 0) - np.roll(P, 1, 0); T /= np.linalg.norm(T, axis=1)[:, None]; Q = np.stack([-T[:, 1], T[:, 0]], 1)
# Pli : distance au bord d'attaque, donc deux vrais plans qui se rejoignent sur l'arête
u = np.array([NEZ[0] - AILE[0], NEZ[1] - AILE[1]]); u = u / np.hypot(*u); nb = np.array([-u[1], u[0]]); ref = np.dot(np.array(CREUX) - AILE, nb)
def pli(xy):
    d = (np.abs(xy[..., 0]) - AILE[0]) * nb[0] + (xy[..., 1] - AILE[1]) * nb[1]; return H * np.clip(d / ref, 0, 1.05)
faces = {'filet': [], 'verre': [], 'creux': []}
def nappe(A, mat, ferme):
    A = np.array(A); du = np.roll(A, -1, 1) - np.roll(A, 1, 1) if ferme else np.gradient(A, axis=1); dv = np.gradient(A, axis=0)
    n = np.cross(du, dv); l = np.linalg.norm(n, axis=2)[..., None]; n = np.where(l > 1e-9, n / (l + 1e-12), [0, 0, 1]); faces[mat].append((A, n, ferme))
def anneau(d, z): p = P + Q * d; return np.c_[p, pli(p) * (1 if z > 0 else 0) + z]
bas = [np.c_[P + Q * d, np.full(N, z)] for d, z in ((.10, .0), (.045, .004), (.012, .022), (0, .05))]
haut = [np.c_[(p := P + Q * (ARR - ARR * math.cos(a))), pli(p) + EP - ARR + ARR * math.sin(a)] for a in np.linspace(0, math.pi / 2, 12)]
nappe(bas + haut + [anneau(d, z) for d, z in ((.066, EP), (FILET - .008, EP), (FILET - .002, EP - .003), (FILET, EP - .010), (FILET + .001, EP - .030))], 'filet', True)
nappe([anneau(FILET, EP - .026), anneau(FILET + .016, EP - .026)], 'creux', True)        # joint d'ombre entre filet et verre
D0 = FILET + .013; bord = P + Q * D0; y0, y1 = bord[np.abs(bord[:, 0]).argsort()[:40], 1].min(), bord[:, 1].max()
for cote in (1, -1):
    I = [i for i in range(N) if bord[i, 0] * cote >= -1e-3]; deb = next(k for k in I if (k - 1) % N not in I); I = sorted(I, key=lambda i: (i - deb) % N)
    E = bord[I].copy(); E[[0, -1], 0] = 0; S = np.c_[np.zeros(len(I)), np.clip(E[:, 1], y0, y1)]
    G = []
    for t in np.r_[0, .012, .03, np.linspace(.06, .975, 16), .985, .993, 1]:
        xy = E + (S - E) * t; z = pli(xy) + EP + .004 - .016 * max(0, 1 - t / .03) ** 2
        G.append(np.c_[xy, z - np.where(np.abs(xy[:, 0]) < .012, (.012 - np.abs(xy[:, 0])) * .28, 0)])   # arête à peine adoucie
    A = np.array(G); du = np.gradient(A, axis=1); dv = np.gradient(A, axis=0); n = np.cross(du, dv); l = np.linalg.norm(n, axis=2)[..., None]; n = np.where(l > 1e-9, n / (l + 1e-12), [0, 0, 1]); n = np.where(n[..., 2:] < 0, -n, n)
    # facette vraiment plane au milieu : la normale du plan, un léger galbe seulement vers l'arête et les bords
    ex = np.array([nb[0] * cote, nb[1]]) * H / ref; pn = np.array([-ex[0], -ex[1], 1.0]); pn /= np.linalg.norm(pn)
    for a in range(A.shape[0]):
        x = np.abs(A[a, :, 0]); w = np.clip(x / .05, 0, 1)[:, None]; v = pn * (.25 + .75 * w) + np.array([0, pn[1], 1.0]) * (1 - w) * .75; b = min(1, a / 3); m = v * b + n[a] * (1 - b); n[a] = m / np.linalg.norm(m, axis=1)[:, None]
    faces['verre'].append((A, n, False))
out = {}; e = lambda x: base64.b64encode(x.tobytes()).decode()
for k, l in faces.items():
    V, M, I, b = [], [], [], 0
    for A, n, ferme in l:
        r, c = A.shape[:2]; V.append(A.reshape(-1, 3)); M.append(n.reshape(-1, 3)); j = np.arange(c if ferme else c - 1)
        for i in range(r - 1): a = b + i * c + j; d = b + i * c + (j + 1) % c; I.append(np.stack([a, d, a + c, d, d + c, a + c], 1).ravel())
        b += r * c
    V, M, I = np.concatenate(V), np.concatenate(M), np.concatenate(I); V[:, 1] -= .1
    V, M = np.c_[V[:, 1], -V[:, 0], V[:, 2]], np.c_[M[:, 1], -M[:, 0], M[:, 2]]
    out[k] = dict(p=e(np.round(V * 5000).astype('<i2')), n=e(np.round(M * 120).astype('i1')), i=e(I.astype('<u2')), g=0); print(k, len(V), len(I) // 3)
json.dump(out, open('fleche.json', 'w'))
