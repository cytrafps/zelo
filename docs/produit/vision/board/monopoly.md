# Monopoly lens
Score: 5/10 | Vote: FUND IF

## What is strong
- **La seule pièce sans concurrent relevé, c'est le capteur passif.** Nexar et Navmii font la dashcam IA, Roole Map fait carburant, bornes et parkings, Tesla fait la vue 3D. Le brief ne relève personne qui utilise la caméra des conducteurs pour vérifier l'état d'une borne ou d'une place. C'est là qu'un petit marché peut être tenu.
- **Ça attaque le vrai point faible de Roole.** Sa communauté est trop petite pour que les signalements soient réactifs. Une confirmation qui ne demande aucun geste réduit l'effort par conducteur, et c'est sur ce terrain qu'un effet réseau sur la donnée pourrait se construire.
- **Le timing est crédible.** Les modèles de vision tournent maintenant sur un téléphone, et la sortie de Reality View le 21/11/2026 rend le sujet visible.
- **Le socle couvre déjà l'usage au premier jour** : environ 11 000 lignes en Go, 9 817 stations, les bornes IRVE toutes les 5 minutes, le guidage, K3s. La caméra s'ajoute à quelque chose qui tourne déjà, l'app ne repart pas de zéro.
- **Pour la soutenance**, une démo à 4 voitures qui remplissent elles-mêmes la carte de Reims répond directement à « ça existe déjà ».

## What would kill it (the top 3, most dangerous first)
1. **Le démarrage à froid reste entier.** La caméra supprime l'effort de signaler, mais pas le besoin d'avoir des conducteurs. Si une place libre n'est utile qu'avec N passages par rue et par heure, et que N est hors de portée, il n'y a pas de monopole et la donnée n'a pas de valeur. Le nombre minimal de passages pour qu'une détection serve est l'inconnue centrale.
2. **Rien n'empêche une copie au sixième mois.** Nexar a déjà un réseau de caméras, et Roole a déjà l'audience et les bornes. Ajouter la détection de places est plus simple pour eux que trouver des utilisateurs ne l'est pour Zelo. Aucune technologie propriétaire 10 fois meilleure n'est démontrée, et la précision d'une détection de place libre depuis une voiture en mouvement est inconnue.
3. **L'effort se disperse sur ce qui ne se défend pas.** La vue façon Tesla et la dashcam sont les parties les plus spectaculaires, mais aussi les plus faciles à copier et déjà occupées. Si ces lots prennent le gros du temps, le projet devient « Roole + Navmii + une jolie 3D », ce qui est exactement l'objection du professeur.

## The questions I would ask the founder
- Combien de passages par rue et par heure faut-il pour qu'une place détectée soit encore libre à l'arrivée ? Avec combien de conducteurs atteint-on ce seuil sur un seul quartier ?
- Quel est le plus petit marché à dominer d'abord : les bornes de Reims occupées par une voiture qui ne charge pas ? Un seul quartier ? Une flotte ?
- Comment arrivent les 100 premiers utilisateurs, et combien coûte chacun ? Le brief ne prévoit aucun canal.
- Quel est le secret, c'est-à-dire ce que vous savez et que Roole ou Nexar ignorent ?
- Quel seuil de précision le test de deux semaines sur le Pixel 9a doit-il atteindre, de jour comme de nuit, pour continuer ?
- Qu'est-ce qui empêche Roole de faire la même chose en six mois ?

## If FUND IF: the conditions
1. **Recentrer sur le capteur passif** comme cœur du projet et de la soutenance : la vérification des bornes et des places. La vue 3D reste l'interface qui montre ce que la caméra a vu, pas un lot à part entière.
2. **Fixer le seuil avant le test sur le Pixel 9a** : une précision minimale pour la détection d'une place et d'une borne bloquée, avec chauffe et batterie acceptables. Si le seuil n'est pas atteint, on revient au moteur de confiance sans caméra.
3. **Chiffrer la densité nécessaire** et choisir un périmètre où les 4 voitures l'atteignent vraiment, pour que la démo montre une donnée fraîche et pas une carte vide.
4. **Écrire un plan de distribution** pour les 100 premiers utilisateurs à Reims, avec un coût par utilisateur, même estimé.
5. **Nommer la défense** contre une copie : un effet réseau local, un historique de données, ou un modèle mesurablement meilleur.
