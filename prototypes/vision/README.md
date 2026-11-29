# Prototype : vision sur une vidéo de conduite

Ce prototype vérifie, avant d'écrire l'appli, que la caméra suffit à reconstruire la vue Zelo. Il passe une vidéo de conduite réelle dans la chaîne image par image :

1. **Détection** des véhicules, piétons et feux (YOLO11s), avec suivi d'une image à l'autre (ByteTrack).
2. **Position au sol** de chaque objet, à partir du bas de sa boîte, avec une caméra en sténopé sur un sol plat.
3. **Lignes de la voie** : pixels jaunes et blancs projetés au sol, puis une courbe de chaque côté.
4. **Vue 3D façon Tesla**, synchronisée avec la vidéo : [`docs/maquettes/vision-test.html`](../../docs/maquettes/vision-test.html).

C'est un prototype jetable, sur ordinateur. L'appli fera la même chose sur le téléphone ([ADR 0013](../../docs/adr/0013-vision-embarquee.md)).

## Lancer

```sh
python -m venv .venv && . .venv/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu torch torchvision && pip install -r requirements.txt
./fetch.sh                                                     # vidéo d'exemple
python detect.py travail/project_video.mp4 travail/det.json    # environ 7 min sur un processeur de serveur
python build.py travail/det.json                               # → docs/maquettes/vision-test.html
```

Sans relancer la détection, `python build.py` reprend `exemple/det.json`, le résultat sur la vidéo d'exemple.

## Ta propre vidéo

Filme 5 à 10 min, le téléphone fixé derrière le rétroviseur, en paysage, objectif grand-angle. Puis recale les quatre constantes en tête de `detect.py` :

- `H` : hauteur de la caméra au-dessus de la route, en mètres ;
- `Y_HORIZON` : la ligne où la route rejoint l'horizon dans l'image ;
- `X_FUITE` : le point où les lignes de la voie se rejoignent ;
- `Y_CAPOT` : le haut du capot.

La largeur de voie mesurée doit tomber vers 3,5 m. Sinon, ajuste `H`.

## Résultat sur la vidéo d'exemple (autoroute, 50 s, 1 260 images)

| Mesure | Valeur |
|---|---|
| Pistes de suivi | 60 (un même véhicule peut en compter deux) |
| Images avec les deux lignes de la voie | plus de 99 % |
| Vitesse | 2,9 images/s sur processeur de serveur, sans puce d'IA ; l'objectif est 10 images/s sur le Pixel 9a |

## Limites connues

- La distance n'est fiable que jusqu'à 40 m environ.
- L'orientation des véhicules n'est pas estimée (ils sont supposés dans notre sens).
- Les feux et panneaux sont détectés mais pas encore affichés.

## Licences

- Vidéo : jeu de test Udacity, licence MIT.
- YOLO11 (Ultralytics) : licence AGPL-3.0, acceptable pour ce prototype ; à revoir avant toute publication de l'appli.
