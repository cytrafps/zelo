# Registre des traitements de Zelo (brouillon)

Premier point de #246 : pour chaque donnée, à quoi elle sert, sur quelle base, combien de temps elle est gardée, où elle est rangée et qui la voit. Le registre est tiré du code au 10 décembre 2026, mis à jour le 15 décembre (« Quand partir », #344), et chaque ligne renvoie au fichier qui le prouve. **À relire par l'équipe avant publication.** Il faudra le tenir à jour à chaque nouvelle donnée, en particulier pour les événements de la caméra (#164) et les vitesses anonymes (#172).

## Ce qui ne quitte jamais le téléphone

Stocké en SQLite local (`expo-sqlite/kv-store`). Tout est effacé en désinstallant l'app. « Tout effacer de ce téléphone » (Réglages › Vie privée, #285) retire toutes les clés `zelo.*`, annule les alertes programmées, oublie la voiture Bluetooth et tire un nouvel identifiant d'appareil.

| Donnée | Pourquoi | Preuve dans le code |
|---|---|---|
| Position de la voiture garée, niveau, place, note | Retrouver sa voiture | `hooks/use-parked-car.ts` (« jamais envoyé à l'API ») |
| Minuteur et zone de stationnement par rue | Prévenir 10 min avant la fin | `hooks/use-parking-timer.ts` (notification **locale**, sans serveur de push) |
| Profil du véhicule, modèle électrique | Hauteur des parkings, autonomie | `screens/map/car-sheet.tsx`, `useStored('zelo.ve')` |
| Profil d'accessibilité | Places adaptées | `docs/produit/accessibilite-vie-privee.md` |
| Mémoire de la route, images de la caméra | Guidage par mauvaise visibilité | ADR 0013, ADR 0018 |
| Carnet d'entretien, plein habituel, alertes du guidage, appli de paiement, durée sur place | Rappels du contrôle technique, verdict « vaut le détour », réglages | `utils/entretien.ts` (rappels en notifications **locales**), `utils/detour.ts`, `utils/dangers.ts`, `utils/paiement.ts` |
| « Quand partir » : agendas choisis, trajets lancés (14 jours), trajets prévus, trajet prévu pour la tâche de fond, rappel programmé, rendez-vous écartés | Heure de départ, rappel, « Partir plus tôt » | `utils/partir.ts` (clés `zelo.partir.*`, `zelo.trajets`), `hooks/use-partir.ts`. L'agenda est lu sur le téléphone : heure et lieu seulement, jamais le titre ni les invités ; écriture bloquée (`WRITE_CALENDAR` dans `blockedPermissions`) |
| Identifiant d'appareil (32 caractères tirés au hasard) | Limiter les abus sans compte | `utils/device.ts`. Il est envoyé avec les signalements et les réponses, voir plus bas |

## Ce qui passe par le serveur de Zelo

| Donnée envoyée | Finalité | Base légale (art. 6 RGPD) | Gardée | Où | Qui la voit |
|---|---|---|---|---|---|
| Zone de la carte affichée (cadre lat/lon) | Afficher stations, bornes, parkings | Intérêt légitime : faire fonctionner l'app | **Rien n'est gardé** : l'API n'écrit aucun journal par requête, seulement des compteurs par route (`internal/metrics`) | API | — |
| Départ et arrivée d'un itinéraire | Calculer l'itinéraire (Valhalla, sur notre serveur) | Exécution du service demandé | Rien n'est gardé | API, Valhalla | — |
| « Quand partir » : départ, arrêt et heure du prochain rendez-vous ; zone du trajet prévu | Heure de départ ; « Partir plus tôt » cherche les rues fermées (`/v1/closures`, `/v1/reports`) qui coupent le trajet | Exécution du service demandé | Rien n'est gardé | API, Valhalla | — |
| Texte tapé dans la recherche, position arrondie à environ 1 km | Trouver un restaurant, un commerce ou un service proche | Exécution du service demandé | Rien n'est gardé ni journalisé, même en cas d'erreur (seul le chemin de la requête est écrit) | API | — |
| Position pour la météo | Pluie et froid à l'arrivée | Exécution du service demandé | Arrondie à environ 4 km avant d'appeler Open-Meteo, cache de 15 min | API | Open-Meteo reçoit la maille, sans l'IP du conducteur |
| Signalement : type, position, empreintes HMAC de l'appareil et du réseau | Prévenir les autres conducteurs, empêcher les abus | Intérêt légitime | Durée de vie du type (10 min à 24 h), plus 1 jour, puis effacé avec ses votes | PostgreSQL | Tous les conducteurs voient type et position, sans les empreintes |
| Vote sur un signalement | Retirer les signalements faux | Intérêt légitime | Effacé avec le signalement | PostgreSQL | — |
| Réponse « elle marche ? » sur une borne, avec empreintes | Moteur de confiance, fiabilité des opérateurs | Intérêt légitime | 400 jours. Empreinte de l'appareil effacée à 4 jours et celle du réseau à 90 jours (après #277) | PostgreSQL | Agrégée seulement : probabilité, nombre de preuves |
| Adresse IP | Limite de débit, empreinte du réseau (/24 ou /64) | Intérêt légitime (sécurité) | En mémoire le temps de la limite. Seule l'empreinte HMAC du réseau est écrite | API | Cloudflare (tunnel) voit l'IP |
| Actions de l'équipe : prénom, action, heure, sans position (ADR 0033) | Savoir qui a retiré un signalement ou saisi une interdiction | Intérêt légitime | 6 mois | PostgreSQL | L'équipe |

L'empreinte HMAC utilise une clé rangée hors de la base (ADR 0023). Pour qui a la clé, ce sont des **données pseudonymes**, pas anonymes : le RGPD s'applique. Depuis l'ADR 0030, chaque empreinte est propre à un signalement ou à un point de charge : deux lieux visités par un même téléphone ne se relient pas, même avec la base et la clé (`httpapi.voter`, `store.Voter.For`).

## Appels directs du téléphone à des tiers

| Tiers | Ce qu'il reçoit | Pourquoi | À noter |
|---|---|---|---|
| OpenFreeMap (`tiles.openfreemap.org`) | IP, tuiles demandées (donc la zone regardée) | Fond de carte | Les tuiles sont en cache sur le téléphone |
| Géoplateforme IGN (`data.geopf.fr`) | IP, texte tapé, position arrondie à environ 1 km (après #281). Pour « Quand partir », le lieu d'un rendez-vous tel qu'il est écrit, sans titre ni heure | Recherche d'adresse, lieu des rendez-vous | Service public, sans clé. Une fois par adresse et par lancement (`geocodeAddress`) |
| Google Maps ou Plans | Position de la voiture | « Y aller à pied », seulement sur action du conducteur | Ouvre l'app de cartes du système |
| Onepark, EasyPark, PayByPhone, SignalConso | Rien de plus que l'ouverture de leur page ou de leur appli | « Réserver », « Payer avec », « Signaler un prix faux », seulement sur action du conducteur | Zelo ne leur transmet ni position ni identifiant |

## Sous-traitants et hébergement

- **Hébergement** : un serveur Proxmox personnel (VM Debian, puis K3s) chez un membre de l'équipe, en France.
- **Cloudflare Tunnel** : point d'entrée HTTPS de l'API. Cloudflare voit l'IP et l'URL de chaque requête.
- **Sauvegardes** : copie chiffrée de la base chaque nuit vers un stockage distant via rclone (`infra/compose.yaml`, `backup-distant`). Elle contient les signalements en cours et les réponses aux bornes, avec leurs empreintes.
- **Aucun** SDK de publicité, de mesure d'audience ou de rapport de plantage dans l'app (`apps/mobile/package.json`).

## Écarts à traiter

Réglés depuis : la rotation de l'identifiant d'appareil tous les 30 jours (#287), la position demandée au premier geste qui en a besoin (#283) et « Tout effacer » (#285).

2. **Sauvegardes distantes** : le fournisseur de stockage et sa localisation sont à écrire dans la politique. Un dump vieux de 14 jours contient encore des empreintes que la base a déjà effacées.
3. **Cloudflare** : c'est un sous-traitant américain (transfert hors UE, couvert par le Data Privacy Framework). À mentionner dans la politique.
4. **AIPD** : les critères de la CNIL (données de localisation, échelle) sont à revoir quand la caméra (#164) et les vitesses (#172) arriveront. Depuis l'ADR 0030, rien de ce qui est gardé ne relie deux positions entre elles. Avant, une même empreinte reliait les votes d'un jour et les réponses aux bornes de 4 jours. Les envois automatiques à venir suivent l'ADR 0029 (zones privées).
