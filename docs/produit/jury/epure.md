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
| Signaler demande de glisser | Huit cases visibles d'un coup, sans second niveau, et la voix |
| Objets 3D de tailles inégales | Recadrés à la même place dans leur case |

## V2.1 : voies, panneau et numéro de sortie

V2 validée par Luka le 22/12/2026, qui demande ce qu'il aime dans Waze : le numéro de la sortie au rond-point, le panneau, et la voie où se placer.

- **Voies** : déjà dans l'app (`Lanes`), oubliées dans la V2. Données rares autour de Reims, relevé du 22/12/2026 sur l'API : 1 consigne sur 26 vers Bazancourt, 0 sur 37 vers Épernay, 0 sur 27 vers Châlons, 2 sur 17 à Lille, 3 sur 13 à Strasbourg. Cause probable, à mesurer : `turn:lanes` peu renseigné dans OpenStreetMap.
- **Sortie du rond-point** : dite par la voix, absente de l'écran. Connue pour les 24 ronds-points des six trajets testés.
- **Panneau** : numéro et villes donnés par Valhalla, ajoutés à l'API (PR #395).

## V2 : 15,5 / 20 (simulé)

Corrige les cinq défauts de la V1 :
- **Le choix entre deux routes est écrit** : « 34 min, 5 km et 0,61 € de moins ». Une seule autre route est proposée dans la feuille.
- **Le temps ne promet plus rien de faux** : « sans compter les bouchons ». Zelo n'a pas de trafic autour de Reims (ADR 0019).
- **Maison et Travail** sur l'accueil. L'app les demande au premier lancement et ne les utilise nulle part ailleurs que dans Vie privée.
- **Signaler laisse voir la voiture** : huit cases sur deux rangées, la carte remonte, « Le dire » pour la voix.
- **Le parking redevient visible**, proposé avec son prix et la hauteur, sans être imposé.

S'ajoutent le guidage et le thème sombre.

Ce qui manque :
1. Un essai en conduite réelle.
2. La voix : reconnaissance en français, hors ligne et dans le bruit, à vérifier sur le Pixel 9a avant de coder.
3. L'iPhone et le très grand texte.
4. L'arrivée : entrée du parking et bon côté de la rue, le terrain où Zelo doit dépasser Google Maps.
5. Le trafic : prix d'un fournisseur à étudier.

## V1 : 14 / 20 (simulé, d'abord noté 16)

Note baissée après relecture. Défauts : trop proche de Google Maps, 33 et 34 minutes sans explication, « Signaler » qui cache la voiture, pas de Maison ni Travail, ni guidage ni thème sombre.
