# Livrable 1 : spécifications du projet

Rapport de la séance 2 (9 décembre 2026) : [`Zelo-Livrable1-specifications.pdf`](Zelo-Livrable1-specifications.pdf), avec une page de garde et 5 pages de contenu.

Le texte s'appuie sur ce dépôt (ADR, comparatif, tickets). Les engagements pris dans le rapport ont leur suite dans le dépôt :
- relevés de 20 bornes en janvier : [`docs/produit/zelo-v2/releves/`](../../produit/zelo-v2/releves/) (#159) ;
- 15 à 20 entretiens de conducteurs avant le livrable 2 : [`docs/produit/entretiens/`](../../produit/entretiens/) ;
- objectifs de service écrits avant d'être mesurés : [`infra/objectifs-de-service.md`](../../../infra/objectifs-de-service.md).

## Refaire le PDF

```sh
pip install playwright pypdf && playwright install chromium
python3 rapport/build.py
```

`rapport/build.py` contient tout le texte. Il produit le HTML, imprime le corps et la page de garde (`cover.html`), puis les assemble. Le script affiche le nombre de pages du corps : la consigne de l'école est de 4 à 6 pages.

## Refaire les images 3D

Les images de la page de garde et des figures 1 à 4 sont rendues dans Blender (Cycles), puis recadrées. Les pastilles « ? », « ✓ », « −2 » et l'étiquette de prix sont ajoutées en 2D, en police Inter.

```sh
pip install bpy pillow numpy      # Blender en module Python, pas besoin de l'interface
cd 3d
python3 scenes.py v1              # aperçu rapide dans 3d/out/
python3 scenes.py v1 hd           # rendu final (≈ 3 min par vignette sur 2 cœurs, 8 min pour la ville)
for n in v1 v2 v3 avant pendant apres ville; do python3 scenes.py $n hd; done
python3 compose.py                # recadre, ajoute les pastilles, écrit les PNG à côté du rapport
```

- `lib.py` contient les briques : voiture, borne, pompe, lumière de studio, matériaux du style (un seul bleu, #3E6AE1).
- `scenes.py` contient les sept scènes. `proj.py` donne la position à l'écran d'un point 3D, pour placer les pastilles.
- Il faut lancer ces scripts depuis le dossier `3d/`, et la police Inter doit être installée (`/usr/share/fonts/opentype/inter/`).
