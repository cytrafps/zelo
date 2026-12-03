# Recherche : jury simulé

Maquette : `docs/maquettes/recherche.html`. Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

## V3 (validée) : 9,6 / 10 (analyse senior 9,5)

Corrige les cinq défauts de la V2.2 :
1. **Adresse d'Opéraims** : « 72 place Drouet-d'Erlon » (site de Reims Tourisme, Europa Cinemas, OpenStreetMap), et non « 3 rue de Thillois ».
2. **Hauteur** : le parking proposé tient compte du véhicule. Avec un utilitaire de 2,48 m, Erlon (1,90 m) et Joffre (2,10 m) sont trop bas, donc « P rue, 11 min à pied », près du Boulingrin. Nouveau réglage de maquette « Véhicule ».
3. **ZFE** : avec une Crit'Air 4, la ligne d'Opéraims commence par « ZFE · interdite à ta voiture ». Opéraims est dans le contour de la ZFE du Grand Reims (`services/api/internal/zfe/testdata/aires-extrait.geojson`). Le Gaumont de Thillois, hors ZFE, reste normal.
4. **iOS sombre** : « Annuler » fait 44 px et devient lisible, la touche « espace » aussi.
5. **Horaire** : « Ouvre à 13:30 » en orange remplace « Fermé · ouvre à 13:30 ». La ligne n'est plus coupée avant le parking.

Restent, cités par 2 % du jury ou moins :
- les horaires d'un cinéma viennent d'OpenStreetMap, alors que sa première séance serait plus juste ;
- avec une Crit'Air 4, le Gaumont hors ZFE n'est pas remonté en premier.

## V2.2 (état précédent de `main`) : 9,0

Défauts (part du jury qui le cite) :
1. Adresse d'Opéraims fausse (5 %).
2. Parking proposé sans tenir compte de la hauteur (5 %, et 30 % des SUV, utilitaires et camping-cars).
3. ZFE non signalée (3 %, et 30 % des Crit'Air 4 et 5).
4. « Annuler » trop petit et peu lisible en sombre sur iOS (3 %).
5. Ligne coupée avant le parking (2 %).
