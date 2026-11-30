# 0018. Se souvenir de la route vue par temps clair, et s'en servir pour guider la file

Statut : Proposée
Date : 2026-11-29

## Contexte

La nuit, sous la pluie ou dans le brouillard, la caméra voit mal et l'[ADR 0016](0016-conditions-difficiles.md) efface les lignes, ou les remplace par la forme de la route « estimée » d'après la carte. Pourtant, la plupart des trajets se répètent (pour Luka : Reims–Soissons), et la caméra a déjà vu ces mêmes lignes par beau temps.

Deux comités à trois lentilles (`docs/produit/idees-camera/board.md` et `docs/produit/guidage-humain/board.md`) ont comparé cinq idées. Ils ont retenu cette mémoire comme cœur :
- c'est la seule idée sans équivalent grand public trouvé (Mobileye REM fait une carte des voies, mais pour piloter les voitures des constructeurs) ;
- elle marche avec une seule voiture, sans base d'utilisateurs ;
- elle se montre dans une salle : le même trajet de jour, puis de nuit.

Le guidage de file seul a été jugé trop exposé, face à Sygic Real View (depuis 2017, en France) et à Google (rachat de Phiar, Live Lane Guidance). Il devient un bonus posé sur la mémoire.

Rien n'est encore mesuré : ni l'écart entre une ligne mémorisée et la vraie route, ni la chauffe.

## Décision

1. **Enregistrer seulement ce qui a été bien vu.** Quand `Visibilite.kt` juge la visibilité « bonne », le module de vision garde les lignes, les bords et le nombre de voies, recalés sur le tronçon Valhalla (`trace_attributes`, #141). Pour chaque tronçon : position le long de la route, décalage latéral de chaque ligne, date et qualité de l'image. Cadence réduite (mode sobre) et seulement sur les tronçons déjà parcourus au moins deux fois, pour limiter la chauffe.
2. **La mémoire reste sur le téléphone**, comme la position de la voiture ([0005](0005-voiture-sur-le-telephone.md)) : rien n'est envoyé au serveur. « Tout effacer » l'efface. Le partage entre voitures fera l'objet d'une autre décision.
3. **Trois états, toujours affichés** : *vu maintenant* (ligne pleine), *mémorisé il y a n jours* (ligne marquée de son âge), *estimé par la carte* (pointillés). Ordre de priorité : vu, puis mémorisé, puis estimé.
4. **La mémoire ne s'affiche que si elle se recale bien.** Au-delà d'un écart S, ou d'un âge maximal A, elle n'est pas montrée. S et A sont fixés **avant** le test, dans `test-pixel9a.md`. En cas de désaccord, la caméra gagne : si elle voit une ligne à plus de S de la mémoire, la mémoire du tronçon est marquée « à revoir » (travaux, nouveau marquage).
4 bis. **Le GPS ne place jamais une ligne** (précisé le 30/11/2026, en codant #149). Un GPS de téléphone se trompe de 3 à 5 m, soit plus d'une largeur de voie, alors que S vaut 30 cm. Il sert seulement à trouver le bon tronçon de la mémoire. La mémoire est ensuite recalée sur ce que la caméra voit encore de près, entre 6 et 12 m (décalage latéral et petit écart de cap), puis contrôlée jusqu'à 20 m. Le même recalage range chaque nouveau passage dans le repère du premier, pour que deux passages puissent s'accorder. Conséquence : la mémoire prolonge ce qui est à peine vu (de nuit, les phares éclairent les lignes de près), elle ne remplace jamais ce qui n'est pas vu du tout. Sans rien de vu pour la recaler, rien n'est relu : la route est alors « estimée » par la carte.
5. **Guidage de file, en bonus.** Une consigne de file (« tu es à droite, il te faut celle du milieu ») n'est dite que si la voie actuelle est vue ou mémorisée **et** que le nombre de voies correspond à celui de la carte. Sinon, l'app donne la consigne classique, avec la même voix et le même phrasé. Jamais de repère en mouvement (« la file du bus »).
6. **Un banc publié** : sur les trajets de référence (#123), l'écart en cm entre ligne mémorisée et ligne vue de jour, et le taux de consignes de file justes, de jour, de nuit et sous la pluie.

## Conséquences

- La démonstration a un moment qui n'appartient qu'à Zelo, et le système montre ce qu'il sait et depuis quand.
- Une ligne mémorisée décalée, affichée de nuit, serait dangereuse : le seuil S et le banc sont la condition de l'affichage, pas une finition.
- La mémoire ne sert qu'à partir du deuxième passage. Le premier trajet doit être utile autrement : voie vue en direct, et message « je mémorise cette route ».
- Pas d'effet réseau tant que le partage n'existe pas. Pour la soutenance, ce n'est pas un problème. Pour un usage réel, si.
- Le cadre légal de l'affichage et des consignes pendant la conduite reste à vérifier (ticket dédié).
- Les données ne quittent pas le téléphone : rien à protéger côté serveur, mais pas de synchronisation entre appareils.
