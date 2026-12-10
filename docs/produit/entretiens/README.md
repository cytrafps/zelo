# Entretiens avec des conducteurs rémois

Le livrable 1 l'a reconnu : le besoin vient pour l'instant de notre propre expérience et d'une étude européenne. Avant le livrable 2, nous voulons faire **15 à 20 entretiens** avec des conducteurs de Reims, en thermique et en électrique, pour vérifier que leurs problèmes sont bien ceux que Zelo veut régler.

Le but n'est pas de vendre Zelo. On cherche ce que les gens **ont vraiment fait** la dernière fois, pas ce qu'ils pensent qu'ils feraient. Pendant l'entretien, on ne montre pas l'application, sauf à la toute fin, si la personne le demande.

## Qui interroger

| Profil | Combien | Où les trouver |
|---|---:|---|
| Électrique, recharge souvent hors de chez soi | 6 à 8 | Sur une borne de la liste des relevés (#159), pendant que la voiture charge |
| Électrique, recharge surtout à la maison | 3 à 4 | Entourage, ESGI, collègues d'alternance |
| Thermique, roule en ville tous les jours | 4 à 5 | Station-service, parking du centre |
| Thermique, se gare souvent dans le centre | 2 à 3 | Parking Erlon, rue payante |

Une personne de la famille proche compte au plus pour un entretien sur cinq : elle sera trop gentille avec le projet.

## Avant de commencer (RGPD)

On le dit à voix haute, en une phrase : « C'est pour un projet d'école, ça dure 10 minutes, je prends des notes sans votre nom, et vous pouvez arrêter quand vous voulez. »

- On ne note **ni nom, ni plaque, ni numéro de téléphone**, ni adresse précise, mais seulement un quartier si c'est utile.
- On n'enregistre pas la voix, sauf accord explicite. Dans ce cas, l'enregistrement est effacé dès que les notes sont recopiées.
- Si la personne parle d'un handicap ou d'un problème de santé, on n'écrit que ce qui change son trajet, par exemple « a besoin d'une place large », jamais le diagnostic.

## Les questions (10 minutes)

On les pose dans cet ordre, sans les lire mot à mot. Celles en gras sont à poser à tout le monde.

**Pour commencer**
1. **Vous roulez avec quoi, et combien de fois par semaine en ville ?**

**La dernière fois** (le cœur de l'entretien)
2. **Racontez-moi la dernière fois que vous avez dû vous arrêter pour faire le plein ou recharger. Comment avez-vous choisi où aller ?**
3. Vous avez utilisé une application ? Laquelle ? Qu'est-ce qu'elle vous a dit ?
4. **Arrivé sur place, c'était comme prévu ?** (électrique : la borne marchait, elle était libre ?)
5. Si ça n'allait pas : qu'avez-vous fait ensuite ? Combien de temps ça vous a coûté ?

**Se garer**
6. **La dernière fois que vous vous êtes garé dans le centre de Reims, comment ça s'est passé ?**
7. Ça vous est déjà arrivé d'oublier où était la voiture, ou de dépasser l'heure du ticket ? Que s'est-il passé ?

**Confiance**
8. **Quand une application vous dit qu'une borne est « disponible », vous la croyez ?** Pourquoi ?
9. Qu'est-ce qui vous ferait confiance : l'avis d'autres conducteurs, une photo, l'heure de la dernière vérification ?

**Pour finir**
10. **S'il y avait une seule chose à régler dans vos trajets, ce serait quoi ?**
11. On peut vous recontacter pour tester l'application en février ? (Si oui : seulement un prénom et un e-mail, rangés à part des notes, et effacés après les tests.)

## Après l'entretien

On remplit une ligne de [`notes.csv`](notes.csv) dans l'heure qui suit, pendant qu'on s'en souvient. Une citation forte vaut mieux qu'un résumé. Elle va dans la colonne `citation`, entre guillemets.

Une fois 15 entretiens faits, on fait la synthèse dans `synthese.md` :
- les problèmes cités, avec le nombre de personnes qui les ont vécus (pas juste imaginés) ;
- ce qui confirme le besoin du livrable 1, et ce qui le contredit ;
- ce qu'on change dans Zelo en conséquence.

Si moins de 3 électriques sur 8 ont déjà trouvé une borne en panne ou occupée, on le dit, et l'objectif 1 du projet doit être revu.
