"""Exporte la tête « lignes » de TwinLiteNet (MIT, github.com/chequanghuy/TwinLiteNet) pour LiteRT.

    python outils/exporter_twinlite.py dossier_twinlitenet sortie.tflite

Entrée 1×3×360×640 en RGB de 0 à 1, comme l'app la fournit. Sortie 1×360×640 : logit « ligne » moins logit « fond »,
positif sur les marquages. Une seule sortie et pas de zone roulable : 4 fois moins de données à recopier par image.
"""
import sys

import torch

sys.path.insert(0, sys.argv[1])
from model import TwinLite  # noqa: E402

import litert_torch  # noqa: E402


class Lignes(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x):
        _, lignes = self.m(x)
        return lignes[:, 1] - lignes[:, 0]


m = TwinLite.TwinLiteNet()
poids = torch.load(f"{sys.argv[1]}/pretrained/best.pth", map_location="cpu")
m.load_state_dict({k.replace("module.", ""): v for k, v in poids.items()})
litert_torch.convert(Lignes(m).eval(), (torch.rand(1, 3, 360, 640),)).export(sys.argv[2])
