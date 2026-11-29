# 0015. Vue 3D : Filament appelé en Kotlin, dans le module de vision

Statut : Proposée
Date : 2026-11-29

## Contexte

L'[ADR 0014](0014-chaine-de-vision-native.md) prévoit une vue 3D rendue en natif par Filament, via la bibliothèque react-native-filament. Au moment de l'intégrer :

- react-native-filament demande react-native-worklets-core (Margelo), alors que l'app utilise déjà react-native-worklets (Software Mansion, pour Reanimated). Ce seraient deux moteurs de worklets dans la même app.
- La scène se déduit entièrement de la vision : positions au sol, lignes de la voie. Passer par le JavaScript ajouterait un aller-retour par image pour des données qui naissent et finissent en Kotlin.

## Décision

1. **La vue 3D est une vue native du module `zelo-vision`** (`Vue3D`), qui appelle Filament directement en Kotlin (`filament-android` et `gltfio-android`, de Google).
2. **Elle lit la vision sans passer par le JavaScript** (`Scene3D.partagee`). Le JavaScript place seulement la vue à l'écran et démarre ou arrête la vision.
3. **Les modèles 3D sont des fichiers glTF générés** par `outils/modeles3d.py` d'après la maquette three.js (formes simples, matériaux PBR standard). Ils s'affichent avec les matériaux tout prêts de gltfio, sans compilateur de matériaux à installer.
4. **Le calcul de la scène est séparé du rendu** (`Scene3D`, sans Android) et testé sur JVM : lissage des positions, orientation selon la voie, bandes de route.

## Conséquences

- **Un seul moteur de worklets** dans l'app, et pas de dépendance JavaScript en plus.
- **iOS** devra reprendre la vue dans son propre module (Filament existe aussi sur iOS, en C++ et Swift), avec la même interface : une vue sans propriété.
- **Taille** : Filament et gltfio ajoutent quelques Mo par architecture à l'APK.
- **La maquette three.js reste l'outil de conception.** Un changement de style se fait d'abord dans la maquette, puis dans le générateur de modèles et dans `Vue3D`.
