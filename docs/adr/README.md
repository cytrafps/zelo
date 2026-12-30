# Décisions d'architecture

Une décision structurante = un fichier court : le contexte, ce qui a été décidé, ce que ça implique.
Une décision n'est jamais réécrite : si elle change, une nouvelle la remplace et l'ancienne passe au statut « Remplacée par ».

| N° | Décision | Statut |
|---|---|---|
| [0001](0001-app-expo-maplibre.md) | App en Expo + MapLibre, en development build | Acceptée |
| [0002](0002-parkings-openstreetmap.md) | Parkings depuis OpenStreetMap, pas la base nationale | Acceptée |
| [0003](0003-pas-de-police-ni-radar.md) | Aucun signalement de police ou de radar | Remplacée par 0027 |
| [0004](0004-gitops-k3s-argocd.md) | Déploiement K3s en GitOps avec Argo CD | Acceptée |
| [0005](0005-voiture-sur-le-telephone.md) | Position de la voiture gardée sur le téléphone | Acceptée |
| [0006](0006-haute-dispo-sans-redis.md) | Deux répliques, coordonnées par PostgreSQL, sans Redis | Acceptée |
| [0007](0007-signalements-sans-compte.md) | Signalements fiables sans compte utilisateur | Acceptée |
| [0008](0008-acces-par-cloudflare-tunnel.md) | Accès depuis Internet par Cloudflare Tunnel | Acceptée |
| [0009](0009-itineraires-valhalla.md) | Itinéraires calculés par Valhalla auto-hébergé | Acceptée |
| [0010](0010-infra-en-code.md) | Infrastructure du homelab décrite en code (Terraform + Ansible) | Acceptée |
| [0011](0011-android-auto-parking-recharge.md) | Android Auto en catégories parking et recharge | Acceptée |
| [0012](0012-couverture-par-departement.md) | Couverture Grand Est + Hauts-de-France, découpée par département | Remplacée par 0032 |
| [0013](0013-vision-embarquee.md) | Voir la route avec la caméra du téléphone, sans jamais conduire | Proposée |
| [0014](0014-chaine-de-vision-native.md) | Caméra et détection en code natif, l'interface en React Native | Proposée |
| [0015](0015-vue-3d-filament-native.md) | Vue 3D : Filament appelé en Kotlin, dans le module de vision | Proposée |
| [0016](0016-conditions-difficiles.md) | Pluie, nuit, neige, brouillard : la caméra dit ce qu'elle voit, la météo et la carte complètent | Proposée |
| [0017](0017-panneaux-et-feux.md) | Panneaux et feux : trouver, puis reconnaître, avec des modèles entraînés par nous | Proposée |
| [0018](0018-memoire-de-la-route.md) | Se souvenir de la route vue par temps clair, et s'en servir pour guider la file | Proposée |
| [0019](0019-trafic.md) | Trafic : les données publiques maintenant, les vitesses des utilisateurs plus tard | Acceptée (vitesses Bison Futé reportées, événements collectés) |
| [0020](0020-historique-des-bornes.md) | Historiser l'état des bornes dans PostgreSQL, une ligne par changement | Proposée |
| [0021](0021-licence.md) | Publier le code de Zelo sous licence AGPL-3.0 | Proposée |
| [0022](0022-moteur-de-confiance.md) | Moteur de confiance : deux lois bêta par point de charge, pondérées par la fiabilité de l'opérateur | Proposée |
| [0023](0023-empreintes-hmac.md) | Empreintes des appareils et des réseaux en HMAC sous une clé hors de la base | Proposée |
| [0024](0024-dimensions-vehicules-et-sources-parkings.md) | Dimensions des véhicules depuis le registre RDW, parkings assemblés source par source | Acceptée |
| [0025](0025-panneaux-de-vitesse.md) | Panneaux de vitesse de la Sécurité routière comme a priori de la caméra, côté de la route déduit du tracé | Proposée |
| [0026](0026-une-voiture-une-voix.md) | Une voiture, une voix : la clé du jour attestée par Play Integrity | Proposée |
| [0027](0027-zones-de-danger.md) | Zones de danger dans le cadre légal : sections de 300 m à 4 km, jamais de position précise, occultation préfectorale | Acceptée |
| [0028](0028-reserver-par-lien.md) | Réserver une place à l'avance : un lien vers la plateforme, liste dans l'API, Zelo n'encaisse rien | Proposée |
| [0029](0029-zones-privees.md) | Zones privées : aucun envoi automatique à moins de 200 m de Maison, de Travail, du début et de la fin d'un trajet, filtré sur le téléphone | Proposée |
| [0030](0030-empreintes-par-objet.md) | Empreintes de l'appareil et du réseau propres à chaque signalement et à chaque point de charge : rien de gardé ne relie deux lieux | Proposée |
| [0031](0031-quand-partir-tache-de-fond.md) | « Partir plus tôt » : tâche de fond dans les 3 h avant le départ, qui ne prévient que pour une rue fermée sur le trajet | Proposée |
| [0032](0032-france-entiere.md) | Couvrir la France entière : graphe et extraits OpenStreetMap construits chaque semaine par la CI | Proposée |
| [0033](0033-administration.md) | Administrer par l'API : un jeton par personne, chaque action signée dans un journal sans position | Proposée |
| [0034](0034-etat-de-zelo.md) | L'état de Zelo gardé 60 jours dans PostgreSQL : passages des collectes, activité par 5 minutes ; Prometheus reste pour les alertes | Proposée |
| [0035](0035-connexion-github.md) | Se connecter au tableau de bord avec un compte GitHub : l'équipe est une liste de numéros, le cookie est illisible par la page | Proposée |
| [0036](0036-page-admin.md) | Servir le tableau de bord hors du serveur, sur Cloudflare Pages : il doit pouvoir dire que Zelo ne répond plus | Proposée |
| [0037](0037-android-auto-guidage.md) | Guider sur Android Auto : un seul moteur de guidage pour le téléphone et la voiture, la carte dessinée par Zelo ; remplacera 0011 | Proposée |
| [0038](0038-fiche-vehicule-rdw.md) | Fiche véhicule tirée de l'RDW à partir des cases K et D.2 de la carte grise, sans plaque | Proposée |
| [0039](0039-carte-hors-ligne.md) | Carte hors ligne : tuiles d'OpenFreeMap gardées par MapLibre, version figée par un style de l'API | Proposée |

Nouvelle décision : copier [le modèle](modele.md), prendre le numéro suivant, l'ajouter à ce tableau dans la même PR.
