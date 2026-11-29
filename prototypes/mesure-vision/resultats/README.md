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

## 29/11/2026 : lignes de la voie, version fiabilisée

Banc d'essai `outils/evaluer_voie.py`, une image sur deux en 640 × 360, sur trois vidéos publiques Udacity (licence MIT) : autoroute, autoroute avec revêtements contrastés et ombres, route de montagne sinueuse. La variante « écran filmé » simule le test fait sur le Pixel : contraste écrasé, flou, bruit.

| Vidéo | Variante | Deux lignes, v1 | Deux lignes, v2 | Saut au 95ᵉ centile, v1 | Saut au 95ᵉ centile, v2 |
|---|---|---|---|---|---|
| Autoroute | normale | 99 % | **100 %** | 5,0 cm | **3,3 cm** |
| Autoroute | écran filmé | **0 %** | **100 %** | | 3,6 cm |
| Autoroute, ombres | normale | 78 % | **98 %** | 23 cm | **3,2 cm** |
| Autoroute, ombres | écran filmé | **0 %** | **96 %** | | 4,6 cm |
| Montagne | normale | 87 % | 73 % | **103 cm** | **9,7 cm** |
| Montagne | écran filmé | 0 % | 66 % | | 8,6 cm |

(Saut : déplacement d'une ligne à 10 m entre deux images. La v1 trouvait souvent « deux lignes » en montagne, mais fausses : sauts d'un mètre.)

À retenir :
- **La v1 ne voyait rien sur un écran filmé.** Elle exigeait un blanc très lumineux (L ≥ 195), qu'un écran filmé n'atteint pas. La v2 compare chaque pixel à ses voisins, à la largeur d'une ligne : elle ne dépend plus de la luminosité absolue.
- **Les lignes ne sautent plus.** Il y a maintenant un suivi d'une image à l'autre, des contrôles de cohérence (largeur de voie, parallélisme, courbure) et un lissage.
- **Auto-réglage** : avec une caméra volontairement décalée, l'horizon et le point de fuite convergent vers les vraies valeurs en 8 s environ de ligne droite. La hauteur de la caméra s'en déduit, avec une voie standard de 3,5 m.
- **Coût** : environ 0,7 ms par image sur un processeur de serveur, en JVM.
- **Limite** : les virages serrés (route de montagne). Le modèle de sol plat avec un polynôme de degré 2 décroche quand la ligne sort du champ.
## 29/11/2026 : lignes de la voie par Ultra-Fast-Lane-Detection

Retour du trajet sur la version 24 : en ville, les lignes de TwinLiteNet partent vers la voie voisine dans les virages et se perdent sur les pointillés. La cause est le regroupement des pixels en « ligne gauche » et « ligne droite », fait par notre code. Ultra-Fast-Lane-Detection (MIT, ResNet18, CULane) sort directement jusqu'à 4 lignes rangées de gauche à droite : il n'y a plus rien à regrouper, et une ligne pointillée reste une seule ligne. Poids passés en entiers 8 bits : 43 Mo au lieu de 170, sorties quasi identiques (écart médian 0,4 px).

Même banc d'essai, mêmes contrôles et même lissage (deux lignes trouvées et validées au sol) :

| Vidéo | Variante | v2 (contraste) | TwinLiteNet | Ultra-Fast-Lane-Detection |
|---|---|---|---|---|
| Autoroute | normale | 100 % | 100 % | 100 % (saut p95 3,7 cm) |
| Autoroute | écran filmé | 100 % | 100 % | 97 % |
| Autoroute, ombres | normale | 98 % | 95 % | 100 % |
| Autoroute, ombres | écran filmé | 96 % | 86 % | 93 % |
| Montagne | normale | 73 % | 47 % | 58 % |
| Montagne | écran filmé | 66 % | 44 % | 41 % |

À retenir :
- **Les chiffres ne montrent pas le gain principal.** Le banc compte les images où deux lignes passent les contrôles, pas si ce sont les bonnes. Sur les planches, les lignes d'Ultra-Fast-Lane-Detection sont celles de notre voie, y compris dans les virages serrés de montagne ; les erreurs de côté de TwinLiteNet disparaissent.
- **Les manques en montagne viennent de nos contrôles au sol** (courbure maximale, polynôme de degré 2 sur sol plat), pas du modèle, qui trouve les lignes dans 75 % des images du même échantillon.
- **Sur les captures de La Défense filmées sur écran**, le résultat est moins net : le modèle voit les bords de route dans un virage, mais rate parfois notre voie. À juger sur un vrai trajet, caméra sur la route.
- **L'affichage montre maintenant les lignes telles que le modèle les voit dans l'image** (vert : notre voie, bleu : voies voisines ou bords). Il ne dépend plus du réglage du support ; les lignes au sol restent pour la vue 3D et les distances.
- **L'auto-réglage** travaille aussi avec ces points (tolérance adaptée à leur grille de 4 px) : il retrouve l'horizon de la caméra décalée (345 px pour 340 attendus).
- **Coût attendu : environ 20 ms sur le GPU** (mesure de litert-community sur Pixel 8a), contre 236 ms pour TwinLiteNet sur le processeur du Pixel 9a. À confirmer avec la colonne `voie_ms`.

## 29/11/2026 : lignes de la voie par segmentation (TwinLiteNet)

Même banc d'essai, mais les points des lignes viennent du modèle TwinLiteNet (tête « lignes », 1,9 Mo, 109 ms par image sur 2 cœurs de serveur) au lieu de l'analyse de contraste. Le suivi, les contrôles et le lissage sont inchangés.

| Vidéo | Variante | Deux lignes, v2 | Deux lignes, modèle | Saut 95ᵉ centile, v2 | Saut 95ᵉ centile, modèle |
|---|---|---|---|---|---|
| Autoroute | normale | 100 % | 100 % | 3,3 cm | 2,9 cm |
| Autoroute | écran filmé | 100 % | 100 % | 3,6 cm | 3,0 cm |
| Autoroute, ombres | normale | 98 % | 95 % | 3,2 cm | 3,2 cm |
| Autoroute, ombres | écran filmé | 96 % | 86 % | 4,6 cm | 3,5 cm |
| Montagne | normale | 73 % | 47 % | 9,7 cm | 6,0 cm |
| Montagne | écran filmé | 66 % | 44 % | 8,6 cm | 6,0 cm |

À retenir :
- **Sur autoroute, les deux se valent.** Le modèle est un peu plus stable, l'analyse de contraste trouve un peu plus souvent les deux lignes.
- **En montagne, le modèle trouve moins de lignes, mais plus justes.** Les manques sont les virages serrés : la même limite de géométrie (sol plat, degré 2) que la v2.
- **Ce banc n'a pas de ville.** C'est là que la v2 échoue (passages piétons, bordures, sur les captures de La Défense) et que le modèle reste juste. Le test qui compte est un trajet en ville sur le Pixel, bouton « Voie IA » activé puis désactivé.
- **Coût sur le téléphone : à mesurer** (colonne `voie_ms`). Le modèle tourne sur le processeur pendant que YOLO occupe le GPU.

## La vraie puce d'IA du Pixel 9a : pas accessible

Pour passer par la puce d'IA (TPU) d'un Pixel, LiteRT demande un modèle compilé à l'avance avec le Google Tensor SDK. Ce SDK est en bêta, sur inscription, et ne prend en charge que les puces Tensor G5 (Pixel 10) et G6 (Pixel 11) ([documentation](https://developers.google.com/edge/litert/next/tensor-sdk), [notes de version](https://developers.google.com/edge/tensor-sdk/release-notes)). La Tensor G4 du Pixel 9a n'est pas prise en charge : la détection restera sur le GPU.
