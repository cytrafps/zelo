# Zelo sur Android Auto

Module natif (Kotlin, [Android for Cars App Library](https://developer.android.com/training/cars/apps)) qui affiche Zelo sur l'écran de la voiture. Voir l'[ADR 0011](../../../../docs/adr/0011-android-auto-parking-recharge.md).

- **Parkings** : les plus proches de la voiture, sur la carte d'Android Auto, avec la distance et le prix d'une heure.
- **Recharge** : les bornes libres (ou sans état publié) les plus proches, avec la puissance.
- **Fiche** : tarifs, places, hauteur ; disponibilité, puissance, prix. « Y aller » passe le guidage à l'app de navigation de la voiture (Google Maps, Waze…).

- **Retenir où je me gare** (option de la fiche voiture, désactivée par défaut) : `CarBluetoothReceiver` est réveillé par Android quand le téléphone se connecte au Bluetooth de la voiture choisie, ou s'en déconnecte, même app fermée. À la déconnexion, il lit la position (8 s au plus) et note la place. Rien ne tourne entre-temps. L'option demande la position « Toujours autoriser » et l'accès Bluetooth ; sur Google Play, elle impose la déclaration de localisation en arrière-plan (formulaire et courte vidéo de la fonction).
- **Voiture garée, place libérée** : tant que l'app vit (ouverte, ou Zelo affiché dans la voiture), `CarWatch` suit la connexion à Android Auto. À la déconnexion, il note la dernière position connue du téléphone ; l'app l'enregistre comme emplacement de la voiture si elle est récente (moins de 3 min) et précise (moins de 50 m), sinon elle demande où l'on est garé. À la reconnexion, la place enregistrée est proposée au signalement « place libérée » pendant 20 min. Rien ne quitte le téléphone sans que l'utilisateur touche « Signaler ».
- **« Rien oublié à l'arrière ? »** (Réglages › Guidage, désactivé par défaut) : `Rappel` envoie une notification quand le téléphone quitte la voiture, par l'un des deux chemins ci-dessus, sinon à la fin du guidage. Une seule par arrêt, effacée si la voiture repart.

L'écran de la voiture tourne sans JavaScript : l'app lui transmet seulement l'adresse de l'API au démarrage (`setApiUrl`). La position vient du téléphone, avec l'autorisation déjà donnée à Zelo.

## Tester

Le module est natif : il faut un nouveau development build (`npm run dev` le refait seul).

**Dans une vraie voiture** : Zelo doit être installé depuis Google Play, au moins par le test interne ou le partage interne, qui se passent de relecture. Un APK installé à la main n'apparaît pas : « Sources inconnues » ne vaut que pour les apps audio, de messagerie et utilisables à l'arrêt ([documentation](https://developer.android.com/training/cars/testing)). Tant que Zelo n'est pas sur Google Play (#359), il reste l'unité de test ci-dessous.

**Sans voiture**, avec l'unité de test sur le PC (Desktop Head Unit, dans le SDK Android, *SDK Tools → Android Auto Desktop Head Unit Emulator*) :
1. Sur le téléphone, ouvre le menu ⋮ d'Android Auto et choisis « Démarrer le serveur de l'unité principale ».
2. Sur le PC, lance `adb forward tcp:5277 tcp:5277`, puis `desktop-head-unit` (dans `extras/google/auto`).

## Limites

- **Pas de guidage dans Zelo à l'écran de la voiture.** Une app de navigation doit dessiner sa propre carte et passer une revue Google plus stricte : le guidage reste celui de l'app de navigation de la voiture (ADR 0011). L'[ADR 0037](../../../../docs/adr/0037-android-auto-guidage.md) propose d'y venir (#392).
- **Publication sur le Play Store** : Google relit les apps Android Auto avant publication, selon les règles de qualité des catégories parking et recharge.
