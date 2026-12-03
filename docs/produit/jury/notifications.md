# Notifications en route : jury simulé

Maquette : `docs/maquettes/notifications.html` (source : `docs/maquettes/notifications/`). Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

## V8 (validée) : 9,7 / 10 (analyse senior 9,6)

Sur l'écran verrouillé, l'heure à la porte et son libellé sont empilés. « an der Tür » ne coupe plus la ligne en allemand.

Restent, cités par 2 % du jury ou moins :
- les places PMR libres ou non à Buirette : aucune donnée en temps réel ;
- les sens uniques sur les trajets de bascule (Valhalla le fera dans l'app).

## V7 : 9,6

Corrige les quatre défauts de la V6 :
1. **Nuit** : le trajet de 19:57 en décembre se fait de nuit, puisque le soleil se couche à 16:49. Le réglage « L'après-midi » rejoue le même trajet cinq heures plus tôt, et toutes les heures suivent. Les bâtiments sont plus lisibles la nuit.
2. **Date** : l'écran verrouillé affiche « mercredi 2 décembre », comme l'Aperçu et l'Arrivée, et suit la langue (anglais, allemand).
3. **Prix** : la bascule dit « Buirette · couvert, même tarif » ou « 87 places, même tarif ». Buirette a la même grille qu'Erlon (`services/api/internal/tarif/tarifs.json`).
4. **Réglages, Notifications** : nouvelle partie « Pendant le guidage ». Parking complet, borne prise ou véhicule trop haut arrivent aussi sur l'écran verrouillé, jamais en dehors d'un guidage. Avant, les Réglages disaient « Rien d'autre ».

## V6 (état précédent de `main`) : 9,2

Défauts (part du jury qui le cite) :
1. Carte claire à 20:00 en décembre (6 %).
2. Les Réglages disent « Rien d'autre » alors que l'écran verrouillé reçoit les alertes du guidage (4 %).
3. Rien sur le prix du parking proposé à la place (4 %, et 20 % des petits budgets).
4. Date « mardi 1 décembre » au lieu du mercredi 2 décembre du scénario, et toujours en français (3 %).
