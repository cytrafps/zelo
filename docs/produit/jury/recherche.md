# Recherche : jury simulé

Maquette : `docs/maquettes/recherche.html`. Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

## En roulant (#373) : 18 / 20

Décision : au-dessus de 10 km/h, la voix **remplace** le clavier, plutôt que de désactiver la recherche. Un conducteur qui roule a encore besoin de changer de destination ; lui retirer la recherche le pousserait à taper quand même. La reconnaissance vocale est celle du téléphone : Zelo n'enregistre pas le micro et n'ajoute pas de permission.

- Le champ affiche « Dis où tu vas » et un micro dans un rond bleu ; un appui lance la voix.
- Pastilles, trajet habituel et récents restent : ils se choisissent d'un doigt.
- Hystérésis : le clavier revient sous 5 km/h, ou après 20 s sans nouvelle position (arrêt).

V1 (16,5 / 20) : le champ ressemblait trop au champ normal, micro discret en bout de ligne ; 9 % s'attendaient au clavier. V2 met le micro dans un rond bleu et le texte en couleur principale. Par profil : client idéal 18,5 · débutant 17,5 · expert 18 · fidèle Waze 17,5 · sceptique 17 · pressé 18,5 · malvoyant 18 · designer 18. Reste un souhait (4 %) : dire « Maison » sans appuyer du tout (mot d'éveil), hors MVP.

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
