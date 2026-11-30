# Lentille Monopole

Score : 4/10 | Vote : FUND IF

La lentille Monopole demande une chose : quelle petite place Zelo peut-il tenir seul, et qu'est-ce qui empêche un autre de la prendre ? Il faut y répondre deux fois. Pour le jury, ce qui compte, c'est d'avoir une idée que personne n'a déjà faite et de pouvoir le prouver. Pour un usage réel, ce qui compte, c'est que des conducteurs viennent et restent. Aujourd'hui, la réponse est assez bonne pour le jury et faible pour l'usage réel.

## Ce qui est fort

- **L'idée 1 tombe dans un vrai creux.** Mobileye REM et Hivemapper cartographient les voies, mais pour piloter la voiture ou pour vendre des données, et avec du matériel dédié. La recherche n'a trouvé aucune app grand public qui réaffiche au conducteur les lignes qu'il a déjà vues. C'est le seul des cinq sujets où Zelo démarre seul sur son terrain.
- **Le petit marché de départ est bien choisi.** Un trajet répété (Reims–Soissons), de nuit ou dans le brouillard, sur une seule voiture. C'est petit et précis, et c'est ce que demande la lentille : être le premier, et seul, sur un usage étroit.
- **L'offre a fait des coupes.** Les idées les plus encombrées sont retirées du cœur : feux (Amap, Audi, EnLighten), corrections OSM (Mapillary, Osmose, Hivemapper), guidage par repères (Google). Cela répond à la critique du comité précédent (« cinq choses principales »).
- **Les trois états visibles (vu maintenant / mémorisé il y a n jours / estimé par la carte) et le banc de précision public peuvent faire marque.** Dans une catégorie où l'on se plaint de comptes à rebours faux et de lectures douteuses, « ne jamais montrer une ligne sans dire d'où elle vient » est une position que les concurrents n'occupent pas. Pour le jury, un banc mesuré vaut mieux que n'importe quelle diapo.
- **Le « pourquoi maintenant » tient.** Faire tourner la vision sur le téléphone (YOLO11n, détection des lignes) et n'envoyer qu'environ 1 Ko d'objets par image rend possible, sans boîtier, ce qui demandait il y a peu du matériel de constructeur.
- **Le replay 3D signé va avec l'équipe.** Avec deux profils cyber, la signature matérielle vérifiable hors ligne est une compétence crédible. Elle se démarque de Nexar, qui envoie la vidéo dans le cloud, et des visionneuses Tesla, qui ne prouvent pas l'intégrité.

## Ce qui le tuerait (les 3 premiers, le plus dangereux d'abord)

1. **La technologie n'est pas prouvée meilleure, ni même assez bonne.** Tout le cœur repose sur un recalage GPS + carte assez précis pour poser une ligne mémorisée sur la route réelle. Personne n'a ce chiffre en cm. Si l'écart est trop grand, le produit ne vaut pas mieux que la carte, et il peut même faire du mal : une ligne fausse affichée de nuit avec l'air d'être sûre. Sans ce chiffre, il n'y a ni avantage « 10 fois meilleur », ni histoire à raconter au jury. La chauffe et la batterie du Pixel 9a ne sont pas mesurées non plus, alors que c'est la plainte n°1 de la catégorie (Nexar).
2. **Aucun effet réseau et aucune distribution.** La mémoire est personnelle et le partage entre voitures est coupé. Chaque nouveau conducteur repart donc de zéro, et ne gagne quelque chose que sur des routes qu'il a déjà faites par temps clair. Rien ne s'améliore quand les utilisateurs sont plus nombreux. C'est le contraire d'un monopole qui se renforce. L'app est gratuite, sans pub ni revente de données : très bien pour la confiance, mais aucun revenu ne finance l'acquisition, et on ne sait pas comment arrivent les 100 premiers conducteurs ni ce que chacun coûte. Un bon produit que personne ne trouve n'est pas encore un usage réel.
3. **La demande n'est pas prouvée et les géants sont tout près.** On ne sait pas combien de conducteurs ressentent vraiment le problème « je ne vois pas la route la nuit ou dans le brouillard », et aucun n'a testé l'offre. Les constructeurs (via Mobileye) et Google ont déjà les cartes de voies, les caméras et la distribution. S'ils décident d'afficher ce qu'ils savent déjà, la position de Zelo disparaît, à 10 ans comme à 6 mois. Le cadre légal de l'affichage pendant la conduite n'a pas non plus été vérifié.

Sur les quatre autres idées, vues avec cette lentille :
- **Feux** : marché encombré, avec une preuve publique que ça marche mal (Consumer Reports, SignalGuru). Rien n'y est 10 fois meilleur. L'option sur 3 ou 4 feux à cycle fixe ne sert qu'à la démo, et ne doit jamais coûter le cœur.
- **Replay signé** : il se démarque, mais l'acheteur naturel, c'est l'assureur, pas le conducteur. Sans intégration à l'e-constat, l'usage reste anecdotique.
- **Guidage qui cite des objets en mouvement** : c'est le seul autre creux trouvé (« rien qui cite des objets en mouvement »). Il est coupé à juste titre pour le risque, mais il faudrait le garder en tête comme deuxième secret possible.
- **Carte qui se corrige** : déjà prise par Mapillary/Osmose et Hivemapper. Aucune place à tenir.

## Les questions que je poserais au porteur

- Quel est le secret, en une phrase ? Qu'est-ce que vous savez que Mobileye, Hivemapper et Google ne savent pas, ou ont choisi de ne pas faire ?
- Quel écart en cm rend la ligne mémorisée utile, et lequel la rend dangereuse ? Quand l'aurez-vous mesuré sur le Pixel 9a ?
- Combien de minutes de vision en continu le Pixel 9a tient-il avant de chauffer ou de ralentir sur Reims–Soissons ?
- Qui sont les 10 premiers conducteurs en dehors de l'équipe, et les 100 premiers ? Par quel canal arrivent-ils, et combien coûte chacun (en temps, puisqu'il n'y a pas d'argent) ?
- Combien de trajets par temps clair faut-il avant que la mémoire serve ? Que voit un nouveau conducteur le premier jour ?
- Qu'est-ce qui empêche, au 6ᵉ mois, un autre projet ou une app existante de copier les trois états et le banc ? Le banc et les données de référence de Reims sont-ils la seule chose difficile à copier ?
- Si le partage des mémoires revient « plus tard », combien de voitures faut-il sur une même route pour que ça vaille mieux que la mémoire personnelle ? Avez-vous un plan pour y arriver ?
- Le prof a-t-il validé par écrit la direction « Tesla maison » ? Le jury sait-il que l'idée 1 n'a pas d'équivalent grand public trouvé ?
- L'affichage de lignes pendant la conduite est-il permis en France ? Qui le vérifie, et quand ?

## Si FUND IF : les conditions

1. **Mesurer avant de construire.** Pendant le test de 2 semaines : écart en cm entre la ligne mémorisée et la ligne vue de jour, chauffe, batterie et cadence du Pixel 9a. Le seuil d'acceptation est fixé par l'équipe avant le test et écrit. Si le seuil n'est pas atteint, le cœur change, au lieu de le maquiller avec la 3D.
2. **Prouver que le problème existe.** Avant de coder les bonus, au moins quelques conducteurs en dehors de l'équipe, sur des trajets répétés de nuit ou dans le brouillard, disent si la mémoire leur sert. Le nombre est à fixer, mais il faut des personnes réelles et pas une hypothèse.
3. **Un plan écrit pour les 100 premiers conducteurs** : où on les trouve (trajet, zone, communauté), ce qu'on leur demande, et ce que chacun coûte en temps à l'équipe.
4. **Faire du banc de précision la marque.** Il est publié, reproductible, sur des trajets de référence à Reims, et les trois états sont visibles partout. C'est le seul avantage qui ne se copie pas en 6 mois, parce qu'il demande des mesures sur le terrain.
5. **Feux et replay restent derrière le cœur.** Ils n'entrent dans le budget (environ 20 + 6 semaines-personne estimées, non mesurées, sur environ 120 au total déjà en partie pris) que si les conditions 1 et 2 sont remplies.
6. **Écrire le chemin vers un effet réseau**, même s'il n'est pas construit pour juillet 2027 : à quelle condition le partage des mémoires rend l'app meilleure pour chaque nouveau conducteur. Sans ça, Zelo reste un bon projet d'école et ne devient pas une position qui tient.
