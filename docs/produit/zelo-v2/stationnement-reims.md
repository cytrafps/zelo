# Stationnement payant à Reims : quelle source pour #163 ?

Recherche du 2 décembre 2026 pour la première étape de #163 (« source des zones et tarifs de Reims trouvée, licence vérifiée »). Conclusion : **il n'existe pas de jeu de données ouvert**, et les sources secondaires se contredisent. Il faut la source officielle avant d'écrire une ligne de code.

## Ce qui n'existe pas

- **data.gouv.fr** : aucun jeu de données sur les zones ou les tarifs de Reims (recherches « stationnement Reims », « stationnement voirie payant »). D'autres villes en publient, avec des formats réutilisables : Angers (zones), Rennes Métropole, Nantes Métropole (secteurs), Brest, Tours, Colmar, Bayonne. Reims n'en fait pas partie.
- La **Base nationale des lieux de stationnement** (transport.data.gouv.fr) décrit les parkings en ouvrage, pas les zones de voirie. Elle est déjà dans l'API (`parkings`).

## Ce que disent les sources secondaires (et pourquoi on ne peut pas s'y fier)

Points communs à toutes :
- payant du lundi au samedi, 9 h-12 h et 14 h-19 h ;
- gratuit le dimanche et les jours fériés ;
- 15 minutes gratuites une fois par jour ;
- forfait post-stationnement de 25 €.

Pour le reste, elles se contredisent :

| Source | Zones | Rouge / orange, 1 h | Durée maximale |
|---|---|---|---|
| yespark.fr (page de 2021) | rouge, orange, jaune, verte | 1 € | — |
| parclick.fr (2024) | rouge, orange, verte | 2 h = 4 € | 2 h 15 (rouge, orange), 5 h 15 (verte) |
| onepark.fr | rouge, orange, verte | 2 € (rouge), 1,50 € (orange) | 2 h (rouge), 3 ou 4 h (orange) |
| reims.cc (novembre 2026) | rouge, orange, verte | 2,30 € | — |
| seety.co | rouge, rouge pointillée, orange, jaune ; verte gratuite | 0,80 € (jaune) | 2 h 15 (rouge), 5 h 15 (orange, jaune) |

Même la zone verte est tantôt payante (1 €/h, 5 h 15 au plus), tantôt gratuite. Afficher l'une de ces grilles, c'est risquer de faire prendre un forfait de 25 € à un conducteur : l'inverse de la promesse de Zelo.

## Ce qu'il faut obtenir

1. **La grille officielle** : la page « le stationnement à l'horodateur » de reims.fr et la délibération ou l'arrêté tarifaire en vigueur. Ma session n'a pas pu ouvrir reims.fr ; à récupérer depuis un navigateur. Ce sont des informations publiques, librement réutilisables (code des relations entre le public et l'administration, article L. 321-1) : on peut reprendre les montants en citant la source et la date.
2. **Le périmètre des zones**, le plus dur. Il n'est publié que sous forme de plan (image ou PDF). Trois pistes, de la plus propre à la plus lente :
   - le demander en données ouvertes au Grand Reims : depuis la loi pour une République numérique (2016), les collectivités de plus de 3 500 habitants doivent publier en ligne leurs données de ce type ;
   - le reconstruire rue par rue à partir de la liste des voies de l'arrêté (si l'arrêté liste les voies), puis l'appuyer sur les rues d'OpenStreetMap déjà importées ;
   - en dernier recours, le relever sur le terrain (panneaux et horodateurs), comme les relevés de bornes de #159.

   **Ne pas décalquer le plan de la ville dans OpenStreetMap** : sa licence ne le permet pas sans autorisation.
3. **Une date de vérification** sur chaque zone et chaque tarif dans l'API. Les tarifs ont changé au moins deux fois depuis 2021.

## Proposition pour #163

- Tant que la source officielle manque, le minuteur peut marcher **sans connaître la zone** : le conducteur choisit sa durée, Zelo l'alerte 10 min avant la fin. C'est la partie qui évite le forfait.
- Les règles de la zone (tarif, durée maximale, gratuité du midi) s'ajoutent ensuite, quand la grille et le périmètre officiels sont là, avec leur date.
