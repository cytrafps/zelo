# Démo de soutenance (#362)

Une démo d'environ 7 minutes, jouable en salle sans voiture, sur le Pixel 9a en recopie d'écran. Chaque étape dit ce qui est réel et ce qui est simulé. Règle : ne rien annoncer qui n'est pas mesuré (bornes relevées, entretiens) ; dire « pas encore mesuré » plutôt qu'un chiffre.

## Avant d'entrer en salle

1. APK du profil `preview` (le seul avec le trajet rejoué ; le profil `production` ne l'a pas) :
   ```
   git pull; cd apps/mobile; npm ci; npx eas-cli@latest build -p android --profile preview
   ```
2. Réglages › Guidage › **Trajet rejoué** : activé.
3. Réglages › Véhicule : carte grise de la Polo saisie (K, D.2, B), fiche affichée sans « Version non retrouvée ».
4. Maison et Travail renseignés ; un rendez-vous de test dans l'agenda pour « Quand partir ».
5. Réseau : partage de connexion d'un deuxième téléphone (le Wi-Fi de l'école n'est pas garanti). Vérifier `https://zelo.skadetweaks.com/healthz` depuis le Pixel.
6. Vidéo de secours sur l'ordinateur et sur une clé (voir plus bas).
7. Luminosité au maximum, ne pas déranger, batterie au-dessus de 80 %.

## Déroulé

| # | Écran | Geste | Ce qu'on dit | Réel ou simulé |
|---|---|---|---|---|
| 1 | Accueil | Ouvrir l'app | Maison et Travail, l'heure du prochain départ, la carte de Reims | Réel : lieux, agenda, données de l'API |
| 2 | Véhicule | Réglages › Véhicule | La carte grise donne la hauteur, le Crit'Air et la consommation, sans la plaque | Réel : registre RDW en direct |
| 3 | Recherche | « Opéraims » ou une adresse du centre | Résultats et horaires | Réel |
| 4 | Aperçu du trajet | Choisir la destination | Heure à la porte, coût du trajet, parking proposé avec sa hauteur et son prix, zone à faibles émissions | Réel : itinéraire Valhalla, prix carburant du jour |
| 5 | Guidage | « Partir » | Bandeau, voix, limitation, heure à la porte ; la voiture avance seule | **Simulé** : position rejouée le long du tracé (Réglages › Guidage › Trajet rejoué). Tout le reste est réel |
| 6 | Zone de danger | Pendant le guidage | Alerte d'une zone signalée sur le trajet, puis « Toujours présent ? » | Réel si un signalement existe sur le trajet ; sinon en créer un avec « Signaler » avant la démo, sur une rue du trajet |
| 7 | Vue caméra | Bouton caméra pendant le guidage | La route redessinée d'après la caméra, jamais la vidéo | Réel si le téléphone filme une route ou une vidéo de conduite à l'écran ; en salle, pointer la caméra vers la vidéo de référence |
| 8 | Arrivée | Laisser finir le trajet | « Voiture garée », minuteur de stationnement, « Elle marche ? » à une borne | Réel ; la position d'arrivée est celle du trajet rejoué |
| 9 | Vie privée | Réglages › Vie privée | Pas de compte, tout effacer, aucune image envoyée | Réel |

## Ce qu'il ne faut pas dire

- Pas de chiffre de bornes relevées (#159) ni d'entretiens tant qu'ils ne sont pas faits : aujourd'hui, 0 ligne.
- Pas « la caméra prévient d'un danger » : elle montre, elle ne prévient pas (maquette `guidage-camera.html`).
- Pas « Zelo connaît toutes les voitures » : un modèle absent du registre néerlandais demande la hauteur à la main.

## Vidéo de secours

À enregistrer une fois l'APK validé, sur le Pixel 9a (enregistreur d'écran d'Android, son coupé) : les étapes 1 à 9 d'une traite, sans montage. La garder sur l'ordinateur de présentation et sur une clé USB, en MP4. Elle se lance si le téléphone, la recopie d'écran ou le réseau lâchent.

## Répétition

« Fini quand » de #362 : la démo complète jouée deux fois de suite en salle, sans voiture. Noter ici la date et ce qui a cassé.

| Date | Où | Résultat |
|---|---|---|
| | | |
