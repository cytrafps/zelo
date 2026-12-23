# 0033. Administrer Zelo par l'API, avec un journal signé

Statut : Proposée
Date : 2026-12-24

## Contexte

Le tableau de bord de l'équipe ([maquette](../maquettes/admin.html), validée le 23/12/2026) permet trois actions que l'API ne savait pas faire : relancer une source, retirer un signalement, lever une interdiction préfectorale. Il n'y avait qu'un jeton commun, sans trace de qui l'utilise. Relancer une source demandait de redémarrer un pod : les collectes ne tournent que sur l'instance meneuse ([0006](0006-haute-dispo-sans-redis.md)), et une requête arrive sur n'importe laquelle.

## Décision

1. **Un jeton par personne.** `ADMIN_TOKEN` accepte `Luka:jeton, Alex:jeton`. Le nom vient du jeton, jamais de la requête : personne ne peut signer pour un autre. L'ancien format, un jeton seul, reste valable et signe « admin ». Sans jeton valable, tout `/v1/admin` répond 404.
2. **Une action et sa signature dans la même transaction** (table `admin_action`) : rien ne change sans laisser son auteur, et le journal ne dit rien qui n'a pas eu lieu.
3. **Aucune position dans le journal.** Une interdiction s'efface à sa fin ([0027](0027-zones-de-danger.md)), un signalement un jour après la sienne : le journal ne doit pas les garder plus longtemps. Il retient le rayon et la durée, ou le type du signalement. Il est effacé après 6 mois.
4. **Le journal porte la demande de collecte.** La meneuse y lit les demandes toutes les 3 s et lance la source. Pas de file ni de canal de plus : une demande faite pendant un changement de meneuse n'est pas perdue, car la nouvelle lance toutes les collectes en arrivant.

## Conséquences

- La réponse à une relance (202) dit que la demande est prise, pas que la collecte a réussi. Une demande faite pendant la collecte de la même source en lance une seconde juste après.
- La maquette montre la ville d'une interdiction ou d'un signalement dans le journal : le vrai journal ne l'aura pas. Une interdiction en cours garde sa position dans `GET /v1/admin/occultations`.
- Deux sources de la maquette ne se relancent pas par ici : les rues fermées, que chaque instance garde en mémoire, et la carte des routes, construite par la CI.
- « Annuler » un retrait se fait dans la page, qui attend quelques secondes avant d'appeler l'API. Un signalement retiré ne se remet pas.
- Reste à faire pour le tableau de bord : l'état des sources et du serveur, la connexion avec un compte GitHub (elle remplacera les jetons, le nom viendra alors du compte), et une page hébergée hors du serveur.
