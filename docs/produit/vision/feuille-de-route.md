# Feuille de route — la « Tesla maison » complète

Idée de Luka (29/11/2026) : équiper une voiture ordinaire de 2016-2017, avec ou sans écran, comme une Tesla. Des caméras devant, sur chaque rétroviseur et derrière, un écran qui sert de GPS, une aide aux angles morts, au créneau et à la recherche de place, et l'état de la voiture (batterie, carburant, capteurs).

La règle ne change pas : **voir, guider, prévenir — jamais conduire**. Rien ne touche aux commandes du véhicule, et les données de la voiture sont lues sans jamais rien y écrire.

## Ce qui existe déjà (relevé du 29/11/2026)

| Acteur | Ce qu'il fait | Limite |
|---|---|---|
| Kits 360° pour autoradio Android (Nunoo, Bilmedie, kits universels) | 4 caméras assemblées en vue « oiseau » pour se garer, de 55 à 80 € environ | Câblage, autoradio compatible obligatoire, aucune intelligence, interface pauvre |
| comma.ai / openpilot | Boîtier et logiciel open source, aide à la conduite sur environ 335 modèles | Prend le volant, dépend du modèle, enquête de la NHTSA en 2026 |
| Car Scanner, Torque (OBD-II) | Lecture des données et des codes défauts | Applis d'atelier, sans lien avec la route |

**Le trou** : personne ne réunit la vision, le GPS, l'aide aux manœuvres et l'état de la voiture dans une seule interface de niveau Tesla. Zelo vise ce trou, sous forme de logiciel. On ne fabrique pas de kit : on s'appuie sur des caméras du commerce.

## Les étapes

Chaque étape doit être démontrable sur la Polo 6C avec le Pixel 9a, et apporter quelque chose même si la suivante n'arrive jamais.

| # | Étape | Matériel | Ce que le conducteur gagne | Fini quand |
|---|---|---|---|---|
| 0 | Le téléphone seul (en cours, jalon 1) | Pixel 9a sur son support | Vue 3D de la route, GPS, voie exacte, alertes | Test de 2 semaines validé (`test-pixel9a.md`) |
| 1 | Caméra arrière | Caméra USB (UVC) ou caméra Wi-Fi | Marche arrière, véhicules qui arrivent derrière | Image arrière affichée à moins de 150 ms de latence, mesurée |
| 2 | Boîtier multi-caméras | Raspberry Pi 5 + Hailo (ou Jetson), 2 à 4 caméras | Angles morts gauche et droite, vue 360° pour se garer | Les objets des caméras latérales arrivent dans la vue 3D, en Wi-Fi |
| 3 | État de la voiture (lecture seule) | Adaptateur OBD-II Bluetooth (ELM327) | Tension de la batterie 12 V, niveau de carburant, codes défauts, température | Tableau « santé » rempli avec ce que la Polo expose vraiment (liste mesurée) |
| 4 | Aide au créneau et recherche de place | Caméras de l'étape 2 + odométrie visuelle | « Place à droite, elle vous convient », guidage pendant le créneau | Place détectée et longueur estimée à ±30 cm sur 20 essais réels |
| 5 | L'écran de la voiture | Android Auto (module `zelo-auto`), puis un autoradio Android | Tout sur l'écran du tableau de bord | App acceptée par Google, ou démo sur autoradio Android |

## Ce qui est réaliste d'ici la soutenance (juillet 2027)

- **Sûr** : étapes 0, 1 et 3. Une démo de l'étape 2 avec au moins une caméra latérale.
- **Ambitieux** : étape 4 en démo sur parking, sans promettre la fiabilité.
- **Après l'école** : vue 360° complète, autres modèles de voitures, autoradio dédié.

## Points à vérifier avant de s'engager

- **Caméra USB sur le Pixel 9a** : il faut confirmer qu'Android accepte une caméra UVC branchée sur ce modèle. Sinon, l'étape 1 passe par le boîtier en Wi-Fi.
- **Données OBD de la Polo 6C** : l'OBD standard expose peu de choses et VW en garde une partie dans ses calculateurs. La tension 12 V se lit toujours, mais le niveau de carburant et l'état des capteurs restent à mesurer. On n'affiche que ce qui a été lu sur la voiture.
- **Recherche de place** : c'est le point le plus dur (voitures garées, trottoirs, interdictions). On s'appuie sur les travaux existants (ParkMaster) et sur des mesures réelles, pas sur des images simulées.
- **Responsabilité** : l'aide au créneau reste une indication. Le conducteur manœuvre et regarde ses rétroviseurs, et l'app l'affiche.
- **Licences** : les mêmes règles que pour la chaîne de vision (YOLO11 AGPL-3.0, BDD100K non commercial).
