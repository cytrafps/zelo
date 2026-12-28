# Vision embarquée (caméra et détection)

Module natif Kotlin qui regarde la route avec la caméra arrière et renvoie à l'app la liste des objets vus : voitures, camions, deux-roues, piétons, feux, panneaux stop, et les lignes de la voie. Voir l'[ADR 0013](../../../../docs/adr/0013-vision-embarquee.md) et l'[ADR 0014](../../../../docs/adr/0014-chaine-de-vision-native.md).

- **Rien ne sort du téléphone** : les images restent dans le module et ne sont jamais envoyées. Aucun aperçu vidéo n'est affiché, car le code de la route interdit de montrer une vidéo au conducteur en roulant (article R412-6-2). Le JavaScript ne reçoit que des objets, environ 1 Ko par image.
- **Chaîne** : caméra en 640 × 360 (ultra grand-angle si présent), YOLO11n sur le GPU via LiteRT, suivi d'une image à l'autre, position au sol, lignes de la voie.
- **Code commun** avec l'[app de mesure](../../../../prototypes/mesure-vision/README.md) : `Detecteur`, `Suivi`, `Voie` et `Camera` en viennent, mais **les deux ont divergé** (état au 30/11/2026). Le prototype a en plus les lignes par TwinLiteNet et UFLD, la visibilité, les panneaux et les feux, le réglage du support, la mémoire de la route et le journal ; ici, `Voie.kt` ne garde que l'analyse de contraste et `Detecteur.kt` filtre encore les « stops ». Une correction faite dans l'un doit être reportée dans l'autre, en attendant de réunir les deux.

## Utiliser

```ts
import { demanderPermission, demarrer, arreter, onAnalyse, regler } from '../../modules/zelo-vision';

if (await demanderPermission()) {
  const abonnement = onAnalyse(({ objets, voie, ms }) => { /* mettre à jour la vue 3D */ });
  await demarrer({ cadence: 15 });   // 15 images/s : assez pour la vue, sans chauffer le téléphone
  // …
  arreter();
  abonnement?.remove();
}
```

`regler()` prend les constantes de la caméra données par l'écran de réglage du support : hauteur, horizon, point de fuite, capot. Sans réglage, le module part des constantes de la vidéo d'exemple et l'auto-réglage des lignes de la voie les corrige sur route droite (horizon, point de fuite, hauteur), en une dizaine de secondes. La focale reste celle par défaut, donc les distances restent approximatives sans réglage.

## Vue route 3D

```tsx
import { VueRoute3D } from '../../modules/zelo-vision';

<VueRoute3D style={StyleSheet.absoluteFill} />   // s'anime dès que la vision tourne
```

Rendue en natif par Filament ([ADR 0015](../../../../docs/adr/0015-vue-3d-filament-native.md)), dans le style de la [maquette du mode caméra](../../../../docs/maquettes/mode-camera.html) : notre voiture, la route, les lignes de la voie détectées, et les véhicules, deux-roues et piétons placés au sol et lissés entre deux analyses. Elle lit la vision directement en Kotlin : rien ne passe par le JavaScript. Écran de démonstration : `zelo://vue-3d`.

Les modèles 3D (`android/src/main/assets/zelo3d`) sont générés depuis la maquette :

```sh
python outils/modeles3d.py android/src/main/assets/zelo3d
```

Dans le guidage (#129, maquette [guidage-camera](../../../../docs/maquettes/guidage-camera.html)), la vue remplace la carte quand le conducteur choisit « Vue caméra ». `guider(metres, sens)` lui donne la distance du prochain virage et son sens : le trajet bleu suit notre voie et tourne au virage à moins de 60 m (`Scene3D.chemin`). `guider(null)` l'efface.

## Le modèle

Le modèle n'est pas versionné : il est trop lourd et l'export d'Ultralytics n'est pas reproductible (deux exports donnent deux empreintes). Les fichiers de référence sont dans la release `modeles-vision-v1`, avec leurs empreintes figées dans `scripts/modeles-vision.sh`. EAS lance ce script avant chaque build (`eas-build-pre-install`), la CI aussi, et le job `taille-apk` échoue si un modèle manque dans l'APK (#294).

```sh
npm run vision:telecharger   # les modèles de la release, empreintes vérifiées
npm run vision:modele        # ou un nouvel export local (Python 3.12), pour essayer un autre modèle
```

Sans modèle, `demarrer()` déclenche l'événement `onErreur` et l'app continue sans vision.

## Mesures sur le Pixel 9a

Le détail est dans les [résultats](../../../../prototypes/mesure-vision/resultats/README.md) :
- **23 images/s** sans plafond, avec une inférence de 38 ms au 95ᵉ centile ;
- **100 %** des véhicules à moins de 25 m retrouvés par rapport au prototype sur ordinateur ;
- **chauffe sur 45 min** : encore à mesurer.

## Limites

- **Android seulement** pour la version 1. iOS aura un module Swift (Core ML) avec la même interface.
- **Pas de puce d'IA** : le Google Tensor SDK ne prend en charge que les puces Tensor G5 et G6 (Pixel 10 et 11), pas la Tensor G4 du Pixel 9a. La détection tourne donc sur le GPU.
