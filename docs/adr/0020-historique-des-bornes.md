# 0020. Historiser l'état des bornes dans PostgreSQL, une ligne par changement

Statut : Proposée
Date : 2026-11-30

## Contexte

L'API lit l'état de chaque point de charge (IRVE dynamique) toutes les 5 minutes, mais ne gardait que le dernier état (`charge_status`). L'historique était perdu. Or le moteur de confiance (#158) a besoin de la fiabilité mesurée de chaque opérateur, et la prédiction à l'arrivée (#165) de plusieurs mois de données. Chaque semaine sans historique est une semaine de données en moins.

Le plan V2 citait TimescaleDB, qui n'est pas dans notre image (`postgis/postgis:17-3.5-alpine`, en développement, en CI et sur le K3s). L'ajouter, c'est changer d'image de base sur les trois, pour un seul besoin.

Mesuré sur PostgreSQL 16, avec 2 millions de lignes au format réel :
- 143 octets par ligne, index compris ;
- les états d'une borne sur 7 jours en 0,3 ms ;
- la purge d'un jour de données en 15 ms.

## Décision

Une table `charge_status_history` (id, état, occupation, heure), **écrite seulement quand l'état ou l'occupation d'un point change**, jamais pour une collecte identique. La clé primaire (id, heure) sert la requête par borne, et un index BRIN de quelques pages sert la purge. Les données sont gardées **400 jours** (90 depuis la [0032](0032-france-entiere.md)), puis purgées chaque jour, pour couvrir une année complète avec ses vacances.

## Conséquences

- Pas de nouvelle image ni d'extension : la même base partout. TimescaleDB reste possible plus tard si le volume l'exige, pour sa compression.
- Taille attendue : nombre de points × changements par jour × 400 jours × 143 octets. Par exemple, 10 000 points à 10 changements par jour donnent environ 5,7 Go. Le vrai rythme se lit dans la métrique `zelo_charge_history_rows_total`. Si l'estimation est dépassée de beaucoup, on change de solution.
- Un état figé depuis plus de 7 jours sort de `charge_status`. S'il revient identique, il n'est réécrit dans l'historique que si son horodatage a changé.
- L'historique ne vaut que ce que vaut le flux officiel : c'est précisément ce que les relevés terrain (#159) vont mesurer.
