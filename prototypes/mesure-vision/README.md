# App de mesure : la détection tient-elle sur le Pixel 9a ?

Une app Android autonome qui fait tourner la détection (YOLO11n, LiteRT) sur le téléphone. Elle enregistre ce que demande le [plan de test](../../docs/produit/vision/test-pixel9a.md) : images par seconde, temps d'inférence, état thermique, batterie. Son code de capture et d'inférence sera repris dans le module natif de l'app Expo ([ADR 0014](../../docs/adr/0014-chaine-de-vision-native.md)).

## Installer

1. Ouvre les [**préversions** du dépôt](https://github.com/cytrafps/zelo/releases) : la plus récente « App de mesure vision » contient l'APK. Chaque changement de l'app sur `main` en publie une nouvelle.
2. Télécharge `zelo-mesure-<n>.apk` depuis le téléphone, ouvre-le et autorise l'installation depuis cette source.

Pour une PR pas encore fusionnée, l'APK est dans l'onglet **Actions**, dans l'artefact `zelo-mesure-apk` du passage **Mesure vision**.

## Mesurer

L'app tourne en paysage. En bas, choisis un mode, une accélération et, en mode caméra, une cadence maximale (15/s par défaut, la cible de l'app), puis **Démarrer**.

| Mode | Ce qu'il mesure | Comment |
|---|---|---|
| Caméra | Toute la chaîne réelle : capture, conversion, inférence | Pointe le téléphone vers la route, ou vers un écran qui passe une vidéo de conduite en plein écran |
| Fichier | La qualité de détection, sans les reflets d'un écran filmé | Choisis une vidéo copiée sur le téléphone : elle est lue image par image |

| Accélération | Modèle |
|---|---|
| Processeur | INT8, 3 Mo |
| GPU | float32, 10 Mo (calcul en float16 sur le GPU) |
| Puce d'IA | INT8. Sur les Pixel, le service EdgeTPU de Google refuse les apps hors de sa liste ([LiteRT #11251](https://github.com/google-ai-edge/litert/issues/11251)) : avant, le modèle tournait alors en silence sur le processeur, et la mesure « npu » était fausse. Désormais l'app le dit (« Puce d'IA refusée par ce téléphone ») et bascule sur le GPU ; le journal est nommé d'après l'accélérateur réellement utilisé |

Le panneau en haut se met à jour chaque seconde :

- **images/s** : la cadence de bout en bout. En mode fichier, elle inclut la lecture de la vidéo.
- **inférence** : la médiane et le 95ᵉ centile, en millisecondes. Le temps de copie de la sortie du modèle est compté dedans.
- **prép.** : le redimensionnement de l'image avant le modèle. **post** : le tri des détections.
- **voie** : le calcul des lignes de la voie. Les lignes s'affichent en vert sur l'image. La géométrie de la caméra (horizon, point de fuite, hauteur) se règle seule sur les portions droites : compte une dizaine de secondes de ligne droite avant des distances justes.
- **L'état thermique** d'Android, ainsi que le niveau et la température de la batterie.

À l'arrêt, l'app affiche le bilan de la session. **Envoyer** partage les fichiers : le CSV (une ligne par seconde) et, en mode fichier, un `det.json`.

Pour le test des seuils : 30 min en mode caméra, téléphone en charge, une fois par accélération.

### Chauffe : la cadence « Auto »

Sur le Pixel 9a, la marge thermique monte de 0,67 à 0,81 en 4 min à 15 images/s ([résultats](resultats/README.md)). La cadence **Auto** part de 15/s et descend par paliers avant qu'Android ne bride le téléphone :

| Marge thermique d'Android | Plafond |
|---|---|
| moins de 0,60 | 15/s |
| 0,60 à 0,75 | 10/s |
| 0,75 à 0,90 | 6/s |
| 0,90 et plus | 4/s |

- La cadence remonte seulement quand la marge est passée 0,05 sous le seuil : elle ne fait pas le yoyo autour d'une limite.
- En Auto seulement, l'app passe aussi à Android la durée réelle de chaque image (indice de performance ADPF, Android 12+). Android peut alors tenir des fréquences stables plutôt que monter en pic et chauffer. Les cadences fixes restent ainsi comparables aux mesures déjà faites.
- Le plafond s'affiche dans le panneau, et le CSV l'écrit dans la colonne `plafond_images_s`.
- À comparer : 45 min en 15/s, puis 45 min en Auto, avec le même trajet ou la même vidéo, et le téléphone en charge.

### Nuit : « Basse lumière »

**Basse lumière** demande le mode Low Light Boost d'Android 15 : l'exposition éclaircit le flux en continu dans le noir, et la cadence peut tomber vers 10 images/s.
- L'app ne l'active que si la caméra arrière le propose.
- Elle relit son état sur chaque image : `actif`, `inactif` (assez de lumière), `refuse` (configuration de caméra incompatible) ou `non_supporte`.
- L'état est écrit dans la colonne `basse_lumiere`, et le nom du fichier se termine par `-bl`.
- Quand l'image est éclaircie, le panneau l'écrit : Zelo ne cache jamais ce qu'il fait à l'image.
- À comparer de nuit, sur le même trajet, avec et sans : `lignes_pct`, `visibilite` et images/s.

## Mémoire de la route

En mode caméra, l'app demande la position. Elle garde alors les lignes de la voie vues par bonne visibilité, sur le téléphone seulement ([ADR 0018](../../docs/adr/0018-memoire-de-la-route.md)), et les relit aux passages suivants. Ces lignes ne s'affichent pas encore (#150) : pour l'instant, on mesure.

- **Il faut deux passages par beau temps** sur la même route, dans le même sens, à plus de 15 km/h. Une ligne vue une seule fois n'est jamais relue.
- **Le GPS ne place jamais une ligne.** Il dit seulement où chercher dans la mémoire, car il se trompe de plusieurs mètres. La mémoire est ensuite recalée sur ce que la caméra voit encore de près (6 à 12 m), puis contrôlée jusqu'à 20 m. Sans aucune ligne vue, rien n'est relu.
- **La caméra gagne** : si elle voit autre chose que la mémoire pendant plusieurs images (travaux, nouveau marquage), ce tronçon est oublié, puis réappris.
- Une ligne de plus de 30 jours n'est plus relue, ni une ligne décalée de plus de 30 cm (seuils S et A du [plan de test](../../docs/produit/vision/test-pixel9a.md)).

Le panneau affiche le nombre de points gardés, la part des images où la mémoire est relue, et l'écart avec ce que voit la caméra. Le CSV ajoute `gps_precision_m`, `memoire_points`, `memoire_relue_pct` et `memoire_ecart_p95_cm`. Par beau temps, `memoire_ecart_p95_cm` est la mesure du seuil S. **Effacer la mémoire** oublie tout.

## Serveur : météo et route d'après la carte

Pour recaler les seuils de visibilité sur la vraie météo (#140), et comparer les voies vues aux voies de la carte (#141). **Désactivé par défaut** : sans adresse, aucune position ne quitte le téléphone.

- **Serveur** : l'adresse de l'API Zelo, par exemple `http://192.168.1.88:8080`. Le téléphone doit pouvoir la joindre depuis la voiture : la VM 101 n'est joignable que du réseau de la maison, il faut donc un tunnel ou un VPN (Tailscale…) tant que #237 n'a pas publié l'API.
- Pendant une mesure en caméra, l'app appelle toutes les 5 s :
  - `POST /v1/road` avec les points GPS sûrs des 15 dernières secondes (précision sous 15 m, plus de 15 km/h) ;
  - `GET /v1/conditions` avec la position arrondie à 0,01°, toutes les 5 min ou après environ 2 km.
- Le serveur ne garde aucune des deux. La carte de la production ne couvre que la Marne : ailleurs, le panneau affiche « hors de la carte ».
- Le panneau affiche le temps (« brouillard, nuit · visibilité 420 m ») et la route (« 2 voies (primary), il y a 3 s »).
- Le CSV ajoute `meteo_code` (code WMO), `meteo_visibilite_m`, `meteo_libelles` (`brouillard|neige|pluie|nuit`), `route_voies`, `route_classe` et `route_age_s` (âge de la dernière réponse de la carte). Les cases restent vides quand le serveur n'a rien dit.
- À exploiter : `visibilite` et `lignes_pct` selon `meteo_libelles` pour les seuils de `Visibilite.kt`, et `route_voies` sur les tronçons où la caméra perd les lignes.

## Comparer avec le prototype sur ordinateur

Le `det.json` du mode fichier a le format de [`prototypes/vision`](../vision/README.md). Sur la vidéo d'exemple Udacity, la comparaison est directe :

```sh
python ../vision/build.py mesure-….json ../vision/travail/clip.mp4
```

Les lignes de la voie y figurent aussi : elles sont calculées sur le téléphone.

## Banc d'essai des lignes de la voie

`outils/evaluer_voie.py` fait tourner le code Kotlin de l'app (`Voie.kt`) sur des vidéos, sur ordinateur, via un test JVM. Il donne le taux de lignes trouvées, la stabilité d'une image à l'autre et la largeur de voie mesurée. Avec `--variantes`, il teste aussi une caméra décalée (pour l'auto-réglage) et un « écran filmé ». Avec `--planches`, il produit des images annotées.

```sh
python outils/evaluer_voie.py video.mp4 --variantes --planches planches/
```

Avec `--voies chemin/ufld_culane.tflite`, les lignes viennent d'Ultra-Fast-Lane-Detection, comme dans l'app ; avec `--modele chemin/twinlite_route_lignes.tflite`, de TwinLiteNet, suivies dans l'image. `./modele.sh` exporte ce modèle dans les assets de l'app.

### Régler (support)

À faire une fois par voiture, à l'arrêt, téléphone en place derrière le rétroviseur. Sans ce réglage, l'app suppose la caméra de la vidéo d'exemple : les distances en mode caméra sont fausses, l'objectif grand-angle du téléphone étant bien plus large.
- **Focale** : lue sur l'objectif (focale et taille du capteur données par Camera2, multipliées par le zoom grand-angle).
- **Horizon** : calculé d'après l'inclinaison du téléphone (capteur de gravité). La ligne se déplace à la main si besoin.
- **Capot** : la ligne du bas, à placer sur le bord du capot.
- **Téléphone droit** : le roulis s'affiche ; sous 2°, c'est bon.

Le réglage est gardé, et l'auto-réglage (horizon, point de fuite, hauteur de la caméra) l'affine à chaque session.

### 3D

Bouton « 3D » : la vue route 3D de l'app Zelo remplace l'image, en mode Caméra comme en mode Fichier. Notre voiture, la route, les lignes détectées, et les véhicules, deux-roues et piétons placés au sol d'après le réglage du support. C'est le même code que le module `zelo-vision` (`Scene3D.kt`, `Vue3D.kt`, modèles `assets/zelo3d`), copié ici pour pouvoir l'essayer sur le téléphone sans development build. En caméra, la vidéo n'est pas captée pour l'affichage : seule l'analyse tourne. Faire « Régler » avant, sinon les distances sont fausses.

### Panneaux et feux

- **Feux** : la couleur allumée (rouge, orange, vert) est lue dans la boîte du feu et écrite sur l'étiquette.
- **Panneaux** : un classifieur entraîné par nous sur les 66 000 panneaux français de Panoramax (licence Etalab 2.0, 258 types officiels) lit le type de chaque panneau rond que YOLO prend pour un stop : limitations, stops, sens interdits. Quand il voit une limitation, un second classifieur, dédié aux vitesses et en plus fine résolution, lit le chiffre. Une limitation lue sur deux images en une seconde s'affiche en haut à droite et tient jusqu'au prochain panneau qui la change ; les panneaux croisés récemment (stop, cédez le passage, travaux…) s'affichent dessous.
- **Tous les panneaux** viendront avec le détecteur de panneaux, entraîné sur GPU (ADR 0017).

Entraînement : `entrainement/classifieur_panneaux.py` et `entrainement/classifieur_vitesses.py` (processeur ou GPU), `entrainement/detecteur_panneaux.py` (GPU), ou les deux dans `entrainement/panneaux.ipynb` sur Colab. Les modèles vont dans une release `modeles-panneaux-v1` du dépôt ; `panneaux.sh` les y prend et vérifie leurs empreintes. Sans eux, l'app lit seulement la couleur des feux.

### Visibilité

À chaque image, l'app mesure sur une petite copie (160 × 90) la luminosité, le contraste et la netteté, et suit la part des images où les deux lignes de notre voie sont validées, sur environ 2 s. Elle en tire un niveau, affiché sous les chiffres et écrit dans le journal (colonnes `luminosite`, `contraste`, `nettete`, `lignes_pct`, `visibilite`) :
- **bonne** ;
- **réduite**, avec la raison : nuit, contraste faible (brouillard ?), image floue (pluie ?), lignes perdues ;
- **faible** : lignes perdues, ou lignes incertaines avec une image dégradée.

Moins on voit, plus les lignes à l'écran s'effacent ; au niveau faible, la vue 3D garde une route par défaut au lieu de lignes peu sûres. Les seuils de départ viennent des vidéos du banc d'essai et de leurs versions assombries, voilées et floutées : à recaler sur les trajets de nuit et sous la pluie (ticket #123).

### Lignes

Bouton « Lignes », trois choix, pour comparer sur la route :
- **TwinLiteNet** (par défaut, licence MIT, 1,9 Mo) : les marquages et la chaussée pixel par pixel. `LignesImage.kt` suit chaque marquage dans l'image en remontant rangée par rangée (un pointillé reste une seule ligne) et prend la paire autour du centre comme notre voie. La chaussée donne les bords de la route, même sans marquage.
- **UFLD** (Ultra-Fast-Lane-Detection, licence MIT, ResNet18 entraîné sur CULane, 43 Mo) : 4 lignes rangées de gauche à droite, sans bords. Il reçoit une bande de l'image placée autour de l'horizon du réglage.
- **Contraste** : l'analyse de contraste, sans modèle.

À l'écran : vert pour notre voie, bleu pour les voies voisines, jaune pour les bords, tels que le modèle les voit dans l'image. Les lignes de notre voie passent ensuite par les mêmes contrôles, le même lissage et le même auto-réglage, pour la vue 3D et les distances. Les modèles tournent sur un fil à part, sur le GPU s'il les accepte (l'app signale le cas contraire). La colonne `voie_ms` du journal donne leur temps.

## Construire soi-même

```sh
./modele.sh                    # exporte les deux modèles dans app/src/main/assets (Python 3.12)
gradle assembleRelease         # Gradle 8.14, JDK 17+, SDK Android 36
```

L'APK sort dans `app/build/outputs/apk/release/`. Il est signé avec la clé de débogage : c'est un outil de mesure, il n'est pas destiné au Play Store.

## Licences

- YOLO11 (Ultralytics) : licence AGPL-3.0, voir l'[ADR 0014](../../docs/adr/0014-chaine-de-vision-native.md).
- LiteRT : licence Apache 2.0.
