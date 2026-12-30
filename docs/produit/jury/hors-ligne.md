# Carte hors ligne : avis et jury simulé (29 déc. 2026, #370)

Maquette : `docs/maquettes/hors-ligne.html`. Jury = simulation de 1 000 profils, pas un test réel.

## V2 : 15,5 / 20

L'avis sur la V1 a trouvé un défaut dangereux : « environ 25 Mo » n'était vrai qu'à Reims. La V2 le corrige.

- **La taille est celle du carré affiché.** 50 km quand ça tient, puis 40, 30, 20 ou 15 km en ville dense, pour rester sous 50 Mo.
- **Un écran de moins** : Réglages ouvre directement le carré, sans page vide.
- **Données mobiles** : le bouton le dit, « Attendre le Wi-Fi » à côté.
- **Sans réseau**, la recherche, Maison et Travail sont grisés.
- **Proposée une seule fois**, au retour du réseau après une vraie coupure. La pastille « Pas de réseau » ne se touche pas, contrairement à ce que l'avis proposait : elle aurait ouvert un téléchargement impossible.

| Profil | Voix | Note | Tâche et résultat | Avis | Reste ou part |
|---|---|---|---|---|---|
| Conducteur rémois (client idéal) | 240 | 16 | Garder Reims : deux appuis depuis Réglages | Rien à comprendre | Reste |
| Débutant | 130 | 14 | Trouver l'option : attend qu'on la propose | Ne l'aurait pas cherchée seul | Reste |
| Expert en cartographie | 110 | 15 | Garder Paris : 15 km, 37 Mo | Le chiffre est juste ; Paris entier demande plusieurs cartes | Reste |
| Fidèle de Google Maps | 150 | 12 | Lancer un trajet hors ligne : échoue | L'écran le dit, mais Google le fait | Part |
| Sceptique | 100 | 16 | Vérifier la consommation | Le mot « données mobiles » est sur le bouton | Reste |
| Pressé | 110 | 16 | Télécharger avant de partir | Direct | Reste |
| Malvoyant, très grand texte | 70 | 16 | Lire l'avancement | Pourcentage écrit | Reste |
| Designer exigeant | 90 | 16 | Cohérence | La carte porte l'écran | Reste |

Moyenne pondérée : 15,0.

Principal désaccord : le trajet sans réseau. Il faudrait embarquer Valhalla et son graphe dans l'app, hors du MVP. Une étape plus petite est possible ensuite : garder le dernier trajet et pouvoir le relancer.

## V1 : 13 / 20

Taille annoncée fausse hors de Reims, donc note plafonnée. Une première note de 15,3 avait été donnée avant cette mesure.

## Tailles mesurées (29/12/2026)

Tuiles OpenFreeMap compressées, zooms 0 à 14, plus 6 Mo de polices. Reims à 50 km est compté tuile par tuile ; le reste est estimé sur un échantillon.

| Centre | Côté | Tuiles | Total |
|---|---|---|---|
| Reims | 50 km | 1 507 | 24 Mo |
| Rethel | 50 km | 1 442 | 16 Mo |
| Strasbourg | 50 km | 1 410 | 41 Mo |
| Lyon | 50 km | 1 297 | 51 à 56 Mo, à réduire |
| Lille | 50 km | 1 512 | 63 à 70 Mo, à réduire |
| Lille | 40 km | 1 037 | 43 Mo |
| Paris | 50 km | 1 477 | 112 Mo, à réduire |
| Paris | 15 km | 175 | 37 Mo |

## Points à surveiller au moment de coder (réglés dans l'ADR 0039, sauf le 5, à essayer sur le téléphone)
1. **Calculer la taille sans tout télécharger.** Le serveur donne le poids d'une tuile sans l'envoyer (`HEAD`, `content-length`). Les tuiles de zoom 12 prédisent bien le total : 8 fois leur poids à la campagne, 12 à Reims, 22 à Paris. À caler sur le tableau ci-dessus, et à calculer une fois la carte posée, pas pendant le glissement.
2. **La version des tuiles.** Leur adresse chez OpenFreeMap porte la date du plan (`planet/20261227_080001_pt`). Après une mise à jour du plan, la carte demanderait la nouvelle adresse, absente de la zone gardée : vide sans réseau, alors que la zone est téléchargée. Il faut noter la version à la fin du téléchargement et l'utiliser quand le réseau manque.
3. **Le style.** Le téléchargement de MapLibre veut l'adresse d'un style, pas un objet. Un style d'OpenFreeMap qui pointe vers les mêmes tuiles et les mêmes polices suffit ; l'app garde le sien à l'affichage.
4. **Les conditions d'OpenFreeMap** (vérifiées le 29/12/2026) : 3 000 tuiles et 50 Mo au plus par téléchargement, User-Agent propre à l'app (déjà fait), chaque téléchargement lancé par l'utilisateur.
5. **À essayer en mode avion sur le Pixel**, app fermée puis rouverte, après être passé par une mise à jour du plan.
6. **Savoir si l'on est en Wi-Fi** : `expo-network` n'est pas dans l'app, il faut l'ajouter (donc un nouvel APK).
