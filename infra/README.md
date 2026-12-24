# Infrastructure

| Dossier | Rôle |
|---|---|
| `compose.yaml` | Environnement de développement (Docker Compose) : API, PostGIS, Valhalla, tunnel |
| `terraform/` | VM du cluster sur le Proxmox du homelab : Debian 13, cloud-init, IP fixe, clé SSH |
| `ansible/` | Installation de la VM : système, K3s, Argo CD, puis les applications de `deploy/argocd` |
| `reprendre-base.sh` | Reprise de la base de la VM Docker Compose dans le cluster (#237) |

> **État réel au 03/12/2026** : le cluster n'a jamais été créé. Zelo tourne sur la VM 101 du Proxmox, avec `compose.yaml`, mis à jour à la main (`git pull` puis `docker compose --profile sauvegarde-distante up -d --build`). La bascule vers le cluster est suivie par #237.

Le cluster se reconstruit de zéro en deux commandes ; ensuite, Argo CD le tient à jour depuis `main` (voir [`deploy/`](../deploy/README.md) et l'[ADR 0010](../docs/adr/0010-infra-en-code.md)).

```mermaid
flowchart LR
  TF["terraform apply"] -- "API Proxmox" --> VM["VM zelo-k3s<br/>Debian 13"]
  TF -- "inventory.ini" --> AN["ansible-playbook site.yml"]
  AN -- "SSH" --> VM
  AN --> K3s["K3s"] --> Argo["Argo CD"]
  Argo -- "deploy/argocd" --> Apps["monitoring · zelo"]
```

## Prérequis

- Sur le PC : Terraform 1.9 ou plus, Ansible 2.17 ou plus (`pipx install ansible-core`), une clé SSH.
- Sur Proxmox, une seule fois :
  - Activer le type de contenu **Import** sur le stockage `local` (Datacenter → Storage → local → Content). Proxmox 8.4 ou plus.
  - Créer un jeton d'API pour Terraform :
    ```sh
    pveum user add terraform@pve
    pveum role add Terraform -privs "Datastore.Allocate Datastore.AllocateSpace Datastore.AllocateTemplate Datastore.Audit Pool.Allocate Sys.Audit Sys.Console Sys.Modify SDN.Use VM.Allocate VM.Audit VM.Clone VM.Config.CDROM VM.Config.Cloudinit VM.Config.CPU VM.Config.Disk VM.Config.HWType VM.Config.Memory VM.Config.Network VM.Config.Options VM.Migrate VM.PowerMgmt"
    pveum aclmod / -user terraform@pve -role Terraform
    pveum user token add terraform@pve zelo --privsep 0
    ```
- Les paquets GitHub `zelo-api` et `zelo-valhalla` en visibilité publique, sinon le cluster ne peut pas tirer les images.

## Créer le cluster

```sh
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars   # endpoint, jeton, IP fixe, clé SSH publique
terraform init
terraform apply                                 # VM créée et démarrée, inventaire Ansible écrit

cd ../ansible
ansible-galaxy collection install -r requirements.yml
ansible-playbook site.yml                       # ~10 min, dont le premier déploiement de Zelo
```

Ensuite, depuis le PC :

```sh
export KUBECONFIG=$PWD/kubeconfig               # écrit par Ansible
kubectl get pods -A
kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80   # Grafana, tableau de bord « Zelo · API »
```

## Reprendre la VM Docker Compose

Une fois le cluster créé, mais avant d'arrêter la VM 101 :

1. **Clé des empreintes** : relis-la dans `infra/.env` de la VM 101 (`VOTER_KEY=…`), puis passe-la à Ansible pour que les appareils déjà vus restent reconnus (ADR 0023). Sans la variable, Ansible génère une clé neuve.
   ```sh
   ansible-playbook site.yml -e zelo_voter_key=… -e meteofrance_api_key=… -e zelo_admin_token=… -e cloudflare_tunnel_token=…   # ou ansible-vault
   ```
2. **Base** : sur la VM 101, `sudo docker compose exec -T db pg_dump -U zelo -Fc --no-owner zelo > zelo-101.dump`. Copie le fichier sur le PC, puis lance :
   ```sh
   ./reprendre-base.sh zelo-101.dump
   ```
   - Le script arrête l'API et suspend la synchronisation automatique d'Argo CD, pour que rien n'écrive pendant la reprise.
   - La restauration se fait dans une base neuve, qui ne remplace l’actuelle qu’une fois complète : si elle échoue, la base du cluster reste comme avant.
   - Argo CD reprend la main à la fin, même en cas d'erreur.

## Page du tableau de bord

Une fois, sur [Cloudflare](https://dash.cloudflare.com) (ADR 0036) :

1. **Workers & Pages → Create application → Pages → Connect to Git**, puis le dépôt `zelo`. Donne accès à ce dépôt seulement.
2. Réglages de construction :
   - *Project name* : `zelo-admin`, *Production branch* : `main`
   - *Build command* : `npm run build`, *Build output directory* : `dist`
   - *Root directory* : `apps/admin`
3. **Settings → Build → Build watch paths**, *Include* : `apps/admin/*` et `apps/mobile/assets/signaler/*`. Sans ce réglage, chaque fusion reconstruit la page.
4. **Custom domains → Set up a domain** : `zelo-admin.skadetweaks.com`, l'adresse d'`ADMIN_URL`. Sur `zelo-admin.pages.dev`, la page s'affiche mais personne ne peut s'y connecter.

## Connexion GitHub du tableau de bord

Quand la page est en ligne (ADR 0035) :

1. Sur GitHub, **Settings → Developer settings → OAuth Apps → New OAuth app** :
   - *Homepage URL* : `https://zelo-admin.skadetweaks.com`
   - *Authorization callback URL* : `https://zelo.skadetweaks.com/v1/admin/callback`
   - puis **Generate a new client secret**.
2. Relève le numéro de chaque compte de l'équipe : champ `id` de `https://api.github.com/users/pseudo`.
3. Ajoute au fichier de secrets d'Ansible, jamais au dépôt : `zelo_github_id`, `zelo_github_secret` et `zelo_admin_team: "Luka:123, Alex:456"`.
4. Rejoue `ansible-playbook site.yml`, puis redémarre l'API, qui ne lit l'équipe qu'au démarrage : `kubectl -n zelo rollout restart deployment/api`.

Pour ajouter ou retirer quelqu'un, reprends les étapes 3 et 4. Un compte refusé laisse son numéro dans les journaux : `kubectl -n zelo logs -l app.kubernetes.io/name=api --tail=-1 | grep "connexion refusée"`.

## Rejouer

- `ansible-playbook site.yml` est sans effet de bord sur une VM déjà installée. Il ne change jamais le mot de passe de la base.
- Monter de version K3s ou Argo CD, c'est changer `group_vars/k3s.yml` dans une PR, puis rejouer.
- `terraform apply` ne recrée pas la VM quand l'image Debian ou la clé change. Les mises à jour du système passent par Ansible (et `unattended-upgrades`).

## Ce qui reste hors du code

- **L'état Terraform** (`terraform.tfstate`) reste sur le PC, ignoré par Git : il contient le jeton. Pour une équipe, il faudrait un backend partagé (S3/MinIO, HTTP Gitlab…).
- **Le mot de passe de la base** est créé par Ansible dans le cluster, jamais écrit ailleurs.
- **Vérifié** : Terraform (`fmt`, `validate` sur le fournisseur réel) et Ansible (syntaxe, `ansible-lint` profil production) en CI. Le rôle `base` et la préparation de K3s ont aussi été rejoués sur une Debian 13 de test. L'installation de K3s et d'Argo CD n'a pas pu l'être dans ce bac à sable : elle sera validée au premier `ansible-playbook` sur le homelab.
