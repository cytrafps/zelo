# Offre — « Zelo voit la route »

Lu avant de l'écrire : `idea.md`, `board.md`, `competitors.md`, et l'offre V2 (`../founder-zelo/founder/offer.md`).
Pas de panel d'acheteurs ni de chiffrage : les coûts sont **estimés**, en semaines-personne (est.).

## Ce que la caméra ajoute à la liste des obstacles

**Conducteur**
1. « La borne était libre sur l'appli, une thermique était garée dessus. »
2. « Je tourne pour trouver une place, l'appli ne sait rien de la rue. »
3. « Personne ne signale, et moi non plus en conduisant. »
4. « Filmer en continu, ça va chauffer et vider ma batterie. »
5. « Mes vidéos partent où ? On voit les plaques des gens ? »
6. « J'ai eu un accrochage, je n'ai aucune preuve. »
7. « Encore un écran qui me distrait. »

**Jury**

8. « Ça existe : Navmii, Nexar, Roole. »
9. « La démo en direct va planter dans la salle. »
10. « Vos détections sont-elles justes ? Prouvez-le. »
11. « Quatre voitures, ça ne fait pas une donnée. »

## Solutions, notées puis triées

Valeur pour l'acheteur de 1 à 5, coût en semaines-personne (est.), ✓ = gardé.

| # | Solution | Obstacles | Valeur | Coût (est.) | |
|---|---|---|---|---|---|
| A | **Borne bloquée détectée en passant** (voiture garée sans câble), envoyée comme événement anonyme | 1, 3 | 5 | 6 | ✓ cœur |
| B | **Places libres le long de la rue**, vues par la caméra | 2, 3 | 4 | 6 | ✓ cœur, sur un seul quartier |
| C | **Vue 3D en direct** des objets détectés, placés autour de ta voiture (comme Tesla) et non sur la carte au GPS près | 7, 8 | 5 | 6 | ✓ moment fort de la démo |
| D | **Rien ne sort du téléphone** : floutage sur l'appareil, aucune plaque lue, seulement des événements | 5, 8 | 5 | 3 | ✓ lot cyber |
| E | **Signature des événements + détection des faux** (appareil vérifié, vraisemblance du trajet) | 10, 11 | 4 | 4 | ✓ lot cyber |
| F | **Trajet de référence rejouable** (vidéo + GPS + capteurs enregistrés) | 9 | 5 | 1 | ✓ garantie de démo |
| G | **Modes économes** : détection 5 à 10 fois par seconde, seulement près des bornes et de la destination | 4 | 4 | 2 | ✓ |
| H | **Tableau public de précision** : « x % de bornes bloquées confirmées sur relevé terrain » | 10, 11 | 5 | 2 | ✓ |
| I | **Dashcam** : boucle chiffrée, clip gardé en cas de choc | 6 | 3 | 4 | bonus, seulement si le test laisse de la marge |
| J | Alertes de collision, distances de sécurité | — | 2 | 5 | ✗ responsabilité, et Navmii le fait déjà |
| K | Lecture des panneaux pour corriger OpenStreetMap | — | 2 | 3 | ✗ après la soutenance |

## L'offre empilée

**Pour le conducteur.** Le cœur : *« Pendant que tu roules, Zelo vérifie pour toi. »* La caméra constate qu'une borne est bloquée ou qu'une place est libre, sans aucun geste, et l'information arrive aux autres avec son âge et sa fiabilité (A, B, G).

Les bonus :
1. **La vue 3D façon Tesla** (C). Répond à « encore une appli de GPS ».
2. **Rien ne sort de ton téléphone** (D). Répond à « mes vidéos partent où ».
3. **La dashcam** (I), si le téléphone tient.

La garantie : *« Chaque mois, on publie notre taux de détections justes. »* Ça ne coûte rien en argent, mais il faut tenir le tableau H (environ 2 semaines-personne, estimé) et accepter d'afficher un mauvais chiffre.

L'urgence, qui est réelle : le pilote rémois de janvier à juin 2027, dont les chiffres seront ceux de la soutenance.

**Pour le jury.** Le cœur : de la vision embarquée sur téléphone, qui transforme une voiture en capteur de la ville sans jamais garder une image. Elle s'appuie sur une plateforme auto-hébergée qui fusionne ces détections avec les données ouvertes (A, B, D, E). Les bonus : la démo en 3D (C), le trajet rejouable (F) et le tableau de précision (H).

**Le nom** : *Zelo, la route vue pour toi.*

## Équation de valeur

Notes de 1 à 10, plus c'est haut mieux c'est. Pour le temps et l'effort, 10 veut dire rapide ou sans effort.

| | Conducteur V2 | Conducteur caméra | Jury V2 | Jury caméra |
|---|---|---|---|---|
| Résultat rêvé | 7 | 8 | 8 | 9 |
| Probabilité perçue | 7 | 5 | 8 | 6 |
| Temps jusqu'au résultat | 8 | 7 | 7 | 7 |
| Effort / sacrifice | 6 | 7 | 6 | 5 |

La caméra fait monter le résultat rêvé et baisse l'effort du conducteur, qui n'a plus aucun geste à faire. En revanche, elle fait **baisser la probabilité perçue**, tant que rien n'a prouvé que le téléphone tient. Les deux leviers qui la font remonter sont le test de 2 semaines (`test-pixel9a.md`) puis le tableau de précision (H).

## Re-test

Aucun panel d'acheteurs n'est installé, donc l'offre n'est pas testée. Dans l'ordre :
1. faire le test sur le Pixel 9a ;
2. montrer au prof la vue 3D qui tourne sur un trajet rejoué ;
3. faire passer la question « laquelle de ces trois promesses te ferait installer l'app ? » à 15 conducteurs rémois.
