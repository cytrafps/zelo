# Objectifs de service de la plateforme (proposition)

> **Proposition à valider par Luka avant le livrable 2.** Le livrable 1 promet d'écrire ces objectifs **avant** de les mesurer. Les chiffres ci-dessous partent de ce qui tourne aujourd'hui : une seule VM Proxmox, des sauvegardes chaque nuit et les métriques Prometheus déjà exposées par l'API. Ce sont des cibles réalistes pour un projet de deux personnes, pas des promesses d'opérateur.

Chaque objectif se mesure sur **30 jours glissants**, avec une requête qu'on peut coller dans Grafana. Quand un objectif est raté, on ne le cache pas : on écrit pourquoi dans le rapport.

## Pour le conducteur

| Ce qu'on promet | Indicateur | Cible | Budget d'erreur sur 30 j |
|---|---|---|---|
| L'API répond | Part des requêtes `/v1/*` qui ne finissent pas en 5xx | **99,5 %** | 1 requête sur 200, ou 3 h 36 d'arrêt complet |
| La carte s'affiche vite | Requêtes `GET` hors itinéraire et hors flux en moins de 250 ms | **95 %** | 5 % plus lentes |
| L'itinéraire arrive vite | Calculs Valhalla en moins de 1 s | **95 %** | 5 % plus lents |
| Les bornes sont à jour | Dernière collecte IRVE dynamique réussie il y a moins de 15 min | **99 %** du temps | 7 h 12 de données trop vieilles |
| Les prix sont à jour | Dernière collecte carburant réussie il y a moins de 30 min | **99 %** du temps | 7 h 12 |

Pourquoi 99,5 % et pas 99,9 % : avec une seule VM chez nous, une coupure de courant ou une mise à jour du Proxmox mange déjà le budget de 99,9 % (43 min par mois). Le cluster K3s (#237) ne change rien tant qu'il tourne sur la même machine physique.

## Pour nous (exploitation)

| Ce qu'on promet | Cible | Comment on le prouve |
|---|---|---|
| Reconstruire toute la plateforme depuis Git et la dernière sauvegarde | **moins de 1 h**, chrono en main | Une répétition par mois, minutée et notée dans `infra/README.md` |
| Perte de données maximale en cas de panne du disque | **24 h** (sauvegarde chaque nuit à 3 h, copie hors de la machine) | Restaurer la sauvegarde de la veille pendant la répétition |
| Un signalement arrive aux autres conducteurs | **moins de 2 s** dans 95 % des cas | À instrumenter : il n'y a pas encore de mesure (voir plus bas) |

## Les requêtes

```promql
# Disponibilité
1 - sum(increase(zelo_http_requests_total{route=~".* /v1/.*", code=~"5.."}[30d]))
  / sum(increase(zelo_http_requests_total{route=~".* /v1/.*"}[30d]))

# Rapidité (hors itinéraire et flux) : part sous 250 ms
sum(increase(zelo_http_request_duration_seconds_bucket{le="0.25", route=~"GET /v1/.*", route!~"GET /v1/(route|live)"}[30d]))
  / sum(increase(zelo_http_request_duration_seconds_count{route=~"GET /v1/.*", route!~"GET /v1/(route|live)"}[30d]))

# Itinéraires : part sous 1 s
sum(increase(zelo_route_duration_seconds_bucket{le="1"}[30d])) / sum(increase(zelo_route_duration_seconds_count[30d]))

# Fraîcheur des bornes : part du temps où la donnée a moins de 15 min
avg_over_time((time() - zelo_ingest_last_success_timestamp_seconds{source="bornes_dynamique"} < bool 900)[30d:1m])
```

Une collecte peut « réussir » sur un fichier figé : transport.data.gouv.fr tourne en équipe réduite. Pour les bornes, on suit donc aussi `zelo_irve_dynamic_newest_timestamp_seconds`. Si l'état le plus récent a plus d'une heure, c'est la source qui est en panne, pas nous. On le compte à part pour ne pas cacher le problème.

## Ce qui manque encore

- **Délai d'un signalement** : il faudrait un histogramme entre l'arrivée de `POST /v1/reports` et l'envoi sur le flux `/v1/live`. C'est quelques lignes dans `internal/live`. À ouvrir en issue si la proposition est retenue.
- **Disponibilité vue de dehors** : les métriques de l'API ne voient pas une API arrêtée. Une sonde externe (Uptime Kuma ou blackbox exporter, depuis une autre machine) qui appelle `/healthz` toutes les minutes compléterait le premier indicateur.
- **Alertes** : une règle Prometheus par objectif, qui prévient quand le budget du mois est consommé à plus de 50 %.
