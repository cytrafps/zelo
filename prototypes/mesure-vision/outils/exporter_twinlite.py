"""Exporte TwinLiteNet (MIT, github.com/chequanghuy/TwinLiteNet) pour LiteRT.

    python outils/exporter_twinlite.py dossier_twinlitenet sortie.tflite

Entrée 1×3×360×640 en RGB de 0 à 1, comme l'app la fournit. Sortie 1×2×360×640, une différence de logits par tête :
[0] route praticable moins fond (positif sur la chaussée), [1] ligne moins fond (positif sur les marquages).
Deux plans au lieu de quatre : moitié moins de données à recopier par image.
"""
import sys

import torch

sys.path.insert(0, sys.argv[1])
from model import TwinLite  # noqa: E402

import litert_torch  # noqa: E402


class RouteEtLignes(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x):
        route, lignes = self.m(x)
        return torch.stack([route[:, 1] - route[:, 0], lignes[:, 1] - lignes[:, 0]], 1)


m = TwinLite.TwinLiteNet()
poids = torch.load(f"{sys.argv[1]}/pretrained/best.pth", map_location="cpu")
m.load_state_dict({k.replace("module.", ""): v for k, v in poids.items()})
litert_torch.convert(RouteEtLignes(m).eval(), (torch.rand(1, 3, 360, 640),)).export(sys.argv[2])
