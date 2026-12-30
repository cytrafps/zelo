# 0027. Zones de danger, dans le cadre légal (remplace l'ADR 0003)

Statut : Acceptée le 13 décembre 2026 par Luka
Date : 2026-12-13

## Contexte

L'ADR 0003 refusait tout signalement lié aux radars et aux contrôles, en lisant l'article R413-15 plus largement qu'il ne s'applique. Waze, Coyote et Google Maps proposent en France une alerte « zone de danger », et les conducteurs l'attendent. Ce que dit vraiment le droit :

- **Article R413-15 (décret 2012-3)** : il interdit les appareils qui détectent les radars ou qui avertissent de leur position exacte. Les assistants d'aide à la conduite restent légaux s'ils signalent des zones de danger étendues, sans localiser précisément le radar.
- **Protocole AFFTAC de 2011** : signé entre l'État et les éditeurs, il fixe les longueurs minimales des sections signalées : au moins 4 km sur autoroute, 2 km hors agglomération et 300 m en agglomération.
- **Articles L130-11 et L130-12, décret 2021-468** : le préfet peut interdire à un service d'aide à la navigation de rediffuser les messages de ses utilisateurs autour de certains contrôles. Pour un dépistage d'alcool ou de stupéfiants, l'interdiction dure jusqu'à 2 h ; elle va jusqu'à 12 h pour les autres opérations prévues par la loi (barrages, alerte enlèvement). La zone mesure au plus 2 km en agglomération et 10 km hors agglomération. Pendant ce temps, les signalements de la zone disparaissent, pas seulement ceux des contrôles, **sauf** les événements de sécurité de l'article 3 du règlement délégué (UE) n° 886/2013 (accident, obstacle, chaussée glissante, visibilité réduite, météo exceptionnelle…). Cette exception ne valait que sur le réseau national ; le Conseil constitutionnel l'a étendue à toutes les routes en 2021. L'éditeur qui ne respecte pas l'interdiction encourt 2 ans d'emprisonnement et 30 000 € d'amende. Les contrôles de vitesse ne peuvent pas faire l'objet d'une telle interdiction.

## Décision

1. **Un type `zone_danger`**, septième tuile de l'écran Signaler. Le conducteur s'en sert pour un radar mobile ou un contrôle, sans dire lequel. L'app n'emploie jamais les mots « radar », « police » ou « contrôle ».
2. **Les autres conducteurs voient seulement « Zone de danger »**, sur une section d'au moins 4 km sur autoroute, 2 km hors agglomération ou 300 m en ville, selon la classe de la route (`POST /v1/road`). Le point signalé est placé **au hasard dans la section**, et non au milieu, pour qu'on ne puisse pas le retrouver. Aucun repère précis n'apparaît sur la carte : seulement le début et la fin de la zone, sur le tracé. L'icône de l'app est posée à l'entrée de la section, jamais au point signalé (maquette validée le 23/12/2026).
3. **Les radars fixes** viennent de la liste publique de la Sécurité routière. Ils sont convertis en zones de danger de la même façon, jamais en points.
4. **Durée de vie** : 1 h pour un signalement de conducteur, prolongée par chaque confirmation (« Toujours là ? »). Deux « Plus là » l'effacent, comme pour les autres types.
5. **Occultation préfectorale (L130-11)** : l'API garde la liste des interdictions en cours (zone, début, fin). Dans une zone interdite, elle ne renvoie que les signalements de sécurité que la loi met à part, et elle accepte les autres sans les rediffuser. L'app reste silencieuse, comme le prévoyait la V3 de Signaler, et ne dit pas pourquoi. Les données d'interdiction sont effacées à leur expiration.
6. **Écrire les interdictions** : un point d'entrée d'administration, protégé, saisi à la main en attendant le canal officiel. L'arrêté prévu par le décret (modalités techniques de transmission) n'était pas en place en 2023 d'après la réponse du ministère à la question écrite 5433. À vérifier avant toute ouverture au public, puis brancher Zelo dessus.

## Conséquences

- L'ADR 0003 est remplacée. La règle « jamais police ni radar » devient : « jamais une position précise, jamais le mot, toujours une zone ».
- L'API ajoute `zone_danger` à `ReportTTL`, la table des interdictions et le filtrage de `/v1/reports`, `/v1/live` et `/v1/road`. Il faut aussi un test qui prouve que seuls les signalements de sécurité sortent d'une zone interdite.
- L'app ajoute la tuile, l'alerte « Zone de danger » sur le tracé (déjà dans la maquette des notifications) et l'icône.
- Responsabilité : Zelo devient un « service électronique d'aide à la conduite » au sens de L130-11. Avant une mise en ligne publique, il faut faire relire ce point par l'école ou par un juriste.

## Mise en œuvre dans l'API (14 décembre 2026)

- `POST /v1/reports` accepte `zone_danger` avec `road` (`autoroute`, `horsAgglo`, `agglo`, lu par l'app avec `POST /v1/road`) et `heading`, le cap de la voiture. Si la route n'est pas connue, la section fait 4 km, la seule longueur conforme au protocole sur toutes les routes.
- La position signalée reste dans la base (colonne `geom`). Le serveur tire au hasard le point montré (colonne `shown`), en avant ou en arrière le long du cap, jusqu'à 40 % de la section. La position signalée est donc toujours dans la section que l'app trace autour de ce point. La carte (`/v1/reports`) et la recherche de doublons ne lisent que `shown` : un rectangle de carte très petit ou une fusion ne permettent pas de retrouver la position réelle. La réponse porte `zoneM`, la longueur de la section.
- Interdictions : `POST /v1/admin/occultations` `{"lat", "lon", "radiusM", "minutes", "agglo"}`, avec `Authorization: Bearer <ADMIN_TOKEN>`. `agglo` dit si le contrôle est en agglomération : le rayon va alors jusqu'à 2 km, sinon jusqu'à 10 km. La durée va jusqu'à 12 h. Sans jeton configuré, le point d'entrée répond 404. Quand une interdiction est saisie, les signalements déjà diffusés dans le cercle reçoivent `report_removed`. Ensuite, rien d'autre que les signalements de sécurité ne sort du cercle, ni sur la carte ni sur le flux, même mis à jour par un vote. Une interdiction est effacée par la purge horaire après sa fin.
- Restent visibles pendant une interdiction (corrigé le 23 décembre 2026) : `accident`, `objet`, `obstacle`, `vehicule`, `animal`, `verglas`, `neige`, `inondation`, `brouillard`, `meteo`. Avant, tout était caché, ce que la loi ne demande pas, et un accident disparaissait de la carte. `travaux`, `voie` et `route_fermee` restent cachés : la loi n'excepte que les chantiers courts et les obstacles non signalés, et Zelo ne fait pas la différence avec un barrage de police. Dans le doute, Zelo cache, car diffuser à tort est un délit.
- `agglo` est obligatoire et recopié de l'ordre (23 décembre 2026). Zelo ne le devine pas : les limites d'une agglomération sont fixées par arrêté du maire et aucune donnée nationale ne les donne. Une erreur ferait refuser un ordre valable, et Zelo continuerait à diffuser ce que le préfet interdit.
- `/v1/road` ne renvoie que la route sous la voiture et ne transporte aucun message d'utilisateur : il n'a rien à filtrer.

## Liste publique des radars fixes (30 décembre 2026)

Le point 3 de la décision n'avait jamais été codé : sans signalement de conducteur, aucune zone n'apparaissait. Constaté sur la N31 entre Soissons et Fismes.

- **Source** : « Liste des radars fixes en France » (ministère de l'Intérieur, Licence Ouverte 2.0), un fichier par an. Décembre 2025 : 3 309 lignes, dont 3 187 en métropole et assez précises. Relue chaque jour, gardée en mémoire (`internal/danger`).
- **Où** : `GET /v1/route` renvoie `dangers`, une liste de `{fromM, toM}`. La position ne sort jamais du serveur, ni le type d'appareil. Pas de liste par zone de carte : hors d'un trajet, rien ne s'affiche.
- **Longueur** : 4 km sur autoroute ou voie limitée à 110 et plus, 300 m si la vitesse est de 50 ou moins, 2 km sinon. Vitesse absente de la liste : celle d'OpenStreetMap ; inconnue des deux : 2 km.
- **Décalage** : jusqu'à 40 % de la section, calculé avec `VOTER_KEY` et le numéro de la ligne. Il est toujours le même et suit la route, pas le sens de la voiture : ni des demandes répétées ni un aller-retour ne donnent la position.
- **Interdictions préfectorales** : elles ne s'appliquent pas à cette liste. L'article L130-11 vise les messages et indications des utilisateurs, et les contrôles de vitesse n'en font pas partie.
- **Limites** : la liste ne donne pas le sens contrôlé, une zone peut donc concerner la chaussée d'en face. Les radars mobiles, les voitures-radars et les appareils posés après décembre 2025 n'y sont pas.

## Sources

- [Liste des radars fixes en France](https://www.data.gouv.fr/datasets/liste-des-radars-fixes-en-france) (ministère de l'Intérieur, décembre 2025).
- Code de la route, art. R413-15 (décret n° 2012-3 du 3 janvier 2012).
- Protocole d'accord AFFTAC et ministère de l'Intérieur (2011), longueurs minimales des sections.
- Code de la route, art. L130-11, L130-12 et R130-12 ; décret n° 2021-468 du 19 avril 2021 ; Conseil constitutionnel, décision 2021-948 QPC du 24 novembre 2021.
- Code de la route, art. L130-11, version en vigueur depuis le 24 novembre 2021 (Légifrance), et règlement délégué (UE) n° 886/2013, articles 2 et 3.
- Assemblée nationale, question écrite n° 5433 (16e législature), réponse du ministère de l'Intérieur.
