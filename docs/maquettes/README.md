# Maquettes

Chaque maquette est un fichier HTML autonome, à ouvrir directement dans Chrome. Il ne faut ni serveur ni connexion.

| Fichier | Ce qu'il montre |
|---|---|
| [`epure.html`](epure.html) | La version épurée (V2 validée le 22/12/2026 ; V2.1, à valider : voies, panneau et numéro de sortie en guidage), après le premier essai sur le Pixel 9a : Maison et Travail sur l'accueil, carburant seulement sur demande, trajet qui explique la différence entre deux routes et dit « sans compter les bouchons », parking proposé avec prix et hauteur, guidage, huit signalements en un appui ou à la voix ; Android, clair et sombre. Remplace ces points dans `accueil.html`, `prix-carte.html`, `apercu.html`, `guidage.html` et `signaler.html` |
| [`premium.html`](premium.html) | **Une seule scène** (V5 validée le 23/12/2026 ; voiture, accueil, trajet, arrivée et carburant validés le 22/12/2026 en V1) : le parcours complet, animé et cliquable, sur la vraie carte de l'app (MapLibre et `map-style.ts`). V4 : **bandeau de guidage** refait (noir, une manœuvre, une distance, un nom ; panneau stop, feu ou cédez-le-passage dessiné ; **rond-point avec ses vraies branches, le numéro et le nom de la sortie** ; cartouche de route et villes empilées comme sur le panneau ; **voies** avec la tienne en bleu ; une seule ligne dessous, « Puis » ou une alerte) ; la **route d'abord** : en ville, une rue de 6 m prend un cinquième de la largeur de l'écran, et la caméra se rapproche encore pour la manœuvre, qu'une flèche blanche marque au sol, la ville se tasse pour ne jamais le cacher, le compteur reprend le noir du bandeau, avec le panneau en grand et la vitesse dessous, et passe au rouge au-dessus de la limitation. **Carte** : une seule matière, ni arbres ni toits de couleur, aucun nom couché sur la route en roulant, immeubles fondus dans le sol vus d'en haut ; mêmes gris dans la carte et les panneaux. **Accueil** (V5) : une seule chose en grand (la destination devinée, sinon la recherche), Maison et Travail toujours entiers, et des réponses au lieu de boutons (prix du carburant, tarif du parking, distance de la borne libre) ; la lumière de la ville suit l'heure (aube, jour, crépuscule, nuit). **Signaler** (V5) : quatre signalements sous le pouce, les autres en tirant la feuille, précision facultative puis envoi tout seul en 4 s, avec le nom de la rue ; **dix-sept icônes dessinées pour Zelo** (validées le 23/12/2026), une couleur par type et un seul gros objet ([`panneaux.js`](premium/panneaux.js), exportées vers l'app par [`icones.py`](premium/icones.py) avec les cinq de [`icones-lieux.js`](premium/icones-lieux.js) : bas-côté, bornes, station à sec, place libérée). Écrans : deux routes à toucher ; « Passer » à l'étage ; enseigne et date du prix ; parkings avec la marche et la hauteur de ta voiture ; résultats : le nom du meilleur, des points pour les autres. Reste des versions précédentes : vraie recherche dans Reims, trajet deviné matin et soir, voiture en 3D, feuille qui suit le doigt, jour et nuit. Sources dans [`premium/`](premium/) ([`bandeau.js`](premium/bandeau.js), [`voitures.py`](premium/voitures.py), [`fleche.py`](premium/fleche.py), [`lieux.py`](premium/lieux.py), [`carte.py`](premium/carte.py), [`recherche.js`](premium/recherche.js)). **Dans l'app** : l'accueil et la recherche, sans le micro (aucune reconnaissance vocale embarquée), avec Maison et Travail en deux lignes modifiables dans la recherche au lieu de deux pastilles, et des textes sans tutoiement. Limites : dans l'app, MapLibre Native ne dessine ni la voiture, ni la flèche, ni les toits en 3D (une couche native ou une carte web est à décider) ; le numéro de sortie vient de l'IGN (celui de l'API est corrigé depuis la PR #402) ; les noms de rues ne s'affichent pas encore sur l'accueil ; les enseignes ne sont pas dans l'API, et la recherche de commerces demande une table de lieux côté serveur ; les travaux et la voix sont simulés ; fluidité non mesurée sur un téléphone. **À valider : la fiche d'un lieu** (étape « La fiche d'un lieu »), avec la note, les avis et la photo de Google dans son bloc Places UI Kit, aux couleurs de Zelo ; le café, sa note et ses avis sont inventés, la photo est de Rachel Michetti (CC0). Dessins validés le 23/12/2026, que ce parcours ne traverse pas : [zone de danger](premium/zone-de-danger.webp) et [péage](premium/peage.webp) (le cas « sans barrière » attend la liste des sections, #369). |
| [`admin.html`](admin.html) | **Zelo Admin** (V2, validée le 23/12/2026, codée dans `apps/admin`) : le tableau de bord de l'équipe, pour voir si Zelo marche et agir. **État** : le bandeau du guidage dit la prochaine chose à régler, puis la suivante, avec un panneau de la route pour l'état (tout droit, attention, sens interdit) ; l'état des services, les trajets et le journal sur 24 heures, 7 jours ou 30 jours ; la rapidité (part des trajets calculés en moins de 1 s, objectif 95 %) ; chaque action humaine signée dans le journal. **Données** : les onze sources, leur volume, leur dernier passage, et « Relancer ». **Signalements** : la carte, « Retirer » (annulable), « Interdire une zone » sur ordre de la préfecture (ADR 0027) : « En ville » ou « Hors des villes » d'après l'ordre, 2 km ou 10 km au plus ; les accidents et les obstacles restent visibles. **Serveur** : disque, mémoire, quota météo, versions, sauvegarde, accès. **Connexion** : réservée à l'équipe, avec un refus clair. Les cas sont en bas à droite : aujourd'hui, tout va bien, panne, connexion, refus. Jour et nuit, ordinateur et téléphone. Sources dans [`admin/`](admin/). Vrais volumes et vrai journal du 23/12/2026 ; inventés : trafic, rapidité, jours passés, signalements, appels météo, heure de la sauvegarde, second compte. **À prévoir dans le vrai produit** : une page hébergée hors du serveur (sinon elle tombe avec lui), une connexion protégée (compte GitHub). Les actions, leur journal signé et l'état des sources et du serveur existent dans l'API ([ADR 0033](../adr/0033-administration.md), [ADR 0034](../adr/0034-etat-de-zelo.md)) ; ce journal ne garde aucune position, donc pas la ville que montre la maquette |
| [`android-auto.html`](android-auto.html) | **Zelo sur Android Auto** (V1, à valider, #392, [ADR 0037](../adr/0037-android-auto-guidage.md)) : dix écrans sur l'écran de la Polo (800 × 480), cliquables, jour et nuit. Accueil, choix du trajet, manœuvre en ville, voies et sortie d'autoroute, rond-point avec ses branches, alerte, « Toujours présents ? », signaler avec 5 secondes pour annuler, manœuvre dans une autre application, arrivée. « Ce que Zelo dessine » efface ce qui appartient à Google : il reste la carte, le trajet, la flèche et le compteur. La place des cartes et des boutons suit les exemples de Google ; leurs tailles exactes et leur police sont décidées par Android Auto. Trajet réel de l'API Zelo du 24/12/2026, gare de Reims à gare de Bazancourt : distances, durées, voies, sortie et limitations. Inventés : les vitesses, les travaux, les durées de Maison et de Travail. Les branches du rond-point sont relevées à l'œil sur la carte. « Rechercher », « Maison », « Travail », « À proximité » et le zoom ne s'ouvrent pas ici. Remplace la vue Android Auto de `guidage.html`. Sources dans [`android-auto/`](android-auto/) |
| [`accueil.html`](accueil.html) | L'accueil refait (V7, à revoir sur le téléphone) : ta voiture dans la vraie rue Libergier, une seule action « Partir » avec l'heure de départ tirée de l'agenda, prix datés, pastilles à la place du menu des calques, marquages au sol, cathédrale signalée ; lumière selon l'heure (7 h 40 de nuit en décembre, midi, crépuscule, soir) ; premier lancement, localisation refusée, hors ligne ; Android et iOS |
| [`premier.html`](premier.html) | Premier lancement (V2) : ton véhicule (modèle, année, hauteur, Crit'Air), puis Maison et Travail ; tout se passe, aucune autorisation demandée ; véhicule inconnu : Zelo demande la hauteur avant un parking couvert ; Android et iOS, clair et sombre, très grand texte |
| [`recherche.html`](recherche.html) | La recherche refaite (V3, et l'état « En roulant » de #373 : la voix remplace le clavier au-dessus de 10 km/h) : trajet habituel en un appui (« 7 h 46 · à la porte 8 h 13 »), ta voiture garée, récents avec la durée en voiture, résultats sur deux lignes (horaire seulement s'il gêne, parking ou bornes, adresse), plein trié par économie réelle détour compris, faute de frappe sans impasse, recherche vocale, parking selon la hauteur du véhicule, ZFE signalée ; Android et iOS, clair et sombre |
| [`apercu.html`](apercu.html) | L'aperçu du trajet refait (V4) : vraies rues et itinéraires IGN de la cathédrale à Opéraims, heure à la porte (marche depuis la place comptée), parking choisi en cartes ou sur le plan, plein ou recharge seulement s'il le faut, partir plus tard, système de repères, animations d'ouverture et passage en conduite ; Android et iOS, clair et sombre |
| [`guidage.html`](guidage.html) | Le guidage refait (V5) en 3D sur les rues de Reims (IGN + OpenStreetMap) : une consigne et ce qui suit, voies et flèches au sol, trajet dans la bonne voie, « au feu », marquages (passages piétons réels, lignes, stops), limitation quand elle est connue, heure à la porte et parking, alerte de travaux, trajet plus rapide ; téléphone, paysage, Android Auto et CarPlay ; jour et nuit |
| [`guidage-camera.html`](guidage-camera.html) | **Guidage avec la caméra** (V1, à valider, #129) : le guidage V5, mais la route redessinée d'après ce que voit la caméra (voitures, deux-roues, piétons, lignes, couleur des feux), jamais la vidéo. En ville, à 30 m du virage, au feu rouge, premier réglage, caméra masquée ; Android et iOS, jour et nuit, très grand texte |
| [`arrivee.html`](arrivee.html) | L'arrivée refaite (V4) : entrée du parking choisi, garé en zéro geste (niveau proposé ou « Niveau ? », photo), à pied jusqu'à la porte, retour à la voiture, retour de nuit par les rues éclairées, garé dans la rue ; une action par écran |
| [`reglages.html`](reglages.html) | Réglages (V6) : accueil, véhicules, stationnement (appli de la rue, voiture électrique inscrite), notifications (dont « pendant le guidage »), accessibilité (rues éclairées la nuit, carte mobilité inclusion), vie privée, tout effacer ; autorisations demandées au bon moment ; Android et iOS, très grand texte |
| [`notifications.html`](notifications.html) | Notifications en route (V8) : parking complet ou borne prise avec bascule par défaut, hauteur du véhicule (coffre de toit compris), zone de danger, « Toujours là ? », écran verrouillé, autre app, Android Auto et CarPlay ; véhicule en 3D (voiture, SUV, utilitaire, camping-car, camion), français, anglais, allemand |
| [`live-updates.html`](live-updates.html) | Live Updates d'Android 16 (#222) : minuteur de stationnement (temps payé, alerte à 10 min, temps dépassé) et trajet (consigne, parking, à pied jusqu'à la porte, bascule de parking), sur l'écran verrouillé, dans le volet, en puce de la barre d'état, et le repli d'Android 15 |
| [`signaler.html`](signaler.html) | Signaler (V4 des signalements) : bouton en route, six tuiles en roulant avec un second niveau (danger, route, météo : nid-de-poule, véhicule sur le bas-côté, animal, feu en panne, voie bloquée, verglas…), famille d'icônes Zelo, repères 3D sur la route et passage du repère à l'alerte, « Toujours là ? », envoi immédiat annulable 5 s, mode « parler d'abord », mains libres, silence et « pas compris », micro sur l'écran de la voiture, sans réseau, ce que voient les autres, place libérée au départ, grille Android Auto et CarPlay ; français, anglais, allemand |
| [`contributions.html`](contributions.html) | Mes contributions : ce que tes signalements ont changé (alertes reçues à temps), le détail d'un signalement, la ligne à l'arrivée, le prix observé depuis la fiche de la station, l'historique effacé ; français, anglais, allemand |
| [`conduite.html`](conduite.html) | **Remplacée** par `guidage.html`, `notifications.html` et `en-route.html`. L'écran de conduite refait après la revue UX : accueil, mémoire de la route (vu / mémorisé / estimé), consigne de file, alerte qui ne cache plus la manœuvre, rond-point, désaccord caméra–mémoire, iOS en Liquid Glass, Android Auto ([ADR 0018](../adr/0018-memoire-de-la-route.md)) |
| [`vision-test.html`](vision-test.html) | Test de vision : une vraie vidéo de conduite, et à côté la vue Zelo reconstruite à partir des détections ([prototype](../../prototypes/vision/README.md)) |
| [`parcours-android.html`](parcours-android.html) | **Remplacée** par `premier.html`, `guidage.html`, `signaler.html` et `reglages.html`. Le parcours Android de la version 1 : premier lancement (autorisations, réglage du support), conduite de jour et de nuit, les quatre alertes par priorité, signalement partagé puis confirmé, vie privée, Android Auto |
| [`reims-3d.html`](reims-3d.html) | La vue « Tesla » à Reims : rue Libergier jusqu'à la cathédrale, vraies données IGN, véhicules détectés, place libre, arrivée à pied |
| [`mode-camera.html`](mode-camera.html) | Le mode caméra : route en direct, borne bloquée détectée, fiche borne chez un autre conducteur |
| [`entretien.html`](entretien.html) | Entretien (V2, étude des huit applis n° 6), dans Réglages › Ton véhicule : date limite du contrôle technique calculée selon la règle (voiture : 4 ans puis tous les 2 ans ; moto : 5 ans puis tous les 3 ans), contre-visite en rouge, révision et kilométrage selon le carnet, un rappel un mois avant chaque échéance ; tout reste sur le téléphone ; Android et iPhone, clair et sombre, très grand texte |
| [`prix-justes.html`](prix-justes.html) | Prix justes (V6 : une ligne d'état, la carte visible, la station fermée et la carte bancaire 24 h/24 de #367 ; étude « Autres concurrents » n° 1 à 4) : « Vaut le détour » ou « Plutôt Total, à 400 m » sur la fiche station, prix de plus de 7 jours en gris, péage marqué « (tarif 2026) » seulement quand la grille est périmée, borne « Sans abonnement » et carte bancaire, plein habituel dans Ton véhicule ; une information par ligne ; Android et iPhone, clair et sombre, très grand texte |
| [`prix-carte.html`](prix-carte.html) | Les prix sur la carte (V3, analyse Waze n° 2 et 3, jury simulé 18 / 20 ; V3 : la nuit, « Fermée » à la place du prix, « Fermée · ouvre à 7 h » en fin de liste, automate 24/24, #367) : la station la moins chère en vert avec « Le moins cher » écrit, les autres en blanc, un prix de plus de 7 jours en gris ; au litre ou en euros du plein habituel ; liste triée par le plein plus le détour, face à la plus proche ; ton carburant (SP98, E85, GPL compris) ; E85 introuvable autour ; Android et iPhone, clair et sombre, très grand texte |
| [`guidage-reglages.html`](guidage-reglages.html) | Réglages › Guidage (V2, étude « Autres concurrents » n° 6 et 7) : voix, zones de danger, météo sur la route, « Toujours là ? » ; accidents et secours toujours affichés ; la voix baisse la musique sans réglage ; Android et iPhone, clair et sombre, très grand texte |
| [`en-route.html`](en-route.html) | **En route** (V4, codée dans #471, #345) : ce qui restait à coder, dans le guidage tel qu'il est dans l'app. Distance d'une alerte en barre, le trajet en tirant la barre du bas (une seule ligne, de la voiture au parking), voix à quatre niveaux, « Rien oublié à l'arrière ? » à l'arrivée, Réglages › Guidage ; Android et iPhone, clair et sombre, très grand texte. Limitation et dépassement (V3) sont codés (#379) |
| [`apropos.html`](apropos.html) | Réglages › À propos (V2, #363, [jury](../produit/jury/apropos.md)) : code source sous AGPL-3.0, confidentialité, mentions légales, contact ; une ligne par source de données avec son producteur et sa licence, la date dans la fiche, la fiche d'une source ; bibliothèques listées au build ; Android et iPhone, clair et sombre, très grand texte |
| [`routes.html`](routes.html) | Routes parcourues (V1, #460, [jury](../produit/jury/routes.md)) : la carte des routes déjà faites, dévoilée par carrés de 10 km, la part de la France découverte et les départements traversés ; tout reste sur le téléphone, éteint au premier lancement |
| [`etats.html`](etats.html) | États de la carte (V1, #361) : chargement, pas de réseau (signalements en pause), serveur injoignable, hors zone sur la carte et pour un trajet (ouvrir dans l'app de cartes du téléphone) ; Android et iPhone, clair et sombre, très grand texte |
| [`hors-ligne.html`](hors-ligne.html) | Carte hors ligne (V2, à valider, #370) : un carré à poser sur la carte avec sa vraie taille (50 km à Reims, 15 km à Paris), sans Wi-Fi, téléchargement, réseau perdu, carte enregistrée, accueil sans réseau, proposition au retour du réseau ; Android et iPhone, clair et sombre, très grand texte |
| [`reserver.html`](reserver.html) | Réserver (V3, étude des huit applis n° 4) : la fiche d'un parking réservable à l'avance (gares de Reims Clairmarais P1 et P2, gare TGV à Bezannes, sur Onepark) ajoute, après les tarifs, un bloc qui ouvre la page de l'exploitant : tarif au guichet pour la durée prévue, pour comparer ; horaires et fermeture de nuit (le P1 renvoie au P2) ; entrée du P2 boulevard Joffre ; code à 6 chiffres puis #, et quoi faire si la barrière reste fermée ; « Zelo ne touche rien sur cette réservation » ; rien sur un parking qui ne se réserve pas ; Android et iPhone, clair et sombre, très grand texte |
| [`borne.html`](borne.html) | Borne de recharge (V2) : badges de confiance sur la carte (vérifiée, douteuse, inconnue, seuils écrits), fiche vérifiée, douteuse avec borne de secours, inconnue ; « Elle marche ? » à l'arrêt, panne ou paiement refusé, merci annulable, réponse gardée sans réseau ; tout vient des champs de l'API ; Android et iOS, clair et sombre, très grand texte |
| [`depart.html`](depart.html) | **Choisir le départ** (V1, validée le 24/12/2026, codée dans l'app) : le départ et l'arrivée écrits en haut du trajet, chacun modifiable, et un bouton pour les inverser ; depuis un autre endroit, « Partir » devient « Prévoir ce trajet » avec la feuille de route à côté. Exemples Lille–Marseille et Paris–Bazancourt, avec les temps, distances et péages de l'API Zelo du 24/12/2026, sans compter les bouchons. Les cartes sont des images du style de la PR #439 ; « Partir », « Prévoir ce trajet », « Options » et l'heure de départ ne s'ouvrent pas ici. Sources dans [`depart/`](depart/) |
| [`partir.html`](partir.html) | Quand partir (V2, analyse Waze n° 1, jury simulé 18 / 20) : heure de départ tirée de l'agenda sur l'accueil (« 7 h 49 · à la porte 8 h 12 »), l'agenda demandé quand un trajet se répète, agendas choisis un par un, rappel 10 min avant (Live Update sur Android 16), « Partir plus tôt » seulement pour une fermeture ou une alerte météo sur le trajet, prévoir un trajet à l'heure de la porte, réglages ; jamais « selon le trafic » autour de Reims (ADR 0019) ; Android et iPhone, clair et sombre, très grand texte |
| [`ecrans-cles.html`](ecrans-cles.html) | **Remplacée** par `borne.html` et `arrivee.html`. Premiers écrans clés : carte avec badges de confiance, fiche borne, arrivée |
| [`voiture.html`](voiture.html) | Ta voiture garée dans un parking : niveau, place, note, retrouver sans réseau (#162). Fait foi pour le parking ; `arrivee.html` pour le trajet jusqu'à la place |
| [`stationnement.html`](stationnement.html) | Garé dans la rue : zone et couleur, heure de fin, rappel 10 min avant, dimanche gratuit. Fait foi pour la rue |
| [`vehicule.html`](vehicule.html) | Véhicule (V11, #462) : profil, modèle, carte grise lue sur le téléphone (K, D.2, B, P.3, V.9), dimensions RDW et données de l'Agence européenne pour l'environnement, énergie, Crit'Air exact, véhicules en plus (utilitaire loué) |
| [`vehicule-revelation.html`](vehicule-revelation.html) | Véhicule V12 (#462) : scan vivant de la carte grise (cinq cases qui s'allument), révélation de la voiture en 3D dans sa couleur avec hauteur, Crit'Air, consommation et puissance, fiche en quatre sections, saisie à la main, carte Véhicule |

## Règles communes à toutes les maquettes

Ce qui suit fait foi quand deux maquettes se contredisent (passe de cohérence du 21/12/2026, revue de nuit, #365).

- **Couleur d'action** : le bleu système, comme l'app (`theme.ts`) : `#0B57D0` en clair, `#A8C7FA` en sombre, avec un texte `#062E6F` posé dessus (`--sur-action`). Un seul élément bleu plein par écran. L'identité de Zelo passe par le logo, le vert du « moins cher » et les couleurs de catégorie, pas par le bleu.
- **Heures** : « 7 h 49 », avec des espaces insécables. Seules les horloges de la barre d'état et de l'écran verrouillé gardent « 7:49 », comme sur le téléphone.
- **Partir** : le bouton dit « Partir ». La ligne au-dessus donne les deux heures : « Départ à 7 h 49, arrivée à 8 h 12 ». L'arrivée est l'heure à la porte, marche comprise.
- **Aller quelque part** : « Y aller » (+ durée) pour un lieu, « Retour à la voiture » (+ durée) pour la voiture. La seule variante est « Y aller quand même ».
- **Textes** (règle validée le 24/12/2026) : phrases courtes et neutres, sans « tu » ni « vous », sans point médian ni signe décoratif. « Voiture garée », « Prise incompatible », « Choisir un modèle ». Seules les consignes de sécurité gardent l'impératif, comme la voix du guidage (« Ralentissez »). `apps/mobile/src/utils/textes.test.ts` la vérifie dans l'app ; les maquettes plus anciennes tutoient encore.
- **Pas de calcul à l'écran** : un mot (« Libre », « Vérifiée ») plutôt qu'un pourcentage ; le détail au toucher, jamais en ligne.
- **En roulant** : 16 px au moins pour tout texte.
- **Véhicule de démo** : Volkswagen Polo, 1,44 m (base RDW, génération 2022). L'app garde 1,46 m (`vehicules.ts`) par prudence, en attendant la vraie fiche.
- **Fin de stationnement** : le rappel part 10 min avant.

**Ce que les maquettes montrent mais que l'app n'a pas encore** (inventaire du 30/11/2026) :
- les « places libres » des parkings (accueil) : aucune source d'occupation n'existe encore ([ADR 0002](../adr/0002-parkings-openstreetmap.md)) ;
- le mode « hors ligne · carte enregistrée » (accueil) : les fonds de carte sont chargés en ligne ;
- le prix « avec ton badge » et les frais d'occupation (écrans clés) : seul le prix public publié par l'opérateur est connu ;
- le trafic « fluide » / « ralenti » et le trajet plus rapide (guidage) : aucune source de vitesses en direct n'est encore choisie (données ouvertes, API payante ou vitesses partagées par les conducteurs Zelo) ;
- la vue 3D de Zelo sur l'écran de la voiture (conduite, parcours Android) : l'[ADR 0011](../adr/0011-android-auto-parking-recharge.md) retient les catégories parking et recharge d'Android Auto, qui ne permettent pas de dessiner sa propre carte ; il faudrait la catégorie navigation et sa revue par Google ([ADR 0037](../adr/0037-android-auto-guidage.md), proposée).

## Écarts acceptés entre l'app et les maquettes (#364)

- **Bleu d'action** : l'app garde le bleu du système (`#0B57D0` sur Android, `#007AFF` sur iPhone, `theme.ts`), comme le demande `AGENTS.md`. Le `#3E6AE1` de certaines maquettes n'est qu'un repère de maquette.
- **« km/h » sous le compteur** : 13 px, seule exception à la règle des 16 px en roulant. C'est l'unité d'un chiffre de 40 px, pas un texte à lire.
- **Aperçu** : un seul « Partir », comme le dit la règle de l'aperçu ci-dessous ; ce qui manque encore, c'est l'écart et la raison de chaque variante.

## Reims en 3D : d'où viennent les données

- **Bâtiments** : 2 659 bâtiments de la BD TOPO, avec leur forme et leur hauteur réelles.
- **Bordures et lignes axiales** : calculées à partir des tronçons de route de la BD TOPO, à leur largeur réelle.
- **Cathédrale** : maillage tiré du LiDAR HD au pas de 50 cm. La BD TOPO ne lui donne qu'une hauteur de 43 m, alors que les tours font environ 80 m.
- **Véhicules :**
  - berline, SUV, utilitaire et camion modélisés pour Zelo ([`vehicles.py`](reims-3d/modeles/vehicles.py), Blender 5.3), en couleurs unies, autour de 1 000 faces chacun ;
  - voiture du conducteur et sportives : « Car Concept » d'Eric Chadwick (Darmstadt Graphics Group), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), allégée par [`prep_cc.py`](reims-3d/modeles/prep_cc.py) (intérieur retiré, 28 000 faces, puis 12 000 pour la version légère).
- **Compression** : les six modèles sont quantifiés et compressés avec meshopt, soit 375 Ko au total (1,3 Mo avant).
- **Rendu** : un tirage par pièce et par type de véhicule, quel que soit le nombre de voitures garées.

Les voitures garées, la circulation et la place libre sont simulées. Elles représentent ce que la caméra détectera.

Sources IGN sous Licence Ouverte Etalab 2.0, téléchargées le 29/11/2026 sur data.geopf.fr.

## Accueil

La maquette respecte les limites de MapLibre Native, pour ne rien promettre que l'app ne saurait afficher :
- inclinaison de la caméra limitée à 60° et focale de 37° ;
- bâtiments en volumes extrudés, chaussée et marquages en lignes, arbres en disques, sans ombres portées.

La voiture du conducteur et la cathédrale seront, dans l'app, des images rendues dans Blender sous 36 angles (jour et nuit), puis du Filament ([ADR 0015](../adr/0015-vue-3d-filament-native.md)). Les carrefours de la maquette sont repérés sur le fond IGN ; dans l'app, passages piétons, flèches au sol et noms de rues viendront d'OpenStreetMap.

Couleurs et rythme : la discipline du design system Tesla (un seul bleu `#3E6AE1` pour l'action et le trajet, gris carbone `#171A20` et étain `#5C5E62`, blanc pur, filets plutôt qu'ombres, transitions de 0,33 s), dans des composants natifs (Material 3 Expressive, Liquid Glass).

Destinations, durées et prix sont des exemples. Prochaine étape : le prototype dans l'app sur le Pixel 9a, puis le test par 10 conducteurs (#153).

Reconstruire : `python3 accueil/build.py`, après `npm run three` dans `reims-3d`.

## Recherche

Chaque ligne de résultat tient en deux lignes : le nom, puis dans l'ordre l'horaire (seulement s'il gêne : fermé, ferme bientôt), le parking ou les bornes libres, l'adresse. C'est l'adresse qui se coupe en premier. L'âge d'un prix ne s'affiche que s'il dépasse 15 minutes. Quand un horaire est inconnu, rien ne s'affiche plutôt qu'un faux « Ouvert ».

Sources possibles des lieux et des horaires pour toute la France : [lieux-et-horaires.md](../produit/lieux-et-horaires.md).

## Aperçu du trajet

Le plan (rues, bâtiments, parcs) vient de la BD TOPO de l'IGN, et les itinéraires sont calculés sur ce réseau, sens uniques compris. Les durées sont des estimations (vitesses moyennes IGN × 1,25 pour les feux) ; prix, places, travaux et batterie sont des exemples. Dans l'app : MapLibre pour la carte, Valhalla pour les itinéraires et les manœuvres.

Règles :
- la durée affichée est porte à porte (route + marche depuis la place) ;
- un seul bouton « Partir » ; une variante n'apparaît que si elle reste raisonnable, avec son écart et sa raison ;
- repères : carré arrondi, filet blanc, pictogramme dessiné, une couleur par sens (bleu parking, vert recharge, orange carburant, gris si inconnu) ; le repère choisi grandit et se pose sur sa pointe ; places et prix sont sur le repère et datés dans la fiche ;
- animations : tracé qui se dessine à l'ouverture, chiffres qui défilent, bascule en conduite (inclinaison ≤ 60°), toutes coupées si le téléphone demande moins d'animations.

Sans la voiture (bouton « Bus et tram », quand la ZFE interdit le véhicule) : options calculées sur le GTFS du réseau Grand Reims Mobilités de l'API, à pied en premier quand c'est plus rapide. Heure réelle en couleur et heure prévue barrée quand le temps réel arrive, sinon « prévu » en gris. Prix du ticket et sources dans [`recherches/apercu`](../produit/recherches/apercu/transport-reims.md).

Reconstruire : `cd apercu && ./fetch.sh && python3 prep_carte.py ign && python3 build.py`.

## Guidage

La suite du « Partir » de l'aperçu, sur le même trajet (cathédrale → Opéraims). Bâtiments, rues et parcs : IGN BD TOPO ; voies, sens uniques, limitations, passages piétons, stops, cédez-le-passage et feux : OpenStreetMap (ODbL, © les contributeurs OpenStreetMap). Rendu tenable par MapLibre Native : volumes extrudés, lignes et symboles, inclinaison ≤ 60°, focale de 37°.

Règles :
- une consigne à la fois (distance, sens, rue), « puis… » si la suivante suit de moins de 260 m et seulement à moins de 300 m du virage, remplacée par la bande de voies à moins de 150 m ;
- repères (feux OSM regroupés par carrefour, un seul dessiné par carrefour) : « Au feu, à droite », « Au 2e feu… » ; « Après le feu » seulement si le virage suit à moins de 120 m ; rang donné seulement pour des carrefours confirmés par la mémoire de la route, sinon distance seule ;
- la rue où l'on roule en pastille sous la voiture (noms des rues du trajet : OSM) ; masquée quand une alerte ou le sous-titre de la voix sont affichés ;
- trajet plus rapide : proposé avant l'embranchement, vue d'ensemble avec la voiture en point bleu, l'accident sur le trajet actuel, « 20:06 · 2 min de moins » sur l'autre ; le trafic est écrit en mots (« fluide », « +2 min de ralentissement »), jamais en couleur seule ;
- les manœuvres sont les vrais virages du tracé (plus de 30°) : une rue qui change seulement de nom n'est pas annoncée ;
- bande de voies et flèches au sol seulement si la rue d'approche a au moins deux voies ; le trajet et la voiture rejoignent la voie de la flèche dans les 80 m avant la manœuvre ;
- marquages : axe discontinu (3 m / 10 m), continu à 15 m des carrefours, séparateurs de voies discontinus, rives sur les grands axes ; le type de ligne est déduit des règles françaises (OSM ne le donne pas) ;
- aucune limitation affichée quand elle n'est pas connue ; les alertes s'ajoutent sous la consigne, jamais à sa place ;
- Android Auto et CarPlay : Zelo dessine la carte, le reste suit les modèles de navigation de Google et d'Apple (au plus 4 actions, 4 boutons de carte ; CarPlay exige l'autorisation « navigation » d'Apple).

Reconstruire : `cd reims-3d && npm run three` (une fois), puis `cd ../guidage && ./fetch.sh && python3 prep_guidage.py ign trajet.json && python3 build.py`. `trajet.json` (le trajet calculé par l'aperçu) est versionné.

## Arrivée

La fin du trajet cathédrale → Opéraims, sur le même moteur 3D que le guidage. Règle : une action par écran ; le rappel, l'abonnement, l'accessibilité et la vie privée s'appliquent d'après les réglages au lieu d'encombrer la fiche.

- la dernière consigne mène à l'entrée du parking choisi, la suite (« à pied · 1 min ») est déjà annoncée ;
- garé : la place est enregistrée seule ; dans un parking connu, le niveau de la dernière fois ; la première fois, « Niveau ? » et une ligne, une seule fois, qui explique la détection ; le rappel s'annonce le temps d'un message ;
- le soir, le chemin à pied préfère les rues éclairées et fréquentées (OpenStreetMap : éclairage, grandes rues, caméras de la ville) si le détour est faible ; on dit « éclairées », jamais « sûr ».

`arrivee/scene.json` est versionnée : elle combine la scène du guidage (IGN BD TOPO, Licence Ouverte 2.0 ; OpenStreetMap, ODbL), étendue au nord jusqu'au parking Boulingrin, et les chemins piétons de nuit calculés sur OpenStreetMap. Reconstruire : `cd reims-3d && npm run three` (une fois), puis `cd ../arrivee && python3 build.py`.

## Accessibilité et vie privée

Passe sur tout le trajet : contraste, zones d'appui de 44 px, très grand texte (accueil, guidage, arrivée), signal visuel avant manœuvre, bouton Réglages sur l'accueil, position refusée en une ligne. Les choix et ce qui reste à tester dans l'app sont dans [`../produit/accessibilite-vie-privee.md`](../produit/accessibilite-vie-privee.md).

## Notifications en route

Une information n'apparaît que si elle demande une action, une seule à la fois, et jamais à la place de la consigne (cadrage). Sur le moteur 3D du guidage, avec la scène de l'arrivée (`arrivee/scene.json`).

- parking complet ou borne prise : Zelo bascule par défaut vers le parking le plus proche qui convient ; la voix le dit (« sauf si tu gardes Erlon »), le décompte remplit le bouton « OK » ; vue d'ensemble nord en haut ou dans un encart ;
- hauteur : celle du véhicule plus le coffre de toit, 5 cm de marge ; hauteurs et parkings tirés d'OpenStreetMap (Erlon 1,90 m, Joffre 2,10 m, aire de camping-cars) ; Boulingrin est à 2,00 m (portique, d'après Parkito et ParkMe : OpenStreetMap ne donne pas de hauteur), donc un véhicule trop haut pour Joffre part vers les places en voirie (longueur des places à vérifier) ; trajets de bascule calculés sur les rues IGN, sans les sens uniques (Valhalla le fera dans l'app) ;
- zone de danger conforme (jamais « radar »), « Toujours là ? » après la manœuvre suivante, écran verrouillé (Activité en direct, Live Update), notification d'une autre app ;
- véhicules 3D : `reims-3d/modeles/vehicles.py` (Blender, `pip install bpy`) ajoute le camping-car.

Reconstruire : `cd notifications && python3 build.py`.

## Signaler

Un appui, ou la voix, pour prévenir ceux qui suivent. Les types sont ceux de l'API (`services/api`), plus la « zone de danger » sans position précise (ADR 0027) ; jamais les mots police ou radar.

- en roulant : accident, bouchon, travaux, obstacle, route fermée ; la place libérée se propose quand tu repars (PR #47) ;
- envoi immédiat, annulable 5 s ; sans réseau, envoi au retour du réseau (PR #50) ;
- ceux qui suivent voient une pastille sous la consigne et un repère sur la route ;
- occultation préfectorale (code de la route, art. L130-11) : silencieuse, car l'annoncer révélerait le contrôle.

**Parler d'abord** (pour qui préfère la voix, seniors en tête) :

- le bouton devient un micro avec l'étiquette « Parler pour signaler » ; un appui, puis un mot suffit (« bouchon ») ; Zelo répète ce qu'il a compris, puis envoie ; « annuler » à la voix pendant 5 s ;
- pas compris ou rien entendu au bout de 6 s : les cinq choix en grande liste, et « Réessayer à la voix » ;
- choisi une fois, voiture arrêtée, avant le départ (proposé avec le très grand texte), jamais en roulant ; réglable dans Réglages · Accessibilité ;
- mains libres : « Ok Google / Dis Siri, signale un bouchon avec Zelo » ; sur Android Auto et CarPlay, un micro à côté de « Signaler » ;
- le son est reconnu sur le téléphone, rien n'est enregistré : seul le type part.

À vérifier avant de coder : la capture du micro de la voiture par l'app sur Android Auto (`CarAudioRecord`, Car App Library niveau 5 et plus), ce qu'Apple permet à une app de navigation dans CarPlay en dehors de Siri (sinon, le micro lance Siri avec la phrase), et ce qu'Android accepte encore comme phrase à l'assistant depuis le passage à Gemini.

Reconstruire : `cd signaler && python3 build.py`.

## Mes contributions

Ce que tes signalements ont changé pour les autres, sans compte, sans pseudo ni classement.

- le chiffre compte les alertes reçues à temps (accidents, travaux, bornes) ; les prix et les places ont leur propre mesure (« vu 63 fois », « reprise en 4 min ») ;
- l'historique reste sur le téléphone ; le serveur ne connaît qu'un identifiant d'appareil, sans compte (`Voter.Device` dans `services/api/internal/store/reports.go`, pour bloquer l'auto-confirmation), et publie un total par signalement ;
- à l'arrivée, une ligne quand un signalement a vraiment servi : une fois par signalement, au plus une fois par jour, jamais en conduisant ;
- prix observé (vu chez Roole Map) : seulement dans la station, voiture arrêtée ; un prix à plus de 50 centimes du prix affiché est signalé, avec la correction proposée (« 17,49 » → « 1,749 ») ;
- effacer l'historique demande confirmation ; les signalements encore actifs restent en ligne jusqu'à leur expiration.

Fichier autonome, sans étape de construction. Le total par signalement (alertes reçues, contournements) n'existe pas encore dans `services/api` : il faudra une route qui le publie, sans lier ces chiffres à l'appareil.

## Mon véhicule

Le véhicule choisit le parking : Zelo connaît sa hauteur et sa longueur, et ne propose jamais un parking trop bas. Décision : [ADR 0024](../adr/0024-dimensions-vehicules-et-sources-parkings.md) ; jury : [`docs/produit/jury/mon-vehicule.md`](../produit/jury/mon-vehicule.md).

- « Ton modèle » : on cherche son modèle, on répond à la version et à l'année (« Je ne sais pas » toujours possible), la fiche remplit hauteur, longueur, énergie, consommation et Crit'Air ; dimensions réelles du registre néerlandais RDW pour les modèles de démonstration, consommations estimées ;
- carte grise : cases K (réception) et D.2 (variante), lues sur le téléphone ou recopiées, pour la version exacte au centimètre ; ni plaque ni VIN ;
- sécurité : une hauteur inconnue n'est jamais remplacée par une plus basse (toit du Trafic à choisir, hauteur du camping-car à saisir) ;
- profil sous les barres à damier, placées autour du seuil exact du véhicule ; coffre de toit, caravane (longueur totale, permis), sans permis (45 km/h), moto ; plusieurs véhicules, chacun avec ses réglages ;
- « Près de toi » seulement où Zelo connaît les parkings (Reims : Erlon 1,90 m, Boulingrin 2,00 m, Joffre 2,10 m) ; Crit'Air selon la ZFE du lieu, pneus hiver en montagne, rien de tout ça en outre-mer.

Fichier autonome. Les silhouettes sont des rendus de `reims-3d/modeles/vehicles.py` (Blender, `pip install bpy`), qui ajoute la moto, la voiture sans permis et la citadine.

## Parcours Android

Une seule scène 3D (celle de Reims) est rendue dans les dix écrans par un moteur WebGL hors écran, qui copie chaque vue dans son canevas : un seul contexte graphique pour toute la page. Seuls les deux écrans « en roulant » s'animent. Reconstruire : `python3 parcours/build.py`, après `npm run three` dans `reims-3d`.

## Reconstruire

```sh
cd reims-3d
npm install && npm run build          # → ../reims-3d.html

# Repartir des données brutes (facultatif)
mkdir travail && cd travail && ../fetch.sh
python ../prep/1_batiments_routes.py   # bâtiments, rue Libergier (et orthophoto, non utilisée)
python ../prep/2_cathedrale_lidar.py   # cathédrale depuis le LiDAR HD
python ../prep/3_arbres_lidar.py       # arbres (non affichés pour l'instant)
python ../prep/4_bordures_sol.py       # bordures, lignes axiales, sol
cp scene.json ../data/scene.json && cp ground2.jpg ../data/ground.jpg

# Véhicules (pip install bpy)
cd ../modeles && python vehicles.py && cd .. && npm run pack
```

Les scripts Python ont besoin de numpy, scipy, opencv-python et Pillow.
