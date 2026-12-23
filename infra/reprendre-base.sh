#!/usr/bin/env bash
# Reprend dans le cluster la base de la VM Docker Compose (VM 101, #237).
#   ./reprendre-base.sh zelo-101.dump
#
# Le dump se fait sur la VM 101, dans ~/zelo/infra :
#   sudo docker compose exec -T db pg_dump -U zelo -Fc --no-owner zelo > zelo-101.dump
# puis se copie là où kubectl atteint le cluster (KUBECONFIG écrit par Ansible).
#
# Pendant la reprise, l'API est arrêtée et Argo CD ne la relance pas : rien n'écrit dans la base. La
# restauration se fait dans une base neuve, qui ne remplace l'actuelle qu'une fois complète : si elle
# échoue, la base du cluster reste comme avant. pg_restore --clean ne convient pas : la base du cluster
# peut avoir des tables absentes du dump, qui empêchent de supprimer PostGIS.
# Argo CD reprend la main à la sortie, même en cas d'erreur.
set -euo pipefail

dump=${1:?usage : $0 fichier.dump}
[ -s "$dump" ] || { echo "reprendre-base.sh : $dump est vide ou absent" >&2; exit 1; }
argo_app="$(dirname "$0")/../deploy/argocd/zelo.yaml"
k() { kubectl -n zelo "$@"; }

kubectl -n argocd patch application zelo --type json -p '[{"op":"remove","path":"/spec/syncPolicy/automated"}]'
trap 'kubectl apply -f "$argo_app" >/dev/null && echo "Argo CD reprend la synchronisation automatique."' EXIT

k scale deploy/api --replicas=0
for _ in $(seq 60); do
  [ -z "$(k get pods -l app.kubernetes.io/name=api -o name)" ] && break
  sleep 2
done
[ -z "$(k get pods -l app.kubernetes.io/name=api -o name)" ] || { echo "reprendre-base.sh : l'API ne s'arrête pas" >&2; exit 1; }

db() { k exec db-0 -- "$@"; }

db dropdb -U zelo --force --if-exists zelo_reprise
db createdb -U zelo -T template0 zelo_reprise
k exec -i db-0 -- pg_restore -U zelo -d zelo_reprise --no-owner --single-transaction < "$dump"
db dropdb -U zelo --force zelo
db psql -U zelo -d postgres -qc 'ALTER DATABASE zelo_reprise RENAME TO zelo'
echo "Base reprise depuis $dump."

k scale deploy/api --replicas=2
k rollout status deploy/api --timeout=180s
