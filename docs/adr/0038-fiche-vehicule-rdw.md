# 0038. Fiche véhicule tirée de l'RDW à partir des cases K et D.2

Statut : Proposée
Date : 2026-12-27

## Contexte

L'app ne connaît que 5 modèles écrits en dur (`apps/mobile/src/utils/vehicules.ts`) et devine le Crit'Air d'après l'année (#462). La hauteur décide des parkings, l'énergie et la consommation décident du coût du trajet, la norme Euro décide des zones à faibles émissions.

Aucun registre français ouvert ne donne ces valeurs par modèle, et la recherche par plaque est exclue (ADR 0024 : licence et redevance du SIV, donnée personnelle). Mais la case K (réception CE) et la case D.2 (type, variante, version) de la carte grise sont communes à toute l'Europe : une Polo française de 2016 porte les mêmes que ses sœurs néerlandaises.

Le registre néerlandais RDW (opendata.rdw.nl, domaine public) les publie pour chaque voiture : jeu `m9d7-ebf2` (cotes, masses, places, cylindrée) et jeu `8ys7-d773` (carburant, consommation et CO2 de réception, norme Euro, puissance). Essai du 27/12/2026 : `e1*2001/116*0510*25` donne 53 couples variante et version, et la version de la Polo 1.0 TSI 95 de 2016 donne 1,46 m, essence, 4,1 L/100 km, 94 g/km, Euro 6.

Le ticket #462 prévoyait le suivi CO2 de l'Agence européenne pour l'environnement pour le moteur. L'RDW donne les mêmes valeurs, mesurées, dans la même API, interrogeable en direct ; l'AEE ne publie que des fichiers annuels de plusieurs gigaoctets.

## Décision

`GET /v1/vehicules?k=…&d2=…` interroge l'RDW en direct et garde la fiche 30 jours en mémoire (`internal/vehicule`). Quatre requêtes : les couples variante et version du numéro de réception ; ceux que D.2 contient ; leurs cotes regroupées par l'RDW (aucune plaque) ; le carburant de 12 voitures de l'échantillon.
- La hauteur retenue est la plus haute des versions trouvées, jamais un parking trop bas ; le reste, la valeur la plus fréquente.
- `exact` dit si la variante et la version de D.2 ont été retrouvées ; sinon la fiche couvre tout le numéro de réception.
- K doit avoir la forme d'un numéro de réception, sinon 400 : une plaque ou un numéro de série ne peut pas entrer, ni dans la requête vers l'RDW, ni dans les journaux.
- Les plaques néerlandaises qui joignent les deux jeux RDW restent dans le paquet : ni renvoyées, ni journalisées, ni gardées.

## Conséquences

- Plus besoin du catalogue embarqué : l'app lit K et D.2 sur la carte grise et demande la fiche.
- Un modèle jamais vendu aux Pays-Bas reste inconnu (404) : l'app garde alors la saisie de la hauteur à la main. La part du parc français couverte est à mesurer sur de vraies cartes grises (#462).
- Le découpage de D.2 varie d'un constructeur à l'autre : la recherche par inclusion (variante et version contenues dans D.2) est à valider sur plusieurs marques.
- L'RDW limite le débit sans jeton d'application : `RDW_APP_TOKEN` (gratuit sur opendata.rdw.nl) le relève. Le cache de 30 jours et le petit nombre de modèles distincts gardent le volume faible.
- Pas de consommation électrique en Wh/km dans ces jeux : l'autonomie reste tirée de `/v1/ev-models`.
