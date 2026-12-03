# Points en attente des jurys : recherche du 3 décembre 2026

Ce que les dossiers de jury laissaient « à vérifier », et ce qui a été trouvé.

## 1. Hauteurs dans « Les plus courants » (premier lancement)

Base RDW (`docs/produit/recherches/rdw-dimensions.py`, mises en circulation depuis 2020) :

| Modèle | Hauteur | Longueur | Réceptions les plus fréquentes |
| --- | --- | --- | --- |
| Renault Clio V | 1,44 m | 4,05 m (4,12 m en 2026) | e2*2007/46*0676 |
| Peugeot 208 II | **1,44 m** | 4,06 m | e2*2007/46*0639 |

La maquette affichait 1,43 m pour la 208 : corrigé à 1,44 m. La Clio était juste.

## 2. Vélos Zébullo

- **Données** : flux GBFS 3.0 publié par Zébullo (Champagne Parc Auto) sur data.gouv.fr et transport.data.gouv.fr, Licence Ouverte 2.0, mis à jour en continu.
  - Index : `https://api.gbfs.ecovelo.mobi/zebullo/gbfs.json`
  - Flux : stations, état en temps réel, tarifs, zones, alertes, vélos.
- **Relevé du 03/12/2026 à 10:59** :
  - 70 stations, 229 vélos disponibles.
  - Près d'Opéraims : Erlon 2 à 34 m (12 places, 0 vélo), Erlon 1 à 86 m (6 places, 0 vélo), Buirette à 180 m (22 places, 2 vélos).
- **Tarifs** : le flux en publie, mais les unités sont à confirmer avant de les afficher.
- **Pour Zelo** : ne proposer le vélo dans « Sans la voiture » que s'il fait gagner du temps. Sur le trajet de la maquette, 565 m, la marche (10 min) reste la meilleure option, donc rien n'est ajouté à l'écran.
  - Afficher les vélos et les places de la station de départ et de celle d'arrivée.
  - Ne jamais proposer une station vide.

## 3. Jours fériés (rappels de stationnement)

API officielle d'Etalab : `https://calendrier.api.gouv.fr/jours-feries/metropole/<année>.json`. Elle couvre aussi les zones `alsace-moselle` et outre-mer.

- **2026** : 1er janvier, lundi de Pâques (6 avril), 1er mai, 8 mai, Ascension (14 mai), lundi de Pentecôte (25 mai), 14 juillet, 15 août, 1er novembre, 11 novembre, 25 décembre.
- **2027** : lundi de Pâques le 29 mars, Ascension le 6 mai, lundi de Pentecôte le 17 mai.

Règle à coder pour Reims : la rue est payante du lundi au samedi, de 9 h à 12 h et de 14 h à 19 h, sauf les jours fériés (FAQ reims.fr). Le rappel vise donc la prochaine heure payante.

Exemples :
- garé samedi soir : rappel lundi à 8:45 ;
- garé la veille d'un jour férié : rappel le jour ouvré suivant.

## 4. Sortie piétonne du parking Erlon

OpenStreetMap, requête Overpass du 03/12/2026 :
- deux entrées de parking souterrain (`amenity=parking_entrance`, `parking=underground`) à 62 et 71 m d'Opéraims ;
- les escaliers et ascenseurs piétons ne sont pas cartographiés.

« À pied · 1 min » reste cohérent, mais la sortie exacte est toujours à relever sur place.

## 5. Nombre d'horodateurs

Aucun chiffre officiel publié n'a été trouvé (reims.fr, presse locale). OpenStreetMap en compte 144 au centre de Reims. Seule voie restante : demander au service Stationnement (stationnement-reims@reims.fr), ce qui revient à l'équipe.

## Ce qui reste ouvert

- La sortie piétonne d'Erlon, à relever sur place.
- Le parc réel d'horodateurs, à demander à la Ville.
- Les unités des tarifs Zébullo dans le flux GBFS.
- La première séance d'un cinéma, plus juste que l'horaire OpenStreetMap : il faudrait une source de séances.
