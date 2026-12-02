# Benchmark Roole Map (v6.0.0, captures du 1er décembre 2026, Reims)

Source : 49 captures et l'analyse technique de l'APK. Roole Map : Kotlin + Compose, SDK TomTom payant, backend d'agrégation maison, 7 traceurs (Firebase, Crashlytics, Mixpanel, AB Tasty, OneSignal, Didomi, Play Integrity).

## Ce qu'ils font bien (à reprendre ou à battre)
- **Prix sur la carte** : pastilles prix colorées (vert la moins chère, rouge la plus chère), filtre carburant, « Ouvert 24/7 » ; fiche « La moins chère · Actualisé aujourd'hui », tous les carburants en ligne, « Y aller ».
- **Parking Erlon** : 180 places estimées sur 335, « estimé grâce à des données statistiques de fréquentation », souterrain, PMR, bornes, vidéosurveillance, **hauteur max 1,90 m**, CB et espèces. Tarif affiché par Roole : « gratuit 1 h », 8 h = 14 € — **faux** d'après la grille de l'exploitant (voir plus bas).
- **Signaler un problème sur une station** : prix erronés (saisie du prix observé par carburant), rupture, emplacement incorrect, station fermée ; mention « publiés sans vérification préalable ».
- **Bornes** : 1/2 disponibles, « occupé depuis le 29 nov. », opérateurs compatibles.
- **Aperçu** : coût carburant du trajet, CO₂, trafic, alternatives avec temps sur la carte, bouton Démarrer qui se remplit.
- **Ajout du véhicule** : modèle, consommation L/100, carburants, avertissement « Êtes-vous sûr du SP95 ? (E10 depuis 2010) ».
- **Réglages** : éviter péages, autoroutes, routes non bitumées, ferries, tunnels, **ZFE** ; bip excès de vitesse ; thème ; widget ; **appel d'urgence (SOS)**.
- **Android Auto** : trajet électrique avec arrêts recharge et % batterie à chaque étape.

## Leurs faiblesses (là où Zelo gagne)
- Onboarding : 4 écrans promo, notifications et position demandées à l'ouverture.
- Guidage : carte 2D sombre saturée de POI inutiles ; pas de voies, pas de 3D, pas de consigne « puis ».
- Signaler : 6 tuiles, pas de voix, « Zone de contrôle » (contraire à l'ADR 0003), pas de place libérée.
- Rien après l'arrivée : pas de place notée, pas de niveau, pas de retour à pied.
- Pas de hauteur du véhicule dans le choix du parking (l'info 1,90 m existe mais n'est pas utilisée).
- Aucun retour sur l'impact des contributions.
- Tarif d'Erlon faux : données périmées ou mal saisies.
- 7 traceurs et SDK payant.

## Tarif réel d'Erlon (Champagne Parc Auto, grille publiée, vérifiée le 2 déc. 2026)
30 min offertes, puis par quart d'heure : 0,60 € jusqu'à 2 h, 0,50 € de 2 h à 8 h, 0,20 € de 8 h à 9 h 15, 0,10 € de 9 h 15 à 12 h ; plafond 17 € par 24 h. Soit 1 h = 1,20 €, 2 h = 3,60 €, 3 h = 5,60 €, 8 h = 15,60 €. 642 places, 5 niveaux, 1,90 m. Même grille à Buirette, Cathédrale et Hôtel-de-Ville. Seule la grille affichée au parking fait foi. Appliqué dans les maquettes (PR #215).

## Conséquences pour Zelo
1. Ne jamais reprendre un tarif d'une app tierce : la source est la grille de l'exploitant.
2. Reprendre : coût du trajet dans l'aperçu, prix observé depuis la fiche station (fait), avertissement E10 (fait dans Mon véhicule), option éviter la ZFE, appel d'urgence, widget.
3. Places libres : afficher « estimé » quand ce n'est pas du temps réel.
4. Atouts : arrivée et retour, hauteur adaptative, voix pour signaler, 3D, zéro traceur, accessibilité.
