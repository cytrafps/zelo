# 0034. L'état de Zelo gardé dans sa propre base

Statut : Proposée
Date : 2026-12-24

## Contexte

Le tableau de bord de l'équipe ([maquette](../maquettes/admin.html)) montre l'état de chaque source, les trajets calculés, les incidents des 30 derniers jours et la place libre sur le serveur. Prometheus mesure déjà une partie de tout ça, mais il garde 15 jours, sans disque persistant : son historique part avec son pod. Garder deux mois de toutes les mesures du cluster prendrait sans doute plusieurs gigaoctets, sur un disque de 40 Go.

## Décision

**L'API garde elle-même le peu qu'il faut, dans PostgreSQL, 60 jours** : 30 montrés, et les 4 semaines d'avant pour comparer. Prometheus reste l'outil des alertes et du diagnostic.

1. **Chaque passage d'une collecte** est noté au début et à la fin (`source_run`) : durée, éléments lus, erreur. Un passage commencé et jamais fini se voit : c'est une instance tuée en plein import. La sauvegarde de la nuit s'y ajoute une fois sa copie distante faite (`deploy/base/backup.yaml`).
2. **L'activité par tranche de 5 minutes** (`activity`) : trajets calculés, calculés en moins de 1 s, en panne, signalements refusés par une erreur, appels météo. Chaque instance ajoute ses comptes toutes les minutes, même nuls. Une tranche absente veut donc dire qu'aucune instance ne tournait.
3. **Le disque et la mémoire** sont lus dans le conteneur (`internal/machine`) : le noyau y donne les chiffres de la machine. Pas de lien réseau de plus vers Prometheus.
4. **Toutes les collectes passent par la même boucle**, y compris celles que chaque instance garde en mémoire (rues fermées, routes nationales, ZFE, vigilance, tarifs, horaires). Elles se relancent donc aussi depuis le tableau de bord, sur toutes les instances à la fois. Seul le temps réel du tram et des bus, lu toutes les 30 s, reste à part.

Une source est « à jour », « en cours », « en retard » (trois passages manqués, le seuil de l'alerte `ZeloDonneesPerimees`) ou « manquante » (jamais chargée). Un échec suivi d'une réussite n'est pas un incident : les données d'avant restent servies.

## Conséquences

- Environ 1 500 petites lignes par jour. Avec 59 jours de données, les pages répondent en moins de 0,1 s sur un poste de développement.
- Un arrêt se mesure à 5 minutes près, et l'API ne peut pas dire qu'elle est arrêtée : c'est à la page, hébergée ailleurs, de le voir. Une coupure de la base compte comme un arrêt.
- L'historique commence à la mise en service : les jours d'avant ne sont ni bons ni mauvais.
- Une source gardée en mémoire a un passage par instance : deux lignes à la même minute.
- Après un échec, ces sources réessaient après 5 minutes, puis de moins en moins souvent, comme les autres. Trois échecs en une heure alertent sur Discord (`ZeloCollecteEnEchec`), ce qui n'arrivait pas quand elles réessayaient toutes les heures.
- Aucune donnée sur les conducteurs : seulement des totaux.
