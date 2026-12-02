# APIs commerciales / semi-ouvertes de caractéristiques techniques véhicules (hauteur, longueur, énergie) pour Zelo — état déc. 2026

## Quel fournisseur donne hauteur/longueur pour le plus de modèles du marché français, au coût le plus bas ?

### Takeaway
Car2DB est l'option la moins chère qui confirme hauteur et longueur par version : essai gratuit 0 $, dump unique 95 $ et API à 49 $/mois. Auto-Data.net a une base forte sur l'Europe mais vend sur devis. Database Atlas (l'ex-Teoalida) vend une base « Europe/Allemagne » qui contient les dimensions. CarAPI.app est centré sur les États-Unis. Les références pro (Autovista, JATO, DAT) couvrent la France mais se vendent par licence commerciale, hors budget étudiant.

### Cited Findings
**Car2DB** (https://car2db.com/api, https://car2db.com/specifications/)
- Tarifs : API Trial à 0 $ (1 000 requêtes/mois, base de démo, sans carte bancaire), Database Dump à 95 $ une fois (MySQL + CSV, sans API ni mises à jour), API Subscription à 49 $/mois (base complète, mises à jour mensuelles), Excel à 190 $ une fois — [Car2DB API](https://car2db.com/api)
- Couverture : « 109K+ » à 110 000+ versions (trims). Voitures « depuis 1908 », mais « la plupart des données commencent en 1972 ». 13 langues. La couverture du marché européen ou français n'est pas chiffrée — [Car2DB API](https://car2db.com/api)
- Champs confirmés : Length, Width, Height, Wheelbase, Ground clearance, Loading height, Turning circle. Consommation ville/route/mixte, réservoir, CO2. Batterie : capacité, autonomie électrique, conso kWh/100 km, puissance de charge max, type de connecteur. Exemple : Audi A8 avec hauteur 1436 mm — [Car2DB specifications](https://car2db.com/specifications/)
- Les champs ne sont pas toujours remplis : « not every trim has a value for every field » — [Car2DB specifications](https://car2db.com/specifications/)
- La page d'offre ne résume pas les conditions de licence (renvoi aux CGU). La carte « Permanent API Access » sur un abonnement mensuel est ambiguë — [Car2DB API](https://car2db.com/api)

**Auto-Data.net API** (https://api.auto-data.net)
- Plus de 390 marques, 3 900 modèles, 10 000 générations et 57 000 fiches. Environ la moitié des fiches concernent des voitures européennes. Plus de 120 paramètres en 7 groupes : dimensions (groupe Chassis), consommation, batterie — [Auto-Data.net API](https://api.auto-data.net)
- Pas de prix public : tarif sur devis selon les champs choisis (« Choose the fields you need and see your price right away »). Lien de démo fourni à la commande ou sur demande de démo. Aucun essai gratuit mentionné. Conditions caching/app non affichées — [Auto-Data.net API](https://api.auto-data.net)

**Database Atlas (ex-Teoalida)** (https://www.databaseatlas.com/car-models-engines/)
- teoalida.com/cardatabase redirige (302) vers databaseatlas.com. L'auteur reste Teoalida — [Database Atlas](https://www.databaseatlas.com/car-models-engines/)
- « Car Models & Engines Database » (base AutoKatalog) : voitures vendues en Europe, avec l'Allemagne comme référence (« 99% of cars sold in any European country are also sold in Germany »). Champs Length/Width/Height « all years », empattement, poids, réservoir — [Database Atlas](https://www.databaseatlas.com/car-models-engines/)
- Édition de mai 2019 : 113 marques, 1 952 modèles, 22 845 versions, de « 1970s-present ». Une version allemande basée sur l'ADAC a été mise à jour pour la dernière fois le 7 février 2022 : **données potentiellement figées depuis 2022** — [Database Atlas](https://www.databaseatlas.com/car-models-engines/)
- Pas de prix actuel affiché. Les tarifs passés étaient d'environ 1 à 3 centimes par ligne. Abonnement annuel, renouvellement à -50 %. Usage déclaré dans des « mobile apps and websites ». Les droits de redistribution ne sont pas décrits sur la page — [Database Atlas](https://www.databaseatlas.com/car-models-engines/)

**cars-data.com** (piste repérée en cours de recherche)
- Propose des exports de données sous licence et une « Car Specs API » sur Apify (102k–103k+ variantes, 19–20 langues). La page /en/api n'a pas pu être récupérée (erreur côté site) : prix et conditions non vérifiés — [cars-data.com API](https://cars-data.com/en/api), [Apify listing](https://apify.com/carsdatacom/car-specs-api)

**CarAPI.app** (https://carapi.app/pricing)
- Base 199 $/an (1 500 appels/jour), Plus 249 $/an, Premium 299 $/an (trims, body, VIN…). Aucun plan gratuit sur la page de tarifs. Specs et trims de 1990 à 2027. Le VIN decoder vise « the United States ». Les dimensions ne sont pas citées sur la page de prix, et les réponses de la FAQ « Can I cache data? » ne sont pas visibles — [CarAPI pricing](https://carapi.app/pricing)

**CarQuery API**
- Le site carqueryapi.com affiche toujours une démo Year/Make/Model/Trim et une base téléchargeable. Il ne donne aucune date de mise à jour, aucun prix et aucune condition — [CarQuery](https://www.carqueryapi.com/)

**Edmunds**
- API publique fermée : « Edmunds is no longer able to offer our Developer Open API ». Accès réservé à des partenaires stratégiques — [Edmunds Help](https://help.edmunds.com/hc/en-us/articles/4414038118679-Edmunds-Developer-API)

**Autovista (AutovistaSPEC / Eurotax / Schwacke, groupe J.D. Power)**
- AutovistaSPEC contient length, width et height (champs 53 à 58, largeur hors rétroviseurs). La France est couverte (FR : Car, Off-road, LCV < 3,5 t) avec AT, BE, CH, DE, ES, GB, IT, NL, etc. Livraison en fichiers texte TAB (packages Core/Full) — [AutovistaSPEC Data Definition v2.0.1](https://glass.co.uk/wp-content/uploads/sites/2/2024/09/AutovistaSPEC-Data-Definition-Document-V-2.0.1-External.pdf)
- Une offre API existe : [Autovista API (J.D. Power)](https://jdpower.com/business/autovista-api/). Prix non publiés (non vérifié en détail).

### Inferences
- Meilleur rapport couverture/prix vérifié : **Car2DB**. On peut prototyper gratuitement avec l'essai, puis acheter le dump à 95 $ pour une base locale (hauteur et longueur par version). La couverture française réelle reste à tester sur un échantillon (Clio, 208, Kangoo, Master, Ducato…).
- Auto-Data.net est sans doute le meilleur sur l'Europe (moitié de la base), mais le prix sur devis est un risque pour un budget proche de zéro.
- Autovista, JATO et DAT ont la meilleure qualité pour la France (données type homologation), mais ce sont des licences B2B sans offre étudiante publique.
- Pour les camping-cars, la hauteur dépend de la carrosserie du cellulier, pas du châssis (Ducato…). Aucun catalogue grand public ne la couvre de façon fiable : la saisie manuelle reste nécessaire.

### Gaps
- JATO Dynamics, DAT (Deutsche Automobil Treuhand) et l'ADAC Autodatenbank (existence d'une API) n'ont pas été vérifiés sur source primaire faute de budget d'appels. Ce sont *a priori* des offres B2B sur contact commercial, à confirmer.
- NHTSA vPIC n'a pas été vérifié ici. C'est un décodeur VIN US, peu pertinent pour le parc français. Non sourcé.
- Les CGU de Car2DB, CarAPI et Auto-Data (cache, redistribution, usage dans une app grand public) n'ont pas été lues.
- Car2DB : couverture des motos, utilitaires et camping-cars non confirmée.
- Vehicle Databases API (vehicledatabases.com) : non vérifié.

## La recherche par plaque d'immatriculation est-elle légalement utilisable dans une app grand public française (accès SIV, RGPD) ?

### Takeaway
Le ministère de l'Intérieur ne donne **pas d'accès direct par API** au SIV. La réutilisation passe par une licence (statistique, commerciale ou technique), sous forme d'extraits filtrés. La seule exception plaque/VIN vise les professionnels mandatés par le titulaire, sans stockage des données. Les API plaque commerciales (apiplaqueimmatriculation.com, RegCheck) existent, mais **ne renvoient pas la hauteur**, et leur base légale pour un usage grand public n'est pas documentée.

### Cited Findings
- Toute réutilisation de données SIV, personnelles ou techniques, exige une licence du ministère de l'Intérieur (agrément), dans les limites des articles L.330-2 et L.330-5 du code de la route — [Guide réutilisation données SIV (MAJ 30/05/2022)](https://interieur.gouv.fr/content/download/131721/1046651/file/Guide-reutilisation-donnees-siv-MAJ-30.05-2022.pdf)
- Trois licences : statistique, commerciale et technique. La licence technique couvre les blocs 4 et 5 (caractéristiques du véhicule), « sans communication des nom, prénom et adresse », pour « sécuriser des activités économiques » ayant besoin de caractéristiques fiables. Les licences commerciale et technique ont deux niveaux : L1 (données brutes du ministère) et L2 (redistributeur via un L1) — [Guide SIV](https://interieur.gouv.fr/content/download/131721/1046651/file/Guide-reutilisation-donnees-siv-MAJ-30.05-2022.pdf)
- « Il n'est pas possible d'avoir un accès direct par API. » Les données sont livrées en extraits filtrés (3 critères max). Licences de 5 ans maximum, payantes (stock, mises à jour, frais techniques) — [Guide SIV](https://interieur.gouv.fr/content/download/131721/1046651/file/Guide-reutilisation-donnees-siv-MAJ-30.05-2022.pdf)
- Exception : une entreprise mandatée par le titulaire (garage, carrossier, expert, assureur) qui utilise la plaque ou le VIN fourni par lui n'a pas besoin de licence technique L2, à condition de ne pas stocker les données — [Guide SIV](https://interieur.gouv.fr/content/download/131721/1046651/file/Guide-reutilisation-donnees-siv-MAJ-30.05-2022.pdf)
- L'article R.330-10-II interdit de redistribuer les données SIV à des tiers inconnus du ministère. Le mésusage de données personnelles est puni jusqu'à 300 000 € et 5 ans (art. 226-16 du code pénal). Interdiction de croiser les fichiers pour identifier des personnes. Contact : reutilisation-donnees-siv@interieur.gouv.fr — [Guide SIV](https://interieur.gouv.fr/content/download/131721/1046651/file/Guide-reutilisation-donnees-siv-MAJ-30.05-2022.pdf)
- **apiplaqueimmatriculation.com** : renvoie marque, modèle, version, date de 1re immatriculation, énergie, boîte, VIN, type mine, CNIT et poids (« 1741 KG »), plus couleur, code moteur, CO2 et ID TecDoc. **Aucune dimension ni hauteur.** Plans à partir de 39 € ou 59 €/mois (chiffres incohérents sur la page), démo gratuite. Se présente comme une « base de données officielle des immatriculations » ou « SIV » sans préciser la licence. Cible : pros (garages, assureurs, experts) — [apiplaqueimmatriculation.com](https://www.apiplaqueimmatriculation.com/)
- **RegCheck / API Immatriculation** (Infinite Loop Development Ltd) : l'endpoint France ne renvoie **ni dimensions, ni hauteur, ni longueur, ni poids**. Prix et source des données non indiqués dans la doc — [RegCheck France docs](https://www.matricula.co.pt/data/api-docs.aspx/france)
- Il existe une API d'État « Extrait d'immatriculation véhicule » (bouquet API Particulier), réservée aux administrations — [data.gouv.fr](https://www.data.gouv.fr/dataservices/extrait-dimmatriculation-vehicule-bouquet-api-particulier)

### Inferences
- Pour Zelo, la plaque n'apporte rien pour la hauteur, puisque les deux API testées ne la renvoient pas. Elle n'est utile que pour pré-remplir marque, modèle, version et énergie avant une jointure avec un catalogue (Car2DB…).
- Côté juridique, on fait appel à un revendeur dont la licence n'est pas vérifiable, en lui envoyant une plaque saisie par l'utilisateur (donnée indirectement personnelle au sens du RGPD). Pour un projet étudiant, il est plus sûr de **ne pas** faire de recherche par plaque et de faire choisir marque, modèle et version dans un catalogue, ou de faire saisir la hauteur.
- La lecture du CNIT ou du type mine sur la carte grise par l'utilisateur (case D.2.1) est une alternative sans tiers. Mais la carte grise française ne mentionne pas la hauteur.

### Gaps
- Je n'ai pas trouvé de doctrine CNIL spécifique à la recherche par plaque dans une app grand public.
- Histovec n'a pas été vérifié ici. C'est un service de l'État pour l'historique du véhicule, partagé par le vendeur via un code : pas une API ouverte, et il ne renvoie a priori pas de dimensions. À confirmer.
- Je n'ai pas pu confirmer que ces revendeurs détiennent une licence SIV L1/L2.

## Que font réellement les apps concurrentes pour le profil véhicule ?

### Takeaway
Les apps qui gèrent la hauteur (Sygic Truck/Caravan, TomTom Camper) **font saisir les dimensions à la main** par l'utilisateur, sans catalogue de modèles. Côté Google, le routage poids lourds (août 2026) est une offre Maps Platform B2B limitée aux États-Unis, pas une fonction de l'app grand public.

### Cited Findings
- Sygic Truck : Menu > Settings > Truck Attributes. Saisie manuelle du poids total, de la longueur, de la largeur, de la hauteur max, du poids par essieu, des remorques et des codes ADR. Aucun catalogue de modèles mentionné — [Sygic manual](https://www.manula.com/manuals/sygic/sygic-truck-navigation/1/en/topic/set-up-truck-attributes)
- Sygic Camper Mode : profil camping-car où l'on « customize the vehicle parameters ». Option payante en achat unique, utilisable sans Premium+ — [Sygic Camper mode](https://www.manula.com/manuals/sygic/sygic-gps-navigation/2/en/topic/camper-mode)
- TomTom GO Camper : écran « Camper profile settings » pour un profil de dimensions — [TomTom manual](https://download.tomtom.com/open/manuals/TomTom_GO_CAMPER_MAX/html/en-gb/Camperprofilesettings.htm)
- Google « Large Vehicle Routing » : annoncé le 17/08/2026, disponible via Routes API, Route Optimization API et Navigation SDK. Profils avec hauteur, poids, longueur, largeur et essieux. « Generally available in the United States ». Pensé pour camions et bus, pas pour l'app Google Maps grand public — [FreightWaves](https://www.freightwaves.com/news/google-maps-just-launched-truck-aware-routing-that-knows-about-low-bridges-and-weight-limits-here-is-what-it-means-and-what-it-does-not), [Google docs LVR](https://developers.google.com/maps/documentation/routes/lvr)

### Inferences
- Le standard du marché est la **saisie manuelle** de la hauteur, éventuellement avec des préréglages (« voiture », « van », « fourgon H2/H3 », « camping-car »). Un catalogue permettrait de proposer une valeur par défaut, mais la valeur finale reste celle de l'utilisateur (barres de toit, coffre de toit, porte-vélos).

### Gaps
- Waze, Coyote, Roole et Park4night : je n'ai pas trouvé de source primaire, faute de budget d'appels. À ma connaissance, Waze ne gère pas la hauteur, mais c'est non vérifié. Les filtres hauteur de Park4night sont mentionnés indirectement par des blogs ([roadsurfer](https://roadsurfer.com/fr/blog/camping-conseils/utiliser-park4night/), [wikicampers](https://www.wikicampers.fr/blog/application-camping-car-park4night)) mais je ne les ai pas lus.
- Sites presse des constructeurs et configurateurs : non étudiés. Ce sont des sources fiables au cas par cas, mais sans licence de réutilisation en masse.
