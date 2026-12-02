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

## Mise à jour du 2 décembre 2026 (après-midi) : la grille officielle est trouvée

La page de reims.fr s'ouvre désormais. Elle est mise à jour le 24/11/2026 et renvoie à la grille des horodateurs du 2 avril 2024, toujours en vigueur, et à l'arrêté de stationnement payant `2025PSTATIONNEMENTPAYANT0250`. Les sources secondaires sont donc à oublier. Seety, par exemple, se trompe : la zone verte n'est pas gratuite.

Sources :
- [page stationnement de reims.fr](https://www.reims.fr/qualite-de-vie-environnement/stationnement-et-deplacements/les-parkings-et-zones-de-stationnement) ;
- [grille des horodateurs (PDF)](https://www.reims.fr/fileadmin/reims/MEDIA/13_Qualite_Vie_Environnement/Stationner_a_Reims/secteurs_stationnement_payant/tarifs-stationnement-horodateurs-02avril2024.pdf) ;
- [arrêté (PDF)](https://www.reims.fr/fileadmin/reims/MEDIA/13_Qualite_Vie_Environnement/Stationner_a_Reims/2025PSTATIONNEMENTPAYANT0250.pdf).

### Tarifs visiteurs (grille du 2 avril 2024)

| Zone | Durée maximale | 15 min | 1 h | Au maximum | Forfait post-stationnement (FPS) |
|---|---|---|---|---|---|
| Rouge | 2 h | 0,80 € | 2,30 € | 4,30 € pour 2 h | 25 € à 2 h 15 |
| Orange | 2 h | 0,80 € | 2,30 € | 4,30 € pour 2 h | 25 € à 2 h 15 |
| Verte | 5 h | 0,20 € | 1,00 € | 4,00 € pour 5 h, ou forfait journée de 5 € | 25 € à 5 h 15 |

- En rouge et en orange, le prix monte de 0,10 € toutes les 3 minutes après le premier quart d'heure. En verte, c'est environ 0,10 € toutes les 5 à 8 minutes.
- Avec le quart d'heure gratuit du jour, chaque palier coûte moins cher, d'après la colonne « 1/4 d'heure gratuit » de la grille : pour 2 h, 3,80 € au lieu de 4,30 € en rouge et en orange, 1,80 € au lieu de 2,00 € en verte.
- La grille dit, page orange : « limitée à 2h15 sauf artisans et résidents ». En pratique, le dernier palier payant est 2 h, et 2 h 15 déclenche le forfait. Même chose à 5 h et 5 h 15 en zone verte.

### Gratuités (page de reims.fr du 24/11/2026)

- De 12 h à 14 h et de 19 h à 9 h, le dimanche et les jours fériés.
- 15 minutes une fois par jour et par véhicule, dans toutes les zones payantes.
- 243 places « arrêt-minute », avec un ticket : 15 minutes aujourd'hui, **30 minutes à partir du 12/12/2026**.
- **À partir du 12/12/2026** : 2 heures gratuites le samedi de 14 h à 19 h, une fois par véhicule, en zone verte, avec un ticket.
- Ponctuel : le samedi 28 novembre et le samedi 5 décembre 2026, 2 heures gratuites en zone rouge sans ticket.
- 30 minutes gratuites dans les parkings du Grand Reims et de Champagne Parc Auto.
- Parkings relais : gratuits avec un titre Grand Reims Mobilités.

### Ce qui manque encore

- **Le périmètre des zones** : il n'est publié que dans une carte Wemap et un plan sur Calaméo, sans données ouvertes. L'arrêté liste peut-être les voies, à vérifier (première piste de la section « Ce qu'il faut obtenir »).
- Les codes de zone de PayByPhone (5110x, 5111x…) sont indicatifs et ne remplacent pas l'arrêté. Ils permettent tout de même de recouper le nom des secteurs résidents S1 à S4.

### Conséquence pour #163

- Le minuteur peut maintenant **connaître le prix et la durée maximale** dès que le conducteur choisit sa couleur de zone, même avant d'avoir le périmètre : 2 h en rouge et en orange, 5 h en verte.
- L'alerte arrive avant la limite, qui déclenche le forfait de 25 €.
- Les gratuités du midi et du soir évitent de faire payer pour rien.
- Chaque règle garde sa source et sa date, et les règles du 12/12 entrent avec leur date de début.
