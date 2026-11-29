# Brief du comité — le guidage humain de Zelo (comparé à la mémoire de la route)

Document autonome, 29/11/2026.

## L'idée à juger

- What it is : des consignes de navigation fondées sur ce que voit la caméra du téléphone : la voie actuelle (« tu es à droite, il te faut celle du milieu »), des repères fixes confirmés en direct (« au feu que tu vois, à gauche »), et en option des objets en mouvement (« la file du bus »). Repli sur la consigne classique dès que la détection doute.
- Who it is for : les conducteurs du Grand Est et des Hauts-de-France (d'abord Luka, Polo 2016 + Pixel 9a), puis le jury de juillet 2027.
- What it sells, at what price : gratuit, sans pub ni revente de données.
- Where and how : app Android (Expo + module natif Kotlin `zelo-vision` déjà prévu : détection YOLO11n, lignes TwinLiteNet/UFLD), guidage Valhalla auto-hébergé, Android Auto.
- Budget and constraints : 4 étudiants B3 (1 SRC, 2 cyber, 1 dev), soutenance juillet 2027, rien encore mesuré sur le téléphone.

## Contexte

- Projet annuel d'école (ESGI Reims, B3 Systèmes, Réseaux & Cloud), groupe de 4 : 1 systèmes/réseaux (le porteur), 2 cybersécurité, 1 développeur. Soutenance devant un jury en juillet 2027. Le prof a refusé une première version (app type Waze) comme « trop petite pour 4 et trop classique ». La direction actuelle, une « Tesla maison » (vue 3D de la route d'après la caméra du téléphone, guidage, alertes ; voir, guider, prévenir, jamais conduire), n'a pas encore son accord écrit.
- Socle existant ou en cours : app Expo/React Native ; module natif Kotlin de détection sur le téléphone (YOLO11n, lignes avec TwinLiteNet/UFLD), qui n'envoie qu'une liste d'objets ; vue 3D native ; guidage et recalage avec Valhalla auto-hébergé ; serveur Go ; Android Auto prévu. Matériel : un Pixel 9a, une VW Polo 2016. Rien n'est mesuré sur le téléphone (chauffe, batterie, précision).
- Le porteur a passé 5 idées devant un premier comité (mémoire de la route, feux qui annoncent le vert, replay 3D signé, guidage humain, carte qui se corrige). Les trois lentilles avaient alors retenu **la mémoire de la route** comme cœur (vote 3 FUND IF, score moyen 5/10), et coupé le guidage qui cite des objets en mouvement. **Le porteur dit maintenant que la seule idée qu'il retient est le guidage humain, et il demande pourquoi le comité préférait la mémoire de la route.**

## L'idée alternative, pour comparer : la mémoire de la route

Zelo enregistre les lignes, les bords et les voies de tes trajets par temps clair, recalés sur la carte, et les réaffiche la nuit ou dans le brouillard avec leur âge (« mémorisée il y a 3 jours »). Trois états visibles partout : vu maintenant, mémorisé, estimé par la carte. Elle marche avec une seule voiture, sur des trajets répétés (Reims–Soissons). Concurrence trouvée : Mobileye REM fait une carte des voies par la foule, mais pour les constructeurs et pour piloter la voiture ; aucune app grand public trouvée qui montre au conducteur la route déjà vue. Risque principal : la précision du recalage (en cm) n'est pas connue, et une ligne décalée affichée de nuit serait dangereuse. Valeur estimée par l'équipe (1 à 10, conducteur) : résultat rêvé 8, probabilité 7, temps 8, effort 8.

## Concurrence trouvée pour le guidage humain (sources publiques, 29/11/2026)

- **Sygic Real View Navigation**, depuis 2017, disponible en France dans l'abonnement Premium+ (19,99 €/an) : l'itinéraire est dessiné sur l'image de la caméra du téléphone. L'abonnement comprend aussi un assistant de voie et la lecture des panneaux. En 2019, Sygic a montré une démo de segmentation sur téléphone qui reconnaissait les voies et les panneaux. Sygic a une note de 1,5/5 sur Trustpilot (706 avis), surtout pour des histoires de licences.
- **Phiar** : app iPhone en bêta (2020) qui reconnaissait voies, voitures et piétons avec la caméra du téléphone et peignait le chemin sur la voie. L'équipe est passée aux constructeurs (Panasonic, Qualcomm, TomTom), puis **Google l'a rachetée** (rachat confirmé).
- **Google Maps** : repères fixes (« tournez après tel restaurant », Street View + Gemini), aux États-Unis seulement depuis novembre 2025 ; Live Lane Guidance, qui lit la voie avec la caméra de la voiture, sur la Polestar 4 seulement.
- **Mercedes MBUX AR** (flèches sur la vidéo, en option), **Hudway Go** (route reflétée sur le pare-brise, avis : navigation instable).
- **Waze, Google Maps, Apple Plans** : la voie conseillée vient de la carte. Plainte trouvée : Waze annonce la droite alors que le panneau indique la gauche, et se trompe aux séparations de voies.
- Rien trouvé qui cite des objets en mouvement (« la file du bus »).

## L'offre proposée par l'équipe pour le guidage humain (à juger)

- Nom : « Zelo — la bonne file, au bon moment ».
- Cœur : la voie lue par la caméra, dite en une phrase assez tôt (« tu es à droite, il te faut celle du milieu »). Sous un seuil de confiance, retour à la consigne classique avec la même voix. Pas d'image à regarder : la voix et une bande de voies simple suffisent.
- Bonus : ronds-points à plusieurs voies (voie de sortie annoncée avant l'entrée) ; repères fixes cités seulement s'ils ont été vus par la caméra dans les 2 dernières secondes ; consignes sur Android Auto.
- Coupé : les objets en mouvement.
- Garantie : ne jamais citer une file ou un repère que la caméra n'a pas vu, et publier un banc de consignes justes (jour, nuit, pluie) sur des trajets de référence à Reims.
- Coût estimé : environ 16,5 semaines-personne, sur un budget d'environ 4 × 30 semaines, déjà largement pris par le socle.
- Valeur estimée par l'équipe (conducteur) : résultat rêvé 6, probabilité 5, temps 9, effort 7. L'équipe note elle-même que l'offre répond mal à « Google le fait déjà » et à « c'est une fonctionnalité, pas un projet pour 4 ».
- Testée auprès d'aucun conducteur.

## Questions ouvertes

Le taux de voies bien détectées par le Pixel 9a (jour, nuit, pluie) ; la chauffe et la batterie ; la part des conducteurs qui se trompent surtout de file ou aux ronds-points ; le cadre légal des consignes et de l'affichage pendant la conduite.
