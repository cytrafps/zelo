# Test de charge

`zelo.js` (k6) simule trois usages en même temps :

| Scénario | Ce que fait chaque utilisateur virtuel |
|---|---|
| `carte` | Déplace la carte toutes les 3 à 6 s : 4 requêtes en parallèle (carburant, bornes, parkings, signalements) sur une vue de 4 × 3 km du Grand Reims. |
| `signalements` | Un signalement à débit constant, puis un vote sur la moitié d'entre eux. Chaque requête porte un appareil (`X-Zelo-Device`) et une IP (`CF-Connecting-IP`) différents. |
| `ecoute` | Garde le flux temps réel ouvert, se reconnecte toutes les 30 s et mesure le délai entre l'enregistrement d'un signalement et sa réception. |

Seuils : p99 < 500 ms sur les requêtes, p99 < 1 s pour le temps réel, moins de 1 % de réponses inattendues.

```sh
# API lancée avec TRUST_PROXY=true (sinon le quota par IP bride tout le test)
BASE_URL=http://localhost:8080 CONDUCTEURS=300 SIGNALEMENTS_PAR_S=10 ECOUTEURS=200 DUREE=2m k6 run tests/charge/zelo.js
```

## Résultats du 10 décembre 2026

**Une seule réplique** de l'API, sans répartiteur, sur PostgreSQL 16 + PostGIS 3. Tout tourne sur une machine de 2 vCPU et 7 Go, injecteur k6 1.6 compris. Données réelles du jour : 840 points de charge autour de Reims, 9 835 stations-service. **Pas de parkings** : Overpass n'était pas joignable depuis la machine de test, donc la requête des parkings renvoie une liste vide et coûte moins cher qu'en production.

| Charge | Débit | p50 | p99 des requêtes | Temps réel p99 | Coupures du flux | Erreurs |
|---|---|---|---|---|---|---|
| 200 conducteurs, 10 signalements/s, 100 flux, **5 min** | 182 req/s | 5 ms | 22 ms | 22 ms | 0 sur 1 000 | 0 sur 60 758 |
| 450 conducteurs, 10 signalements/s, 200 flux, 2 min | 365 req/s | 9 ms | 98 ms | 91 ms | 0 sur 800 | 0 sur 56 590 |
| 700 conducteurs, 10 signalements/s, 200 flux, 2 min | 557 req/s | 16 ms | 287 ms | 168 ms | 0 sur 800 | 0 sur 86 305 |

- **Stabilité** : mémoire de l'API (mesure `ps` toutes les 10 à 15 s) stable entre 60 et 66 Mo pendant les 5 min à 200 conducteurs, montée à 138 Mo à 700, puis redescendue à 90 Mo une minute après la fin.
- **Essai d'endurance** à 300 conducteurs, 10 signalements/s et 200 flux, prévu pour 30 min. La machine de test a redémarré au bout de 9 min 30, et k6 a écrit son bilan à l'arrêt : 157 337 requêtes à 276 req/s, **0 erreur**, p99 de 40 ms, temps réel p99 de 40 ms, 0 coupure sur 3 600 flux. La mémoire est restée entre 84 et 97 Mo, avec un pic isolé à 136 Mo revenu à 85 Mo la minute suivante (ramasse-miettes). Pas de fuite visible sur 10 min ; un essai d'une heure reste à faire sur le serveur.
- **Par rapport au 27 octobre** : à 600-700 conducteurs, le p99 passe de 1,04 s à 287 ms, avec une seule réplique au lieu de deux. Deux explications probables, mais aucune n'est isolée : la compression gzip des réponses (#259) et les parkings vides.
- **Les seuils du script** (p99 < 500 ms, temps réel < 1 s, moins de 1 % d'erreurs) tiennent jusqu'à 700 conducteurs sur cette machine.

### Défaut du script corrigé

Avec k6 1.x, les écouteurs ouvraient tous leur flux depuis la même IP. L'API limite les flux par réseau : les connexions refusées terminaient l'itération tout de suite, et chaque écouteur rebouclait plus de 4 000 fois par seconde. Le premier essai a compté 1,5 million de sessions et 99,98 % de « coupures ». Désormais, chaque flux porte sa propre IP (`CF-Connecting-IP`, comme les requêtes HTTP), et un écouteur refusé attend 1 s avant de réessayer.

Pour lancer le test en local avec k6 1.x : `K6_AUTO_EXTENSION_RESOLUTION=false` évite que k6 cherche à télécharger le module `k6/websockets`, qui est intégré depuis la version 1.0.

## Résultats du 27 octobre 2026

Deux répliques de l'API derrière un répartiteur (Caddy, contrôle `/livez` chaque seconde, 2 nouvelles tentatives), une base PostGIS avec les données réelles (9 821 stations). **Tout tourne sur la même machine de 2 vCPU et 7 Go**, injecteur k6 compris : ce sont des planchers, pas la capacité d'un serveur dédié.

| Charge | Débit | p50 | p99 carte | p99 signalement | Temps réel p99 | Erreurs |
|---|---|---|---|---|---|---|
| 200 conducteurs, 10 signalements/s, 100 flux | 154 req/s | 6 ms | 29 ms | 38 ms | 36 ms | 0 |
| 450 conducteurs, 10 signalements/s, 200 flux | 331 req/s | 8 ms | 134 ms | 135 ms | 118 ms | 0 |
| 600 conducteurs, 10 signalements/s, 200 flux | 421 req/s | 30 ms | 1,04 s | 1,1 s | 332 ms | 0 |

La machine sature entre 330 et 420 req/s (CPU partagé entre k6, le répartiteur, les deux API et PostgreSQL). Au-delà, les temps montent mais aucune requête n'échoue.

### Bascule : une réplique tuée en pleine charge

300 conducteurs, 10 signalements/s, 200 flux temps réel. À t = 60 s, `kill -9` sur une des deux API, relancée 30 s plus tard.

- **0 erreur sur 32 649 requêtes** : le répartiteur rejoue sur la réplique restante les requêtes interrompues.
- p99 de 84 ms sur toute la durée, bascule comprise.
- **100 flux temps réel coupés sur 200**, tous à la seconde du `kill` : ceux qui étaient ouverts sur la réplique tuée. L'app se reconnecte en 0,5 à 1 s puis recharge les signalements de la vue, rien n'est perdu.
- La réplique relancée reprend sa part sans intervention.

En Kubernetes, la même bascule se reproduit avec `kubectl -n zelo delete pod <pod-api> --grace-period=0 --force` pendant le test.

### Défaut trouvé

Deux répliques qui démarraient en même temps se bloquaient sur la création du schéma (`deadlock detected`) : l'une plantait et ne repartait qu'au redémarrage suivant. L'application du schéma est maintenant sérialisée par un verrou PostgreSQL (`TestConcurrentStartup`).
