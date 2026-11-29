# Offre — Zelo V2

Méthode : le cadre de l'Offres (résumé de *$100M Offers*), appliqué ici à deux acheteurs.
1. **Le conducteur rémois.** Il ne paie rien : il « paie » en installant une app de plus et en contribuant.
2. **Le jury et le prof.** Ils « paient » avec leur note et leur validation, et ils ont déjà dit non une fois.

Fichiers lus : `idea.md`, `board.md`, `competitors.md`. Manquants : `panel/results.md` (aucun panel d'acheteurs), `numbers.json` (aucun chiffrage). Les coûts ci-dessous sont donc **des estimations en semaines-personne**, marquées (est.).

## 1. Les obstacles, avec les mots de l'acheteur

**Conducteur, avant**
1. « Encore une app ? J'ai déjà Waze / Roole Map. »
2. « C'est quoi la différence avec Roole ? »
3. « Ça va me pister, revendre ma position ? »
4. « Il faut créer un compte ? »
5. « Ça marche vraiment à Reims, ou c'est vide ? »

**Conducteur, pendant**

6. « La borne était marquée libre, elle est en panne. » (plainte n°1 du marché)
7. « Je ne sais pas depuis quand l'info est vraie. »
8. « Combien je vais vraiment payer avec mon badge ? »
9. « Le détour vers la station la moins chère, ça vaut le coup ? »
10. « Je tourne 20 minutes pour trouver une place. »
11. « Je ne connais pas les règles de cette zone, j'ai peur du FPS. »
12. « Ma voiture est au -2, quelle place ? Pas de réseau. »
13. « Je ne peux pas taper en conduisant. »
14. « Le ticket expire et je suis loin. »
15. « Toutes les bornes sont prises quand j'arrive. »

**Conducteur, après**

16. « J'ai vraiment économisé quelque chose ? »
17. « J'ai pris un FPS alors que j'avais payé. »
18. « Personne ne signale rien, l'info pourrit. »
19. « Des petits malins mettent de faux signalements. »
20. « L'app d'étudiants va disparaître en juillet. »

**Jury, avant et pendant la soutenance**

21. « Ça existe déjà : Waze, Google Maps, et maintenant Roole Map. »
22. « Pas assez gros pour 4. »
23. « C'est un projet de dev, pas de SRC. »
24. « La démo live va planter. »
25. « Vos chiffres viennent d'où ? »
26. « Où est le travail des deux profils cyber ? »
27. « Qui l'utilise vraiment ? »
28. « Qu'avez-vous appris, qu'est-ce qui a raté ? »

## 2. Solutions, notées puis triées

Notes : valeur pour l'acheteur, de 1 à 5. Coût en semaines-personne (est.). ✓ = gardé.

| # | Solution | Obstacles | Valeur | Coût (est.) | |
|---|---|---|---|---|---|
| A | **Statut avec confiance** : âge, nombre de confirmations, probabilité « libre à l'arrivée » sur chaque borne et parking | 6, 7, 18, 21 | 5 | 6 | ✓ cœur |
| B | **Prédiction par créneau** (historique IRVE + affluence) : « libre à 80 % dans 20 min » | 15, 21, 22 | 5 | 5 | ✓ cœur |
| C | **Confirmation en un geste à l'arrivée** (« elle marche ? »), sans saisie, par la voix en conduite | 13, 18 | 4 | 2 | ✓ |
| D | **Anti-abus** : réputation par appareil, preuve de présence (géorepérage + temps), détection d'anomalies, limite de débit, Sybil | 19, 26 | 4 | 5 | ✓ lot cyber |
| E | **Économie nette du détour** (prix − carburant − temps) | 9, 16 | 4 | 1 | ✓ |
| F | **Prix réel par badge** sur chaque borne | 8 | 4 | 3 | ✓ |
| G | **Ma voiture** hors ligne + photo du panneau lue sur le téléphone | 12 | 4 | 2 | ✓ (existe en partie) |
| H | **Règles de zone Reims + minuteur + alerte avant FPS** | 11, 14, 17 | 4 | 3 | ✓ |
| I | **Preuve de stationnement** (horodatage local signé) pour contester un FPS | 17 | 3 | 2 | bonus |
| J | **Sans compte, sans pub, code ouvert, rapport de pisteurs publié** | 3, 4, 20 | 4 | 1 | ✓ |
| K | **Tableau public de justesse** : « x % des statuts vrais à l'arrivée ce mois-ci » | 6, 21, 25, 27 | 5 | 2 | ✓ garantie |
| L | **Parking relais + tram Citura temps réel** | 10 | 3 | 0 (existe) | gardé, discret |
| M | Probabilité de place en rue par créneau | 10 | 4 | 6 | ✗ sans capteurs ni masse, invérifiable avant juillet |
| N | Navigation complète (Valhalla + SDK) | 1 | 2 | 6 | ✗ terrain de Roole et Waze |
| O | CarPlay, montres, widgets, Live Activities | 1 | 2 | 5 | ✗ après la soutenance |
| P | Profils métiers, mode voyage, Loi Montagne, zones de danger | — | 2 | 6 | ✗ hors de « la seule chose » |
| Q | Export des données et plan de continuité après juillet | 20 | 3 | 1 | ✓ |
| R | **Démo jouable sans réseau** : relecture d'une vraie journée enregistrée, et bascule automatique si la 4G tombe | 24 | 5 | 1 | ✓ jury |
| S | **Plateforme montrée comme sujet** : SLO, chaos test, reconstruction depuis le code, journal des pannes réelles | 22, 23, 28 | 5 | 3 | ✓ jury |
| T | **Panel de 20 testeurs rémois + relevés terrain** (vérité de référence) | 5, 25, 27 | 5 | 2 | ✓ |

Ce qui est gardé tient en environ 40 semaines-personne (est.). À 4 personnes de décembre à mai, cela laisse de la marge pour les rapports et les répétitions. Les éléments coupés (M, N, O, P) représentent environ 23 semaines-personne de plus, avec un risque élevé pour la démo.

## 3. L'offre empilée

### Pour le conducteur

**Le cœur : « Arrive à une borne qui marche. »**
Chaque borne et chaque parking de Reims affiche ce qui est vrai maintenant : depuis quand c'est vérifié, par combien de personnes, et la probabilité que ce soit encore vrai à ton arrivée (A + B + C). S'ajoutent le prix réel avec ton badge (F) et l'économie nette quand tu choisis une station (E).

**Bonus**, chacun contre une objection précise :
1. **Ma voiture, même au -2 sans réseau** (G). Répond à « encore une app ? » : un service qu'aucune app de GPS ne rend bien.
2. **Zéro FPS surprise** : règles de la zone, minuteur, alerte avant la fin du ticket (H). Répond à « je ne connais pas les règles ».
3. **Rien à créer, rien à donner** : pas de compte, pas de pub, code ouvert, rapport de pisteurs publié (J). Répond à « ça va me pister ».

**La garantie : la transparence, pas l'argent.** Zelo est gratuit, donc une garantie de remboursement n'a pas de sens.
- La promesse : *« Si un statut Vérifié est faux à ton arrivée, un geste suffit pour le corriger pour tout le monde, et on publie chaque mois notre taux d'erreur. »*
- Coût : environ 0 € par réclamation. Le coût réel, c'est le tableau public K (≈ 2 semaines-personne, est.) et l'engagement d'afficher un mauvais chiffre s'il est mauvais.
- Calcul à valider : avec un seuil « Vérifié » réglé pour viser 90 % de statuts vrais, sur 1 000 arrivées par mois, environ 100 seront fausses. Chacune coûte une correction gratuite et améliore le modèle. Pour que la garantie soit tenable, il faut mesurer le taux réel pendant le pilote avant d'écrire « 90 % » où que ce soit.

**L'urgence vraie :** le pilote rémois de janvier à juin 2027. Les données de l'année sont celles que le jury verra en juillet. Pas de faux compte à rebours.

**Le nom :** *Zelo, statut vérifié.*

### Pour le jury

**Le cœur : un moteur de confiance temps réel.** Il fusionne des flux officiels, que l'on sait souvent faux, avec des preuves terrain protégées contre la triche, puis prédit l'état à court terme. Il tourne sur une plateforme auto-hébergée haute disponibilité (A, B, D, S). L'app est la démonstration, pas le sujet.

**Bonus :**
1. **Un chiffre mesuré à Reims** : x % des statuts officiels faux, corrigés en y minutes, sur des relevés terrain (K + T). Répond à « vos chiffres viennent d'où ».
2. **Un lot cyber réel** : réputation, preuve de présence, détection de faux comptes, attaques jouées en démo (D). Répond à « où sont les cyber ».
3. **La démo qui ne peut pas planter** : relecture d'une vraie journée, bascule si le réseau tombe (R). Répond à « la démo va planter ».

**La garantie pour le jury :** chaque chiffre de la soutenance renvoie au tableau public, avec la requête qui le produit. Rien n'est affirmé sans pouvoir être vérifié en direct.

**Le nom :** *Zelo, le moteur de confiance de la fin du trajet.*

## 4. Équation de valeur (1 à 10, plus haut = mieux ; pour le temps et l'effort, 10 = rapide ou sans effort)

| | Conducteur avant | Conducteur après | Jury avant | Jury après |
|---|---|---|---|---|
| Résultat rêvé | 6 | 7 | 4 | 8 |
| Probabilité perçue | 4 | 7 | 5 | 8 |
| Temps jusqu'au résultat | 7 | 8 | 6 | 7 |
| Effort / sacrifice | 4 | 6 | 5 | 6 |

D'où viennent les changements :
- **Probabilité perçue (conducteur)** : le statut avec confiance (A) et le tableau public (K). Le conducteur voit la preuve au lieu de devoir y croire.
- **Effort (conducteur)** : pas de compte (J) et la confirmation en un geste (C). Il reste un frein : installer une app de plus à côté du GPS. Rien dans l'offre ne le supprime complètement.
- **Résultat rêvé (jury)** : il passe de « un Waze de plus » à « un problème de données distribuées non résolu » (A, B, S).
- **Probabilité perçue (jury)** : le chiffre mesuré (T), la démo à l'épreuve des pannes (R), le socle déjà en ligne.
- **Effort (jury)** : les coupes M, N, O, P. Moins de choses à juger, mieux faites.

## 5. Re-test

Aucun panel d'acheteurs (founder-consumer) n'est installé : **l'offre n'est pas testée.** Ce qui la testerait, dans cet ordre :
1. **Le prof**, en 10 minutes : montrer le socle qui tourne, puis la phrase « Roole Map affiche le statut, Zelo mesure s'il est vrai ». Oui ou non.
2. **15 à 20 conducteurs rémois**, dont au moins 8 électriques, avec deux questions : « Laquelle de ces trois promesses te ferait installer l'app ? » et « Qu'est-ce qui t'en empêcherait ? »
3. **Une semaine de relevés terrain** sur 20 bornes de Reims, pour savoir si l'écart entre le statut officiel et la réalité est assez grand pour porter le sujet. Si l'écart est minime, le cœur de l'offre tombe. Ce serait la conclusion la plus importante à connaître avant décembre.

La nouvelle version du pitch est dans `pitch.md`.
