# Mesurer l'app : fluidité, taille, données, batterie (#258)

**But.** Savoir, chiffres en main, si Zelo saccade, pèse lourd, vide le forfait ou la batterie. On corrige ensuite ce que les mesures montrent, pas avant.
**Appareil.** Pixel 9a, build `preview` (pas le build de dev : le JS y est compilé et le débogueur absent).
**Point de comparaison.** Google Maps, mêmes conditions.

## Conditions, identiques à chaque mesure

- Téléphone **débranché**, batterie entre 80 % et 100 %.
- Luminosité fixe à 50 %, adaptative coupée. Thème clair.
- Wi-Fi coupé, données mobiles allumées. Bluetooth allumé (la voiture).
- Autres apps fermées. Mode économie d'énergie coupé.
- Trajet de référence de #123 pour le guidage.

## Les trois situations

| | Situation | Durée |
|---|---|---|
| A | Ouvrir l'app, regarder la carte de Reims (zoomer, déplacer, ouvrir 3 fiches) | 5 min |
| B | Guidage sur le trajet de référence, écran allumé | 30 min |
| C | App en arrière-plan, sans guidage, téléphone posé | 1 h |

## En une commande

`scripts/mesure-app.mjs` enchaîne les commandes ci-dessous, garde les sorties brutes et calcule la ligne du tableau. Il faut Node 20 ou plus et adb.

```bash
node scripts/mesure-app.mjs debut        # téléphone branché : compteurs à zéro, batterie notée
# débrancher, faire la situation, rebrancher
node scripts/mesure-app.mjs fin B        # relevé, sorties dans mesures/, ligne ajoutée à mesures/resultats.csv
node scripts/mesure-app.mjs debut --paquet com.google.android.apps.maps   # même chose pour Google Maps
```

La batterie se mesure sur **tout le téléphone** : niveau au début, niveau à la fin, en % par heure. C'est pour ça que les autres apps doivent être fermées. Les données mobiles sont celles de l'uid de l'app, lues dans `netstats`. Les compteurs `netstats` vont par tranches de 2 h : sur une mesure courte (situation A), le chiffre peut inclure un peu d'avant. Fais donc la situation A juste après avoir démarré le téléphone, ou garde les commandes manuelles.

Si une valeur sort vide, le format d'Android a changé : les sorties brutes restent dans `mesures/`, et les analyseurs se testent avec `node --test scripts/mesure-app.test.mjs`.

## Commandes, à la main

Avant chaque situation, remettre les compteurs à zéro :

```bash
adb shell dumpsys batterystats --reset
adb shell dumpsys netstats --reset 2>/dev/null || true   # sinon : relever les compteurs avant et après
```

Après :

```bash
# Batterie : part de Zelo, découpée en écran, CPU, GPS (« gps »), réseau (« mobile radio »)
adb shell dumpsys batterystats app.zelo > batterie-<A|B|C>.txt
# Données mobiles de l'app (uid de app.zelo)
adb shell dumpsys package app.zelo | grep userId
adb shell dumpsys netstats detail | grep -A3 "uid=<uid>" > donnees-<A|B|C>.txt
# Fluidité : images ratées et 90e/95e/99e centiles du temps de rendu
adb shell dumpsys gfxinfo app.zelo > rendu-<A|B|C>.txt
```

Pour une saccade précise (déplacement de la carte, ouverture d'une feuille) : une trace Perfetto de 10 s.

```bash
adb shell perfetto -o /data/misc/perfetto-traces/zelo.pftrace -t 10s sched freq gfx view am wm
adb pull /data/misc/perfetto-traces/zelo.pftrace
```

La trace s'ouvre sur ui.perfetto.dev.

## Taille

- Taille de l'APK `preview` (arm64-v8a seul depuis cette PR) et taille installée (Réglages > Applis > Zelo > Stockage).
- À relever à chaque build ; comparer avant et après chaque changement de dépendance native.

### Code JavaScript, relevé du 10 décembre

`npx expo export --platform android` (sur `main`) : le code de l'app compilé en bytecode Hermes pèse **3,8 Mo**. Voici la répartition des sources avant compilation, tirée du fichier `.map` :

| Paquet | Part |
|---|---:|
| react-native | 34 % |
| expo-router | 21 % |
| react-native-reanimated (+ worklets 3 %) | 13 % |
| @expo/ui | 4 % |
| Code de Zelo (écrans, utilitaires, hooks) | 5 % |
| Tout le reste | 23 % |

Rien n'est à retirer : Reanimated anime les panneaux de l'accueil et du trajet, et c'est aussi une dépendance d'expo-router et d'@expo/ui. Ce relevé sert de base pour comparer les prochains ajouts.

## Ce qu'on relève

| Mesure | A | B | C | Google Maps (B) |
|---|---|---|---|---|
| Batterie (% par heure) | | | | |
| Données mobiles (Mo) | | | | |
| Images ratées (`Janky frames`, %) | | | | |
| Rendu, 95e centile (ms) | | | | |
| Taille APK / installée (Mo) | | | | |

## Ce que le code dit déjà (9 décembre)

- Réponses JSON compressées en gzip (#259) : fait.
- Boussole : Android coupe le capteur quand l'app passe en arrière-plan (expo-location). Rien à faire côté app.
- Halo de position qui pulse (recherche du GPS) : 10 mises à jour par seconde, seulement tant que la précision dépasse 50 m, arrêtées en arrière-plan avec les minuteries JS.
- WebSocket `/v1/live` fermé en arrière-plan.
- Minuteur de stationnement (#163) : une notification locale programmée, aucun réveil de l'app.
