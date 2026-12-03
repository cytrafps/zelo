# 0025. Les panneaux de vitesse de la Sécurité routière comme a priori de la caméra

Statut : Proposée
Date : 2026-12-03

## Contexte

La caméra affiche la bonne limitation environ 71 % du temps, pour un seuil de 85 % (#221). La base nationale des limitations prévue par la loi Lemaire a été abrogée en 2025 sans avoir existé.

La Délégation à la sécurité routière publie en revanche les panneaux qui fixent la vitesse maximale ([data.gouv.fr](https://www.data.gouv.fr/datasets/donnees-de-signalisation-routiere-determinant-la-vitesse-maximale-autorisee), Licence Ouverte 2.0, millésime de novembre 2025, une mise à jour par an) :
- couverture : 86 départements, soit 482 627 poteaux. On en compte 1 399 dans la boîte de développement autour de Reims (890 limitations, 207 entrées et 150 sorties d'agglomération), et environ 11 000 dans la Marne ;
- chaque poteau donne la liste de ses panneaux (B14 et sa valeur, B33, B31, EB10 et EB20, C107 et C108, C207 et C208) et de ses panonceaux (rappel, distance, catégories de véhicules) ;
- **il n'y a ni orientation, ni route**. Les positions sont arrondies à 4 décimales : ±6 m en latitude et ±4 m en longitude à Reims ;
- la notice annonce un séparateur point-virgule, mais les fichiers de 2025 sont séparés par des virgules.

## Décision

- L'API importe ces panneaux chaque semaine, dans la zone d'`IMPORT_BBOX`, et remplace la table entière à chaque import (le jeu n'a pas d'identifiant stable).
- Un import qui perd plus de la moitié des panneaux est refusé.
- `POST /v1/road` renvoie, avec la route sous la voiture, les panneaux à moins de 20 m du tronçon recalé. Pour chacun :
  - la distance le long du tronçon, dans le sens de la voiture ;
  - le côté de la route : **droite** (le panneau s'adresse à la voiture), **gauche** (sens opposé, sauf chaussées séparées), ou **incertain** quand il est à moins de 6 m du tracé, dans l'arrondi des coordonnées.
- C'est un **a priori**. La caméra a le dernier mot en cas de désaccord, et l'app dit toujours d'où vient la valeur affichée.
- Rien sur les radars ni les contrôles (ADR 0003) : le jeu n'en contient pas.

## Conséquences

- La caméra garde une limitation plausible quand le panneau est caché ou mal lu, et l'app sait quand une limitation commence ou finit (B33, sortie d'agglomération).
- Ce qui reste à faire (#221) :
  - mesurer le gain sur les trajets filmés (#123), caméra seule contre caméra plus panneaux ;
  - faire expirer une limitation à l'intersection suivante, côté app.
- Le côté est fragile : l'arrondi rend une partie des panneaux « incertains », et une route à chaussées séparées peut doubler un panneau à gauche. À mesurer sur Reims avant d'en faire plus qu'un indice.
- Le millésime suivant sera une nouvelle ressource : `vma.FeedURL` est à changer à chaque publication.
