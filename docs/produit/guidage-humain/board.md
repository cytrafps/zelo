# Comité — le guidage humain de Zelo

**Vote : 2 FUND IF, 1 PASS. Score moyen : 3,7/10** (Offres 4, Monopole 3 PASS, Produit 4). Pour comparer, les 5 idées avaient obtenu 5/10 avec la mémoire de la route comme cœur (`../idees-camera/board.md`). Mémos dans `board/`.

**Les trois lentilles préfèrent la mémoire de la route au guidage humain.** Elles proposent aussi la même sortie : garder la mémoire de la route comme cœur et poser le guidage humain par-dessus, en bonus.

## Les risques soulevés par plus d'un membre

1. **Le terrain est déjà occupé** (les trois). Sygic dessine le trajet sur l'image de la caméra du téléphone depuis 2017, en France, pour 19,99 €/an. Google a racheté Phiar, qui lisait les voies avec la caméra d'un téléphone, et il a aussi les repères et la Live Lane Guidance. Il ne reste à Zelo qu'une différence de forme (une phrase plutôt qu'une image) et de prix (gratuit), ce qui ne fait pas une offre.
2. **« C'est une fonctionnalité, pas un projet pour 4 »** (les trois). C'est le même reproche que le prof avait fait à la V1, et l'équipe reconnaît elle-même qu'elle y répond mal.
3. **Aucune preuve** (les trois). Le taux de voies bien lues par le Pixel 9a n'est pas mesuré, et aucun conducteur n'a testé.
4. **Rien ne se voit dans une salle** (Produit, Offres). Le jury regarde une vidéo et entend une voix dire ce qu'un bon GPS dit déjà. Le meilleur moment du produit, quand la carte se trompe et que la caméra a raison, est rare et invisible.

## Ce qu'un seul membre a vu, mais qui compte

- **La caméra dit où tu es, la carte dit où tu dois être** (Produit). Si la caméra compte une voie de plus que la carte, ou si la carte n'a pas les voies d'un carrefour, la consigne est fausse ou impossible à construire. C'est justement ce qui fait se tromper Waze, et l'offre ne le traite pas.
- **Rien ne s'accumule** (Monopole). Le guidage repart de zéro à chaque image, alors que la mémoire de la route grandit à chaque trajet.

## Le désaccord, gardé tel quel

Les lentilles Offres et Produit voient deux vrais avantages au guidage humain : le problème est plus fréquent et plus simple à expliquer, et quand il se trompe, c'est moins grave (une consigne ratée, pas une ligne décalée affichée de nuit). Il demande aussi moins de regarder l'écran. La lentille Monopole répond que ces avantages ne protègent de rien face à Google.

## Pourquoi la mémoire de la route l'emporte, en une liste

| | Guidage humain | Mémoire de la route |
|---|---|---|
| Concurrents grand public | Sygic (FR, depuis 2017), Google (Phiar, repères, Polestar) | Aucun trouvé |
| Ce que le jury voit | Une voix sur une vidéo | Le même trajet de jour puis de nuit, avec les lignes qui reviennent |
| S'améliore avec le temps | Non | Oui, à chaque trajet |
| Petite niche tenable | Non, c'est la fonction de base de Google Maps | Trajets répétés, de nuit ou dans le brouillard |
| Gravité d'une erreur | Plus faible | Plus forte (ligne décalée la nuit) |
| Utile dès le premier trajet | Oui | Non, à partir du 2ᵉ passage |
| Valeur estimée par l'équipe | 6/5/9/7 | 8/7/8/8 |

## Les conditions, fusionnées

- [ ] Mesurer sur 2 ou 3 carrefours de référence à Reims (jour, nuit, pluie) le taux de voies bien lues, plus la chauffe et la batterie. Seuil d'arrêt fixé avant.
- [ ] Vérifier que la carte (Valhalla) et la caméra comptent les mêmes voies sur ces carrefours, et écrire la règle en cas de désaccord.
- [ ] Un seul cœur en v1 : la file sur voie rapide et aux échangeurs. Les ronds-points seulement s'ils sont mesurés.
- [ ] Une démo qui montre l'écart : le même carrefour, Google Maps contre Zelo, avec la bonne réponse. Si aucun carrefour filmé ne montre d'écart, l'idée ne tient pas.
- [ ] Des conducteurs hors de l'équipe testent la phrase : arrive-t-elle assez tôt, est-elle comprise, est-elle crue ?
- [ ] L'accord écrit du prof avant d'engager les ~16,5 semaines-personne.

## La version la plus forte que le comité voit

**Pas le guidage humain seul.** La mémoire de la route reste le cœur, et le guidage humain devient la façon dont elle *parle*. Les voies mémorisées par temps clair, plus la voie vue en direct, permettent de dire « il te faut celle du milieu » même la nuit, quand la caméra ne voit plus les lignes, ce que ni Sygic ni Google ne savent faire. Le porteur garde l'idée qu'il préfère. L'offre gagne ce qui lui manquait : une base que personne d'autre n'a. Du guidage humain, la mémoire reprend la phrase claire et le repli sans changer de voix. C'est différent de ce que le porteur a proposé, et le comité le dit franchement : seul, le guidage humain est un PASS pour la lentille Monopole et une fonctionnalité pour les deux autres.
