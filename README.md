<p align="center">
  <img src="docs/assets/banner.png" alt="Zelo, l'app de la fin du trajet : se garer, recharger, faire le plein" width="100%">
</p>

<p align="center">
  <a href="https://github.com/cytrafps/zelo/actions/workflows/api.yml"><img src="https://github.com/cytrafps/zelo/actions/workflows/api.yml/badge.svg" alt="API"></a> <a href="https://github.com/cytrafps/zelo/actions/workflows/web.yml"><img src="https://github.com/cytrafps/zelo/actions/workflows/web.yml/badge.svg" alt="Web"></a>
  <img src="https://img.shields.io/badge/Go-1.26-00ADD8?logo=go&logoColor=white" alt="Go 1.26">
  <img src="https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white" alt="Expo SDK 58">
  <img src="https://img.shields.io/badge/PostGIS-17-336791?logo=postgresql&logoColor=white" alt="PostGIS 17">
  <img src="https://img.shields.io/badge/donn%C3%A9es-ouvertes-16A34A" alt="Données ouvertes">
</p>

# Zelo

L'app de la fin du trajet : se garer, recharger, faire le plein, retrouver sa voiture.
Projet annuel B3, ESGI Reims (spécialité Systèmes, Réseaux et Cloud).

**Le parcours** : choisir une destination, ou toucher un parking, une borne, une station. Zelo propose où s'arrêter, avec le prix et la marche jusqu'à destination. L'aperçu montre jusqu'à trois itinéraires, l'heure d'arrivée marche comprise et les signalements sur le chemin. Le guidage suit la voiture, recalcule l'itinéraire si on s'écarte, puis enregistre la voiture au parking et continue à pied.

## Architecture

```mermaid
flowchart LR
  subgraph Sources["Données ouvertes"]
    F["Prix des carburants<br/>toutes les 10 min"]
    B["Bornes IRVE<br/>statique 24 h · dynamique 5 min"]
    O["OpenStreetMap<br/>parkings, feux, stops, aires, 24 h"]
  end
  subgraph Serveur["services/api (Go)"]
    J["Collecte planifiée"]
    A["API REST"]
    W["WebSocket /v1/live"]
  end
  V["Valhalla<br/>itinéraires, France entière"]
  DB[("PostgreSQL + PostGIS")]
  App["App mobile<br/>Expo + MapLibre"]

  F --> J
  B --> J
  O --> J
  J --> DB
  A <--> DB
  App -- "GET stations, bornes, parkings" --> A
  App -- "POST signalement" --> A
  App -- "GET itinéraire" --> A
  A -- "calcul" --> V
  A -- "diffusion" --> W
  W -- "temps réel" --> App
```

## Contenu du dépôt

| Dossier | Rôle |
|---|---|
| `services/api` | API en Go : collecte des données ouvertes, API REST, signalements en temps réel (WebSocket), métriques Prometheus |
| `services/valhalla` | Image Valhalla (itinéraires) avec le graphe routier de la France entière, reconstruite chaque semaine par la CI |
| `apps/mobile` | App React Native + Expo : carte MapLibre, stations, bornes, parkings, signalements en temps réel |
| `apps/admin` | Tableau de bord de l'équipe (React + MapLibre GL JS), servi par Cloudflare Pages : état, données, signalements, serveur (ADR 0036) |
| `apps/web` | Tableau de bord ville (React + MapLibre GL JS) : stationnement, recharge, carburant, signalements |
| `infra` | Développement (Docker Compose) et homelab décrit en code : VM Proxmox en Terraform, cluster K3s en Ansible ([guide](infra/README.md)) |
| `deploy` | Production sur K3s en GitOps : Kustomize, Argo CD, Prometheus et Grafana ([guide](deploy/README.md)) |
| `tests/charge` | Test de charge k6 et résultats, bascule d'une réplique comprise ([résultats](tests/charge/README.md)) |
| `prototypes` | Prototypes jetables pour lever un risque avant de coder (vision sur vidéo, mesure sur le téléphone) |
| `docs` | [Décisions d'architecture](docs/adr/README.md), [produit](docs/produit/README.md), [maquettes](docs/maquettes/README.md) et visuels |

Branches, commits et PR : voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Démarrer

### Prérequis

| Quoi | Pourquoi |
| --- | --- |
| Git | Récupérer le dépôt |
| Node 20.19+ (22 LTS conseillé) | Script de dev, dépendances, Metro |
| GitHub CLI (`gh`) | Ouvrir les PR et suivre la CI depuis le terminal |
| Docker Desktop | API et base en local ; inutile si l'API tourne ailleurs (`--api`, voir plus bas) |
| Compte Expo gratuit ([expo.dev/signup](https://expo.dev/signup)) | Development build Android dans le cloud EAS |
| Téléphone Android, même Wi-Fi que le PC | L'app ; un iPhone demande un compte Apple Developer payant |

Rien d'autre côté Android : ni Android Studio, ni SDK. Le build se fait chez EAS, et `eas-cli` passe par `npx`.

Windows (PowerShell, puis rouvrir le terminal) :

```powershell
winget install Git.Git OpenJS.NodeJS.LTS GitHub.cli
winget install Docker.DockerDesktop   # seulement pour l'API en local
gh auth login                          # GitHub.com, HTTPS, navigateur
gh repo clone cytrafps/zelo
cd zelo
```

macOS : `brew install git node gh` et `brew install --cask docker`, puis les mêmes `gh`.

Au premier lancement de `npm run dev`, Windows demande d'autoriser Node.js dans le pare-feu : coche **Réseaux privés**, sinon le téléphone ne joint pas Metro. Le Wi-Fi du PC doit être en profil « Privé ».

Sur un PC neuf, le script ne sait pas quel build est installé sur le téléphone. Il demande si le dernier build EAS est déjà installé : réponds `n` en cas de doute, il en refait un (environ 15 min).

### Lancer

```sh
npm run dev     # API + base, dépendances, compte Expo, build Android si besoin, puis QR code à scanner
npm run stop    # arrête l'API et la base (les données restent)
```

Le script `scripts/dev.mjs` fait tout dans l'ordre :

1. Il vérifie Node et Docker, puis trouve l'IP du PC sur le Wi-Fi.
2. Il lance l'API et attend la première collecte de chaque source.
3. Il installe les dépendances de l'app.
4. Il te connecte à Expo.
5. Il refait le development build Android seulement si la partie native a changé : il compare l'empreinte Expo du projet.
6. Il démarre Metro, avec l'adresse de l'API déjà réglée.

Options : `npm run dev -- --rebuild` force un nouveau build, `npm run dev -- --ip 192.168.1.20` impose l'IP du PC.

**PC sans Docker** (Windows allégé sans WSL, par exemple) : fais tourner l'API sur une autre machine du réseau, puis pointe l'app dessus.

```sh
# Sur une VM Linux (Ubuntu Server sur Proxmox par exemple)
curl -fsSL https://get.docker.com | sh
git clone https://github.com/cytrafps/zelo && cd zelo
docker compose -f infra/compose.yaml up -d --build

# Sur le PC
npm run dev -- --api http://<ip-de-la-vm>:8080
```

API seule :

```sh
docker compose -f infra/compose.yaml up --build
```

Au démarrage, l'API crée le schéma PostGIS puis collecte les sources. Ensuite :

```sh
curl "localhost:8080/v1/fuel-stations?bbox=3.98,49.22,4.08,49.28"     # stations + prix
curl "localhost:8080/v1/charge-stations?bbox=3.98,49.22,4.08,49.28"    # bornes + disponibilité
curl -X POST localhost:8080/v1/reports -d '{"kind":"accident","lat":49.2535,"lon":4.0322}'
```

Développement de l'API sans Docker (Go 1.26 et une base PostGIS) :

```sh
cd services/api
go test ./...
DATABASE_URL=postgres://zelo:zelo@localhost:5432/zelo?sslmode=disable go run ./cmd/api
go run ./cmd/api -once   # collecte une fois toutes les sources puis quitte
```

### API accessible depuis Internet (HTTPS, téléphone en 4G)

Cloudflare Tunnel publie l'API en HTTPS sans ouvrir de port sur ta box : `cloudflared` se connecte vers Cloudflare, rien ne rentre. Les WebSocket passent aussi.

**Pour tester tout de suite, sans compte.** Cloudflare donne une adresse aléatoire en `trycloudflare.com`, nouvelle à chaque redémarrage :

```sh
printf "TRUST_PROXY=true\nVOTER_KEY=$(openssl rand -hex 32)\n" > infra/.env   # vraie IP client ; clé exigée par l'API publique
docker compose -f infra/compose.yaml --profile tunnel-rapide up -d
docker compose -f infra/compose.yaml logs tunnel-rapide | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com'
```

Ensuite, sur le PC : `npm run dev -- --api https://….trycloudflare.com --tunnel`. Avec `--tunnel`, le code de l'app passe aussi par un tunnel Expo : le téléphone peut être en 4G.

**Adresse fixe sur ton domaine**, pour la démo et l'APK à partager. Le domaine doit être géré par Cloudflare.

1. Dans Cloudflare Zero Trust, va dans **Networks → Tunnels → Create a tunnel** et choisis Cloudflared. Copie le jeton.
2. Dans l'onglet *Public Hostname*, crée `api.<ton-domaine>` vers le service `http://api:8080`.
3. Lance le tunnel :
   ```sh
   printf "TRUST_PROXY=true\nTUNNEL_TOKEN=<jeton>\nVOTER_KEY=$(openssl rand -hex 32)\n" > infra/.env   # .env est ignoré par Git
   docker compose -f infra/compose.yaml --profile tunnel up -d
   ```

**APK autonome à partager** (équipe, jury) : elle embarque l'adresse de l'API et n'a besoin ni du PC ni de Metro.

```sh
cd apps/mobile
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://api.<ton-domaine> --visibility plaintext
npx eas-cli@latest build -p android --profile preview
```

### Sauvegardes de la base

Le service `backup` fait un `pg_dump` chaque nuit à 3 h dans `infra/backups/` (14 jours gardés, une
sauvegarde au démarrage s'il n'y en a pas du jour). Ça protège d'une erreur ou d'une base
corrompue, pas d'une panne du disque : la copie hors de la machine se fait avec rclone. Sur Drive aussi,
les copies de plus de 15 jours sont effacées, sans passer par la corbeille.

Une fois, sur la VM (Google Drive, fichiers chiffrés côté VM) :

```sh
mkdir -p infra/rclone
# --user : le fichier de config reste à toi (sinon il appartient à root et devient illisible)
docker run --rm -it --user "$(id -u):$(id -g)" -v "$PWD/infra/rclone:/config/rclone" rclone/rclone:1.71 config
#  1. « n » → nom gdrive, type drive (22), scope drive.file (3), pas de navigateur sur la VM (n) :
#     lancer sur le PC la commande « rclone authorize … » affichée, puis coller le jeton obtenu
#  2. « n » → nom exact zelo-sauvegardes (ou RCLONE_REMOTE=…: dans infra/.env), type crypt (15),
#     remote gdrive:zelo, mots de passe générés (g, 256) : à garder dans ton gestionnaire de mots
#     de passe, sans eux les sauvegardes sont illisibles
chmod 600 infra/rclone/rclone.conf
docker compose -f infra/compose.yaml --profile sauvegarde-distante up -d
docker compose -f infra/compose.yaml logs backup-distant   # « copie distante faite »
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD/infra/rclone:/config/rclone" rclone/rclone:1.71 ls zelo-sauvegardes:
```

Restaurer une sauvegarde (remplace le contenu de la base) :

```sh
docker compose -f infra/compose.yaml stop api
docker compose -f infra/compose.yaml exec -T db pg_restore -U zelo -d zelo --clean --if-exists --no-owner < infra/backups/zelo-AAAAMMJJ-HHMM.dump
docker compose -f infra/compose.yaml start api
```

Sur le cluster K3s, le CronJob `sauvegarde-db` (`deploy/base/backup.yaml`) fait le même `pg_dump` à
3 h dans le volume `sauvegardes`, et la même copie rclone si le secret `zelo-rclone` existe. Les
alertes `ZeloSauvegardeAncienne` (plus de 26 h) et `ZeloSauvegardeEnEchec` préviennent sur Discord.
Une fois la copie faite, l'heure est notée dans la base pour le tableau de bord (ADR 0034).

```sh
# Même configuration rclone que ci-dessus (fichier infra/rclone/rclone.conf)
kubectl -n zelo create secret generic zelo-rclone --from-file=rclone.conf=infra/rclone/rclone.conf --from-literal=remote=zelo-sauvegardes:
kubectl -n zelo create job --from=cronjob/sauvegarde-db sauvegarde-essai   # essai tout de suite
kubectl -n zelo logs job/sauvegarde-essai --all-containers   # « sauvegarde … », « copie distante faite »
```

## API

Les réponses JSON de plus de 1 Ko sont compressées en gzip quand le client l'accepte. OkHttp (Android) et NSURLSession (iOS) le font d'eux-mêmes : `/v1/ev-models` passe de 248 Ko à 46 Ko (#258).

| Méthode et route | Description |
|---|---|
| `GET /v1/fuel-stations?bbox=minLon,minLat,maxLon,maxLat` | Stations, prix par carburant et ruptures de stock en cours (`outOfStock`) ; `open` (délivre du carburant maintenant, `null` si les horaires du moment ne sont pas publiés), `automate` (24/24), `opensAt` (prochaine ouverture d'une station fermée, si connue) (zone de 1° de côté maximum, 500 résultats) |
| `GET /v1/fuel-trend?bbox=…&fuel=E10[&days=30]` | Prix moyen, minimum et maximum d'un carburant (`Gazole`, `SP95`, `SP98`, `E10`, `E85`, `GPLc`) pour chacun des derniers jours (35 au plus) : nombre de stations, jour collecté ou non (`complete`), évolution sur 7 jours station par station (`week`, `null` sans 7 jours d'historique) |
| `GET /v1/closures?bbox=…` | Fermetures de rues publiées dans DiaLog et pas encore terminées : nom, lien vers l'arrêté, début et fin (`null` si sans limite), à heures fixes ou non, en cours ou non, tracé (en cours d'abord) |
| `GET /v1/road-events?bbox=…` | Événements en cours des routes nationales publiés par Bison Futé (DIR, pas les conducteurs) : `kind` (`route_fermee`, `travaux`, `voie_reduite`, `accident`, `vehicule_arrete`, `obstacle`, `animal`, `neige`, `bouchon`), `detail` (type DATEX II), `road` (« N31 »), `comment` (arrêté, lieu), `from`, `to` (`null` si non annoncée), `line` (un point, ou début et fin du tronçon, `[lon, lat]`) ; le plus récent d'abord. Rien n'est servi si le flux n'a pas répondu depuis 1 h (ADR 0019) |
| `GET /v1/charge-stations?bbox=…` | Stations de recharge : puissance max, prises, points de charge, nombre de points libres (`null` si aucun état publié depuis 24 h), prix au kWh quand l'opérateur le publie |
| `GET /v1/charge-stations/{id}/points` | Points d'une station, chacun avec le moteur de confiance (ADR 0022) : `trust.pFree` (probabilité qu'il soit libre), `pWorks`, `state` (`libre`, `occupee`, `en_panne`, `incertain`), `evidence` (nombre de preuves), `lastSeenAt` (dernière preuve), `checks` et `lastCheckAt` (preuves terrain seules, sans le statut officiel), et la fiabilité mesurée de l'opérateur. La liste des stations porte le même `trust`, résumé par station |
| `POST /v1/confirmations` | Preuve terrain sur un point de charge : `{"pointId", "kind"}` avec `kind` = `marche`, `en_panne`, `paiement_refuse`, `libre` ou `occupee` (« elle marche ? », caméra ; un paiement refusé compte moitié d'une panne). Renvoie le point réévalué par le moteur de confiance ; un renvoi du même appareil dans les 10 min est ignoré (200 au lieu de 201). Limitée par adresse IPv4 ou par /64 IPv6 |
| `GET /v1/parkings?bbox=…` | Parkings publics : places, payant ou gratuit, hauteur max, places PMR et recharge, horaires, tarifs pour 1 h, 3 h et 24 h quand ils ont été relevés (plus grands d'abord) |
| `GET /v1/places?near=lat,lon&q=texte` ou `&category=manger` | Restaurants, commerces, santé et services les plus proches, partout en France (30 au plus) : nom, type, cuisine, adresse, horaires, téléphone, site. `q` accepte « resto italien », « mcdo », « étoile d'or » ; le texte n'est ni gardé ni journalisé |
| `GET /v1/reports?bbox=…` | Signalements encore actifs |
| `POST /v1/reports` | `{"kind", "lat", "lon"}` ; types : `accident`, `travaux`, `bouchon`, `obstacle`, `route_fermee`, `place_liberee`, `borne_hs` ; 5 par IP puis 1 toutes les 12 s |
| `POST /v1/reports/{id}/votes` | `{"up": true}` (toujours là) ou `false` (plus là) ; un vote par appareil (`X-Zelo-Device`), modifiable ; jamais sur son propre signalement (409) |
| `POST /v1/road` | `{"points": [{"lat", "lon"}, …]}`, les 2 à 50 dernières positions (la plus récente en dernier) : la route sous la voiture d'après la carte (ADR 0016), recalée par Valhalla (`trace_attributes`) : `lanes`, `class`, `use`, `names`, `roundabout`, `tunnel`, `bridge`, et `shape` (tracé du tronçon, `[lon, lat]`), avec `signs` : les panneaux de vitesse connus du tronçon (`kind`, `speed`, `reminder`, `aheadM`, `vehicles`, `alongM` depuis le début du tronçon, `side` droite, gauche ou incertain ; ADR 0025). Rien n'est gardé. 422 hors de la carte (« aucune route sous ces positions ») ou quand les positions ne se relient pas en un trajet (« positions impossibles à recaler sur une route ») ; même limite que `/v1/route` |
| `GET /v1/route?from=lat,lon&to=lat,lon&mode=car\|moto\|bike\|walk` | `{"routes": […]}`, du plus rapide au plus lent : distance (m), durée (s), tracé `[lon, lat]`, étapes en français ; en voiture, `areas` liste les aires d'autoroute desservies (distance, services, prix du carburant, bornes libres) et chaque étape peut porter `control` (`feu`, `stop` : « Au feu, tournez… ») et `lanes` (voies à l'approche, `take` sur celles à prendre) ; en voiture et à moto, `limits` donne les limitations de vitesse d'OpenStreetMap le long du tracé (`at` en mètres depuis le départ, `kmh`, 0 si inconnue) et `dangers` les zones de danger de la liste publique (`fromM`, `toM` : une section, jamais un point, ADR 0027) ; `toll` donne le péage du trajet (`price`, `complete`, `gares`, `asOf`, et `estimate`, le total estimé en euros quand il manque un tarif) et `stops`, les péages franchis dans l'ordre (`lat`, `lon`, `kind` : `ticket` ou `paiement`, `price` quand il est sûr). Options : `alternates=0..2`, `heading` (cap au départ, en °), `depart` (heure Unix, 7 jours au plus), `avoid=tolls,highways`. 422 hors de la zone couverte ; 20 par IP puis 1 par seconde |
| `GET /v1/durations?from=lat,lon&to=lat,lon[&to=…]&mode=car\|moto\|bike\|walk` | `{"durations": [{"duration", "distance"}, …]}` (s, m) vers chaque arrivée, dans l'ordre demandé, 8 au plus ; `null` sans itinéraire. Même calcul que `/v1/route`, rues fermées comprises, sans tracé ni péage : les durées de l'accueil et de la recherche. Chaque arrivée compte pour un itinéraire dans la limite de `/v1/route` |
| `GET /v1/conditions?at=lat,lon` | Le temps qu'il fait au point (ADR 0016) : `weatherCode` (WMO), `visibilityM` (absente si aucun modèle ne la donne), `day`, `snowfallCm`, `precipitationMm`, `temperature`, et `labels` parmi `brouillard`, `neige`, `pluie`, `nuit`. Open-Meteo en cache par maille de 2 km pendant 15 min ; `null` hors de la zone couverte ou si Open-Meteo ne répond pas |
| `POST /v1/route/conditions` | `{"coordinates": [[lon, lat], …]}` (le tracé de `/v1/route`, 20 000 points au plus) : `segments`, les tronçons où la météo est dangereuse (`hazard` parmi `brouillard`, `neige`, `verglas`, `pluie forte` ; `fromM`, `toM` depuis le départ, `from`, `to` en `[lon, lat]`, `source` : `meteo`), `checkedM` (longueur lue, 300 km au plus) et `complete` (chaque point a répondu). Un point tous les 2 km, dans le même cache que `/v1/conditions` ; un point sans réponse ne porte aucun danger. Verglas : pluie ou bruine verglaçante, ou précipitations à 1 °C ou moins. Même limite que `/v1/route` (#209) |
| `GET /v1/park-ride?to=lat,lon[&from=lat,lon][&at=…]` | Parkings relais d'où le tram ou le bus (deux correspondances au plus) mène à moins de 800 m de la destination, sur le chemin depuis `from` : les trajets des deux prochaines heures, étape par étape (horaires GTFS Citura) |
| `GET /v1/live` | WebSocket : `report` (nouveau ou mis à jour) et `report_removed` sont poussés à tous les clients, quelle que soit l'instance |
| `GET /v1/admin/login`, `GET /v1/admin/callback` | Connexion au tableau de bord avec un compte GitHub (ADR 0035). Ramène à `ADMIN_URL`, avec `?connexion=refus` pour un compte hors de l'équipe ou `?connexion=echec` ; `?compte=autre` fait choisir le compte |
| `GET`, `DELETE /v1/admin/session` | Qui est connecté et le dernier passage de chacun ; se déconnecter |
| `GET /v1/admin/sources` | État de chaque source : `a_jour`, `en_cours`, `en_retard` ou `manquante`, éléments lus, dernière réussite et dix derniers passages avec leur erreur (ADR 0034) |
| `GET /v1/admin/activity?days=1\|7\|30` | Trajets par heure ou par jour et la période d'avant, part calculée en moins de 1 s, incidents à 5 minutes près (`serveur`, `itineraires`, `rapidite`, `signalements`, `donnees`, `sauvegarde`) ; `since` : début du suivi, on ne sait rien d'avant |
| `GET /v1/admin/server` | Disque et mémoire de la machine, version en ligne, date de la carte des routes, dernière sauvegarde, appels météo du jour ; `null` pour ce qui ne se lit pas |
| `POST /v1/admin/sources/{source}/runs` | Relance une collecte tout de suite (202). Comme tout `/v1/admin` : connexion GitHub ou jeton de l'équipe (`Authorization: Bearer`), 404 sinon, action signée dans le journal (ADR 0033) |
| `GET /v1/admin/reports` | Les signalements visibles dans toute la France, 500 au plus, les plus récents d'abord |
| `DELETE /v1/admin/reports/{id}` | Retire un signalement de toutes les cartes |
| `GET`, `POST /v1/admin/occultations`, `DELETE /v1/admin/occultations/{id}` | Interdictions préfectorales (ADR 0027) : celles en cours, en saisir une, la lever avant sa fin |
| `GET /v1/admin/actions` | Journal de l'équipe, 200 dernières actions : heure, auteur, action, cible |
| `GET /healthz`, `GET /metrics` | Santé et métriques Prometheus (collectes, trafic par route, calculs d'itinéraire) |

Fiabilité des signalements, comme sur Waze :
- un signalement du même type à moins de 150 m d'un signalement actif n'en crée pas un second, il le confirme ;
- chaque « toujours là » prolonge le signalement de la moitié de sa durée de vie ;
- dès que 2 réseaux ou plus disent « plus là » (3 pour un accident, un obstacle ou une route fermée) et qu'ils sont plus nombreux que ceux qui confirment, il disparaît pour tout le monde ;
- l'identifiant d'appareil est aléatoire et sans compte, et le serveur n'en garde qu'une empreinte.

Aucun signalement de contrôle de police ni de radar n'est accepté (décret 2012-3, article R413-15 du code de la route).

## Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `DATABASE_URL` | (obligatoire) | Connexion PostgreSQL + PostGIS |
| `ADDR` | `:8080` | Adresse d'écoute |
| `IMPORT_DEPARTEMENTS` | vide | Départements couverts, codes INSEE séparés par des virgules (ex. `02,51,59`), ou `france` pour tous. Découpe exacte, sans déborder chez le voisin : bornes (code commune), parkings, feux, aires et péages (une requête Overpass par département). Prioritaire sur les boîtes pour tout cela |
| `IMPORT_BBOX` | vide (France entière) | Zone d'import des bornes (lignes sans code commune), des rues fermées, des événements des routes nationales et des ZFE ; à défaut de départements, aussi des parkings, des feux et des stops (obligatoire pour ces deux derniers) |
| `ZONE_NOM` | vide | La zone couverte dite à l'utilisateur (« la France »). Renvoyée par `GET /v1/zone?at=lat,lon` (`covered` : le point est dans les départements de `IMPORT_DEPARTEMENTS`, à défaut dans `AREAS_BBOX`) et avec l'erreur 422 `code: hors_zone` d'un itinéraire |
| `TRUST_PROXY` | `false` | Lire l'IP cliente dans `CF-Connecting-IP` (derrière Cloudflare), pour les connexions venues de `TRUSTED_PROXIES` seulement (obligatoire avec lui). Avec `true`, l'API est publique : elle refuse de démarrer sans `VOTER_KEY` |
| `GTFS_URL` | GTFS Grand Reims Mobilités (transport.data.gouv.fr) | Horaires du tram et des bus, rechargés chaque jour par chaque réplique |
| `GTFS_RT_URL` | GTFS-RT Grand Reims Mobilités (transport.data.gouv.fr) | Temps réel du tram et des bus (heures prévues, courses supprimées), lu toutes les 30 s |
| `AREAS_BBOX` | `IMPORT_BBOX` | Zone d'import des aires d'autoroute et des péages (OSM) sans départements, à caler sur celle du graphe routier |
| `TRUSTED_PROXIES` | vide | Réseaux des proxys de confiance (ex. `10.42.0.0/16`, Traefik sur K3s ; `172.30.0.0/24`, réseau `proxys` de Compose) : l'IP cliente est lue dans `X-Forwarded-For` |
| `RDW_APP_TOKEN` | vide | Jeton d'application de l'RDW (gratuit sur opendata.rdw.nl) pour `GET /v1/vehicules` : relève la limite de débit de l'API néerlandaise (ADR 0038) |
| `OPEN_METEO_PER_DAY` | `9000` | Appels à Open-Meteo par jour (heure de Paris), partagés par la météo, les conditions et toutes les répliques (recalés chaque minute par la base) ; au-delà, les points restent sans réponse (l'offre gratuite s'arrête à 10 000). Suivi dans `/metrics` : `zelo_open_meteo_calls_today` |
| `ADMIN_TOKEN` | vide (`/v1/admin` répond 404) | Jetons de l'équipe, un par personne : `Luka:jeton, Alex:jeton`. Le nom signe les actions dans le journal (ADR 0033) ; un jeton seul signe « admin » |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | vide (jetons seulement) | Application OAuth de GitHub pour la connexion au tableau de bord (ADR 0035) ; [la créer](infra/README.md#connexion-github-du-tableau-de-bord) |
| `ADMIN_TEAM` | vide | Équipe admise par GitHub : `Luka:123, Alex:456`, avec le numéro du compte (`https://api.github.com/users/pseudo`, champ `id`) |
| `ADMIN_URL` | vide | Adresse du tableau de bord, sans chemin : la seule page qui peut lire et agir. Même domaine que l'API |
| `METRICS_ADDR` | vide | `/metrics` sur cette adresse à part (ex. `:9090`), plus sur le port de l'API ; Compose l'utilise, le tunnel relayant tout le port 8080 |
| `LIVE_MAX_CLIENTS` | `5000` | Clients du flux temps réel par instance, au-delà refusés (le client réessaie) |
| `GOMEMLIMIT` | vide | Limite mémoire visée par Go, à ~90 % de la limite du conteneur |
| `OSM_EXTRAITS_URL` | vide | Adresse des extraits OpenStreetMap de la France entière (parkings, feux et stops, aires, péages, lieux), refaits chaque semaine par `services/osm` : `https://github.com/cytrafps/zelo/releases/download/osm-france`. Relus chaque jour, réimportés seulement s'ils ont changé. Vide : Overpass, zone par zone |
| `OVERPASS_URL` | `https://overpass-api.de/api/interpreter` | Instance Overpass pour ces mêmes données sans `OSM_EXTRAITS_URL` (exige `IMPORT_DEPARTEMENTS` ou `IMPORT_BBOX`), et pour les noms des arrêts |
| `WS_ORIGINS` | vide | Origines web autorisées pour le WebSocket (ex. `dashboard.zelo.app`) |
| `VALHALLA_URL` | vide (itinéraires désactivés) | Service Valhalla, ex. `http://valhalla:8002` ; jamais exposé directement |

## Sources de données

| Source | Fréquence | Licence |
|---|---|---|
| [Prix des carburants](https://www.prix-carburants.gouv.fr/rubrique/opendata/) | 10 min | Licence Ouverte 2.0 |
| [OpenStreetMap, extraits Geofabrik](https://download.geofabrik.de/europe/france.html) France et outre-mer (itinéraires, `services/osm`) | 7 j | ODbL |
| [Bornes IRVE statiques](https://transport.data.gouv.fr/datasets/685965d0ab901919e14a4a1b) | 24 h | Licence Ouverte 2.0 |
| [Horaires du réseau Grand Reims Mobilités](https://transport.data.gouv.fr/datasets/offre-de-transport-du-reseau-grand-reims-mobilites-communaute-urbaine-du-grand-reims) (GTFS, tram et bus) | 24 h | Licence Ouverte 2.0 |
| [Temps réel du réseau Grand Reims Mobilités](https://transport.data.gouv.fr/datasets/offre-de-transport-du-reseau-grand-reims-mobilites-communaute-urbaine-du-grand-reims) (GTFS-RT) | 30 s | Licence Ouverte 2.0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), extraits de `services/osm` (parkings, feux et stops, aires d'autoroute, péages, restaurants et commerces) ; Overpass pour les noms des arrêts | 7 j | ODbL (attribution « © contributeurs OpenStreetMap ») ; les extraits sont publiés sous la même licence |
| [Bornes IRVE dynamiques](https://transport.data.gouv.fr/) (bêta) | 5 min | Licence Ouverte 2.0 |
| Tarifs des parkings du centre, relevés sur les sites de [Champagne Parc Auto](https://www.cpa-champagneparcauto.com/parkings/) et d'[Effia](https://www.effia.com/) | Chaque jour, lus sur la page de chaque parking (dernier relevé manuel en secours), datés | Seul le tarif affiché sur place fait foi |
| Rues fermées : arrêtés publiés dans [DiaLog](https://dialog.beta.gouv.fr/) (base nationale de la réglementation de circulation), routes nationales fermées publiées par Bison Futé, et routes fermées signalées par les conducteurs | Chaque jour pour DiaLog, toutes les 10 min pour Bison Futé, en direct pour les signalements | Contournées par les itinéraires voiture, moto et vélo pendant qu'elles s'appliquent (créneaux horaires compris) ; pour Bison Futé, le début et la fin du tronçon fermé |
| [Événements des routes nationales](https://www.data.gouv.fr/datasets/626113a9e7a3010e25422e7f) (Bison Futé, DATEX II, réseau non concédé : RN31, RN51, RN2, RN4, A34 autour de Reims) | 10 min | Licence ouverte ; servis par `/v1/road-events`, plus rien après 1 h sans réponse du flux (ADR 0019) |
| [Liste des radars fixes en France](https://www.data.gouv.fr/datasets/liste-des-radars-fixes-en-france) (ministère de l'Intérieur) | 24 h (un fichier par an) | Licence Ouverte 2.0 ; servie seulement en zones de danger de 300 m à 4 km le long d'un trajet, jamais une position (ADR 0027) |
| [Base nationale des zones à faibles émissions](https://www.data.gouv.fr/datasets/base-nationale-consolidee-des-zones-a-faibles-emissions) (transport.data.gouv.fr) | 24 h | Licence Ouverte 2.0 ; la vignette du conducteur reste sur le téléphone |
| [Open-Meteo](https://open-meteo.com/) (modèles Météo-France AROME et ARPEGE), prévision au quart d'heure | 15 min, par maille de 4 km | CC BY 4.0, usage non commercial gratuit |
| [Panneaux de signalisation déterminant la vitesse maximale](https://www.data.gouv.fr/datasets/donnees-de-signalisation-routiere-determinant-la-vitesse-maximale-autorisee) (Délégation à la sécurité routière, 86 départements) | 7 j (millésime annuel) | Licence Ouverte 2.0 ; a priori de la caméra, jamais de radars (ADR 0025) |
| Tarifs des péages : grille [Sanef](https://www.autoroutes.sanef.com/fr/grilles-tarifs-de-peage) (PDF, `scripts/sanef-grid`), grilles [APRR et AREA](https://www.data.gouv.fr/datasets/tarifs-autoroutes-aprr) et place des [gares de péage](https://www.data.gouv.fr/datasets/gares-de-peage-du-reseau-routier-national-concede) (`scripts/toll-grid`). A28 Rouen – Alençon, gares de l'A65 et barrières de l'A63, de l'A150 et du viaduc de Millau (tarif d'été compris) : [arrêté du 28 janvier 2026](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053417592). Vinci (ASF, Escota, Cofiroute, Arcour) et le reste de l'A28 et de l'A65 : prix estimé d'après les kilomètres payants et la recette moyenne au kilomètre de chaque société ([Autorité de régulation des transports](https://www.autorite-transports.fr/wp-content/uploads/2025/12/synthese_des_comptes_sca_2024-1.pdf)), affiché « environ ». Sapn, ATMB, SFTRF, Alicorne et les tunnels : péages montrés, sans prix | Chaque 1er février | APRR et AREA : Licence Ouverte ; arrêté : texte officiel ; gares : ODC-BY (ministère chargé des Transports) |
| [Open EV Data](https://github.com/KilowattApp/open-ev-data) (batterie et consommation des voitures électriques) | À chaque version (`services/api/internal/evdata/update.py`) | MIT avec attribution |

## Licence

Le code de Zelo est sous licence [GNU AGPL-3.0](LICENSE) ([ADR 0021](docs/adr/0021-licence.md)). Tu peux le lire, le modifier et le redistribuer, à condition de publier tes modifications sous la même licence, y compris quand tu les fais tourner sur un serveur. Les données gardent leur propre licence (tableau ci-dessus), et les modèles de vision la leur (voir l'ADR).
