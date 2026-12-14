# Réserver : jury simulé

Maquette : `docs/maquettes/reserver.html`. Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md). Faits vérifiés le 14/12/2026 sur les fiches publiques Onepark et Zenpark.

## V1 : 13,5 / 20

### Ce qui plaît
- **L'honnêteté.** « Réservation, paiement et annulation sur Onepark » : on sait que Zelo ne prend rien et qui appeler en cas de problème. C'est la qualité la plus citée (41 % du jury).
- **« Y aller » reste l'action principale.** Le bloc arrive après les tarifs, il ne pousse pas à réserver (27 %).
- **Rien sur un parking non réservable**, pas de bouton grisé (19 %).
- Le prix « peut différer du tarif au guichet », dit à l'avance (15 %), et l'icône qui annonce la sortie de l'app (11 %).

### Défauts (part du jury qui le cite)
1. **Les horaires du P1 manquent (22 %).** Onepark l'indique ouvert de 5 h à 21 h. Quelqu'un qui réserve pour un retour par le dernier train retrouve sa voiture enfermée. Correction : afficher les horaires dans la fiche, et sous le bouton quand le parking ferme la nuit (« Fermé de 21 h à 5 h : pour un retour tardif, P2 ouvert 24 h/24 »).
2. **« Seule offre réservable » est faux (15 %).** Onepark vend aussi le P2 de la gare Clairmarais (24 h/24, hauteur 2,6 m) et le P1 de la gare Champagne-Ardenne TGV à Bezannes. Correction : la table couvre les trois, une fois leurs identifiants OpenStreetMap vérifiés.
3. **Comment entrer avec la réservation (14 %).** Onepark donne un code à 6 chiffres à taper à l'entrée. Des avis sur ses fiches de Reims racontent une barrière qui ne s'ouvre pas, ou un clavier introuvable. Correction : une ligne « À l'entrée : le code Onepark de ta réservation, au clavier de la barrière ».
4. **Seulement à Reims, dans une table écrite à la main (12 %, 30 % hors Grand Est).** Zelo vise toute la France ; ailleurs, la fiche ne dit jamais qu'on peut réserver. Correction : garder la table pour la démo, et noter la source qui la remplacerait (catalogue Onepark ou Yespark).
5. **Pourquoi Onepark seulement (9 %, surtout juristes et petits budgets).** À 200 m de la gare, Zenpark loue des places au 2 rue Jan Palach et rue Baussonnet (1 €/h, 8,50 €/jour). Correction : écrire « Zelo ne touche rien sur cette réservation ». Mentionner Zenpark plus tard, s'il entre dans la carte.
6. **Le prix Onepark n'est pas affiché (8 %).** « Peut différer » oblige à deviner. Correction : rien à faire sans API ; la phrase reste, et le bouton ouvre la page avec le prix.
7. **Le bloc sert avant le départ, pas en arrivant (5 %).** À 200 m du parking, réserver n'a plus de sens. Correction : le montrer dans l'aperçu et dans la fiche ouverte depuis la carte, pas pendant le guidage.
8. **iOS et le très grand texte ne sont pas montrés (4 %, designers et experts accessibilité).**

### Par profil
| Profil | Note / 20 | Ce qui change la note |
|---|---|---|
| Voyageurs en train, au départ de la gare | 12 | horaires du P1 (défaut 1) |
| Petits budgets, étudiants | 14 | veulent comparer avec Zenpark |
| Jurés de Reims (25) | 14,5 | P2 et Bezannes absents |
| Hors Grand Est | 11 | rien ne change pour eux |
| 70 ans et plus | 14 | le code à l'entrée les inquiète |
| Fauteuil, carte mobilité inclusion | 12 | pas d'info sur les places adaptées |
| Designers produit | 15 | sobre, mais iOS non montré |
| Juristes (consommation) | 13 | neutralité et commission |
| Exploitants de parkings | 15 | lien direct vers l'officiel |

### Pour passer à 17 / 20
Corriger 1, 2, 3 et 5 dans une V2 : horaires, trois parkings, ligne d'accès, « Zelo ne touche rien ». Le reste dépend des API des plateformes.
