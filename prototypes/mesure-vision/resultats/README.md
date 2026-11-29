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
