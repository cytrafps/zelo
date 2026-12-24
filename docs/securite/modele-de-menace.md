# Modèle de menace de Zelo (#127)

Brouillon du 11 décembre 2026, tiré du code de `main`. Il couvre ce qui tourne aujourd'hui (signalements, votes, « elle marche ? », flux temps réel) et la chaîne prévue pour la caméra (ADR 0013). Chaque parade renvoie au fichier qui la met en œuvre. **À relire par l'équipe** ; les points ouverts sont repris en fin de document.

## Flux

```mermaid
flowchart LR
  subgraph Téléphone
    A[App Zelo] --- K[(SQLite local<br/>voiture, recherches,<br/>identifiant d'appareil)]
    C[Caméra + YOLO<br/>sur l'appareil] -.->|prévu, ADR 0013| A
  end
  A -->|HTTPS| CF[Cloudflare Tunnel]
  W[Tableau de bord web] -->|HTTPS| CF
  CF --> API[API Go]
  API -->|SQL, LISTEN/NOTIFY| DB[(PostgreSQL + PostGIS)]
  API --> V[Valhalla]
  API -->|position arrondie à 4 km| OM[Open-Meteo]
  A -->|recherche, position arrondie à 1 km| IGN[Géoplateforme IGN]
  DB -->|pg_dump chiffré| GD[(Google Drive, rclone crypt)]
  API -->|WebSocket /v1/live| A
```

| Flux | Données | Frontière franchie |
|---|---|---|
| F1 · lecture de la carte | cadre de la carte (bbox) | téléphone → Cloudflare → API |
| F2 · signalement et vote | type, position, `X-Zelo-Device` | téléphone → API → base |
| F3 · « elle marche ? » | identifiant du point, réponse, `X-Zelo-Device` | téléphone → API → base |
| F4 · flux temps réel | signalements nouveaux ou retirés | API → téléphones (WebSocket) |
| F5 · itinéraire, météo, recherche | départ, arrivée, position arrondie | téléphone → API → Valhalla, Open-Meteo ; téléphone → IGN |
| F6 · sauvegardes | dump complet de la base | VM → Google Drive |
| F7 · événements caméra (prévu) | type, position arrondie, heure, signature | téléphone → API |

Il n'y a **ni compte ni mot de passe** : l'attaquant type n'a donc rien à voler côté utilisateur. Il cherche à **fausser la carte partagée** (ajouter, garder ou effacer des signalements, faire passer une borne pour en panne) ou à **rendre le service indisponible**.

## STRIDE par flux

S : usurpation · T : altération · R : répudiation · I : fuite d'information · D : déni de service · E : élévation de privilège.

### F1 · lecture de la carte

| | Menace | Parade en place | Reste |
|---|---|---|---|
| I | Suivre un conducteur par les zones qu'il consulte | L'API n'écrit aucun journal par requête, seulement des compteurs par route (`internal/metrics`) | Cloudflare voit l'IP et l'URL |
| D | Inonder l'API de lectures | Cadre borné à quelques degrés (`parseBBox`), listes limitées (60 ou 500), lectures coûteuses limitées par réseau (`reads`) | Les listes simples n'ont pas de limite par réseau : coût faible, à surveiller avec l'alerte du budget d'erreur |
| T | Injection par les paramètres | Nombres analysés et bornés, NaN rejeté, requêtes SQL paramétrées (pgx) | — |

### F2 · signalement et vote

| | Menace | Parade en place | Reste |
|---|---|---|---|
| S | Se faire passer pour plusieurs conducteurs (Sybil) | Un vote par appareil, et surtout **une voix par réseau** (/24 en IPv4, /64 en IPv6) : inventer des identifiants ne donne pas plus de voix (`store/reports.go`) | Voir **M1** : changer de réseau suffit |
| S | Confirmer son propre signalement | Le réseau de l'auteur ne compte pas dans les confirmations ; son appareil ne peut pas voter (`ErrOwnReport`) | Un autre réseau (4G puis Wi-Fi) le peut |
| T | Faire disparaître un vrai signalement | Retrait seulement si **au moins 2 réseaux** l'infirment et sont plus nombreux que ceux qui le confirment | Voir **M2** |
| T | Signaler un radar ou la police avec précision | Types fermés : `police` et `radar` refusés (`TestAddReportRejects`) ; `zone_danger` affichée en section d'au moins 300 m, point placé au hasard (ADR 0027) | Interdictions préfectorales à appliquer (L130-11, ADR 0027) |
| R | Nier avoir signalé | Volontairement impossible à prouver : pas de compte, empreintes HMAC seulement (ADR 0023) | Choix assumé |
| I | Relier les signalements d'un même téléphone | Empreintes HMAC sous une clé hors base (ADR 0023), identifiant tourné tous les 30 jours (#287), signalement effacé avec ses votes 1 jour après expiration | Pendant 30 jours, les signalements d'un appareil restent reliables pour qui a la clé |
| E | Retirer un signalement ou lever une interdiction sans être de l'équipe | Compte GitHub de l'équipe, reconnu par son numéro (ADR 0035), ou un jeton par personne comparé en temps constant ; 404 sinon ; chaque action signée dans la même transaction (`httpapi/admin.go`, ADR 0033) | Jetons gardés jusqu'à la mise en ligne de la page ; retirer quelqu'un demande de redémarrer l'API ; un compte GitHub volé entre : double authentification à exiger de l'équipe |
| S | Agir avec la connexion d'un membre depuis une autre page, ou le connecter au compte d'un autre | Cookie `__Host-`, `HttpOnly`, `SameSite=Strict` ; actions admises depuis `ADMIN_URL` seulement ; `state` et PKCE liés au navigateur (`httpapi/login.go`) | Une faille dans la page elle-même donne la main tant qu'elle est ouverte ; sa politique de contenu n'admet aucun script d'ailleurs (`apps/admin/public/_headers`) |
| I | Voler une connexion dans la base ou une sauvegarde | Seule l'empreinte du cookie est gardée, 7 jours au plus (`store/session.go`) | — |
| D | Inonder de signalements | 5 d'un coup puis 1 toutes les 12 s par réseau ; doublons à moins de 150 m fusionnés | Voir **M3** pour les réseaux partagés |

### F3 · « elle marche ? »

| | Menace | Parade en place | Reste |
|---|---|---|---|
| T | Faire passer une borne concurrente pour en panne | Moteur de confiance : preuves pondérées et oubliées avec le temps (demi-vie, `internal/trust`), statut officiel IRVE en a priori, preuves dédoublonnées par appareil et par réseau | Plusieurs réseaux restent plusieurs voix, comme M1 |
| I | Reconstituer les bornes visitées par un téléphone | Empreinte de l'appareil effacée à 4 jours, celle du réseau à 90 jours (#277) | — |
| D | Inonder de preuves | 10 d'un coup puis 1 toutes les 3 s par réseau, corps limité à 512 octets | — |

### F4 · flux temps réel

| | Menace | Parade en place | Reste |
|---|---|---|---|
| D | Ouvrir des milliers de WebSocket | 20 connexions par réseau, plafond d'abonnés par instance (`hub.Subscribe`), battement de cœur de 25 s | Voir **M3** : sur un réseau mobile en IPv4, 20 connexions par /24 bloquent des conducteurs honnêtes |
| S | Un site tiers ouvre le flux depuis le navigateur | `OriginPatterns` limité au tableau de bord | — |
| I | Lire les signalements | Ils sont publics par nature, sans empreinte | — |

### F5 · itinéraire, météo, recherche

| | Menace | Parade en place | Reste |
|---|---|---|---|
| I | Un tiers apprend où va le conducteur | Itinéraire calculé sur notre Valhalla, rien n'est gardé ; Open-Meteo reçoit une maille de 4 km, sans l'IP du conducteur ; l'IGN reçoit une position arrondie à 1 km (#281) | L'IGN reçoit le texte tapé dans la recherche |
| D | Itinéraires en rafale | 20 d'un coup puis 1 par seconde par réseau (`routes`) | — |

### F6 · sauvegardes

| | Menace | Parade en place | Reste |
|---|---|---|---|
| I | Vol du compte Google Drive | Dumps chiffrés côté VM (rclone `crypt`), mots de passe hors du dépôt | Les copies distantes n'étaient jamais effacées : corrigé par #293 (15 jours, sans corbeille) |
| I | Un dump garde des empreintes déjà effacées de la base | Volume local purgé à 14 jours | Même correctif #293 |

### F7 · événements caméra (prévu, ADR 0013)

| | Menace | Parade prévue | Ticket |
|---|---|---|---|
| S | Un émulateur ou un script fabrique des événements | Signature par une clé du jour ; attestation de l'appareil à étudier (Play Integrity) | #125, #126 |
| T | Rejouer un événement signé plus tard ou ailleurs | Heure et position dans la partie signée, fenêtre de validité courte, rejet des doublons | #125 |
| S | Un même téléphone se confirme lui-même avec deux clés du jour | Aucune pour l'instant : c'est le cœur de #126 | #126 |
| I | Une image ou une plaque part du téléphone | Rien ne quitte le téléphone sauf l'événement de 222 octets ; floutage avant toute publication | #124 |

Côté serveur, dans les manifestes K3s, aucun conteneur ne tourne en root (`runAsNonRoot`) ; la base n'accepte que l'API et le job de sauvegarde, et l'API ne sort que vers la base, Valhalla et le web (NetworkPolicy, `deploy/base/networkpolicy.yaml`). Ces règles ne s'appliquent qu'une fois le cluster créé : la VM 101 tourne encore en Compose (#237). Il n'y a **pas d'élévation de privilège à viser** : l'API n'a pas de rôle administrateur.

## Points ouverts

**M1 · Une voix par réseau, mais les réseaux se multiplient.** Un téléphone qui passe de la 4G au Wi-Fi, ou qui repasse en mode avion derrière un CGNAT, change souvent de /24 et compte comme un nouveau conducteur. Avec un nouvel identifiant d'appareil, il peut confirmer son propre signalement et le garder en vie. Effet borné : une confirmation prolonge de la moitié de la durée de vie, et un faux signalement finit par expirer. Parades à comparer dans #126 : attestation de l'appareil, exiger d'avoir roulé près du point (preuve de trajet), confirmation seulement après un délai.

**M2 · Deux réseaux suffisent à effacer un signalement neuf.** Un signalement tout juste créé a 0 confirmation, puisque le réseau de l'auteur ne compte pas. Deux « plus là » envoyés depuis deux réseaux le retirent aussitôt, pour tout le monde, même pour un accident. Pistes simples :
- ne compter une infirmation qu'après quelques minutes ;
- exiger 3 réseaux pour les types de sécurité (accident, obstacle, route fermée) ;
- ne pas retirer mais seulement marquer « contesté » tant que l'écart est faible.

Suivi dans #296.

**M3 · Les limites par réseau pénalisent les réseaux partagés.** En IPv4, les opérateurs mobiles mettent des milliers d'abonnés derrière les mêmes /24 (CGNAT). Au-delà de **20 WebSocket par /24**, les conducteurs suivants n'ont plus le flux temps réel. Les signalements de tout le /24 partagent aussi 5 envois puis 1 toutes les 12 s. Le test de charge du 10/12 a buté exactement là avant qu'on donne une IP par conducteur simulé (#286). L'IPv6 réduit le problème quand l'opérateur et le téléphone le fournissent, mais pas pour tout le monde. Pistes :
- limiter par /64 en IPv6 et par adresse exacte en IPv4 pour les connexions ;
- garder le /24 seulement pour compter les voix (M1) ;
- mesurer la part d'IPv4 dans les connexions avant de choisir.

Suivi dans #297, proposition dans #298 (limites par adresse IPv4, voix toujours par /24).

**M4 · L'identifiant d'appareil est aussi une clé.** Il part dans `X-Zelo-Device` à chaque envoi, et il est affiché dans Réglages › Vie privée pour les demandes RGPD (#289). Qui le connaît peut voter « à la place » de ce téléphone, sur un signalement où il n'a pas encore voté. Risque faible : un seul vote par signalement, et l'identifiant change tous les 30 jours. Il ne faut donc le donner que pour une demande d'accès ou d'effacement, comme le dit l'écran.
