"""Assemble apercu.html : le gabarit + le plan IGN préparé (carte.json, produit par prep_carte.py)."""
from pathlib import Path
ici = Path(__file__).parent
t = (ici / 'template.html').read_text(encoding='utf-8')
d = (ici / 'carte.json').read_text(encoding='utf-8')
(ici.parent / 'apercu.html').write_text(t.replace('/*CARTE*/null', d), encoding='utf-8')
print('apercu.html reconstruit')
