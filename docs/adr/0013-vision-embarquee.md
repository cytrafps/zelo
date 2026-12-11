# 0013. Voir la route avec la caméra du téléphone, sans jamais conduire

Statut : Proposée
Date : 2026-11-29

## Contexte

Zelo « fin de trajet » a été jugé trop petit pour un groupe de 4. Une carte collaborative dépend aussi du nombre d'utilisateurs : sans eux, la démo est vide. Les visualisations des Tesla (la route, les voitures, les piétons et les feux vus par la voiture) montrent ce qu'une caméra peut apporter à n'importe quel conducteur. Or un Pixel 9a fixé derrière le rétroviseur dispose d'une caméra et d'une puce d'IA.

Contraintes :
- Le Code de la route interdit tout écran, dans le champ de vision du conducteur en roulant, qui n'est pas une aide à la conduite ou à la navigation (art. R412-6-2). Une vidéo brute de la route est difficile à défendre comme aide, et elle distrait plus qu'une vue de synthèse ([cadre légal](../produit/cadre-legal-conduite.md)).
- Le RGPD impose de flouter avant toute publication.
- Signaler des radars ou la police est interdit ([0003](0003-pas-de-police-ni-radar.md)).

## Décision

Le téléphone détecte sur l'appareil les voitures, les piétons, les feux, les lignes, les travaux, les places libres et les bornes bloquées. Il affiche une vue 3D de synthèse, jamais la vidéo. Seuls des événements anonymes et signés (114 octets, [format](../securite/evenement-signe.md)) quittent le téléphone pour alimenter la carte de Zelo. Un événement est confirmé par une deuxième voiture indépendante, puis expire.

Zelo ne commande jamais le véhicule : ni direction, ni freins, ni accélération.

Le décor 3D vient de l'IGN : bâtiments et tronçons de route de la BD TOPO, hauteurs du LiDAR HD, sous Licence Ouverte avec attribution.

## Conséquences

- **Démo sans dépendance** : une voiture et un téléphone suffisent.
- **Mesures obligatoires sur le Pixel 9a** ([plan de test](../produit/vision/test-pixel9a.md)) :
  - au moins 10 images/s ;
  - inférence en 40 ms au plus ;
  - chauffe au plus « modérée » sur 45 min.
- **Séparation des étages** : l'étage qui voit produit une liste d'objets (type, position, vitesse), indépendante de la source. Ajouts possibles sans toucher à l'affichage :
  - des caméras supplémentaires (angles morts, arrière) via un boîtier embarqué ;
  - plus tard, la lecture seule des données de la voiture (OBD, CAN, Android Automotive).
- **Positions approximatives** : avec une seule caméra, la position des autres véhicules est estimée, pas mesurée. L'interface ne doit jamais laisser croire le contraire.
- **Zones de danger seulement** : au sens du code de la route, jamais de radar détecté par la caméra et placé au mètre.
