# Prix justes : jury simulé

Maquette : `docs/maquettes/prix-justes.html` (étude « Autres concurrents de Zelo », changements n° 1 à 4). Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md). Sources vérifiées le 14/12/2026 : flux officiel des prix des carburants (data.gouv.fr), DGCCRF (obligation au-delà de 500 m³ par an, contrôle des écarts pompe / site), SignalConso, règlement (UE) 2023/1804 (AFIR), grille Sanef au 1er février 2026.

Le n° 5 de l'étude (zones privées pour la caméra) n'a pas d'écran : la caméra ne partage encore rien. Il est fixé par l'ADR 0029.

## V2 : 17,5 / 20

Corrige les défauts 1 à 6 de la V1 :
- **Le calcul se lit jusqu'au bout** : « 8 c/L × 40 L = 3,20 €, moins ≈ 0,50 € de détour aller-retour depuis ta position, à 6,5 L/100 km ».
- **Un âge seulement quand il compte** : la mise à jour la plus récente passe dans le sous-titre ; une ligne n'affiche son âge qu'à partir de 3 jours.
- **Ancien, pas barré** : grisé et « ancien » en rouge, sans le trait qui se lisait comme une promotion.
- **Prix de borne en gris** : la couleur carburant reste aux carburants.
- **Péage 2027** : « le coût peut être sous-estimé » dit la conséquence.
- **Rupture** : « Depuis hier » au lieu de répéter « En rupture ».

Par profil : petits budgets 18,5 · 70 ans et plus 17 · conducteurs électriques 17 · grands rouleurs 18 · juristes 18 · designers 17,5 · accessibilité 17,5 · hors Grand Est 17,5.

Restent (part du jury qui le cite) :
1. Distance à vol d'oiseau majorée de 30 % (6 %) : le vrai trajet par Valhalla serait exact, au prix d'un appel par station ouverte.
2. Rien pour l'électrique (4 %) : pas de verdict « vaut le détour » entre deux bornes.
3. Frais d'occupation non chiffrés (3 %) : volontaire, aucune source fiable ne les publie.

## V1 : 15,5 / 20

Ce qui plaît : un verdict en euros au lieu d'un classement (41 %) ; l'âge de chaque carburant (23 %) ; le péage qui annonce sa propre date limite (12 %) ; « sans abonnement » sous le prix de borne (11 %) ; SignalConso plutôt qu'une collecte maison (6 %).

Défauts (part du jury qui le cite) :
1. Le calcul s'arrête avant le total (« 8 c/L × 40 L, moins… ») et ne dit ni d'où part le détour ni la consommation (9 %).
2. « Mis à jour il y a 2 h » répété sur chaque ligne (7 %).
3. Le prix barré se lit comme une promotion (5 %).
4. Le prix de borne dans la couleur des carburants (3 %).
5. Le bandeau 2027 ne dit pas ce que cela change pour le conducteur (4 %).
6. « En rupture » écrit deux fois sur la même ligne (2 %).
7. Distance à vol d'oiseau (6 %).
