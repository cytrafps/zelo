# Sans la voiture à Reims : ticket, temps réel, accessibilité, éclairage

Recherches faites le 2 décembre 2026 pour l'écran « Sans la voiture » de l'Aperçu du trajet.

## Prix du ticket

Le réseau s'appelle Grand Reims Mobilités depuis 2024 (ex-Citura).

| Titre | Prix | Source |
| --- | --- | --- |
| Ticket 1H15 par SMS (« 1H15 » au 93093) | 1,80 € | France 3 Grand Est, 14/10/2025 : le ticket passe de 1 h à 1 h 15, « toujours au même tarif » |
| Ticket 1H15 acheté à bord, auprès du conducteur | 2 € | grandreims-mobilites.fr, page « Où acheter », mise à jour le 02/12/2026 |
| Plafond par carte bancaire sans contact | 4,50 € par jour, appliqué dès le 3e trajet | même page ; France 3, 14/10/2025 |

À confirmer : le prix d'un seul trajet payé par carte bancaire. La maquette suppose 1,80 €, comme le SMS.

À vérifier : le SMS au 93093 marche-t-il avec un numéro étranger ? C'est pour ça que la carte bancaire passe en premier.

Les prix de la page officielle « Titres et tarifs » se chargent en JavaScript et ne sont pas lisibles par un robot. Hors du Grand Reims, Zelo devra lire les tarifs que chaque réseau publie sur transport.data.gouv.fr, sinon écrire « prix non connu ».

## Temps réel

Fichier du dépôt : `services/api/internal/transit/testdata/citura-rt-28-octobre.pb`. C'est un instantané du 28/10/2026 à 16:16, avec 240 entités et 3 796 retards au départ.

| Retard (arrondi à la minute) | Part |
| --- | --- |
| à l'heure | 36 % |
| +1 min | 15 % |
| +2 min | 8 % |
| +3 min ou plus | le reste, jusqu'à +8 min |

Il ne couvre pas la semaine du GTFS théorique (`citura-3-novembre.zip`). Le « +1 min » de la maquette est donc un exemple réaliste. Sans donnée de moins de 2 minutes, l'écran écrit « prévu ».

## Accessibilité en fauteuil

Dans le GTFS, `wheelchair_boarding` vaut 1 pour Vesle, Langlet, Opéra-Cathédrale et Étape. Les trottoirs et les pentes du chemin à pied ne sont pas connus : les étiquettes `kerb`, `incline` et `wheelchair` d'OpenStreetMap sont à vérifier avant de promettre quoi que ce soit.

## Éclairage du chemin à pied

Requête Overpass du 02/12/2026 sur la zone du trajet (49.2508,4.0250 à 49.2570,4.0290). Sur 194 voies : 40 `lit=yes`, 2 `lit=no`, 152 non renseignées.

- Rue de Vesle et place Drouet-d'Erlon : `lit=yes`.
- Rues Libergier, Buirette et Talleyrand : non renseignées.

L'écran ne dit donc pas « éclairé » partout : il affiche « Éclairé sauf rue Libergier (inconnu) ».
