# Offre — guidage humain

Lu avant de l'écrire : `idea.md`, `competitors.md` (ce dossier) et `../idees-camera/` (offre, comité).
Manquants : panel d'acheteurs et chiffrage. Les coûts sont **estimés** en semaines-personne (sp, est.).

## La liste des obstacles

**Conducteur, avant d'installer**
1. « Google Maps me guide déjà très bien, et gratuitement. »
2. « Sygic montre déjà la route filmée, je ne l'utilise jamais. »
3. « Une appli qui filme tout le temps, ça chauffe et ça vide la batterie. »
4. « Il faut encore régler un support, viser la route. »

**En roulant**
5. « "Dans 300 m", je ne sais jamais où c'est. »
6. « Je découvre au dernier moment que je suis dans la mauvaise file » (plainte Waze).
7. « Le GPS ne sait pas dans quelle voie je suis, il me dit "restez à droite" alors que j'y suis déjà. »
8. « Une consigne fausse, c'est pire que pas de consigne. »
9. « Deux voix, deux façons de parler : je ne sais plus laquelle croire » (comité Produit).
10. « Regarder une image de la route sur le téléphone, c'est quitter la vraie route des yeux. »
11. « Elle cite un camion qui vient de changer de file. »
12. « La nuit et sous la pluie, est-ce qu'elle voit encore les lignes ? »
13. « Les ronds-points à plusieurs voies, c'est là que je me trompe. »

**Après**
14. « Elle s'est trompée une fois, je ne lui fais plus confiance. »
15. « Ça marche sur Android Auto ? »

**Jury**
16. « Sygic fait ça depuis 2017, et Google a racheté Phiar. »
17. « Vous avez mesuré combien de consignes justes ? »
18. « Où est la part des profils cyber et réseau ? »
19. « La démo en voiture, dans une salle, va planter. »
20. « C'est une fonctionnalité, pas un projet pour 4 personnes. »

## Solutions, notées puis triées

| # | Solution | Obstacles | Valeur | Coût (est.) | |
|---|---|---|---|---|---|
| A | **Voie lue par la caméra, dite en une phrase** : « tu es à droite, il te faut celle du milieu », annoncée assez tôt pour changer de file | 5, 6, 7, 13 | 5 | 4 | ✓ cœur |
| B | **Silence quand la caméra doute** : en dessous d'un seuil de confiance, retour à la consigne classique, **même voix, même phrasé** (« dans 300 m, à gauche ») | 8, 9, 12, 14 | 5 | 1 | ✓ cœur |
| C | **Pas d'image à regarder** : la consigne passe par la voix et par une bande de voies simple sur le bandeau ; la vue 3D reste facultative | 10 | 4 | 0,5 | ✓ |
| D | **Repères fixes confirmés par la caméra** : feu, rond-point, pont (« au feu que tu vois, à gauche »), cités seulement s'ils sont détectés dans les 2 dernières secondes | 5 | 4 | 3 | ✓ bonus |
| E | **Objets en mouvement** (« la file du bus ») | 5 | 2 | 4 | ✗ risque de sécurité, deux comités contre |
| F | **Banc de consignes justes publié** sur les trajets #123 : % de voies bien détectées et de consignes justes, de jour, de nuit et sous la pluie | 14, 17 | 5 | 2 | ✓ garantie |
| G | **Ronds-points à plusieurs voies** : voie de sortie annoncée avant l'entrée | 13 | 5 | 3 | ✓ bonus (cas le plus utile, mais le plus dur) |
| H | **Consigne sur Android Auto** : la phrase et la bande de voies dans les gabarits imposés | 15 | 4 | 2 | ✓ |
| I | **Mode sobre** : détection des voies à cadence réduite, rapprochée seulement dans les 500 m avant une manœuvre | 3 | 4 | 1 | ✓ |
| J | **Réglage du support guidé** (déjà maquetté) | 4 | 3 | 0 | ✓ existant |
| K | **Signature des événements, recalage serveur** | 18 | 3 | — | déjà dans le socle Zelo, pas propre à cette idée |

Retenus : A, B, C, D, F, G, H, I (≈ 16,5 sp est.). Coupé : E.

**Limite de cette offre :** elle répond mal aux obstacles 1, 16 et 20. Rien dans le tableau ne rend le guidage humain plus difficile à copier pour Google, et rien n'en fait un projet de 4 personnes à lui seul : c'est une fonctionnalité de Zelo, pas Zelo.

## L'offre empilée

**Le nom** : *Zelo — la bonne file, au bon moment.*

**Le cœur** : *« Zelo voit dans quelle file tu es, et te dit laquelle il te faut. »* Une phrase, assez tôt, sans image à regarder. Quand la caméra doute, Zelo parle comme un GPS normal, avec la même voix (A, B, C, I).

**Les bonus :**
1. **Les ronds-points enfin clairs** (G) : la voie de sortie annoncée avant d'entrer. Répond à « c'est là que je me trompe ».
2. **Les repères que tu vois vraiment** (D) : « au feu », « après le pont », cités seulement si la caméra vient de les voir. Répond à « 300 m, c'est où ? ».
3. **Sur l'écran de la voiture** (H). Répond à « ça marche sur Android Auto ? ».

**La garantie** : *« Une file ou un repère n'est jamais cité si la caméra ne l'a pas vu, et on publie notre taux de consignes justes. »* Elle ne coûte pas d'argent (app gratuite), mais le banc F prend 2 sp (est.), et il faut accepter de publier un mauvais chiffre de nuit.

**L'urgence**, qui est réelle : les trajets de référence nuit et pluie (#123) doivent être enregistrés cet hiver.

## Équation de valeur

| | Conducteur | Jury |
|---|---|---|
| Résultat rêvé | 6 : utile surtout aux carrefours et ronds-points complexes, pas sur tout le trajet | 6 |
| Probabilité perçue | 5 : monte avec B et F ; baisse parce que Sygic existe sans avoir convaincu | 4 : Google + Phiar, Sygic |
| Temps jusqu'au résultat | 9 : sert dès le premier carrefour, sans mémoire ni foule | 8 |
| Effort / sacrifice | 7 : le support à régler, la batterie | 7 : moins de chantiers que les 5 idées |

Pour comparer, la mémoire de la route avait obtenu 8 / 7 / 8 / 8 (conducteur) dans `../idees-camera/offer.md`. Le guidage humain gagne sur **le temps** (il sert dès le premier trajet, alors que la mémoire attend le deuxième passage). Il perd sur **le résultat rêvé** et **la probabilité** : le gain est plus petit (une file au lieu de toute la route la nuit), et des concurrents sérieux existent déjà.

## Re-test

Aucun panel installé : **l'offre n'est pas testée.** La question à poser à 10 ou 15 conducteurs rémois : « Où te trompes-tu le plus souvent avec ton GPS ? » Si la réponse est « la file » ou « les ronds-points », l'offre tient. Si c'est autre chose, le problème est trop petit et l'offre n'y changera rien.
