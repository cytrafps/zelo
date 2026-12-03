# 0022. Moteur de confiance : deux lois bêta par point de charge, pondérées par la fiabilité de l'opérateur

Statut : Proposée
Date : 2026-12-01

## Contexte

Les opérateurs publient l'état de leurs bornes (IRVE dynamique, toutes les 5 minutes), mais ce statut se trompe. Le cabinet P3 mesure 86 % de recharges réussies en Europe, contre 99 % de disponibilité annoncée. Zelo doit dire si une borne est vraiment libre, avec une probabilité, un âge et un nombre de preuves (#158).

Contraintes :
- le modèle s'explique au jury en une minute et se teste unitairement ;
- il marche sans masse d'utilisateurs : sans preuve terrain, il retombe sur le statut officiel ;
- une borne peut être occupée (quelqu'un charge, ou une voiture est garée devant) ou en panne. Ce sont deux problèmes différents pour le conducteur, et ils ne vieillissent pas au même rythme : une place se libère en minutes, une panne se répare en jours.

## Décision

Paquet Go `internal/trust`. Pour chaque point de charge, **deux lois bêta** :
- **« elle marche »** (état), dont la demi-vie est de **24 h** ;
- **« elle est libre »** (occupation), dont la demi-vie est de **30 min**, parce qu'une recharge rapide dure de 20 à 45 minutes.

La probabilité affichée est `p_libre = p_marche × p_inoccupée`.

Ce qui nourrit les deux lois :

| Source | Poids | Ce qu'elle affirme |
|---|---|---|
| Statut officiel de moins de 24 h | 1 preuve, juste avec la probabilité *r* (fiabilité de l'opérateur) | `en_service` : elle marche ; `libre`, `occupe` ou `reserve` : son occupation ; `hors_service` : elle ne marche pas |
| Preuve terrain (« elle marche ? » #160, caméra #164, relevé #159) | 1 preuve entière, divisée par deux à chaque demi-vie ; ignorée après 4 demi-vies ; `paiement_refuse` compte moitié | `marche`, `en_panne`, `paiement_refuse`, `libre` ou `occupee` |

Les règles :
- **Fiabilité de l'opérateur *r*** : part des preuves terrain des 90 derniers jours qui ont donné raison à son statut officiel. Chaque preuve recopie le statut du moment (`charge_check.official_state`). La valeur part de **0,86** (le chiffre de P3, seule mesure publiée), qui vaut 20 preuves : il faut une vingtaine de relevés pour qu'un opérateur s'en écarte de moitié. Elle est recalculée tous les quarts d'heure dans la vue `operator_reliability`, car la calculer à chaque lecture coûtait 250 ms pour 200 000 preuves.
- **Dédoublonnage** : une preuve par appareil et par réseau, la plus récente, séparément pour l'état et pour l'occupation. Un appareil qui insiste ne compte qu'une fois, ni pour la borne ni pour la fiabilité de l'opérateur. La réputation des appareils viendra avec l'anti-abus (lot cyber) ; d'ici là, toutes les preuves pèsent 1.
- **État affiché**, en deux questions et avec un seuil de 0,6 :
  1. Marche-t-elle ? Sous 0,4 : `en_panne` ; entre 0,4 et 0,6 : `incertain`.
  2. Si oui, est-elle libre ? Au-dessus de 0,6 : `libre` ; sous 0,4 : `occupee` ; sinon `incertain`.

  Sans aucune preuve, l'état est aussi `incertain`. Avec ce seuil, **une** preuve terrain contraire au statut officiel rend la borne incertaine, et **deux** la font basculer (une 2ᵉ voiture ou une 2ᵉ réponse, comme le prévoit #164).
- **Station** : `pFree = 1 − Π(1 − pFree du point)`, la probabilité qu'au moins un point soit libre, en supposant les points indépendants. L'état est `libre` si un point est libre, `en_panne` si tous le sont, `occupee` si tous sont occupés ou en panne, et `incertain` sinon.

Ce que l'API renvoie :
- `GET /v1/charge-stations` porte `trust` pour chaque station ;
- `GET /v1/charge-stations/{id}/points` le porte pour chaque point, avec la fiabilité de l'opérateur ;
- `trust` = `{pFree, pWorks, state, evidence, lastSeenAt}`. Ce sont les champs `p_libre`, `preuves` et `vu_il_y_a` du ticket, écrits comme le reste de l'API ; `lastSeenAt` est une date, l'app calcule « il y a ». `checks` et `lastCheckAt` comptent les seules preuves terrain, sans le statut officiel : le badge « vérifiée » de l'app en dépend (#161).

Les preuves sont stockées dans `charge_check` et gardées 400 jours, comme l'historique (ADR 0020). La route qui les écrit vient avec #160.

## Conséquences

- Aujourd'hui, sans preuve terrain, un point déclaré libre ressort à `pFree = 0,64` et `libre`, un point déclaré occupé à `occupee`, un point hors service à `en_panne`, et un point sans occupation publiée à `incertain`. La carte arrête d'afficher une certitude qu'on n'a pas.
- Un même chiffre (0,86) sert pour l'état et pour l'occupation. C'est la seule mesure publiée, et elle porte sur l'état. Les relevés de #159 mesureront les deux, opérateur par opérateur.
- Les demi-vies sont des choix raisonnés, pas des mesures. L'historique (ADR 0020) donnera la durée médiane d'une occupation et d'une panne à Reims : on les recalera dessus.
- L'indépendance des points surestime `pFree` d'une grande station quand le flux de l'opérateur ment pour tous ses points à la fois. À vérifier sur les relevés.
- Une preuve compte à la fois comme preuve sur sa borne et dans la fiabilité de l'opérateur. L'effet est faible (l'a priori vaut 20 preuves), et le recalcul n'a lieu qu'au quart d'heure suivant.
- Coût mesuré avec 30 000 points et 200 000 preuves sur PostgreSQL 16 : 17 ms de plus pour une liste de 500 stations, et moins de 1 ms pour les points d'une station.

## Mise à jour du 2 décembre 2026 : paiement refusé

« Elle marche ? » sépare désormais **la panne** (`en_panne`) du **paiement refusé** (`paiement_refuse`), comme le recommandait l'étude d'ABRP. Un paiement refusé dit que la borne n'a pas chargé, mais la cause peut venir du badge ou de la carte du conducteur, pas de la borne. Il compte donc **moitié** d'une panne sur la loi « elle marche » (`PaymentWeight = 0,5`) :
- une panne ou un paiement refusé seul contre le statut officiel rend la borne incertaine ;
- deux pannes la font passer en panne, alors qu'il faut trois paiements refusés ;
- sans statut officiel récent, un paiement refusé seul laisse la borne incertaine, deux la font passer en panne. L'état « en panne » demande plus d'une demi-preuve sur cette loi : sans cette règle, le badge d'un seul conducteur retirait une borne sans statut publié pendant trois jours.

Il ne compte pas dans la fiabilité de l'opérateur : ce n'est pas une erreur de son flux de statut. La vue `operator_reliability` l'écarte avant de garder la dernière réponse de chaque réseau, sinon il masquerait une panne ou un « elle marche » donné juste avant. Les paiements refusés restent comptés à part, ce qui permettra plus tard de signaler une borne « paiement souvent refusé » sans la dire en panne.
