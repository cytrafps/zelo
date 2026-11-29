# Résultats des mesures sur le Pixel 9a

Chaque fichier CSV est une session de l'app, une ligne par seconde. Les seuils viennent du [plan de test](../../../docs/produit/vision/test-pixel9a.md).

## 29/11/2026 : GPU, mode caméra, 5 min

Test filmé sur l'écran d'un PC (vidéo de conduite YouTube), téléphone **sur batterie**. [CSV](2026-11-29-pixel9a-gpu-camera.csv)

| Mesure | Résultat | Seuil | Verdict |
|---|---|---|---|
| Cadence | médiane 17 images/s, jamais sous 11 | ≥ 10 | atteint |
| Inférence | médiane 33 ms, 95ᵉ centile 40 ms, pics à 55 ms | ≤ 40 ms (95ᵉ centile) | limite |
| État thermique | « aucun » pendant 5 min | au plus « modéré » sur 45 min | à confirmer sur 45 min |
| Batterie | −1 % en 5 min (environ −12 %/h), sans chargeur | −15 %/h au pire | atteint, à refaire en charge |

À retenir :
- **La préparation de l'image prenait 15 ms par image**, soit un quart du temps. Elle convertissait du 1280 × 720 et redimensionnait, alors que le modèle ne prend que du 640. Version suivante : l'analyse demande directement du 640 × 360 et ne recalcule pas les bandes grises.
- **La marge thermique d'Android monte régulièrement** : de 0,50 à 0,68 en 5 min, la valeur 1,0 annonçant un bridage sévère. Seul le test de 45 min, en charge, dira si elle se stabilise.

## 29/11/2026 : GPU, mode caméra, 5 min, préparation accélérée

Mêmes conditions, lancé juste après le premier test (téléphone déjà chaud). [CSV](2026-11-29-pixel9a-gpu-camera-v2.csv)

| Mesure | Résultat | Seuil | Verdict |
|---|---|---|---|
| Cadence | médiane **23 images/s** (+35 %), jamais sous 18 | ≥ 10 | atteint |
| Préparation | 6,8 ms au lieu de 15,3 | | |
| Inférence | médiane 32 ms, 95ᵉ centile 38 ms | ≤ 40 ms | atteint |
| État thermique | « léger » à partir de 4 min 06 ; marge de 0,67 à 0,81 | au plus « modéré » sur 45 min | à risque |
| Batterie | −2 % en 5 min, batterie à 37 °C, sans chargeur | −15 %/h au pire | à refaire en charge, sur une durée plus longue |

À retenir : **la vitesse n'est plus le problème, la chaleur l'est.** Le GPU travaille 74 % du temps pour sortir 23 images/s, alors que l'app en demande 10 à 15. Version suivante : un plafond de cadence (max, 15/s, 10/s) pour mesurer la chauffe à la charge réelle.

## 29/11/2026 : mode fichier, GPU puis « puce d'IA »

Vidéo d'exemple Udacity copiée sur le téléphone : 500 images en GPU, 646 en « puce d'IA ». CSV : [GPU](2026-11-29-pixel9a-gpu-fichier.csv), [puce d'IA](2026-11-29-pixel9a-npu-fichier.csv). Détections : [JSON](2026-11-29-pixel9a-npu-fichier.json).

| Mesure | GPU | « Puce d'IA » |
|---|---|---|
| Inférence, médiane | 32 ms | 40 ms, très régulière |
| Cadence | 6 images/s | 6 images/s |
| Véhicules du prototype PC retrouvés, tous | 63 % | 64 % |
| Véhicules du prototype PC retrouvés, à moins de 25 m | **100 %** (276 sur 276) | **99 %** |

À retenir :
- **La cadence de 6 images/s vient de la lecture de la vidéo** (`getFramesAtIndex`), pas du modèle. Le mode fichier sert à juger la détection, pas la vitesse.
- **À moins de 25 m, le téléphone voit tout ce que voit le prototype sur PC.** Ce sont les véhicules qui comptent pour les alertes. Les véhicules manqués sont lointains et petits : YOLO11n en 640 px, contre YOLO11s en 960 px sur le PC.
- **GPU et « puce d'IA » trouvent les mêmes objets** (95 % d'accord, confiance à 0,01 près).
- **La « puce d'IA » est en fait le processeur : c'est confirmé.** La même vidéo en mode « Processeur » ([CSV](2026-11-29-pixel9a-cpu-fichier.csv)) donne 40,7 ms de médiane, contre 40,6, et des détections identiques sur les 646 images communes. LiteRT se rabat sans le dire sur le processeur, faute de modèle compilé pour la puce Tensor G4. Le GPU reste le meilleur choix : 32 ms, contre 41 sur le processeur.

## La vraie puce d'IA du Pixel 9a : pas accessible

Pour passer par la puce d'IA (TPU) d'un Pixel, LiteRT demande un modèle compilé à l'avance avec le Google Tensor SDK. Ce SDK est en bêta, sur inscription, et ne prend en charge que les puces Tensor G5 (Pixel 10) et G6 (Pixel 11) ([documentation](https://developers.google.com/edge/litert/next/tensor-sdk), [notes de version](https://developers.google.com/edge/tensor-sdk/release-notes)). La Tensor G4 du Pixel 9a n'est pas prise en charge : la détection restera sur le GPU.
