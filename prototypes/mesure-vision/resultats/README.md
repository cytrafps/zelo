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
## 29/11/2026 : panneaux français (classifieurs entraînés par nous)

Données : jeu de Panoramax « classified_fr_road_signs » (licence Etalab 2.0) : 37 973 vignettes d'entraînement et 9 000 de validation, 258 types officiels plus des classes de fausses détections. Entraînés sur le processeur de la machine de travail (2 cœurs) à partir des poids ImageNet d'Ultralytics.

| Modèle | Entrée | Époques | Exactitude (validation) | Taille LiteRT |
|---|---|---|---|---|
| Général, 258 types (YOLO11n-cls) | 64 px | 15 | 85,2 % (top 5 : 97,6 %) | 7,5 Mo |
| Vitesses, 20 types B14 et B33 (YOLO11n-cls) | 96 px | 30 | 96,3 % | 6,3 Mo |

Par famille avec le modèle général : stop et cédez 91,7 %, sens interdit 88,3 %, travaux 85,0 %, limitations 69,5 %. Il reconnaît bien qu'un panneau est une limitation (92,7 %) mais confond les chiffres (50 lu 90, 30 lu 80) : d'où le second modèle, qui ne lit que les vitesses, en plus fine résolution.

En deux étages (général, puis vitesses s'il voit une limitation) :
- **90,0 % des limitations lues justes** sur les 1 113 de validation ;
- **97,2 % justes parmi les lectures sûres** (probabilité ≥ 0,6, soit 73 % des panneaux) : c'est le seuil de l'app, donc ce qui s'affiche ;
- **0,02 % des autres panneaux lus comme une limitation sûre** (1 sur 4 097).

Sur la capture de La Défense, le panneau 50 à moitié caché par l'étiquette de l'app est lu « 50 » à 0,56 : sous le seuil, donc pas affiché. Il faut des essais sur la route : la vraie limite sera la taille des panneaux dans l'image (quelques pixels au loin à l'ultra grand-angle).

## 29/11/2026 : seuils de départ de la visibilité

Mesurés sur une copie 160 × 90 de 30 images des trois vidéos (luminance de 0 à 255), et sur des versions simulées :

| Image | Luminosité moyenne | Contraste (écart-type) | Netteté (laplacien moyen) |
|---|---|---|---|
| Jour | 35 à 148 | 23 à 73 | 13 à 41 |
| Nuit (× 0,18) | 6 à 26 | 4 à 13 | 3 à 7 |
| Brouillard (voile gris à 65 %) | 122 à 162 | 8 à 26 | 5 à 14 |
| Flou (gaussien σ 6) | 35 à 148 | 22 à 70 | 5 à 13 |
| Pluie (voile et flou σ 3) | 64 à 143 | 16 à 50 | 7 à 19 |
| Captures de La Défense (écran filmé) | 107 à 109 | 47 à 53 | 31 à 34 |

Seuils retenus : nuit sous 30 de luminosité, contraste faible sous 20 avec une image claire, flou sous 11 de netteté. Les versions simulées ne remplacent pas une vraie nuit (phares, lampadaires, bruit du capteur) ni une vraie pluie (gouttes, essuie-glaces) : à recaler sur les trajets de référence.

## 29/11/2026 : lignes suivies dans l'image (TwinLiteNet et Ultra-Fast-Lane-Detection)

Retour du trajet sur la version 24 : en ville, les lignes partent vers la voie voisine dans les virages et se perdent sur les pointillés. Les masques de TwinLiteNet étaient pourtant justes sur les captures (pointillés et virage compris) : la faute venait de notre regroupement des pixels en « ligne gauche » et « ligne droite », fait au sol avec un réglage parfois faux. Deux remplaçants, à comparer sur la route avec le bouton « Lignes » :

- **TwinLiteNet, lignes suivies dans l'image** (`LignesImage.kt`) : on remonte l'image rangée par rangée en suivant chaque marquage et en prolongeant sa pente, un pointillé reste la même ligne ; notre voie est la paire de lignes autour du centre en bas de l'image. La deuxième sortie du modèle, la chaussée praticable, donne les **bords de la route**, même sans marquage. Un seul modèle de 1,9 Mo pour les deux.
- **Ultra-Fast-Lane-Detection** (MIT, ResNet18, CULane) : sort directement 4 lignes rangées de gauche à droite. Poids en entiers 8 bits : 43 Mo au lieu de 170, sorties quasi identiques (écart médian 0,4 px). Pas de bords de route.

Dans les deux cas, les lignes de notre voie passent ensuite par les mêmes contrôles au sol, le même lissage et le même auto-réglage. Deux lignes trouvées et validées :

| Vidéo | Variante | v2 (contraste) | TwinLiteNet, ancien regroupement | TwinLiteNet, suivi dans l'image | Ultra-Fast-Lane-Detection |
|---|---|---|---|---|---|
| Autoroute | normale | 100 % | 100 % | 100 % (saut p95 3,2 cm) | 100 % (3,7 cm) |
| Autoroute | caméra décalée | | | 72 % | 7 % |
| Autoroute | écran filmé | 100 % | 100 % | 100 % | 97 % |
| Autoroute, ombres | normale | 98 % | 95 % | 96 % | 100 % |
| Autoroute, ombres | caméra décalée | | | 97 % | 73 % |
| Autoroute, ombres | écran filmé | 96 % | 86 % | 86 % | 93 % |
| Montagne | normale | 73 % | 47 % | 52 % | 58 % |
| Montagne | caméra décalée | | | 38 % | 16 % |
| Montagne | écran filmé | 66 % | 44 % | 51 % | 41 % |

À retenir :
- **Les chiffres ne montrent pas le gain principal.** Le banc compte les images où deux lignes passent les contrôles, pas si ce sont les bonnes. Sur les planches et sur les trois captures de La Défense, les deux nouvelles méthodes donnent les lignes de notre voie, virages serrés compris ; les erreurs de côté disparaissent.
- **Sur les captures de La Défense, TwinLiteNet suivi dans l'image est le plus juste** (virage et pointillés compris), et ses bords de route suivent la chaussée. Ultra-Fast-Lane-Detection rate le virage.
- **TwinLiteNet résiste mieux à une caméra mal placée** (72 à 97 % contre 7 à 73 %) : Ultra-Fast-Lane-Detection dépend de la bande d'image qu'on lui donne, donc de l'horizon du réglage.
- **Les manques en montagne viennent de nos contrôles au sol** (courbure maximale, sol plat), pas des modèles.
- **L'affichage montre les lignes et les bords tels que le modèle les voit dans l'image** (vert : notre voie, bleu : voies voisines, jaune : bords). Il ne dépend plus du réglage du support ; les lignes au sol restent pour la vue 3D et les distances.
- **Coût sur le Pixel 9a : à mesurer** (colonne `voie_ms`). TwinLiteNet prenait 236 ms sur le processeur ; les deux modèles essaient maintenant le GPU d'abord (Ultra-Fast-Lane-Detection : environ 20 ms sur Pixel 8a d'après litert-community). L'app signale si le GPU refuse un modèle.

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
