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
