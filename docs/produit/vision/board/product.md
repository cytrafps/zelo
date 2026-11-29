# Product lens
Score: 5/10 | Vote: FUND IF

## What is strong
- **Un moment visuel fort.** La vue façon Tesla, où la rue réelle est redessinée en 3D avec les voitures, piétons et feux détectés en direct, se comprend en une seconde. C'est la seule partie du projet qu'un jury retient sans explication. Elle répond directement au reproche « trop classique ».
- **Le capteur passif règle le problème de la V2.** Le moteur de confiance n'a plus besoin que le conducteur fasse un geste. Le produit donne avant de demander.
- **La vie privée est pensée dans le produit.** Aucune image ne sort, seuls des événements sont envoyés, et la vidéo brute n'est pas affichée en roulant. Ce sont de vraies décisions de produit, pas un ajout de dernière minute.
- **Le socle existe et tourne déjà.** Guidage, données ouvertes, Android Auto et infra : le premier utilisateur n'arrive pas sur une app vide.

## What would kill it (the top 3, most dangerous first)
1. **Il n'y a pas une chose principale, il y en a cinq.** Vue 3D, dashcam, capteur passif, moteur de confiance, plus tout le socle V1 (carburant, bornes, parkings, guidage, « ma voiture »). Le pitch tient en un paragraphe, donc le produit n'est pas encore clair. La dashcam est la couche la plus facile à couper : Nexar et Navmii la font déjà, et elle n'apporte rien au moment de la démo.
2. **La démo se passe sur la route, la soutenance dans une salle.** Les premières minutes face au jury ne sont décrites nulle part. Les risques s'enchaînent : le téléphone chauffe, il fait nuit, le support tremble, et surtout il faut recaler les objets détectés dans la maquette 3D. Si une voiture détectée flotte à côté de la chaussée ou traverse un bâtiment à cause de l'erreur GPS, l'effet « waouh » devient un effet « bug ». C'est la jonction entre la caméra, la position et la 3D, et c'est là que l'expérience casse.
3. **Pour le conducteur, la valeur du capteur passif reste à prouver.** Une place libre vue par une autre voiture il y a quelques minutes n'est peut-être déjà plus libre. Avec quatre voitures, rien ne garantit qu'un conducteur reçoive pendant la démo une information juste et utile. Le brief lui-même laisse sans réponse le nombre de passages nécessaires et la précision de la détection.

## The questions I would ask the founder
- En une phrase sans virgule, quelle est la seule chose que Zelo doit faire mieux que tout le monde ?
- Que voit et ressent le jury pendant les cinq premières minutes de la soutenance de juillet, seconde par seconde ? Est-ce du direct, un trajet rejoué ou les deux ?
- Que se passe-t-il à l'écran quand la détection se trompe ou que la position dérive ?
- La vue 3D reste-t-elle un écran d'aide à la conduite ou à la navigation au sens du Code de la route, ou distrait-elle le conducteur ? Qui l'a vérifié ?
- Après la vue 3D et une seule information utile, que couperiez-vous d'abord ?
- Le test de deux semaines sur le Pixel 9a doit réussir sur quels critères (cadence, chauffe, batterie, nuit) ? Avec quels seuils, fixés avant de le lancer ?
- À quel moment exact le conducteur reçoit-il quelque chose en retour de ce que sa caméra a vu ?

## If FUND IF: the conditions
1. **Choisir une seule chose et l'écrire.** Ma proposition : « voir la route » avec la vue 3D en direct, plus une seule information utile qui en découle (place libre ou borne occupée confirmée). La dashcam sort du périmètre. Le socle V1 reste en arrière-plan et n'est pas présenté comme une fonctionnalité.
2. **Écrire le scénario de démo avant de coder,** à la manière d'un storyboard minute par minute pour l'alpha de mai, avec un plan B rejoué à partir d'un vrai trajet enregistré si le direct échoue.
3. **Réussir le test Pixel 9a** sur des seuils fixés à l'avance, et inclure dans ce test le recalage des objets dans la 3D, pas seulement la cadence de détection.
4. **Prévoir un état d'erreur soigné** quand la détection ou la position est incertaine. C'est une partie que personne ne voit, mais c'est elle qui décide si la démo paraît finie.
