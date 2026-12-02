# 0014. Caméra et détection en code natif, l'interface en React Native

Statut : Proposée
Date : 2026-11-29

## Contexte

La vision embarquée ([0013](0013-vision-embarquee.md)) doit tenir au moins 10 images/s sur le Pixel 9a, avec une inférence de 40 ms au plus et une chauffe au plus « modérée » ([plan de test](../produit/vision/test-pixel9a.md)). Le prototype sur ordinateur atteint 2,9 images/s sur processeur, sans puce d'IA.

Par image, presque tout le temps passe dans le réseau de neurones. Ce calcul tourne déjà en code natif dans le moteur d'inférence (LiteRT, ex-TensorFlow Lite) et sur l'accélérateur du téléphone. Le langage du code autour (Kotlin, Rust, Go, C++) change peu de chose. Ce qui compte :

- **L'accélérateur** : le GPU ou la puce d'IA plutôt que le processeur, soit un gain de 3 à 10 fois.
- **Le modèle** : YOLO11 en version « nano », quantifié, en entrée de 640 px.
- **Les copies d'images** : en React Native, faire passer chaque image par JavaScript coûte plus cher que l'inférence elle-même.

## Décision

1. **La caméra et la détection sont un module natif Kotlin**, intégré à l'app Expo par l'API des modules Expo. Il assure la capture (CameraX), le redimensionnement, l'inférence LiteRT sur GPU ou NPU (repli sur le processeur), le suivi des objets entre deux images et la projection au sol.
2. **Le JavaScript ne reçoit que la liste des objets** : type, position au sol, vitesse, identifiant de suivi. Cela représente environ 1 Ko par image, jamais de pixels.
3. **La vue 3D est rendue en natif** par Filament, pas dans une WebView. La maquette three.js reste l'outil de conception. Précisé par l'[ADR 0015](0015-vue-3d-filament-native.md) : Filament est appelé en Kotlin, dans le module de vision.
4. **Go reste côté serveur**, pour recevoir les événements. Il n'est pas embarqué dans l'app.
5. **Rust n'est pas retenu pour l'instant.** Il pourra servir plus tard à un code commun Android et iOS qui signe les événements anonymes, si les deux plateformes le justifient.
6. **Avant d'intégrer le module**, une app Android autonome ([`prototypes/mesure-vision`](../../prototypes/mesure-vision/README.md)) mesure la chaîne sur le Pixel 9a. Son code de capture et d'inférence sera repris tel quel dans le module Expo.

## Conséquences

- **Mesure avant de construire** : la décision « caméra ou pas » ([plan de test](../produit/vision/test-pixel9a.md)) se prend avec les chiffres de l'app de mesure, accélérateur par accélérateur.
- **Deux langages côté mobile** : Kotlin pour la vision, TypeScript pour l'interface. La frontière est une seule interface étroite : démarrer, arrêter, recevoir les objets.
- **iOS demandera son propre module** (Swift, Core ML), avec la même interface. Il n'est pas prévu dans la version 1.
- **Licence du modèle** : YOLO11 (Ultralytics) est sous AGPL-3.0, sans problème pour le projet d'école. Avant toute publication de l'app, il faudra une licence commerciale ou un modèle sous licence permissive.

## Mise à jour du 2 décembre 2026 : pas de puce d'IA sur le Pixel

Sur les Pixel, le service EdgeTPU de Google refuse la compilation sur l'appareil pour les apps qui ne sont pas sur sa liste ([LiteRT #11251](https://github.com/google-ai-edge/litert/issues/11251) ; constaté aussi par [Ultralytics](https://docs.ultralytics.com/integrations/litert), dont les mesures sur Pixel n'ont pas de colonne « puce d'IA »). Et `CompiledModel.Options(Accelerator.NPU)` ajoute de lui-même le processeur : le modèle se charge sans erreur et tourne sur le processeur.

- **App** : le mode puce d'IA est retiré du module `zelo-vision`. Il n'était pas joignable (le module ne propose que `cpu` et `gpu`). La chaîne tourne sur le **GPU**.
- **Zelo Mesure** : la puce d'IA est demandée avec `Options(NPU, NONE)`, qui lève une exception si un seul calcul doit sortir de la puce. Dans ce cas, le modèle passe sur le GPU, l'app le dit, et le journal porte le nom de l'accélérateur réellement utilisé. Les journaux « npu » enregistrés avant ce changement sont en réalité des mesures sur processeur.

