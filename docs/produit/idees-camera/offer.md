# Offre — les 5 fonctionnalités caméra

Lu avant de l'écrire : `idea.md`, `competitors.md` (ce dossier), `../vision/offer.md`, `../vision/pitch.md`, `../vision/board/product.md`.
Manquants : pas de panel d'acheteurs (`panel/results.md`), pas de chiffrage (`numbers.json`). Les coûts sont donc **estimés** en semaines-personne (sp, est.). Le budget du projet est d'environ 4 personnes × 30 semaines, dont une grande partie est déjà prise par le socle (vision, 3D, guidage).

Deux acheteurs, comme dans l'offre précédente : **le conducteur** (Luka sur la Polo, puis tout le monde), qui « paie » en installant l'app et en lui faisant confiance, et **le jury**, qui paie avec la note.

## La liste des obstacles

**Conducteur, avant d'installer**
1. « Encore une appli de GPS, j'ai déjà Waze. »
2. « Les comptes à rebours des feux, ça se trompe tout le temps » (plainte n°1, Consumer Reports).
3. « Filmer en continu va chauffer et vider ma batterie » (plainte n°2, Nexar).
4. « Mes trajets partent où ? »
5. « Il faut des milliers d'utilisateurs pour que ça marche. »

**Pendant qu'il roule**
6. « La nuit et sous la pluie, je ne vois pas les lignes, et l'appli non plus. »
7. « Je ne sais pas si ce qu'elle me montre est vu, deviné ou ancien. »
8. « Une consigne fausse au mauvais moment est pire que pas de consigne. »
9. « Elle me parle trop, elle me distrait. »
10. « "Dans 300 m", je ne sais jamais où c'est. »
11. « Je me mets dans la mauvaise file au dernier moment. »
12. « Je pile à un feu que j'aurais pu passer au vert en levant le pied. »

**Après**
13. « J'ai eu un accrochage : c'est ma parole contre la sienne. »
14. « Une vidéo de dashcam, on peut la couper, l'assureur s'en méfie. »
15. « Le croquis du constat, je le dessine mal sous le stress. »
16. « Je ne veux pas filmer les gens ni leurs plaques. »
17. « La limitation affichée est fausse, et ça ne se corrige jamais. »

**Jury**
18. « Cinq fonctionnalités, c'est encore une liste de courses » (condition 1 du comité produit).
19. « Amap fait déjà les feux, Mobileye la mémoire des voies, Mapillary les panneaux. »
20. « Avec 4 voitures, vos données collectives ne valent rien. »
21. « Une démo en voiture, dans une salle, va planter. »
22. « Votre signature, n'importe qui la fabrique : c'est du vernis. »
23. « Où est la part des profils cyber et réseau ? »
24. « Qu'est-ce que vous avez mesuré, et pas seulement montré ? »

## Solutions, notées puis triées

Valeur de 1 à 5 pour l'acheteur, coût en semaines-personne estimées. ✓ = gardé.

| # | Solution | Obstacles | Valeur | Coût (est.) | |
|---|---|---|---|---|---|
| A | **Mémoire de la route personnelle** : tes propres passages par temps clair (lignes, bords, voies recalés sur Valhalla) réaffichés quand la visibilité baisse, avec leur âge | 5, 6, 7, 19, 20 | 5 | 5 | ✓ cœur |
| B | **Trois états visibles partout** : *vu maintenant* / *mémorisé il y a n jours* / *estimé par la carte* | 7, 8, 24 | 5 | 1 | ✓ cœur, quasi gratuit (prolonge l'ADR 0016) |
| C | **Replay 3D du trajet** à partir de la liste d'objets déjà produite (aucune vidéo), caméra libre et vue de dessus | 13, 16, 21 | 5 | 3 | ✓ cœur |
| D | **Signature matérielle et chaîne de hachage** du replay (Android Key Attestation, StrongBox), vérifiable par un tiers hors ligne | 14, 22, 23 | 4 | 3 | ✓ lot cyber |
| E | **Vue de dessus exportée au format du croquis du constat**, à joindre à l'e-constat (photo ou PDF ; pas d'intégration directe, pas d'API publique connue) | 15 | 4 | 1 | ✓ bonus |
| F | **Voie lue par la caméra** (« tu es dans la file de droite, il faut celle du milieu ») | 10, 11 | 5 | 3 | ✓ déjà dans le plan de Zelo, à mettre en avant |
| G | **Consignes qui citent un objet en mouvement** (« la file du bus ») | 10 | 3 | 4 | ✗ risque de sécurité, Google fait déjà les repères fixes |
| H | **Compte à rebours des feux appris par la caméra**, sur 3 ou 4 feux à cycle fixe à Reims, affiché seulement au-dessus d'un seuil de confiance publié, sinon rien | 2, 12 | 4 | 6 | ✓ en option, seulement si A à D sont finis en avril |
| I | **Conseil de vitesse pour passer au vert** | 12 | 3 | 2 | ✗ CR parle de distraction ; vient seulement après H, et jamais au-dessus de la limitation |
| J | **Corrections OSM proposées** (panneau lu ≠ OSM) | 17 | 2 | 3 | ✗ Mapillary et Osmose le font déjà |
| K | **Silence par défaut** : l'app ne parle qu'au virage et pour un danger ; la mémoire de route est visuelle, jamais vocale | 9 | 4 | 0,5 | ✓ |
| L | **Mode sobre** : mémoire de route enregistrée à cadence réduite, seulement par bonne visibilité et sur les trajets répétés | 3 | 4 | 1 | ✓ |
| M | **Banc de précision publié** : sur les trajets de référence (#123), écart entre ligne mémorisée et ligne vue de jour, en cm ; taux d'objets du replay retrouvés sur la vidéo de contrôle | 2, 20, 24 | 5 | 2 | ✓ garantie |
| N | **Partage des mémoires entre voitures** (lignes vues par une autre voiture Zelo) | 5 | 3 | 3 | plus tard : utile seulement avec beaucoup d'utilisateurs |

Retenus : A, B, C, D, E, F, K, L, M (≈ 19,5 sp est.), plus H en option (6 sp). Coupés : G, I, J, N.

## L'offre empilée

**Le nom** : *Zelo — la route que tu as déjà vue.*

**Le cœur, pour le conducteur** : *« Même dans le brouillard, tu vois ta route. »* Zelo se souvient des lignes et des voies de tes trajets par temps clair et te les remontre quand tu ne les vois plus, en te disant toujours ce qui est vu maintenant, ce qui est mémorisé et ce qui est estimé (A, B, F, L). Ça marche dès le premier utilisateur, sur ses propres trajets : pas besoin d'une foule.

**Les bonus**, chacun contre un obstacle :
1. **La boîte noire 3D signée** (C, D) : après un accrochage, tu as la scène rejouée en 3D, sans vidéo de personne, et une preuve qu'elle n'a pas été modifiée. Répond à « c'est ma parole contre la sienne » et à « je ne veux filmer personne ».
2. **Le croquis du constat prêt** (E) : la vue de dessus au bon format, à joindre à l'e-constat. Répond à « je dessine mal sous le stress ».
3. **La voie en direct** (F) : la bonne file, vue par la caméra et pas devinée par le GPS. Répond à « je me mets dans la mauvaise file ».

**La garantie** : *« Zelo n'affiche jamais une ligne sans dire d'où elle vient, et on publie notre précision. »* Concrètement : les trois états (B) sur chaque élément, et le banc M mis à jour à chaque version.
Coût : pas d'argent, puisque l'app est gratuite et qu'il n'y a rien à rembourser. Le coût, c'est le travail du banc M (2 sp est.) et le risque d'afficher un mauvais chiffre devant le jury. Un tel engagement ne se « réclame » pas comme un remboursement : il se vérifie. Le vrai risque est donc une seule mesure fausse publiée, ce que M sert justement à éviter.

**L'urgence**, qui est réelle : les trajets de référence Reims jour/nuit/pluie (#123) doivent être enregistrés cet hiver. Sans brouillard ni nuit longue, la démo de la mémoire de route n'a pas de matière, et l'hiver 2026-2027 est le seul avant la soutenance.

**Pour le jury**, la même offre se dit ainsi : *une app qui connaît ses limites.* Elle se souvient de la route, prouve ce qu'elle a vu (signature, lot cyber), et publie sa précision (M). La part du profil SRC est le serveur de recalage et de stockage des mémoires. La part du dev est le replay et la 3D. Et si le temps le permet, le compte à rebours des feux (H) s'ajoute comme moment fort, mais pas comme promesse.

## Équation de valeur

Notes de 1 à 10, plus c'est haut mieux c'est (pour le temps et l'effort, 10 = rapide ou sans effort). « Avant » = les 5 idées en vrac.

| | Conducteur avant | Conducteur après | Jury avant | Jury après |
|---|---|---|---|---|
| Résultat rêvé | 8 | 8 | 8 | 8 |
| Probabilité perçue | 4 | 7 | 4 | 7 |
| Temps jusqu'au résultat | 4 | 8 | 5 | 7 |
| Effort / sacrifice | 6 | 8 | 3 | 6 |

- **Probabilité perçue** (4 → 7) : la monter, c'est le travail de B et M. Couper le 5 et le G retire les deux idées où l'on arrive après Mapillary et Google. Le H en option retire la promesse la plus contestée de la catégorie.
- **Temps jusqu'au résultat** (conducteur 4 → 8) : A marche dès le 2ᵉ passage sur un trajet, au lieu d'attendre une foule (2, 5) ou des mois de collecte (H).
- **Effort** (jury 3 → 6) : on passe de cinq chantiers à un cœur et trois bonus qui réutilisent la même liste d'objets. C passe de « gros chantier » à « bonus », puisqu'il rejoue ce que la chaîne produit déjà.
- Le **résultat rêvé** ne bouge pas : il était déjà fort, ce n'était pas lui le problème.

## Re-test

Aucun panel d'acheteurs (founder-consumer) n'est installé : **l'offre n'est pas testée**. Dans l'ordre :
1. Pour le conducteur, enregistrer deux fois le trajet Reims–Soissons (jour, puis nuit ou pluie) et montrer le replay et la mémoire de route à 10 ou 15 conducteurs. Leur poser une seule question : « laquelle de ces trois promesses te ferait installer l'app ? »
2. Pour le jury, montrer au prof la vue « mémorisé / vu / estimé » sur un trajet rejoué, avant de lui demander l'accord écrit.
3. Si personne ne choisit la mémoire de route, l'offre n'est pas en cause : c'est alors le problème lui-même (« je ne vois pas la route ») qui n'est pas assez ressenti, et il faut reprendre le replay signé comme cœur.
