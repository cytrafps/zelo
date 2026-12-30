# 0039. Carte hors ligne : télécharger les tuiles d'OpenFreeMap, version figée

Statut : Proposée
Date : 2026-12-30

## Contexte

Sans réseau, la carte de l'app se vide hors de ce qui a déjà été affiché (#370). MapLibre sait garder une zone sur le téléphone, mais trois points posent problème avec nos tuiles :
- OpenFreeMap limite un téléchargement à 3 000 tuiles et 50 Mo, demande un User-Agent propre à l'app et un téléchargement lancé par l'utilisateur (conditions relues le 29/12/2026). Le même carré de 50 km pèse 22 Mo à Reims et une centaine à Paris.
- L'adresse des tuiles porte la version du plan (`planet/20261227_080001_pt`). MapLibre range les tuiles par adresse : après une mise à jour du plan, la carte demanderait la nouvelle adresse, absente du téléphone.
- Le téléchargement de MapLibre veut l'adresse d'un style, pas l'objet que l'app construit.

Écarté : héberger nos propres tuiles (PMTiles), qui règlerait les trois mais demande du stockage et une chaîne de production (#229).

## Décision

- L'API sert `GET /v1/carte/style?v=…` : un style minimal, avec la version des tuiles figée et les deux polices de l'app. Il ne sert qu'au téléchargement.
- L'app range la version avec chaque zone. Sans réseau et dans une zone gardée, `mapStyle` vise les tuiles de cette version ; avec le réseau, la carte suit la version courante, comme avant.
- Le côté du carré est le plus grand de 50, 40, 30, 20 ou 15 km sous 43 Mo estimés. L'estimation demande le poids des tuiles de zoom 12 (`HEAD`, 81 au plus, 4 à la fois) et l'extrapole selon la densité.
- Aucune mise à jour automatique : un bouton, qui ne télécharge que si le plan a changé et n'efface l'ancienne carte qu'une fois la nouvelle complète.

## Conséquences

- Ni recherche ni nouvel itinéraire sans réseau : il faudrait embarquer le géocodeur et Valhalla.
- L'estimation se trompe de 20 % au pire sur 8 carrés mesurés ; la marge sous 50 Mo est calculée pour ça.
- Une version retirée par OpenFreeMap pendant une longue pause empêche la fin du téléchargement : il faut l'annuler et recommencer.
- Le jour des PMTiles, seuls l'adresse des tuiles et ce style changent.
