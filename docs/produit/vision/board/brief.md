# Brief pour le board — Zelo, « Zelo voit la route »

## Contexte
Projet annuel d'école (ESGI Reims, 3e année), groupe de 4 : 1 profil Systèmes/Réseaux/Cloud (porteur), 2 profils cybersécurité, 1 développeur. Soutenance finale en juillet 2027. La note pèse surtout sur des démonstrations en direct (alpha en mai, répétition en juin, soutenance en juillet), plus des rapports. Le professeur a refusé une première version en novembre 2026 : « pas assez gros pour 4 » et « trop classique, Waze et Google Maps existent ». Il cite comme niveau attendu un projet avec drone ou « voir à travers les murs grâce au Wi-Fi ». Le porteur veut une app grand public, utile à tous, avec une interface exceptionnelle (référence : la vue Reality View de Tesla FSD v15, sortie le 21/11/2026, une vue drone générée par IA autour de la voiture). Objectifs : portfolio, soutenance marquante, usage réel.

## L'historique
- V1 (oct. 2026) : « l'app de la fin du trajet » : carburant au meilleur coût réel, bornes de recharge, stationnement local, retrouver sa voiture, sans pub. Un socle fonctionne déjà : API Go (~11 000 lignes) qui collecte les données ouvertes (9 817 stations carburant, bornes IRVE avec état toutes les 5 min, OSM, tarifs de parkings, rues fermées, tram/bus temps réel), itinéraires auto-hébergés (Valhalla), app Expo + MapLibre avec guidage vocal et Android Auto, infra K3s en GitOps (Terraform, Ansible, Argo CD), supervision Prometheus/Grafana, bascule d'une réplique en 5 s.
- Analyse concurrentielle (nov. 2026) : Roole Map (gratuit, sans pub, 4,6/5 sur ~8 700 avis App Store) fait déjà carburant + bornes avec prix par badge + parkings + stationnement en voirie (ville par ville, Reims pas encore) + « ma voiture » + signalements. Faiblesse connue de Roole : communauté trop petite pour que les signalements soient réactifs.
- V2 (nov. 2026) : un « moteur de confiance » qui dit si le statut d'une borne est vrai (fusion flux officiel + confirmations terrain + prédiction). Faiblesse relevée par le porteur : sans utilisateurs, pas de confirmations, la démo serait vide.

## La nouvelle direction : la caméra comme capteur
Le téléphone, posé sur son support de pare-brise, filme la route. Un modèle de vision tourne sur le téléphone (aucune image envoyée) et sert à quatre choses :
1. Vue façon Tesla : voitures, piétons, vélos et feux détectés sont dessinés en direct dans une maquette 3D de la ville (bâtiments à hauteur réelle et photos aériennes de l'IGN, données ouvertes). La vidéo brute n'est jamais affichée en roulant (le Code de la route n'autorise dans le champ de vision qu'un écran d'aide à la conduite ou à la navigation).
2. Dashcam : enregistrement en boucle chiffré sur le téléphone, détection de choc par l'accéléromètre, sauvegarde du clip avant/après, floutage automatique des visages et plaques avant tout partage (le RGPD s'applique aux dashcams ; floutage exigé avant publication).
3. Capteur passif : en roulant, l'app détecte les places libres le long de la rue, une voiture garée sur une place de borne, un panneau de vitesse, des travaux, et envoie seulement l'événement anonyme (« place libre ici »), jamais d'image. Ces événements alimentent le moteur de confiance sans effort du conducteur. Pour la démo, les voitures des 4 membres suffisent à couvrir des quartiers de Reims.
4. Le reste du socle (carburant, bornes, parkings, guidage, « ma voiture ») continue de fonctionner sur données ouvertes dès le premier utilisateur.

Lots proposés : dev = vision embarquée + app ; SRC = plateforme qui reçoit les événements, données 3D (tuiles), haute dispo ; cyber 1 = vie privée (floutage sur l'appareil, chiffrement, aucune image ne sort) ; cyber 2 = empêcher l'injection de fausses détections, sécurité plateforme.

## Ce qui existe (relevé rapide)
- Apps dashcam sur téléphone avec IA : Nexar (depuis ~2016, US ; reconnaît les plaques et suit les véhicules autour, réseau communautaire), Navmii AI Dashcam (gratuite, sans pub), Smart Dash Cam, etc.
- Places libres par capteurs fixes : expérimentation Upciti + PayByPhone à Paris (capteurs IA en hauteur dans les rues).
- Aucune app relevée ne combine guidage, dashcam et vérification automatique des bornes/places par la caméra. À vérifier plus finement.

## Risques connus
- Faisabilité sur téléphone : chauffe, batterie, cadence de détection, qualité selon le support et la nuit. Un test de 2 semaines sur un Pixel 9a est prévu avant tout investissement.
- Juridique : RGPD (vidéo de l'espace public), affichage en conduite, responsabilité si une alerte est fausse.
- Périmètre : le projet cumule déjà beaucoup de couches ; la caméra en ajoute une.
- Inconnues : combien de passages par rue et par heure faut-il pour qu'une place libre détectée soit utile ? Précision de la détection d'une place libre depuis une voiture en mouvement ?
