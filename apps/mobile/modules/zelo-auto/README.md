# Zelo sur Android Auto

Module natif (Kotlin, [Android for Cars App Library](https://developer.android.com/training/cars/apps)) qui affiche Zelo sur l'écran de la voiture. Voir l'[ADR 0011](../../../../docs/adr/0011-android-auto-parking-recharge.md).

- **Parkings** : les plus proches de la voiture, sur la carte d'Android Auto, avec la distance et le prix d'une heure.
- **Recharge** : les bornes libres (ou sans état publié) les plus proches, avec la puissance.
- **Fiche** : tarifs, places, hauteur ; disponibilité, puissance, prix. « Y aller » passe le guidage à l'app de navigation de la voiture (Google Maps, Waze…).

- **Retenir où je me gare** (option de la fiche voiture, désactivée par défaut) : `CarBluetoothReceiver` est réveillé par Android quand le téléphone se connecte au Bluetooth de la voiture choisie, ou s'en déconnecte, même app fermée. À la déconnexion, il lit la position (8 s au plus) et note la place. Rien ne tourne entre-temps. L'option demande la position « Toujours autoriser » et l'accès Bluetooth ; sur Google Play, elle impose la déclaration de localisation en arrière-plan (formulaire et courte vidéo de la fonction).
- **Voiture garée, place libérée** : tant que l'app vit (ouverte, ou Zelo affiché dans la voiture), `CarWatch` suit la connexion à Android Auto. À la déconnexion, il note la dernière position connue du téléphone ; l'app l'enregistre comme emplacement de la voiture si elle est récente (moins de 3 min) et précise (moins de 50 m), sinon elle demande où l'on est garé. À la reconnexion, la place enregistrée est proposée au signalement « place libérée » pendant 20 min. Rien ne quitte le téléphone sans que l'utilisateur touche « Signaler ».

L'écran de la voiture tourne sans JavaScript : l'app lui transmet seulement l'adresse de l'API au démarrage (`setApiUrl`). La position vient du téléphone, avec l'autorisation déjà donnée à Zelo.

## Tester

Le module est natif : il faut un nouveau development build (`npm run dev` le refait seul).

**Dans une vraie voiture** : Zelo doit être installé depuis Google Play, au moins par le test interne ou le partage interne, qui se passent de relecture. Un APK installé à la main n'apparaît pas : « Sources inconnues » ne vaut que pour les apps audio, de messagerie et utilisables à l'arrêt ([documentation](https://developer.android.com/training/cars/testing)). Tant que Zelo n'est pas sur Google Play (#359), il reste l'unité de test ci-dessous.

**Sans voiture**, avec l'unité de test sur le PC (Desktop Head Unit, dans le SDK Android, *SDK Tools → Android Auto Desktop Head Unit Emulator*) :
1. Sur le téléphone, ouvre le menu ⋮ d'Android Auto et choisis « Démarrer le serveur de l'unité principale ».
2. Sur le PC, lance `adb forward tcp:5277 tcp:5277`, puis `desktop-head-unit` (dans `extras/google/auto`). L'écran fait 800 × 480 par défaut, comme celui de la Polo ; la touche N change le jour et la nuit.
3. Si Zelo n'apparaît pas dans le lanceur : réglages d'Android Auto, 10 appuis sur « Version », puis menu ⋮, « Paramètres pour les développeurs », « Sources inconnues ».

## Prototype du guidage (ADR 0037)

> Branche `feat/prototype-android-auto` seulement : l'écran de la voiture s'ouvre sur l'essai du guidage, sans les parkings ni les bornes.

Il répond à deux questions, que l'ADR demande de trancher avant de coder les écrans :

| Question | Ce qui la tranche dans le journal |
|---|---|
| Le moteur démarre-t-il app fermée et téléphone verrouillé, et tient-il un trajet ? | `moteur à froid … ms`, puis `vues (trou … ms)` : un trou de plus de 3 000 ms est un échec |
| La carte reste-t-elle fluide ? | `carte … images/s, min …` : 25 au moins, pour chacun des deux rendus |

1. `adb logcat -c`, puis `adb logcat -s ZeloProto` dans une fenêtre à part : une ligne toutes les 10 s, et une ligne `FIN` à l'arrêt.
2. Ferme Zelo (balaie-le des applications récentes), puis ouvre-le depuis l'écran de la voiture et choisis « Conduite simulée » : gare de Reims à gare de Bazancourt, à 72 km/h, environ 24 min.
3. Verrouille le téléphone pendant l'essai.
4. Le bouton « surface » ou « texture » change la façon de dessiner la carte. Garde chacune une minute.
5. « Trajet réel » part de la position du téléphone, avec la voix et le recalcul.

| Fichier | Rôle |
|---|---|
| `src/utils/moteur.ts` | Le calcul, sans écran ni natif, testé |
| `src/auto/tache.ts` | La tâche sans écran : trajet, positions, voix |
| `Guidage.kt`, `GuidageService.kt` | Lancent la tâche, lui donnent une position par seconde |
| `CarteVoiture.kt`, `GuidageScreen.kt` | La carte MapLibre, puis les cartes d'Android Auto |
| `Mesures.kt` | Le journal |

## Limites

- **Pas de guidage dans Zelo à l'écran de la voiture.** Une app de navigation doit dessiner sa propre carte et passer une revue Google plus stricte : le guidage reste celui de l'app de navigation de la voiture (ADR 0011). L'[ADR 0037](../../../../docs/adr/0037-android-auto-guidage.md) propose d'y venir (#392).
- **Publication sur le Play Store** : Google relit les apps Android Auto avant publication, selon les règles de qualité des catégories parking et recharge.
