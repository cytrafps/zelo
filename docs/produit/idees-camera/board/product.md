# Lentille Produit

Score : 6/10 | Vote : FUND IF

L'offre a enfin une chose principale : « la route que tu as déjà vue ». C'est un vrai progrès par rapport au comité précédent (« cinq choses »). Mais autour de ce cœur, il reste trois bonus et une option. L'expérience des cinq premières minutes n'est pas encore écrite, ni pour le conducteur ni pour le jury.

## Les cinq idées vues par la lentille Produit

| Idée | Verdict | Pourquoi |
|---|---|---|
| 1. Mémoire de la route | **Garder, c'est le cœur** | C'est la seule idée sans équivalent grand public trouvé (Mobileye REM sert à piloter la voiture, pas à montrer la route au conducteur). Elle sert un moment précis et facile à raconter : la nuit, le brouillard, une route connue. |
| 2. Feux qui annoncent le vert | Couper, ou garder en démo isolée | Le seul test public (Consumer Reports) conclut qu'il vaut mieux regarder la route. Le résultat dépend d'une chaîne caméra → serveur → app, et c'est entre ces étapes qu'une erreur se glisse. Annoncer un vert qui ne vient pas casse la confiance dans tout le reste. |
| 3. Replay 3D signé | Garder comme outil de démo, pas comme produit | L'acheteur serait l'assureur ou le conducteur après un accident. Ce n'est pas le même moment que la conduite de nuit. En revanche, c'est le meilleur moyen de montrer le cœur dans une salle. |
| 4. Guidage qui parle comme un passager | Couper (bonne décision de l'équipe) | Une consigne qui cite un objet mal vu (« après le camion ») est pire qu'une consigne classique. Le repli prévu crée deux voix différentes pour une même app. |
| 5. Carte qui se corrige seule | Couper (bonne décision de l'équipe) | Osmose et Mapillary le font déjà. Le conducteur ne voit rien de cette fonction pendant qu'il roule. |

## Ce qui est fort

- **Une phrase claire existe** : « la route que tu as déjà vue ». On la comprend sans paragraphe.
- **Le moment client est concret** : je rentre de nuit sur Reims–Soissons, il y a du brouillard, l'app me montre les lignes que j'ai vues par temps clair et me dit de quand elles datent.
- **Les trois états visibles partout** (vu maintenant / mémorisé il y a n jours / estimé par la carte) : c'est du vrai travail de produit. L'honnêteté fait partie de l'interface, pas d'une page d'aide.
- **La garantie est vérifiable** : publier un banc de précision en cm, c'est soigner une partie que personne ne regarde, et c'est cohérent avec « ne jamais inventer ce qui n'est pas vu ».
- **Les coupes sont les bonnes** : l'idée 4 (en partie), l'idée 5, le conseil de vitesse et le partage entre voitures.

## Ce qui peut le tuer (les 3 plus dangereux d'abord)

1. **Une ligne mémorisée mal placée.** Si le recalage GPS + carte décale la ligne de quelques dizaines de cm, l'app montre au conducteur une route qui n'existe pas, et justement quand il ne voit rien. La date affichée ne change rien à ça. On ne connaît pas encore la précision réelle (question ouverte). Tant qu'elle n'est pas mesurée, le cœur repose sur une hypothèse.
2. **Les cinq premières minutes sont vides.** Le jour où il installe l'app, le conducteur n'a encore rien en mémoire. La valeur n'apparaît qu'après un passage par temps clair, *puis* un retour de nuit ou dans le brouillard sur la même route. Pour le jury, c'est pire : il est dans une salle, sans route et sans nuit. Si on n'écrit pas ce moment-là, on montrera la vue 3D et la détection, qui ne sont pas le cœur.
3. **Il reste encore trop de choses.** Le cœur + le replay signé + le croquis d'e-constat + la voie en direct + l'option feux, ça fait 20 à 26 semaines-personne. Le budget est d'environ 120, dont une grande partie déjà prise par le socle (le reste exact n'est pas chiffré). Le croquis d'e-constat ajoute un passage de relais vers un système externe qu'on ne contrôle pas. Les feux réintroduisent l'erreur que dénonce Consumer Reports. Chaque bonus prend du temps au banc de précision, qui est la seule chose qui rend le cœur crédible.

À surveiller aussi : la chauffe et la batterie du Pixel 9a (c'est la plainte n°1 sur les apps dashcam, et rien n'est encore mesuré), et le cas où la caméra voit de nuit une ligne qui ne colle pas avec la ligne mémorisée : laquelle affiche-t-on ?

## Les questions que je poserais au porteur

1. En une phrase, sans le mot « et » : que fait Zelo ?
2. Décris les cinq premières minutes d'un nouveau conducteur, de l'installation au premier moment où l'app lui sert. Combien de jours se passent avant ce moment ?
3. Décris les cinq premières minutes du jury, dans la salle. Qu'est-ce qu'il voit, dans quel ordre, et qu'est-ce qui le fait réagir ?
4. À partir de combien de cm d'écart une ligne mémorisée devient-elle dangereuse ? Que fait l'app quand elle dépasse ce seuil : elle masque la ligne, elle prévient, ou elle se tait ?
5. Si la caméra voit une ligne de nuit et que la mémoire en donne une autre, laquelle gagne, et comment le conducteur le comprend-il en un coup d'œil ?
6. Si tu ne devais en garder qu'un parmi le replay signé, le croquis d'e-constat et les feux, lequel gardes-tu, et pourquoi ?
7. Combien de conducteurs autour de vous roulent régulièrement de nuit ou dans le brouillard sur une route qu'ils connaissent ? En avez-vous interrogé un seul ?
8. Combien de semaines-personne restent réellement une fois le socle terminé ?

## Conditions du FUND IF

1. **Mesurer avant de construire.** Pendant le test de 2 semaines, mesurer l'écart en cm entre ligne mémorisée et ligne vue sur Reims–Soissons, plus la chauffe et la batterie du Pixel 9a. Fixer un seuil au-delà duquel la ligne n'est pas affichée. Si on ne peut pas tenir le seuil, on change de cœur avant d'écrire la suite.
2. **Écrire les deux « cinq premières minutes ».** Pour le conducteur : quoi montrer avant la première mémoire (par exemple, la voie en direct et un message clair « je mémorise cette route »). Pour le jury : un scénario de démo écrit, avec le même trajet de jour puis de nuit, rejoué en 3D dans la salle (le replay sert ici de plan B), et un passage en direct si possible.
3. **Couper encore.** Garder seulement le cœur (mémoire + trois états + voie en direct) et le replay comme outil de démo. Repousser le croquis d'e-constat et la signature matérielle, sauf si les heures restantes le permettent une fois le banc publié. Retirer les feux de l'offre.
4. **Tester avec de vrais conducteurs.** Au moins quelques conducteurs hors de l'équipe sur un trajet de nuit connu, avant la soutenance. Leur réaction est la preuve que le moment client existe.
5. **Régler la règle d'arbitrage** entre « vu maintenant » et « mémorisé » et la rendre lisible en un coup d'œil, puis faire vérifier le cadre légal de l'affichage pendant la conduite (question encore ouverte).
