# Brief du comité — 5 fonctionnalités caméra de Zelo

Ce document se suffit à lui-même. Rédigé le 29/11/2026.

## Le projet


- What it is : cinq fonctionnalités à ajouter à « Zelo voit la route » (téléphone sur le support, vision sur l'appareil, vue 3D façon Tesla). Principe inchangé : voir, guider, prévenir, jamais conduire.
  1. **Mémoire de la route** : lignes, bords et voies enregistrés par temps clair, réaffichés la nuit ou dans le brouillard avec leur date (« mémorisée il y a 3 jours »).
  2. **Feux qui annoncent le vert** : la caméra voit les changements de couleur, le serveur apprend le cycle de chaque feu, l'app affiche un compte à rebours et une vitesse conseillée, jamais au-dessus de la limitation.
  3. **Replay 3D signé** : le trajet rejoué en 3D à partir des objets détectés (pas de vidéo), signé par une clé matérielle du téléphone pour prouver qu'il n'a pas été modifié.
  4. **Guidage qui parle comme un passager** : consignes qui citent ce que la caméra voit (« la file du bus », « après le camion »), avec un repli sur la consigne classique dès que la détection doute.
  5. **Carte qui se corrige seule** : un panneau lu qui contredit OSM devient une correction proposée, confirmée par une 2ᵉ voiture puis validée par un humain avant envoi à OSM.
- Who it is for : les conducteurs du Grand Est et des Hauts-de-France, d'abord Luka sur la Polo (Reims–Soissons), puis le jury de juillet 2027.
- What it sells, at what price : gratuit pour le conducteur, sans pub ni revente de données.
- Where and how : app Android (Expo + module natif Kotlin `zelo-vision`), serveur Go + Valhalla auto-hébergés.
- Budget and constraints : 4 étudiants B3 (1 SRC, 2 cyber, 1 dev), un Pixel 9a, une Polo, quelques voitures de l'équipe ; soutenance juillet 2027.

## Contexte que le comité doit connaître

- Zelo est un projet annuel d'école (ESGI Reims, B3 Systèmes, Réseaux & Cloud), groupe de 4 : 1 profil systèmes/réseaux (le porteur, Luka), 2 profils cybersécurité, 1 développeur. Soutenance devant un jury en juillet 2027. Le prof a refusé une première version (app type Waze : carburant, bornes, parkings) comme « trop petite pour 4 et trop classique ». La direction actuelle, « Tesla maison », n'a pas encore son accord écrit.
- Le socle existe déjà ou est en cours : app Expo/React Native, module natif Kotlin qui fait la détection (YOLO11n, lignes avec TwinLiteNet/UFLD) sur le téléphone et n'envoie au JS qu'une liste d'objets (~1 Ko par image, jamais de pixels) ; vue 3D native (Filament) ; GPS et recalage sur la route avec Valhalla auto-hébergé ; serveur Go ; météo Open-Meteo ; jugement de visibilité (bonne / réduite / faible) déjà conçu.
- Matériel de test : un Pixel 9a, une VW Polo 2016. Rien n'est encore mesuré sur le téléphone (chauffe, batterie, cadence). Un test de 2 semaines est prévu.
- Principe imposé : voir, guider, prévenir, jamais conduire. Afficher ses limites, ne jamais inventer ce qui n'est pas vu. Signaler la police ou les radars est interdit en France (art. R413-15).
- Un comité précédent (sur la version bornes/places) a voté FUND IF à 5/10 côté produit, avec cette critique principale : « il n'y a pas une chose principale, il y en a cinq ». Il demandait aussi un scénario de démo écrit et un plan B rejoué, la démo ayant lieu dans une salle.
- Le porteur vise : un portfolio, une soutenance qui impressionne, une app réellement utilisée. L'app est gratuite, sans pub ni revente de données.

## Ce que la recherche concurrentielle a trouvé (sources publiques, 29/11/2026)

- **Idée 1 (mémoire de la route)** : Mobileye REM construit une carte des voies à partir de millions de voitures et l'utilise pour garder la voiture dans sa voie sans marquage ou par faible visibilité. C'est réservé aux constructeurs, pour piloter la voiture, pas pour afficher la route au conducteur. Hivemapper Bee (589 $) cartographie aussi les marquages, avec un boîtier dédié. Aucune app grand public trouvée qui réaffiche au conducteur les lignes déjà vues.
- **Idée 2 (feux)** : SignalGuru (recherche, 2011) faisait exactement ça avec des iPhone sur le pare-brise : 5 voitures, 3 carrefours, erreur ~0,66 s sur feux à cycle fixe et ~2,45 s sur feux adaptatifs, 7,8 à 12,4 % de fausses détections, détection à moins de ~50 m, modèle à réentraîner tous les ~2 mois. Amap (Chine) affiche des comptes à rebours prédits par IA depuis 2022 et a annoncé en mai 2026 l'ouverture à l'étranger. Audi le fait avec les données des villes (Ingolstadt, Düsseldorf, villes US), EnLighten aux US. Consumer Reports a testé Audi et EnLighten : rouge annoncé vert et inversement, comptes à rebours qui changent, mieux aux carrefours simples, conclusion : mieux vaut regarder la route.
- **Idée 3 (replay 3D signé)** : Nexar reconstitue les accidents pour les assureurs (US, Japon), à partir de vidéo, GPS et capteurs envoyés dans le cloud ; Nexar fusionne avec Nauto (annonce du 1er juillet 2026). Des visionneuses de dashcam Tesla montrent la vidéo et la télémétrie (jusqu'à 5,99 $/mois), sans preuve d'intégrité. En France, l'e-constat officiel des assureurs a la même valeur que le papier, mais le croquis est dessiné à la main. La signature matérielle des images existe (standard C2PA, appareils Sony, Leica), pas pour les conducteurs.
- **Idée 4 (guidage humain)** : Google Maps cite des repères fixes (« après tel restaurant »), aux US seulement, depuis novembre 2025. Google Live Lane Guidance lit la voie avec la caméra de la voiture, sur la Polestar 4 seulement. Mercedes incruste des flèches sur la vidéo. Rien de trouvé qui cite des objets en mouvement.
- **Idée 5 (carte qui se corrige)** : Mapillary détecte plus de 1 500 types de panneaux, visibles dans les éditeurs OSM ; Osmose compare déjà ces détections à OSM, avec des filtres (au moins 3 images, moins de 2 ans). Hivemapper vend la même chose par API.
- **Plaintes récurrentes** dans la catégorie : comptes à rebours des feux inexacts (test CR) ; batterie et chauffe des apps dashcam sur téléphone (plusieurs avis Nexar, et ses propres pages d'aide) ; quelques plaintes isolées sur les repères de Google, la lecture des panneaux et la navigation AR.

## L'offre actuellement proposée par l'équipe (à juger, pas à prendre pour acquise)

- Nom : « Zelo — la route que tu as déjà vue ».
- Cœur : la mémoire de la route personnelle (tes propres passages par temps clair, réaffichés de nuit ou dans le brouillard), avec trois états visibles partout : vu maintenant / mémorisé il y a n jours / estimé par la carte. Plus la voie lue par la caméra.
- Bonus : replay 3D signé (sans vidéo, signature matérielle Android, vérifiable hors ligne) ; croquis de constat exporté pour l'e-constat (pas d'intégration directe) ; la voie en direct.
- Garantie : ne jamais afficher une ligne sans dire d'où elle vient, et publier un banc de précision (écart en cm entre ligne mémorisée et ligne vue de jour, sur des trajets de référence à Reims).
- Option si le temps le permet : compte à rebours des feux sur 3 ou 4 feux à cycle fixe à Reims, affiché seulement au-dessus d'un seuil de confiance.
- Coupés : guidage qui cite des objets en mouvement (idée 4 en partie), conseil de vitesse pour passer au vert, corrections OSM (idée 5), partage des mémoires entre voitures (plus tard).
- Coûts estimés (non mesurés) : environ 20 semaines-personne pour le cœur et les bonus, 6 de plus pour les feux. Le budget total du groupe est d'environ 4 personnes × 30 semaines, dont une grande partie déjà prise par le socle.
- L'offre n'a été testée auprès d'aucun conducteur.

## Questions ouvertes (personne n'a encore les chiffres)

- La chauffe et l'autonomie du Pixel 9a avec la vision en continu.
- La précision réelle du recalage GPS + carte qui permettrait de superposer une ligne mémorisée à la route vue (en cm).
- Combien de conducteurs ressentent vraiment le problème « je ne vois pas la route la nuit ou dans le brouillard ».
- Si la loi française encadre l'affichage d'informations de guidage pendant la conduite (aucune vérification juridique faite).
