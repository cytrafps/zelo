# 0017. Panneaux et feux : trouver, puis reconnaître, avec des modèles entraînés par nous

Statut : Proposée
Date : 2026-11-29

## Contexte

Zelo doit afficher en temps réel la limitation de vitesse et les panneaux qui comptent (stop, cédez le passage, travaux, sens interdit…), ainsi que la couleur des feux. YOLO11n entraîné sur COCO ne connaît que « feu » et « stop », et prend les panneaux ronds à bord rouge (vitesses, sens interdits) pour des stops.

Le projet public Panoramax publie, sous licence Etalab 2.0, un jeu de 66 000 panneaux français classés en 258 types officiels (B14-50 = limitation à 50, AB4 = stop…), ainsi que des modèles déjà entraînés. Ces modèles sont des fichiers `.pt` de PyTorch, dont l'ouverture peut exécuter du code : on ne les charge pas. On réentraîne nos modèles à partir de leurs images.

## Décision

1. **Deux étages.** Un détecteur trouve les panneaux dans l'image (une seule classe, « panneau ») ; un classifieur lit le type sur une vignette de 64 × 64. Le détecteur reste petit et rapide ; le classifieur coûte moins d'une milliseconde par panneau et connaît toute la signalisation française.
2. **Données ouvertes, entraînement par nous.** Le classifieur YOLO11n-cls est entraîné sur le jeu de Panoramax (Etalab 2.0). Le détecteur YOLO11n est entraîné sur la European Traffic Sign Collection (22 130 images, 6 pays, CC BY-NC-SA 4.0, usage non commercial), sur un GPU gratuit (`prototypes/mesure-vision/entrainement/panneaux.ipynb`). Les modèles sont publiés dans une release du dépôt, que `modele.sh` télécharge avec vérification d'empreinte.
3. **En attendant le détecteur, les panneaux ronds de YOLO.** Les fausses détections « stop » de YOLO couvrent justement les panneaux ronds à bord rouge : le classifieur les relit, et en tire les limitations, les stops et les sens interdits.
4. **Feux : la couleur allumée**, lue dans la boîte du feu (rouge, orange, vert), sans modèle de plus.
5. **Ce qui s'affiche.** Une limitation ne compte qu'une fois lue sur deux images en une seconde, et elle tient jusqu'au prochain panneau qui la change : autre limitation, fin de limitation, zone 30, entrée ou sortie d'agglomération (`Signalisation.kt`). Sans panneau vu, la limitation de la carte (Valhalla, `edge.speed_limit`, #141) prend le relais, affichée « d'après la carte ».
6. **À terme, un seul détecteur.** Panneaux, feux, véhicules et usagers vulnérables dans un même YOLO11n réentraîné (#139), pour ne pas faire deux passes par image.

## Conséquences

- La limitation et les panneaux s'affichent dans l'app de mesure dès que le classifieur est présent ; le détecteur élargit ensuite à tous les panneaux.
- Résolution : un panneau de 70 cm à 30 m fait quelques pixels à l'ultra grand-angle en 640 × 360. Le détecteur travaillera sur une image plus fine (960, ou une fenêtre de l'image en pleine définition), et l'objectif principal lit mieux de loin que l'ultra grand-angle : à mesurer sur le Pixel.
- Licences : Etalab 2.0 permet tout usage en citant Panoramax ; ETSC est non commercial, à remplacer si Zelo devenait un produit.
- Un affichage de vitesse n'est jamais une consigne : Zelo ne contrôle pas la voiture, et le conducteur reste seul juge des panneaux.
