# Brief pour le board — Zelo V2

## L'idée
Zelo est une app mobile grand public « de la fin du trajet ». Pitch actuel : « Waze s'arrête quand tu arrives. Nous, on commence là. » Elle aide à choisir où faire le plein ou recharger au meilleur coût réel, où se garer (règles et tarifs locaux), puis à retrouver sa voiture. Derrière l'app, une plateforme temps réel auto-hébergée agrège des données ouvertes (prix des carburants toutes les 10 min, bornes de recharge IRVE avec état toutes les 5 min, OpenStreetMap, horaires tram/bus GTFS et temps réel, rues fermées publiées par les collectivités) et des signalements de la communauté.

## Différences revendiquées
1. Fiabilité : données officielles croisées avec des confirmations sur place, score de confiance, indicateur de fraîcheur.
2. Coût réel : économie nette d'un détour vers la station la moins chère, prix réellement payé par badge de recharge, comparaison essence/électricité.
3. Local : règles, tarifs et amendes (FPS) par zone à Reims, parkings relais + tram.
4. Respect : sans pub, sans pistage, auto-hébergé, aucune trajectoire individuelle stockée (agrégation par hexagones H3), données agrégées rendues à la ville.

## Douleurs citées (sources rassemblées par l'équipe en octobre 2026)
- Environ un quart des statuts de bornes seraient erronés ; 9 % des points indisponibles plus de 7 jours (Avere, juillet 2026).
- Jusqu'à environ 490 % d'écart de prix sur une même borne selon le badge (Que Choisir, mai 2026).
- Un automobiliste sur quatre dit chercher plus de 30 min pour se garer en centre-ville ; FPS de 25 € à Reims.
- Waze affiche des détours sponsorisés en France depuis le 28/09/2026.
- Pas de GPS en parking souterrain pour retrouver sa voiture.

## Concurrence connue (relevé de l'équipe, octobre 2026)
Google Maps (dispo en direct des grands réseaux de recharge rapide), Waze (bornes, stations moins chères, pub dans le guidage), Roole Map (GPS français gratuit sans pub), Chargemap (référence des bornes, avis), Essence&Co / Gasoil Now / Fuel Flash (prix carburant), Zenpark / Yespark / Onepark (réservation de parking privé), apps de places en rue par capteurs (peu de villes). Aucun ne combine les quatre couches selon l'équipe ; à revérifier.

## Ce qui existe déjà (le projet n'est pas qu'une idée)
Un dépôt de code fonctionne depuis octobre 2026 :
- API en Go (environ 11 000 lignes), deux répliques ; collecte planifiée de 9 817 stations carburant, des bornes IRVE, des données OSM de la Marne, des tarifs de parkings relus chaque jour, des rues fermées ; REST + WebSocket ; signalements diffusés entre répliques (56 ms mesurés) ; un seul collecteur élu, relayé en 5 s après un arrêt brutal.
- Itinéraires : moteur Valhalla auto-hébergé (voiture, moto, vélo, piéton), rues fermées contournées, consignes au feu/stop.
- Tram/bus : horaires et temps réel Citura, calcul de trajets avec correspondances pour proposer parking relais + tram.
- App Expo + MapLibre : carte, prix, bornes libres, parkings avec tarifs, signalements temps réel gardés sans réseau, guidage vocal, « ma voiture » stockée sur le téléphone, Android Auto.
- Tableau de bord web pour la ville.
- Infra : VM Proxmox en Terraform, K3s en Ansible, GitOps (GitHub Actions → GHCR → Argo CD), Prometheus/Grafana avec 8 alertes testées, NetworkPolicy, conteneurs non root, sauvegardes chiffrées hors site, test de charge k6 avec bascule d'une réplique.
- Document de cadrage de 82 pages, des dizaines de fonctionnalités listées (MVP, V2, bonus : profils véhicule, santé batterie, prédiction de disponibilité des bornes, alertes fourrière, preuve de stationnement contre une amende, note de sécurité des lieux, mode voyage, piétons et cyclistes, CarPlay, montres, widgets…). Le cadrage identifie lui-même le périmètre comme risque n°1.

## Le cadre réel : un projet annuel d'école
- Groupe de 4 étudiants en 3e année (ESGI Reims) : 1 profil Systèmes/Réseaux/Cloud, 2 profils cybersécurité, 1 développeur. Soutenance finale devant jury en juillet 2027.
- La note pèse surtout sur la démonstration live (8/20 alpha de mai, 10/20 dry run de juin, 5/20 soutenance finale coef 5), plus rapports et état de l'art.
- Le professeur a refusé le sujet en novembre 2026 : « pas assez gros pour 4 » et « trop classique, Waze et Google Maps existent déjà ». Il cite comme niveau attendu un projet avec drone ou « voir à travers les murs grâce au Wi-Fi ». Il n'est pas certain qu'il ait vu l'infrastructure déjà construite ; le sujet lui a peut-être été présenté surtout comme une app.
- Depuis, l'équipe a exploré une dizaine d'autres sujets (outils d'infra, capteurs) ; le porteur dit qu'aucun ne le motive autant : il veut une app grand public, utile à tout le monde, soignée visuellement.
- Objectifs du porteur : portfolio, soutenance qui marque le jury, projet réellement utilisé, éventuellement suite après l'école.
- Démo prévue : carte 3D de Reims ; un juré signale « borne en panne » depuis son téléphone et tout le monde le voit en direct ; économie nette vs station « la moins chère » ; retrouver sa voiture par photo du panneau du parking ; 10 000 véhicules simulés ; un serveur coupé en direct sans interruption.
