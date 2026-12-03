# Borne de recharge : jury simulé

Maquette : `docs/maquettes/borne.html` (source `borne/borne.src.html`, `python3 borne/build.py`). Issues : badges de confiance (#161), « elle marche ? » à l'arrivée (#160). Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

Chaque valeur affichée existe dans l'API : `trust.state`, `pFree`, `pWorks`, `evidence`, `lastSeenAt`, `operatorReliability` (`GET /v1/charge-stations`, `GET /v1/charge-stations/{id}/points`), et les cinq réponses de `POST /v1/confirmations`.

## Seuils des badges

| Badge | Règle |
|---|---|
| Vérifiée (✓) | Le moteur décide (`state` ≠ incertain) avec au moins 80 % (`pFree` pour libre, `1 − pWorks` pour en panne), et une preuve terrain a moins de 30 min (`checks` > 0, `lastCheckAt`). |
| Douteuse (!) | `state` = incertain alors qu'il existe des preuves terrain (`checks` > 0) : elles contredisent l'opérateur ou se contredisent. L'occupation inconnue de l'opérateur seul n'est pas une contradiction : pas de badge. |
| Inconnue (?) | Aucune preuve qui compte encore : ni statut officiel de moins de 24 h, ni preuve terrain récente (`evidence` = 0). |
| Sans glyphe | Le reste, surtout le statut de l'opérateur seul. Le cas le plus fréquent reste sobre. |

Le chiffre du repère compte les points libres selon Zelo, pas selon l'opérateur.

## V2 : 9,5 / 10 (analyse senior 9,4)

Corrige les défauts de la V1 :
1. En très grand texte, l'action principale reste visible en bas de la fiche.
2. « 88 % de chances d'être libre », au lieu de « 88 % de chances ».
3. À l'arrivée, plus de « Point 1 » : personne ne connaît le numéro de sa prise. La réponse va au point proposé par Zelo.
4. Le repère d'une borne douteuse affiche 0/2, comme la fiche, et plus 1/2.
5. La fiche dit si la borne est accessible en fauteuil (`pmr`).

Restent, cités par 4 % du jury ou moins :
- Après la charge : « chargé ? puissance ? prix ? » (#160). L'API n'a pas ces réponses ; à ajouter dans le moteur avant l'écran.
- Les parkings n'ont pas encore de moteur de confiance : #161 ne les couvre que plus tard.

## V1 : 8,9

Écrans : carte avec repères et liste « Recharge près de toi », fiche vérifiée, douteuse et inconnue, « Elle marche ? », « Qu'est-ce qui bloque ? » (panne ou paiement refusé), merci annulable 5 s, réponse gardée sans réseau.

Défauts (part du jury qui le cite) :
1. En très grand texte, le bouton principal sort de l'écran (6 %, 45 % des utilisateurs du très grand texte).
2. « 88 % de chances » : de quoi ? (8 %).
3. « Point 1 » à l'arrivée : numéro inconnu du conducteur (6 %).
4. Repère 1/2 libre et fiche « Peut-être en panne » : contradiction (5 %).
5. Accès en fauteuil absent alors que l'API le connaît (3 %, 30 % des profils à mobilité réduite).

Par rapport à l'ancienne maquette (`ecrans-cles.html`), la prévision sur deux heures, l'historique de charge et le prix « avec ton badge » sont retirés : aucune de ces données n'existe.
