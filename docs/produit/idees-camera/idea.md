# Zelo — 5 fonctionnalités caméra candidates

- What it is : cinq fonctionnalités à ajouter à « Zelo voit la route » (téléphone sur le support, vision sur l'appareil, vue 3D façon Tesla). Principe inchangé : voir, guider, prévenir, jamais conduire.
  1. **Mémoire de la route** : lignes, bords et voies enregistrés par temps clair, réaffichés la nuit ou dans le brouillard avec leur date (« mémorisée il y a 3 jours »).
  2. **Feux qui annoncent le vert** : la caméra voit les changements de couleur, le serveur apprend le cycle de chaque feu, l'app affiche un compte à rebours et une vitesse conseillée, jamais au-dessus de la limitation.
  3. **Replay 3D signé** : le trajet rejoué en 3D à partir des objets détectés (pas de vidéo), signé par une clé matérielle du téléphone pour prouver qu'il n'a pas été modifié.
  4. **Guidage qui parle comme un passager** : consignes qui citent ce que la caméra voit (« la file du bus », « après le camion »), avec un repli sur la consigne classique dès que la détection doute.
  5. **Carte qui se corrige seule** : un panneau lu qui contredit OSM devient une correction proposée, confirmée par une 2ᵉ voiture puis validée par un humain avant envoi à OSM.
- Who it is for : les conducteurs du Grand Est et des Hauts-de-France, d'abord Luka sur la Polo (Reims–Soissons), puis le jury de juillet 2027.
- What it sells, at what price : gratuit pour le conducteur, sans pub ni revente de données.
- Where and how : app Android (Expo + module natif Kotlin `zelo-vision`), serveur Go + Valhalla auto-hébergés.
- Budget and constraints : 4 étudiants B3 (1 SRC, 2 cyber, 1 dev), un Pixel 9a, une Polo, quelques voitures de l'équipe ; soutenance juillet 2027.
