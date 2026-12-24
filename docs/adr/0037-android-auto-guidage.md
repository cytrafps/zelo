# 0037. Guider sur Android Auto : Zelo devient une app de navigation dans la voiture

Statut : Proposée. Remplacera [0011](0011-android-auto-parking-recharge.md) une fois acceptée
Date : 2026-12-24

## Contexte

Dans la voiture, Zelo ne montre que les parkings et les bornes, et confie le guidage à une autre app (ADR 0011). C'est là qu'on regarde l'écran pourtant : un GPS qui s'arrête à la portière n'est pas un GPS (#392).

Ce que Google impose à une app de navigation ([guide](https://developer.android.com/training/cars/apps/navigation), [qualité](https://developer.android.com/docs/quality-guidelines/car-app-quality)) :
- Android Auto dessine les cartes, les boutons et leurs textes ; Zelo choisit ce qu'il y écrit. Sur la surface de la carte, seulement la carte et ce qui sert à conduire, comme la vitesse et la limitation (NF-2) ;
- quatre boutons au plus en haut, quatre pour la carte, cinq écrans au plus pour une tâche (AC-1), aucune animation décorative (SA-1) ;
- manœuvres aussi en notification et au combiné d'instruments (NF-3, NF-4), silence quand une autre app guide (NF-5), trajets demandés par d'autres apps (NF-6), conduite simulée pour la relecture (NF-7).

Ce que le code permet aujourd'hui :
- la carte : MapLibre Native est déjà dans l'app. La documentation de Google montre comment poser une vue de carte sur l'écran de la voiture (`Presentation` sur un `VirtualDisplay`) ;
- le guidage : la position, la prochaine manœuvre, la voix, le recalcul et les alertes sont calculés dans un composant React (`guidance.tsx`). Sans écran du téléphone, rien ne les calcule.

## Décision

1. **Un seul moteur de guidage, deux écrans.** Le calcul sort de `guidance.tsx` vers un module sans React, testé comme `utils/`. L'écran du téléphone et celui de la voiture lisent le même état. Rien n'est réécrit en Kotlin.
2. **La voiture affiche, en natif.** `zelo-auto` reçoit l'état environ une fois par seconde, remplit `NavigationTemplate`, tient `NavigationManager` à jour et fait avancer la flèche entre deux positions.
3. **Une seule carte.** Le style vient de `map-style.ts`, transmis en JSON, avec des chaussées élargies pour un écran lu de plus loin et sans noms de rues en roulant.
4. **Catégorie `NAVIGATION`**, avec `MapWithContentTemplate` pour l'accueil et les trajets (les anciens gabarits de liste et d'aperçu sont dépréciés). Parkings et bornes restent, sous « À proximité ».
5. Écrans : [`android-auto.html`](../maquettes/android-auto.html).

## À prouver avant de coder les écrans

Un prototype répond à deux questions, sur l'unité de test (DHU) et sur le Pixel 9a :
- le moteur en JavaScript démarre-t-il quand la voiture ouvre Zelo, app fermée et téléphone verrouillé, et tient-il un trajet entier ?
- MapLibre garde-t-il une image fluide sur l'écran de la voiture pendant que le téléphone affiche aussi sa carte ?

Le prototype est sur la branche `feat/prototype-android-auto` ; la marche à suivre et les seuils sont dans le [README de `zelo-auto`](../../apps/mobile/modules/zelo-auto/README.md). Il a déjà montré qu'une tâche sans écran doit s'enregistrer dans `index.ts` : expo-router ne charge `app/_layout` qu'au premier rendu.

Si la première réponse est non, le moteur passe en Kotlin et le téléphone lit le même : l'inverse, deux moteurs, ferait dire deux choses différentes à la voix et à l'écran.

## Conséquences

- Zelo guide là où l'on regarde, avec le même trajet, la même voix et les mêmes alertes que sur le téléphone.
- Une app faite avec cette bibliothèque n'apparaît dans une vraie voiture que si elle vient de Google Play ([tests](https://developer.android.com/training/cars/testing)). Il faut un compte développeur et le test interne, qui se passe de relecture. L'unité de test suffit jusque-là.
- La publication passe par la relecture « voiture » de Google, plus stricte que celle du téléphone.
- Reste à vérifier : si une même app peut garder les catégories parking et recharge à côté de `NAVIGATION` (voir aussi #359).
- CarPlay n'est pas concerné : il demande un droit à Apple et un travail à part.
