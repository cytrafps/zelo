# Version épurée : revue de l'app et jury simulé

Maquette : `docs/maquettes/epure.html`. Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

**Ce que cette revue corrige dans notre méthode.** Le 21/12/2026, Luka a utilisé l'APK sur son Pixel 9a pour la première fois. En quelques minutes, il a relevé neuf défauts sur des écrans que le jury simulé notait 18 / 20. Les notes simulées étaient trop hautes : elles jugeaient chaque ajout seul, jamais leur somme à l'écran. Un vrai essai passe désormais avant une note simulée.

Vu pour cette revue : le code des écrans d'accueil, de trajet et de signalement, le premier écran de 16 maquettes, et les 23 objets 3D. Pas vus : l'app elle-même (aucune capture) et chaque état de chaque maquette.

## Notes

| | Note / 20 | Pourquoi |
|---|---:|---|
| **App installée** | **10** | Fonctions solides, écrans trop chargés |
| Trajet (aperçu) | 7 | Jusqu'à six menus et trois boutons « Y aller » ; relais imposé ; deux durées pour une route |
| Carburant sur la carte | 9 | S'impose à l'ouverture, prix absents tant qu'on ne zoome pas |
| Signaler | 11 | Un appui suffit, mais il faut faire glisser la feuille pour tout voir |
| Accueil | 12 | Bonne base, encombrée par la catégorie restée allumée |
| **Maquettes** | **14** | Plus épurées que l'app, qui s'en est éloignée |
| Recherche | 16 | Deux lignes par résultat, rien de trop |
| Guidage | 15,5 | Une consigne, une heure, une carte |
| Arrivée | 15 | Une action par écran |
| Aperçu V14 | 13 | Un seul bouton, mais encore cinq blocs |
| Signaler | 13 | Dessiné sur un fond vide : le défaut de hauteur ne se voyait pas |
| Prix sur la carte | 12 | Carte dessinée à la main : le problème de zoom ne se voyait pas |
| **3D** | **14** | |
| Rues et bâtiments | 15 | Vraies formes et vraies hauteurs (IGN) ; la nuit manque de contraste |
| Objets de signalement | 14 | Même lumière, même angle ; mais accident et bouchon trop petits, verglas et brouillard peu lisibles |
| Mode caméra | 13 | Belle idée, données fictives, pas livré |

## Qualités

1. Un style tenu partout : un seul bleu, une seule police, une lumière 3D commune.
2. De vraies données : itinéraires, prix, bâtiments.
3. Des fonctions absentes de Waze : hauteur des parkings, bornes vérifiées, coût du trajet.

## Défauts, et ce que fait la version épurée

| Défaut | Correction |
|---|---|
| Carburant affiché sans le demander | Carte vide à l'ouverture ; trois boutons qui s'allument et s'éteignent |
| « Pour ton plein » dans le menu | N'existe que si « Carburant » est allumé |
| Relais et transport par défaut | Trajet direct en voiture (PR #393) |
| 19 min sur la carte, 29 min dans la liste | Temps total partout (PR #393) |
| Trop d'informations sur le trajet | Un temps, une arrivée, « Partir », « Options » |
| Tracé peu lisible | Trait plus large, contour bleu foncé, autres routes en bleu pâle, noms par-dessus, autoroutes teintées |
| Prix visibles seulement en zoomant | Prix dès la vue de la ville ; en cas de gêne, le moins cher gagne |
| Signaler demande de glisser | Neuf cases visibles d'un coup, sans second niveau |
| Objets 3D de tailles inégales | Recadrés à la même place dans leur case |

## V1 : 16 / 20 (simulé)

Par profil : petits budgets 15 · 70 ans et plus 17 · conducteurs électriques 14,5 · grands rouleurs 16,5 · designers 16 · accessibilité 15.

Ce qui manque pour aller plus haut :
1. Un essai en conduite réelle. Aucune note ne le remplace.
2. Le thème sombre, l'iPhone et le très grand texte, pas encore dessinés.
3. La batterie à l'arrivée pour une électrique : une ligne qui change la décision, à dessiner.
4. Verglas et brouillard : objets 3D à refaire, peu lisibles en petit.
