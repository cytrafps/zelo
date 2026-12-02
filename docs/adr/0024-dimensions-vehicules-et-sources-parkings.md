# 0024. Dimensions des véhicules depuis le registre RDW, parkings assemblés source par source

Statut : Acceptée
Date : 2026-12-02

## Contexte

Zelo choisit le parking selon la hauteur du véhicule. Personne ne connaît la hauteur de sa voiture ; tout le monde connaît son modèle.

- Aucune base française ouverte ne donne la hauteur par modèle : ADEME Car Labelling n'a ni hauteur ni longueur, le fichier des immatriculations (SIV) n'est pas ouvert et les services de recherche par plaque ne renvoient aucune dimension.
- Le registre néerlandais RDW (`opendata.rdw.nl`, jeu `m9d7-ebf2`, domaine public) donne hauteur, longueur et largeur par réception CE et variante, les mêmes codes que les cases K et D.2 d'une carte grise française. Hauteur renseignée pour ~82 % des voitures de 2019, ~1 à 6 % avant 2015.
- Parkings : la base nationale (BNLS) est marquée obsolète ; `maxheight` n'est renseigné que sur 0,39 % des 550 523 parkings OSM de France ; les API qui ont la hauteur (Parkopedia, TomTom, HERE, INRIX) sont sur devis ou réservées aux constructeurs. Aucune donnée parking ouverte à Reims.

Détail et sources : [`docs/produit/sources-parkings-vehicules.md`](../produit/sources-parkings-vehicules.md).

## Décision

Véhicules : table de modèles construite depuis RDW (valeur la plus fréquente par réception et variante), complétée par Wikidata (CC0) avant 2015 et par ADEME pour l'énergie ; saisie exacte par les cases K et D.2 de la carte grise (scan sur le téléphone ou clavier) ; jamais de recherche par plaque ni de VIN.

Parkings, par étapes : OpenStreetMap + Indigo + Saemes + saisie des parkings de Reims ; connecteurs temps réel ville par ville ; Yespark/Zenpark pour les tarifs réservables ; hauteurs de portique apportées par les utilisateurs dans une base séparée et demande à Champagne Parc Auto ; Parkopedia seulement si financement.

## Conséquences

- 0 € de licence pour les dimensions ; une marge de 5 cm reste nécessaire (RDW est 1 à 2 cm sous la fiche constructeur, barres de toit et antennes en plus).
- Les camping-cars (2,05 à 3,50 m sur un même châssis) sont saisis à la main ; une valeur inconnue n'est jamais remplacée par une plus basse.
- La hauteur des parkings est la couche que personne ne publie : à collecter, en gardant les contributions hors des bases ODbL pour garder la main sur leur licence (à vérifier auprès de l'OSMF).
- À vérifier avant de coder : le format exact de D.2 sur une carte grise française, la part du parc français présente dans RDW, les conditions d'utilisation de Yespark.
