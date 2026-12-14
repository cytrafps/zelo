# 0028. Réserver une place à l'avance : un lien vers la plateforme, sans encaisser

Statut : Proposée le 14 décembre 2026 (maquette `reserver.html` V3 validée par Luka)
Date : 2026-12-14

## Contexte

Certains parkings affichés par Zelo se réservent aussi à l'avance. À Reims, Onepark vend des places dans les parkings Effia des gares : Clairmarais P1 et P2, Champagne-Ardenne TGV à Bezannes (relevé du 14/12/2026). Yespark et Zenpark louent surtout des places privées, absentes de la carte de Zelo (OpenStreetMap). Zelo ne prend aucun paiement (cadrage du projet), et aucune de ces plateformes n'a d'API ouverte lue à ce jour.

## Décision

1. **Un lien, pas une réservation.** La fiche du parking ouvre la page publique de la plateforme. Zelo ne réserve rien, n'encaisse rien et n'ajoute ni affiliation ni paramètre de suivi au lien (un test le vérifie).
2. **La liste vit dans l'API**, à côté des tarifs relevés : `internal/reserve/reservables.json`, indexé par l'identifiant OSM du parking, servi dans le champ `booking` de `/v1/parkings` et des parcs relais. Ajouter un parking, c'est une ligne de données, pas une nouvelle version de l'app.
3. **Ce que Zelo dit avant d'ouvrir le lien** : le tarif au guichet pour la durée prévue (pour comparer), les horaires quand OSM ne les donne pas, la fermeture de nuit, l'entrée quand l'adresse de la plateforme trompe, et la consigne d'accès tirée de l'aide de la plateforme. Pour une plateforme dont l'aide n'a pas été lue, pas de consigne.
4. **Neutralité** : « Zelo ne touche rien sur cette réservation » est toujours affiché.

## Conséquences

- Pour la démo, seul le P1 de la gare Clairmarais (`way/87834494`) est dans la liste : c'est le seul identifiant OSM vérifié. Le P2 et Bezannes attendent le leur (une requête Overpass sur la VM).
- Les données datent (`checked`) et se relisent à la main ; pas de lecture automatique des pages des plateformes.
- Si une plateforme publie une API ouverte (Yespark annonce la sienne, pas encore lue), elle pourra remplacer la liste écrite à la main.
