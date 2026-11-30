# 0021. Publier le code de Zelo sous licence AGPL-3.0

Statut : Proposée
Date : 2026-11-30

## Contexte

Le dépôt `cytrafps/zelo` est public, mais il n'avait aucune licence : par défaut, son code était donc « tous droits réservés ». Personne ne pouvait légalement le réutiliser, ce qui contredit ce que nos documents annoncent (« open source », vie privée vérifiable dans le code).

Deux contraintes cadrent le choix :
- **L'app embarque YOLO11n** (Ultralytics), sous AGPL-3.0, dans le module `zelo-vision` (`Detecteur.kt`), et les classifieurs de panneaux sont entraînés à partir de poids Ultralytics. Distribuer l'app avec ces modèles impose de la distribuer sous une licence compatible avec l'AGPL.
- **Une partie de Zelo tourne sur un serveur** (API Go, Valhalla). L'AGPL est la licence libre qui oblige aussi à publier les modifications d'un service utilisé à distance. C'est ce qui rend notre promesse de vie privée vérifiable, même pour une copie hébergée par quelqu'un d'autre.

## Décision

Tout le code du dépôt passe sous **GNU AGPL-3.0**. Le texte est dans `LICENSE`, et le README le dit dans sa section « Licence ».

Ce que la licence ne couvre pas, et qui garde ses propres conditions :
- les données (Licence Ouverte 2.0, ODbL, CC BY 4.0…), listées dans le README ;
- les modèles et jeux d'entraînement : YOLO11 (AGPL-3.0), Panoramax (Etalab 2.0, à citer), et BDD100K et ETSC (non commerciaux), qui interdisent un usage commercial des modèles entraînés dessus ;
- les modèles 3D (Car Concept, CC BY 4.0).

## Conséquences

- Le code devient réutilisable légalement, et l'affirmation « open source » devient vraie.
- Toute personne qui modifie Zelo et le propose au public, en app ou en service, doit publier ses modifications sous AGPL.
- Aujourd'hui, tout le code a un seul auteur ; changer de licence reste donc simple. Si YOLO11 est remplacé par un modèle sous licence permissive (Apache-2.0 ou MIT), on pourra repasser le code en MIT ou Apache-2.0 par un nouvel ADR, tant que les autres contributeurs sont d'accord.
- Avant toute publication commerciale, il faudra aussi régler les modèles entraînés sur BDD100K et ETSC, que l'AGPL ne résout pas.
