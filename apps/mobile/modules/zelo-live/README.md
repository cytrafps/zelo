# zelo-live

Live Updates d'Android 16 (#222, maquette `docs/maquettes/live-updates.html`) : le minuteur de stationnement et le trajet en cours, dans une seule notification mise à jour sur place, en tête du volet, sur l'écran verrouillé et en puce dans la barre d'état.

- **Stationnement** : l'échéance décompte d'elle-même (`setWhen` et chronomètre), sans réveiller l'app. La notification disparaît 2 h après la fin. Boutons : « Retour à la voiture », « Prolonger » (ouvre le minuteur dans Zelo : Zelo ne paie pas le stationnement).
- **Trajet** : la puce affiche la distance de la prochaine manœuvre, et le volet l'heure d'arrivée (décisions du 13/12). Boutons : « Couper la voix », « Arrêter ».
- **Android 15 et avant** : notification ordinaire avec une barre de progression, sans puce.
- Canal « Stationnement et trajet en cours » silencieux : l'alerte sonore reste celle du minuteur (`expo-notifications`).
- Permission `POST_PROMOTED_NOTIFICATIONS`, sans demande à l'exécution. Le conducteur peut retirer la mise en avant dans les réglages d'Android.
- Les boutons ouvrent l'app avec l'action dans l'intent (`app.zelo.live.ACTION`), lue par `onLiveAction`.
