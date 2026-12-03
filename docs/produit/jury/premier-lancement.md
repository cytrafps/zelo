# Premier lancement : jury simulé

Maquette : `docs/maquettes/premier.html`. Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md). Comparaison avec Roole Map : [`../benchmark-roole-map.md`](../benchmark-roole-map.md).

## V2 (validée) : 9,6 / 10 (analyse senior 9,5)

Corrige les deux défauts de la V1 :
1. **La fin du parcours montre le vrai Accueil**, pas une carte vide : rue Libergier, cathédrale, prix. La carte suit l'heure, de jour à 12:40 et de nuit à 18:42.
2. **L'année du véhicule** : « 2017 à 2021 » ou « 2022 et après », car la génération change les cotes. Une Polo fait 1,43 m sur 4,05 m d'un côté, 1,44 m sur 4,07 m de l'autre (base RDW).

Restent, cités par 2 % du jury ou moins :
- ~~hauteurs de la Clio et de la 208 à vérifier~~ : vérifié dans RDW le 3 décembre, la 208 fait 1,44 m (corrigé), voir [`points-en-attente-3-decembre.md`](../recherches/points-en-attente-3-decembre.md) ;
- choisir « Utilitaire, camping-car » doit ouvrir la recherche de modèle (simulé ici par la Polo).

## V1 : 9,3

Deux écrans au plus, tout se passe, aucune autorisation demandée :
1. **« Quel est ton véhicule ? »**
   - « Continuer » reste grisé tant qu'aucun modèle n'est choisi.
   - La fiche affiche la hauteur, la longueur, le carburant et la vignette Crit'Air.
2. **« Où vas-tu souvent ? »** : Maison et Travail.
3. **L'Accueil.** Si le véhicule a été passé, une ligne le dit : « Véhicule inconnu : Zelo te demandera sa hauteur avant un parking couvert ».
4. **Avant un parking couvert**, Zelo demande : « Ton véhicule passe-t-il sous 1,90 m ? », coffre de toit compris. Il ne suppose jamais une petite hauteur.

Défauts (part du jury qui le cite) :
1. La fin montre une carte vide au lieu de l'Accueil (3 %).
2. Pas d'année : une Polo de 2016 n'a pas les cotes d'une Polo de 2022 (3 %, et 20 % des propriétaires de voitures anciennes).

Face à Roole Map (4 écrans de présentation, puis les notifications et la position demandées dès l'ouverture), le jury note le premier lancement 9,6 contre 7,2.
