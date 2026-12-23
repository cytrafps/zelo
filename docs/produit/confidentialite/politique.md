# Politique de confidentialité de Zelo (brouillon)

> **Brouillon à relire avant publication (#246).** Le texte suit le [registre](registre.md). Les passages entre crochets sont à compléter par l'équipe. On publiera la version finale sur le site (apps/web) et on la liera depuis les réglages de l'app et la fiche du Play Store.

*Dernière mise à jour : [date de publication]*

## En bref

- **Pas de compte.** Zelo ne vous demande ni nom, ni e-mail, ni numéro de téléphone.
- **Pas de publicité, pas de pisteur.** Aucun outil de publicité ou de mesure d'audience n'est intégré à l'application.
- **Votre voiture reste sur votre téléphone.** L'endroit où vous êtes garé, le niveau, la place, votre minuteur de stationnement et votre profil de véhicule ne sont jamais envoyés.
- **Ce que vous partagez est anonyme pour les autres conducteurs.** Un signalement montre son type et son lieu, jamais qui l'a fait.
- **Rien ne relie deux lieux.** Ce que Zelo garde pour éviter les abus est différent pour chaque signalement et chaque borne : on ne peut pas reconstituer vos trajets, même avec notre base.

## Qui sommes-nous

Zelo est un projet étudiant de l'ESGI Reims, réalisé par Luka Constant et Matthieu Binet. Ils sont responsables du traitement. Contact : [adresse e-mail dédiée].

## Ce que l'application envoie, et pourquoi

**Pour afficher la carte et calculer un trajet**, l'app envoie à notre serveur la zone de carte que vous regardez, et le départ et l'arrivée de votre itinéraire. Nous nous en servons pour répondre, puis nous ne les gardons pas.

**Quand vous cherchez un lieu** (restaurant, commerce, service), notre serveur reçoit le texte tapé et une position arrondie à environ 1 km. Il répond, puis il n'en garde rien.

**Pour la météo à l'arrivée**, votre destination est arrondie à environ 4 km avant d'interroger Open-Meteo.

**Quand vous signalez quelque chose** (accident, travaux, place libérée…), nous gardons :
- le type et le lieu ;
- deux empreintes chiffrées, une de votre téléphone et une de votre réseau. Elles servent à éviter qu'une même personne signale ou vote plusieurs fois.

Le signalement est effacé, avec ses votes, un jour après sa fin de vie (de 10 minutes à 24 heures selon le type).

**Quand vous répondez à « Elle marche ? » sur une borne**, nous gardons votre réponse jusqu'à 400 jours, pour mesurer la fiabilité des bornes et de leurs opérateurs. Les empreintes attachées à cette réponse sont effacées plus tôt : celle du téléphone après 4 jours, celle du réseau après 90 jours. Au-delà, plus rien ne relie votre réponse à vous ni à vos autres réponses.

**Votre adresse IP** sert à limiter les abus (trop de requêtes). Nous ne l'enregistrons pas. Nous gardons seulement l'empreinte chiffrée de votre réseau, décrite plus haut.

La base légale de ces traitements est notre **intérêt légitime** à fournir un service fiable et à le protéger des abus (article 6.1.f du RGPD). Pour l'itinéraire et la météo, c'est l'**exécution du service** que vous demandez.

## Ce que votre téléphone envoie directement à d'autres services

- **Le fond de carte** vient d'OpenFreeMap. Votre téléphone lui demande les morceaux de carte de la zone que vous regardez, avec son adresse IP.
- **La recherche d'adresse** passe par la Géoplateforme de l'IGN, un service public. Elle reçoit le texte tapé et une position arrondie à environ 1 km.
- **« Y aller à pied »** ouvre Google Maps ou Plans avec l'emplacement de votre voiture, seulement quand vous touchez le bouton.
- **« Réserver », « Payer avec » et « Signaler un prix faux »** ouvrent la page ou l'appli d'Onepark, d'EasyPark, de PayByPhone ou de SignalConso. Zelo ne leur transmet rien.

## Où sont les données

Notre serveur est hébergé en France, sur une machine gérée par l'équipe. Les connexions passent par Cloudflare, qui voit votre adresse IP pour acheminer la requête. Cloudflare est une entreprise américaine ; ce transfert est encadré par le Data Privacy Framework UE–États-Unis.

Une sauvegarde chiffrée de la base est faite chaque nuit vers Google Drive (Google, États-Unis, transfert encadré par le Data Privacy Framework). Elle est chiffrée avant l'envoi : Google ne peut pas la lire. Elle est gardée 14 jours.

## Vos droits

Vous pouvez demander l'accès, la rectification, l'effacement ou la limitation de vos données, et vous opposer à leur traitement : [adresse e-mail]. Comme nous ne connaissons pas votre identité, nous ne pouvons retrouver vos contributions que si vous nous donnez l'identifiant de votre téléphone, affiché dans Réglages › Vie privée. Il change tous les 30 jours.

Tout ce qui est sur votre téléphone s'efface avec **« Tout effacer »** dans Réglages › Vie privée, ou en désinstallant l'application.

Vous pouvez aussi adresser une réclamation à la CNIL ([cnil.fr](https://www.cnil.fr)).

## Autorisations demandées

- **Position, pendant l'utilisation** : pour vous situer sur la carte et vous guider. Elle est demandée au premier geste qui en a besoin (« Partir », « Signaler », noter où vous êtes garé), jamais au lancement. Sans elle, la recherche, les prix et les parkings restent utilisables.
- **Position « toujours »** (Android, facultative) : seulement si vous activez « Retenir où je me gare ». Elle sert à noter la place quand votre téléphone quitte le Bluetooth de la voiture.
- **Notifications** : seulement pour l'alerte de fin de stationnement, programmée sur votre téléphone.
- **Caméra** : seulement si vous ouvrez la vue 3D. Les images sont analysées sur le téléphone et ne le quittent jamais.
