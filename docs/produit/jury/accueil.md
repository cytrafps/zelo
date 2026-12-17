# Accueil : jury simulé

Maquette : `docs/maquettes/accueil.html` (source : `docs/maquettes/accueil/`). Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

## V7 (validée) : 9,6 / 10 (analyse senior 9,5)

Corrige les quatre défauts de la V6, plus l'icône du midi :
1. **La lumière suit l'heure.** Le jeudi 3 décembre à Reims, le soleil se lève à 8:20 et se couche à 16:49 (calcul NOAA). Le réglage « Moment » devient une heure :
   - le matin à 7:40, de nuit, avec un trajet vers le travail ;
   - le midi à 12:40, de jour, avec Cinéma Opéraims (« Agenda · cinéma 13:30 ») ;
   - la fin de journée à 16:40, au crépuscule ;
   - le soir à 22:15, de nuit.
2. **Âge des prix** : « · 8 min » disparaît. L'âge ne s'affiche qu'après 15 minutes, comme dans la Recherche. Hors ligne, il reste « il y a 2 h ».
3. **« Erlon · 34 libres »** au lieu de « 34 places » : le même mot que l'Aperçu et l'Arrivée.
4. **Liens lisibles de nuit** (« Guider », « Ajouter Maison », « Activer ») : ils n'avaient pas assez de contraste.
5. **Icône de cinéma** pour la suggestion du midi.

Restent, cités par 2 % du jury ou moins :
- dans l'état « voiture garée loin », la voiture est rue Libergier, alors que la Recherche la montre au parking Erlon, niveau −2 ;
- les places libres des parkings n'ont pas encore de source d'occupation ([ADR 0002](../../adr/0002-parkings-openstreetmap.md)).

## V6 (état précédent de `main`) : 9,1

Défauts (part du jury qui le cite) :
1. Carte de jour à 7:40 en décembre, avant le lever du soleil (6 %).
2. « · 8 min » d'âge sur les prix, contre la règle des 15 minutes (3 %).
3. Liens trop peu contrastés de nuit (3 %).
4. « 34 places » au lieu de « 34 libres » (2 %).
