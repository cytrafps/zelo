# Déploiement Kubernetes (K3s + Argo CD)

Zelo tourne sur un cluster K3s (le homelab) et se déploie en **GitOps**. Le dépôt décrit l'état voulu, Argo CD l'applique au cluster.

```mermaid
flowchart LR
  Dev["Fusion sur main"] --> CI["GitHub Actions"]
  CI -- "image sha-xxxxxxx" --> GHCR[("ghcr.io/cytrafps/zelo-api")]
  CI -- "commit « deploy: » (nouveau tag)" --> Git[("Dépôt GitHub<br/>deploy/overlays/homelab")]
  Argo["Argo CD"] -- "surveille" --> Git
  Argo -- "applique" --> K3s
  subgraph K3s["Cluster K3s · namespace zelo"]
    Traefik["Traefik<br/>api.zelo.lan"] --> API["Deployment api"]
    API --> DB[("StatefulSet db<br/>PostGIS + volume")]
    Prom["Prometheus"] -. "/metrics" .-> API
  end
  K3s -. "tire l'image" .-> GHCR
```

## Contenu

| Chemin | Rôle |
|---|---|
| `base/` | API (Deployment, Service), PostGIS (StatefulSet + volume 5 Go), Ingress, NetworkPolicy |
| `monitoring/` | ServiceMonitor, alertes (`alerts.yaml`, testées par `alerts_test.yml`), tableau de bord Grafana |
| `overlays/homelab/` | Environnement réel : domaine, zone d'import (Grand Reims), tag d'image écrit par la CI |
| `argocd/` | Applications Argo CD : `monitoring.yaml` (kube-prometheus-stack), `zelo.yaml`, et le projet `project.yaml` qui limite Zelo à son espace de noms |

## Choix

- **Deux répliques d'API, sans coordination en mémoire.**
  - Les signalements passent par PostgreSQL `LISTEN/NOTIFY`. Celui reçu par une réplique atteint les clients WebSocket de toutes les répliques, environ 50 ms mesurés.
  - Les collectes ne tournent que sur la réplique qui détient un verrou consultatif PostgreSQL (`pg_try_advisory_lock`). Si elle tombe, sa session se ferme et une autre reprend en 15 s au plus. La métrique `zelo_collector_leader` indique quelle réplique est meneuse.
  - Un PodDisruptionBudget, une mise à jour progressive sans indisponibilité et une répartition sur les nœuds évitent de couper le service lors d'une maintenance.
  - Limite connue : le quota de signalements par IP est compté par réplique, donc jusqu'à 2 fois plus permissif. Un compteur dans PostgreSQL ou Redis le rendra global si besoin.
- **Sondes séparées.** `livez` ne dépend pas de la base : une panne de PostgreSQL rend l'API « non prête », sans la faire redémarrer en boucle. `healthz` vérifie la base et sert de readiness.
- **Durcissement.**
  - Conteneur non root, système de fichiers en lecture seule, aucune capacité, seccomp `RuntimeDefault`, pas de jeton de service monté. PostgreSQL aussi tourne en non root (sans système de fichiers en lecture seule).
  - Pod Security `baseline` imposé sur l'espace de noms, `restricted` signalé.
  - NetworkPolicy fermées par défaut, en entrée comme en sortie. La base n'est ouverte qu'à l'API, l'API qu'à Traefik et à Prometheus. En sortie, l'API ne joint que la base, Valhalla, le DNS et Internet en 80/443.
  - Argo CD applique Zelo dans le projet `zelo` : uniquement l'espace de noms `zelo`, sans rôles ni liaisons. Un manifeste poussé sur `main` ne peut donc pas prendre la main sur le cluster.
  - Seuls `/v1` et `/healthz` sont exposés par l'Ingress, donc `/metrics` reste interne.
- **Secret hors Git.** Le mot de passe de la base est créé à la main, une fois. Plus tard, Sealed Secrets ou SOPS permettront de le versionner chiffré.
- **Alertes.**
  - API injoignable.
  - Données non rafraîchies depuis 3 cycles de leur source : 30 min pour le carburant, 15 min pour l'état des bornes, 72 h pour les parkings.
  - Collecte en échec 3 fois en une heure.
  - Disque du serveur : avertissement sous 20 % libres, critique sous 10 %.
  - Elles sont envoyées sur Discord. Le webhook est le secret `alertmanager-discord` (clé `webhook`) dans `monitoring`, créé par Ansible (`-e alertmanager_discord_webhook=…`) ou à la main. Tant qu'il manque, Alertmanager ne démarre pas.

## Disque

Base, sauvegardes, images et graphe routier partagent le disque de la VM. Les tailles demandées par les volumes (5 et 10 Go) ne limitent rien : `local-path` ne les applique pas. Quand l'alerte part, chercher d'abord ce qui prend la place, sur le serveur :

```sh
df -h /
sudo du -sh /var/lib/rancher/k3s/storage/* /var/lib/rancher/k3s/agent/containerd # volumes, images
kubectl -n zelo exec db-0 -- psql -U zelo -c "SELECT relname, pg_size_pretty(pg_total_relation_size(oid)) FROM pg_class WHERE relkind = 'r' ORDER BY pg_total_relation_size(oid) DESC LIMIT 10"
```

- **Images** : `sudo k3s crictl rmi --prune` retire celles qu'aucun conteneur n'utilise. Sans risque, elles se téléchargent à nouveau.
- **Historique des bornes** : réduire les 90 jours de `PruneChargeHistory`. PostgreSQL réutilise la place libérée mais ne la rend au disque qu'après `VACUUM FULL charge_status_history`, qui bloque la table et demande la taille finale en place libre.
- **Sinon** : agrandir le disque (`disk_gb`, Terraform).

Ne pas supprimer de sauvegarde avant d'avoir vérifié la copie distante.

## Installation sur le homelab

La VM et le cluster sont décrits en code : voir [`infra/`](../infra/README.md) (Terraform crée la VM sur Proxmox, Ansible installe K3s, Argo CD et ces applications). Les étapes ci-dessous en sont l'équivalent manuel, sur une VM Linux existante (2 vCPU et 4 Go de RAM au minimum).

```sh
# 1. K3s (Traefik et stockage local inclus)
curl -sfL https://get.k3s.io | sh -
export KUBECONFIG=/etc/rancher/k3s/k3s.yaml

# 2. Argo CD
kubectl create namespace argocd
kubectl apply -n argocd --server-side -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# 3. Mot de passe de la base (hexadécimal : sûr dans une URL de connexion)
kubectl create namespace zelo
kubectl -n zelo create secret generic zelo-db --from-literal=password="$(openssl rand -hex 24)"
# Facultatif : vigilances Météo-France (clé « API Key » de DonneesPubliquesVigilance sur portail-api.meteofrance.fr)
kubectl -n zelo create secret generic zelo-meteofrance --from-literal=api-key='…'
# Clé des empreintes d'appareil et de réseau (ADR 0023). À ne jamais changer sans raison : une autre clé
# fait de chaque appareil un inconnu (votes et preuves comptés une fois de plus).
kubectl -n zelo create secret generic zelo-voter --from-literal=key="$(openssl rand -hex 32)"

# 4. Supervision : mot de passe Grafana et webhook Discord des alertes (Discord : salon → Intégrations → Webhooks)
kubectl create namespace monitoring
kubectl -n monitoring create secret generic grafana-admin --from-literal=user=admin --from-literal=password="$(openssl rand -hex 24)"
kubectl -n monitoring create secret generic alertmanager-discord --from-literal=webhook='https://discord.com/api/webhooks/…'

# 5. Applications (monitoring d'abord : ses CRD servent à Zelo)
kubectl apply -f deploy/argocd/monitoring.yaml
kubectl apply -f deploy/argocd/project.yaml
kubectl apply -f deploy/argocd/zelo.yaml
```

L'image est publiée sur GHCR au premier passage de la CI sur `main`. Rends le paquet public dans GitHub (Packages → zelo-api → Package settings → Change visibility). Sinon, ajoute un `imagePullSecret`.

Ensuite :

- **API** : fais pointer `api.zelo.lan` vers l'IP de la VM (DNS local ou fichier hosts), puis ouvre `http://api.zelo.lan/healthz`.
- **Argo CD** : `kubectl -n argocd port-forward svc/argocd-server 8443:443`. Le mot de passe `admin` se lit avec `kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d`.
- **Grafana** : `kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80`, tableau de bord « Zelo · API ». Le mot de passe `admin` se lit avec `kubectl -n monitoring get secret grafana-admin -o jsonpath='{.data.password}' | base64 -d`.

L'API est publiée sur Internet en HTTPS, sans ouvrir de port, par un Cloudflare Tunnel (`overlays/homelab/tunnel.yaml`, deux pods `cloudflared`). Son jeton est le secret `zelo-tunnel` (clé `token`), créé par Ansible (`-e cloudflare_tunnel_token=…`). Dans Cloudflare Zero Trust, le nom public pointe vers `http://api.zelo.svc.cluster.local`. L'API tourne avec `TRUST_PROXY=true` : elle lit la vraie IP des clients dans `CF-Connecting-IP`, pour les connexions venues des pods (`TRUSTED_PROXIES`). Traefik tourne en DaemonSet avec `externalTrafficPolicy: Local` (rôle Ansible `k3s`) : sans ça, il ne voit que l'IP d'un nœud et tous les clients partagent le même quota.

## Vérifier en local

```sh
kustomize build deploy/overlays/homelab | kubeconform -strict -summary -schema-location default \
  -schema-location 'https://raw.githubusercontent.com/datreeio/CRDs-catalog/main/{{.Group}}/{{.ResourceKind}}_{{.ResourceAPIVersion}}.json'
yq '{"groups": .spec.groups}' deploy/monitoring/alerts.yaml > rules.yml && promtool test rules deploy/monitoring/alerts_test.yml
```

La CI (job `deploy`) fait les mêmes vérifications à chaque pull request.
