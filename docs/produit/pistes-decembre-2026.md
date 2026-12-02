# Pistes pour améliorer Zelo — recherche du 2 décembre 2026

Recherche web, réglementation et articles scientifiques, vérifiés sur la source le 02/12/2026. **Toutes les pistes sont validées par Luka.** Chacune renvoie à la PR ou au ticket qui la porte.

## Urgent (une date l'impose)

| Piste | Où | État |
|---|---|---|
| **Base IRVE** : l'ancienne base nationale n'est plus mise à jour à partir du 01/01/2027. Le format v3, avec les tarifs structurés et l'accessibilité, remplace la v2 en juin 2027. | `internal/irve` | Zelo lit déjà la nouvelle base consolidée (vérifié, #219). Format v3 : #220 |
| **transport.data.gouv.fr en équipe réduite** depuis le printemps 2026 : un fichier peut rester servi alors qu'il ne bouge plus. | supervision | Alerte `ZeloBornesFigees` : #219 |
| **Ruptures de carburant** : le flux `instantane_ruptures` donne les ruptures toutes les 10 minutes. Pénurie dans le Grand Est (22 % des stations le 16/11, 7 % le 02/12). | `internal/fuel`, carte | #218 |
| **Stationnement à Reims** : la grille officielle est trouvée. De nouvelles gratuités arrivent le 12/12/2026. | #163 | [stationnement-reims.md](zelo-v2/stationnement-reims.md) |

Sources :
- base IRVE : [base nationale des points de recharge](https://transport.data.gouv.fr/datasets/beta-bases-nationales-des-points-de-recharge-pour-vehicules-electriques-en-france-irve) ;
- équipe réduite : [fil teamopendata](https://teamopendata.org/t/passage-en-maintenance-de-transport-data-gouv-fr/4891) ;
- ruptures : [données ouvertes du carburant](https://www.prix-carburants.gouv.fr/rubrique/opendata/), [disponibilités](https://www.prix-carburants.gouv.fr/disponibilites-carburants), [trans.info](https://trans.info/fr/diesel-france-baisse-prix-penuries-grand-est-novembre-2026-514667) ;
- stationnement : [reims.fr](https://www.reims.fr/qualite-de-vie-environnement/stationnement-et-deplacements/les-parkings-et-zones-de-stationnement).

## Données et règles à brancher

- **Panneaux de limitation de vitesse de la Délégation à la sécurité routière** ([data.gouv](https://www.data.gouv.fr/datasets/donnees-de-signalisation-routiere-determinant-la-vitesse-maximale-autorisee)) :
  - position et type des panneaux dans 86 départements, Grand Est compris ;
  - données de novembre 2025, mises à jour une fois par an ;
  - la base nationale des limitations prévue par la loi Lemaire a été abrogée en 2025 ;
  - à utiliser comme a priori de la caméra, qui garde le dernier mot : #221.
- **Arrêté du 24 mars 2026, article 5** ([Légifrance](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053717478)) :
  - pour les secours ou un accident non sécurisé, annonces à 1 km, 400 m et 100 m sur autoroute, à 500 m et 100 m hors agglomération, à 100 m et 50 m en ville ;
  - un son à la dernière annonce, et la première rappelle l'art. R412-11-1 ;
  - affichage jusqu'au passage : #223 ;
  - le même arrêté fait de transport.data.gouv.fr le point d'accès national des données routières, après six mois de transition sur bison-fute.gouv.fr (commentaire sur #170).

## Concurrents (2026)

Le détail est dans [comparatif.md](comparatif.md), section « Mise à jour du 2 décembre 2026 ».
- **Chargemap** affiche « Dernière recharge il y a 12 heures », mais seulement d'après les recharges faites avec son badge. Il s'est fait voler des données le 8 novembre.
- **Google Maps** a sorti Immersive Navigation : 3D, voies, feux, parking et entrée du bâtiment.
- **Waze** a ajouté des itinéraires personnalisés, une recherche Gemini et un mode « moins bavard ».
- **Android 16** a ses Live Updates : minuteur de stationnement et trajet hors de l'app, #222.

## Recherche à reprendre

- **Protocole des relevés de bornes** ([Rempel et al., 2022](https://arxiv.org/abs/2203.16372)) :
  - une borne fonctionne si elle charge 2 minutes ;
  - 72,5 % de bornes qui fonctionnent, contre 95 à 98 % annoncés ;
  - 10 % des bornes revues 8 jours plus tard ;
  - commentaire sur #159.
- **Prédiction d'occupation** ([Shaw et al., 2022](https://arxiv.org/abs/2204.13702)) :
  - une régression logistique sur les bornes voisines et l'heure atteint 88 % de justesse ;
  - précédent français : la [Smarter Mobility Data Challenge](https://arxiv.org/abs/2306.06142) ;
  - commentaire sur #165.
- **Mémoire de la route et panneaux** :
  - effet du nombre de véhicules (de 5 à 50) sur une carte de panneaux faite par les conducteurs, mesuré avec l'indicateur GOSPAM ([Kalenda, Bonnifait, Mittet, Heudiasyc, 2026](https://arxiv.org/abs/2609.29198)) : de quoi justifier les seuils de l'ADR 0018 ;
  - un jeu de données d'état des marquages filmés au téléphone ([arXiv 2610.28508](https://arxiv.org/abs/2610.28508)) ;
  - idée à creuser plus tard : une couche « marquages effacés » pour le tableau de bord de la ville (`apps/web`).

## Rien à changer

- **ZFE** : le Conseil constitutionnel a annulé leur suppression le 21/05/2026 ([vie-publique.fr](https://www.vie-publique.fr/questions-reponses/297933-zfe-pollution-de-lair-les-zones-faibles-emissions-en-questions)). À Reims, le Crit'Air 3 est le minimum depuis janvier 2023, et le durcissement est repoussé à 2029. `internal/zfe` reste juste.
