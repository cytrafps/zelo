# Carte hors ligne : avis et jury simulé (29 déc. 2026, #370)

Maquette : `docs/maquettes/hors-ligne.html`. Jury = simulation de 1 000 profils, pas un test réel.

## V1 : 15,3 / 20

Un écran, une décision : quelle zone garder. La carte est le vrai rendu de l'app. Rien n'est promis de plus que ce que le téléphone saura faire sans réseau.

| Profil | Voix | Note | Tâche et résultat | Avis | Reste ou part |
|---|---|---|---|---|---|
| Conducteur du quotidien, Reims | 240 | 15 | Garder Reims : trois appuis | Simple, mais n'aurait pas cherché le réglage | Reste |
| Débutant | 130 | 15 | Comprendre le carré | Le fait glisser au doigt avant de voir que c'est la carte qui bouge | Reste |
| Commercial, 40 000 km par an | 140 | 14 | Couvrir Reims à Lyon | Ajouter les zones une par une est long | Reste, râle |
| Fidèle de Google Maps | 150 | 14 | Lancer un trajet sans réseau | Google Maps sait le faire, Zelo non | Part pour un long trajet en zone blanche |
| Sceptique | 90 | 17 | Chercher la promesse exagérée | La limite est écrite sur l'écran | Reste |
| Pressé | 100 | 17 | Télécharger avant de partir | 25 Mo annoncés, terminé vite | Reste |
| Malvoyant, très grand texte | 70 | 16 | Lire l'état du téléchargement | Pourcentage écrit, pas seulement une barre | Reste |
| Designer exigeant | 80 | 17 | Cohérence | La vraie carte porte l'écran, le reste se tait | Reste |

Moyenne pondérée : 15,3.

Principal désaccord : le fidèle de Google Maps attend un calcul d'itinéraire sans réseau. Il a raison sur l'usage. Il faudrait embarquer Valhalla et son graphe dans l'app, un autre projet, hors du MVP.

## Points à surveiller au moment de coder
1. **La version des tuiles.** Leur adresse chez OpenFreeMap porte la date du plan (`planet/20261227_080001_pt`). Après une mise à jour du plan, la carte demanderait la nouvelle adresse, absente de la zone gardée : vide sans réseau, alors que la zone est téléchargée. Il faut noter la version à la fin du téléchargement et l'utiliser quand le réseau manque.
2. **Le style.** Le téléchargement de MapLibre veut l'adresse d'un style, pas un objet. Un style d'OpenFreeMap qui pointe vers les mêmes tuiles et les mêmes polices suffit ; l'app garde le sien à l'affichage.
3. **Les conditions d'OpenFreeMap** (vérifiées le 29/12/2026) : 3 000 tuiles et 50 Mo au plus par téléchargement, User-Agent propre à l'app (déjà fait), chaque téléchargement lancé par l'utilisateur.
4. **À essayer en mode avion sur le Pixel**, app fermée puis rouverte, après être passé par une mise à jour du plan.
