# Open (free) car-park data sources for a French consumer GPS app (Zelo), state at 2 Dec 2026

Method note: web search and fetch, the data.gouv.fr MCP, the transport.data.gouv.fr public API (`/api/datasets`, fetched 2026-12-02), the raw GitHub schema, and taginfo APIs (global and France instance). Direct CSV download of the BNLS failed through the proxy, so I computed no fill-rate statistics on the BNLS file itself. I used about 18 tool calls, so some questions remain gaps (see each section).

## 1. BNLS and schema etalab/schema-stationnement: obsolete? replaced? hauteur_max / tarifs?

### Takeaway
Yes. The BNLS is officially marked **"Obsolète"** by its own publisher (the PAN). It names no national replacement. The schema has not changed since v0.1.5 (2022-03-02). The schema does include `hauteur_max` and fixed hourly tariffs (`tarif_1h` to `tarif_24h`), but it has **no opening-hours field and no real-time field**.

### Cited Findings
- The data.gouv.fr description begins "# Obsolète – Cette base nationale n'est plus maintenue. Les données présentes dans celle-ci ne sont pas exhaustives et ne sont plus actualisées. Nous vous invitons à ne pas utiliser ces données." Publisher: Point d'Accès National transport.data.gouv.fr. Created 2020-04-23, metadata last updated 2025-09-17. Licence **ODbL** (odc-odbl), 1 CSV resource — [data.gouv.fr BNLS](https://www.data.gouv.fr/datasets/base-nationale-des-lieux-de-stationnement/) (read via the data.gouv MCP `get_dataset_info`, id 5ea1add4a5a7dac3af82310a)
- Discussion threads, from [BNLS discussions](https://www.data.gouv.fr/datasets/base-nationale-des-lieux-de-stationnement/discussions):
  - Sept 2024: a user reported many wrong INSEE codes (confused with postal codes, notably in Île-de-France). The PAN team acknowledged the errors and said no update was planned in the coming months.
  - Nov 2023: the PAN team said `nb_places` counts only publicly accessible places.
  - Most threads were closed by the PAN team on 29 Jan 2026.
  - The page still contains a contradictory sentence saying the base "sera mis-à-jour prochainement".
- On transport.data.gouv.fr the dataset is still listed as "Base nationale des lieux de stationnement hors voirie" (type road-data, ODbL, CSV) — [transport.data.gouv.fr API](https://transport.data.gouv.fr/api/datasets), slug `base-nationale-des-lieux-de-stationnement`
- Schema `etalab/schema-stationnement`, latest version **0.1.5 dated 2022-03-02**. Earlier versions: 0.1.0 on 2019-12-20, 0.1.3 on 2020-04-28 (changed the type and validation of `hauteur_max`), 0.1.4 on 2021-03-30 — [schema.json](https://raw.githubusercontent.com/etalab/schema-stationnement/master/schema.json), [CHANGELOG](https://raw.githubusercontent.com/etalab/schema-stationnement/master/CHANGELOG.md), human-readable page: https://schema.data.gouv.fr/etalab/schema-stationnement/ (not reachable by fetch today)
- The schema has 30 fields — [schema.json](https://raw.githubusercontent.com/etalab/schema-stationnement/master/schema.json):
  - Identity and location: `id` (`INSEE-P-xxx`), `nom`, `insee`, `adresse`, `url`, `Xlong`, `Ylat`, `num_siret`, `type_ouvrage`
  - Access and price type: `type_usagers`, `gratuit`
  - Capacities: `nb_places`, `nb_pr`, `nb_pmr`, `nb_voitures_electriques`, `nb_velo`, `nb_2r_el`, `nb_autopartage`, `nb_2_rm`, `nb_covoit`
  - Height: **`hauteur_max`** (string, "Hauteur maximale autorisée à la fois pour l'accès au parking et pour le stationnement du véhicule")
  - Tariffs: `tarif_pmr`, **`tarif_1h`, `tarif_2h`, `tarif_3h`, `tarif_4h`, `tarif_24h`** (€ TTC), `abo_resident`, `abo_non_resident`
  - Free text: `info`
  - There is **no `horaires` / opening_hours field** and no availability field.
- On replacement: the national format that operators now publish to the PAN is **NeTEx (French "profil NeTEx Parkings")**, used by Indigo for example. This is a de facto successor format, not a declared replacement of the BNLS — [Indigo dataset on transport.data.gouv.fr](https://transport.data.gouv.fr/datasets/indigo-open-data-parkings)

### Inferences
- Zelo should not use the BNLS as its primary source. At most it could serve as a seed or fallback, with the INSEE codes corrected and every record flagged "non vérifié".
- If Zelo imports BNLS data, the ODbL share-alike applies to that derived database. This is the same constraint as OSM (see section 5).
- The schema covers height, tariffs, PMR and EV places, which makes it a good **internal data model** for Zelo, extended with opening hours and live availability.

### Gaps
- The exact row count of the last BNLS CSV and its `hauteur_max` / `tarif_1h` fill rates. The download was blocked by the proxy. Reproduce with `https://www.data.gouv.fr/api/1/datasets/5ea1add4a5a7dac3af82310a/`.
- Whether Reims rows exist in the BNLS (not verified).

## 2. What cities and operators publish (static and real-time), and what is on transport.data.gouv.fr

### Takeaway
On the PAN itself (as of 2 Dec 2026), car-park data is thin:
- one national operator feed (**Indigo, NeTEx + APDS, ODbL**) plus **Saemes** (Paris, Licence Ouverte);
- a few local datasets: Saint-Étienne, La Rochelle, Mont-Saint-Michel, Saint-Louis Agglo, Bordeaux airport;
- no "real-time parking" category at all.

Real-time occupancy is published city by city on data.gouv.fr or local portals (Lyon, Lille MEL, Montpellier, Angers, Orléans, Strasbourg and others), each in its own JSON/CSV/API format. There is no national aggregation.

### Cited Findings
- The transport.data.gouv.fr API lists 818 datasets. Breakdown by type: public-transit 499, vehicles-sharing 158, carpooling-areas 69, road-data 38, bike-data 33, informations 11, charging-stations 5, pedestrian-path 4. **There is no dedicated parking type**; car parks are filed under road-data — [API](https://transport.data.gouv.fr/api/datasets)
- Car-park (non-bike) datasets found on the PAN by title or resource match, with slug, licence and format — [API](https://transport.data.gouv.fr/api/datasets):
  - "Parkings Indigo" (`indigo-open-data-parkings`, ODbL, NeTEx + JSON)
  - "Parkings Saemes" (`parkings-saemes`, fr-lo, CSV)
  - "Parkings de Saint-Etienne Métropole" (`lieux-de-stationnement-de-saint-etienne-metropole`, ODbL, CSV/GeoJSON)
  - "Parkings de La Rochelle" (`lieux-de-stationnement-sur-la-rochelle`, fr-lo)
  - "Parkings du Mont-Saint-Michel" (Atoumod, lov2)
  - "Parkings publics communautaires" (Saint-Louis Agglomération, lov2 — border with Basel)
  - "Parkings de l'aéroport de Bordeaux-Métropole" (lov2)
  - the obsolete BNLS
  - STAR Rennes "Equipements d'élévatiques dans les stations et parcs relais" (lifts status, not occupancy)
- Indigo dataset — [transport.data.gouv.fr/datasets/indigo-open-data-parkings](https://transport.data.gouv.fr/datasets/indigo-open-data-parkings):
  - Coverage: France.
  - NeTEx 1.3.1 (CEN/TS 16614, French NeTEx Parkings profile): identification, location, capacity by vehicle type, conditions of use including opening hours, and accessibility. Updated 20/11/2026.
  - APDS JSON: identification, location, capacity. Updated 24/04/2026.
  - The page does not mention height, tariffs, EV charging or real time.
  - Licence ODbL plus the PAN's "Conditions particulières".
- Real-time occupancy datasets on data.gouv.fr seen in search results (freshness not verified one by one):
  - [Parkings de la Métropole de Lyon – disponibilités temps réel](https://www.data.gouv.fr/en/datasets/parkings-de-la-metropole-de-lyon-disponibilites-temps-reel/)
  - [Parkings Lyon Parc Auto (v2)](https://www.data.gouv.fr/datasets/611621fd645a12656fd5e701)
  - [Disponibilité temps réel des parkings MEL (Lille)](https://data.gouv.fr/fr/datasets/disponibilite-temps-reel-des-parkings-mel-3)
  - [Disponibilité dans les parkings à Angers](https://data.gouv.fr/fr/datasets/disponibilite-dans-les-parking-a-angers)
  - [Parcs de stationnement – Orléans Métropole](https://www.data.gouv.fr/datasets/parcs-de-stationnement-orleans-metropole)
  - [Stationnement – places disponibles en temps réel des parkings](https://data.gouv.fr/es/datasets/parking-places-disponibles-en-temps-reel)
  - [Disponibilités en temps réel des places de parkings](https://www.data.gouv.fr/datasets/disponibilites-en-temps-reel-des-places-de-parkings)
  - a "Stationnement – places disponibles en temps réel **old**" dataset, which shows that some feeds were superseded — [link](https://www.data.gouv.fr/es/datasets/stationnement-places-disponibles-en-temps-reel-old/)
- Static local datasets seen:
  - [Parkings en ouvrage de Montpellier](https://data.gouv.fr/es/datasets/parkings-en-ouvrage-de-montpellier)
  - Eurométropole de Metz BNLS-format local base ([link](https://data.gouv.fr/es/datasets/base-locale-des-lieux-de-stationnement-eurometropole-de-metz))
  - [Chambéry parkings enclos/ouvrage](https://data.gouv.fr/es/datasets/parkings-enclos-ou-ouvrage-a-chambery-1)
  - [Stationnement en ouvrage](https://www.data.gouv.fr/datasets/stationnement-en-ouvrage)
  - [Colmar Agglomération](https://www.data.gouv.fr/datasets/fr-246800726-1865-3/reuses_and_dataservices)
  - [Parkings Saemes](https://data.gouv.fr/en/datasets/parkings-saemes)
- The European Parking Association study of NAP parking data (July 2024) found that France's NAP had data for about **20 cities (800 car parks) in NeTEx**, with "many data fields empty", plus local P+R data for some regions. Across 30 NAPs, only 6 Member States had on- or off-street parking data. Note: this source is from **2024** — [EPA study](https://europeanparking.eu/wp-content/uploads/2025/01/A-Study-Of-Parking-Data-On-The-Naps-July-2024.pdf)

### Inferences
- A realistic Zelo strategy is one connector per city for real time: Lyon, Lille, Montpellier, Angers, Orléans, Strasbourg, Bordeaux, Nantes and others. Each has its own format, so the app needs a normalisation layer to a common model (the schema-stationnement fields plus `places_libres` and `maj_at`).
- Indigo NeTEx is the only free nationwide operator feed found. ODbL obliges attribution and share-alike on a derived database.
- The data.gouv.fr licences vary: Licence Ouverte / Etalab 2.0 is attribution only; ODbL is share-alike. Both are usable commercially with attribution.

### Gaps
- I did not check one by one the exact format, refresh interval, current liveness, licence and fields (especially hauteur) of each city's real-time feed.
- I did not check the Paris, Bordeaux, Toulouse, Nantes, Rennes, Grenoble or Strasbourg portals individually. My data.gouv MCP search for "parkings temps réel" failed with a Bad Gateway.
- It is unknown whether any city publishes SIRI or DATEX II parking feeds. Only NeTEx (Indigo) and APDS were confirmed.

## 3. Reims: Grand Reims, Champagne Parc Auto (CPA), and the legal obligation

### Takeaway
**No car-park dataset for Reims was found**, either on data.gouv.fr or on the PAN. CPA does have a data.gouv.fr organisation, but it publishes only the **Zébullo bike-share GBFS API** (updated June 2025). Grand Reims publishes the bus/tram GTFS and its ZFE, but no parking data.

The EU and French legal framework mostly obliges **Member States / the NAP** and covers parking on the TEN-T network, with the clearest binding parking obligation concerning **truck parking**. An obligation on CPA to publish city car-park occupancy is **not clearly established** by my sources. The LOM principle (mobility data opened "librement et gratuitement") is a reasonable argument for a request, but it is not a proven hard obligation.

### Cited Findings
- A data.gouv.fr search for "parkings Reims" returned only the PNR Montagne de Reims carpooling areas and unrelated results — data.gouv MCP search (2026-12-02); [covoiturage PNR](https://www.data.gouv.fr/datasets/40-nouvelles-aires-de-covoiturage-pnr-de-la-montagne-de-reims)
- CPA's data.gouv organisation "Zébullo – CPA" lists a real-time GBFS API for Zébullo bike-sharing (updated 18 June 2025). No car-park data was seen in the visible part of the page — [data.gouv.fr/organizations/zebullo](https://www.data.gouv.fr/organizations/zebullo/dataservices); [Zébullo dataset](https://www.data.gouv.fr/datasets/zebullo-stations-de-velos-en-libre-service-a-reims-2)
- Grand Reims datasets found:
  - [Offre de transport Grand Reims Mobilités (GTFS)](https://www.data.gouv.fr/datasets/63b4c3d200fbf8e5ed9dde9a)
  - [ZFE CUGR](https://data.gouv.fr/en/datasets/zones-a-faibles-emissions-cugr)
- Grand Reims publishes a CPA report (Nov 2023) in its "Parcs auto" consultation section. The fetch was blocked (JS/cookies required), so its contents are unverified — [2023_11_08_CPA_Rapport.pdf](https://www.grandreims.fr/fileadmin/grandreims/MEDIA/Le_Grand_Reims/Vie_institutionnelle/Les_instances_de_concertation/Parcs_auto/2023_11_08_CPA_Rapport.pdf). An EPL article, "des parkings intelligents pour Reims", exists — [lesepl.fr](https://lesepl.fr/epl-en-action/des-parkings-intelligents-pour-reims/?pdf=77171) (not read).
- The Ministry of Ecology page on mobility data sharing says the LOM requires transport and mobility data (it lists "parking" among offer data) to be "ouvertes librement et gratuitement".
  - It names producers generically: AOM, transport operators, infrastructure managers.
  - It cites LOM article 25 for traveller information.
  - It gives **no parking-specific list, deadline or sanction**.
  - — [ecologie.gouv.fr partage des données mobilité](https://www.ecologie.gouv.fr/politiques-publiques/partage-donnees-mobilite)
- The DGITM summary sheet on RTTI and the revised ITS directive is ambiguous:
  - Its STI-directive table lists "Données statiques (aires de stationnement)" and "Données dynamiques (aires de stationnement)".
  - Its deadlines appear to be: static on the core TEN-T, 31/12/2025–31/12/2026; dynamic on the comprehensive TEN-T, 31/12/2026–31/12/2027.
  - It says "Les Etats membres veillent à la disponibilité des données". It names neither parking operators nor collectivités, and it does not mention the LOM.
  - — [fiche synthétique RTTI + directive STI révisée (DGITM)](https://www.ecologie.gouv.fr/sites/default/files/documents/fiche_synthetique_RTTI%2Bdirective_STI_revisee_v5.pdf)
- The ART public consultation (1 June – 15 Aug 2026) on the scope of road data covers **truck and commercial-vehicle parking areas**:
  - Legal bases: delegated regulation 885/2013 (SSTP) and articles L.1513-2/L.1513-3, implemented by a 2026 décret and an **arrêté of 24 March 2026**.
  - Static data: location, number of places, price. Dynamic data: availability and number of free places. Format: DATEX II.
  - Deadlines for static data: core TEN-T "sans délai" or 31/12/2026; comprehensive TEN-T 31/12/2026 or 31/12/2027. Deadline for dynamic data on the comprehensive TEN-T: 31/12/2027.
  - Hauteur appears only as a road restriction, not as a parking attribute. City car parks and collectivités are not named.
  - — [ART consultation, June 2026](https://www.autorite-transports.fr/wp-content/uploads/2026/06/consultation-publique-sur-le-perimetre-des-donnees-routieres-1.pdf)
- Delegated regulation 2022/670 (RTTI): adopted 2 Feb 2022, published 25 Apr 2022, applicable from 1 Jan 2023. I could not retrieve the annex text, so the parking entries are unverified — [EUR-Lex 2022/670](https://eur-lex.europa.eu/eli/reg_del/2022/670/oj/eng)
- MMTIS 2017/1926 was amended by **delegated regulation 2024/490** — [EUR-Lex 2024/490](https://eur-lex.europa.eu/eli/reg_del/2024/490/oj/fra). Its parking provisions were not read.
- The ART publishes an annual report on the publication and use of mobility data. The 4th report (2025 edition, published Feb 2026) was not read — [ART rapport 2025](https://www.autorite-transports.fr/wp-content/uploads/2026/02/publication-et-utilisation-des-donnees-de-mobilite-2025-4eme-rapport.pdf). The ART is the regulator in charge of controlling LOM data-opening compliance (context of these reports).

### Inferences
- For Zelo, the defensible approach to CPA is a **request**, not a legal demand. CPA is a SEM delegated by a public authority, and the LOM principle opens mobility data free of charge.
  - Ask for CPA's static list (location, places, height, tariffs, hours) under Licence Ouverte, and if possible its dynamic-signage occupancy feed (CPA operates "parkings intelligents" per the EPL article title).
  - A fallback lever is the CADA / Code des relations entre le public et l'administration right of access to administrative documents, via Grand Reims as the delegating authority.
  - This lever is my inference and was not verified in the sources.
- The binding EU and national deadlines found concern truck parking on TEN-T. They do not create a verified obligation on a city-centre car-park operator in Reims. Do not tell the jury that CPA is "legally obliged" without checking the annexes of 2024/490 and 2022/670 and article L1115-1 of the Code des transports.

### Gaps
- I could not read the exact text of the 2017/1926 annex as amended by 2024/490, or of the 2022/670 annex (EUR-Lex and BOE fetches returned no body). Whether "availability of parking places" and "parking tariffs" are mandatory, and on which network (urban nodes?) and by which date, is therefore **unverified**.
- Légifrance article LEGIARTI000051561120 (Code des transports, presumably L1115-x) failed to load.
- I have no CPA facts (number of car parks, places, existence of an internal API). The report PDF was blocked.

## 4. OpenStreetMap: completeness of amenity=parking in France and the ODbL implications

### Takeaway
OSM has about **550,000 `amenity=parking` objects in France** (taginfo France, data up to 2026-11-30). Detailed attributes are sparse:
- `fee` is set on 29%, `capacity` on 17.5%, `capacity:disabled` on 7.4%.
- **`opening_hours` is on 0.78%**, **`maxheight` on 0.39%** (about 2,100 objects), and `charge` (price) on 0.08%.

OSM is good for **location and geometry**. It is unusable on its own for height or tariffs.

### Cited Findings
- taginfo France: `amenity=parking` count 550,523 (30,326 nodes, 517,248 ways, 2,949 relations). Data until 2026-11-30 — [taginfo.geofabrik.de France API](https://taginfo.geofabrik.de/europe:france/api/4/tag/stats?key=amenity&value=parking)
- Share of France `amenity=parking` objects carrying each key — [taginfo France combinations](https://taginfo.geofabrik.de/europe:france/api/4/tag/combinations?key=amenity&value=parking&filter=all):

  | Key | Objects | Share |
  |---|---|---|
  | `parking` (type) | 387,434 | 70.4% |
  | `access` | 237,536 | 43.2% |
  | `fee` | 160,085 | 29.1% |
  | `surface` | 117,257 | 21.3% |
  | `capacity` | 96,167 | 17.5% |
  | `capacity:disabled` | 40,502 | 7.4% |
  | `name` | 33,339 | 6.1% |
  | `park_ride` | 13,867 | 2.5% (mostly `no`) |
  | `operator` | 12,595 | 2.3% |
  | `wheelchair` | 6,606 | 1.2% |
  | `opening_hours` | 4,268 | 0.78% (of which `24/7` 3,541) |
  | `covered` | 2,718 | 0.49% |
  | `maxheight` | 2,123 | 0.39% (top values 1.9 / 2 / 2.1 m) |
  | `charge` | 446 | 0.08% |

- Worldwide comparison: 6,986,316 `amenity=parking` objects, with `maxheight` on 0.13%, `opening_hours` on 0.85% and `fee` on 20.6% (data until 2026-12-02) — [taginfo.openstreetmap.org](https://taginfo.openstreetmap.org/api/4/tag/stats?key=amenity&value=parking)
- OSM-derived national datasets already exist on the PAN under ODbL, for example the "Base Nationale du Stationnement Cyclable – Export OpenStreetMap" — [transport.data.gouv.fr API](https://transport.data.gouv.fr/api/datasets)

### Inferences
- Most of the 550k objects are small surface lots. City-centre multi-storey car parks, which are the ones with height limits, are a small subset. Their `maxheight` coverage is better than 0.39% but still far from complete. Filtering on `parking=multi-storey|underground` would quantify it (not done).
- ODbL terms (general knowledge of the licence; not re-fetched here):
  - Displaying OSM-derived maps or POIs in the app = a "Produced Work": attribution "© OpenStreetMap contributors" is required.
  - Publicly distributing a **Derivative Database** (for example, OSM parkings enriched with Zelo's own heights or tariffs) triggers **share-alike**: that database must be offered under ODbL.
  - Keeping user-contributed data in a **separate database** that is only "collectively" used with OSM can avoid share-alike, per OSMF community guidelines.
  - Verify these points on wiki.osmfoundation.org before relying on them.

### Gaps
- Osmose analyses specific to parking or maxheight were not consulted.
- No France-wide `maxheight` statistic restricted to multi-storey or underground car parks.

## 5. Outre-mer and border countries

### Takeaway
I verified nothing specific for Réunion, Guadeloupe, Martinique, Guyane or Mayotte (no overseas car-park dataset appeared on the PAN list). Border NAPs, as of 2024:
- **Germany (Mobilithek)** carries DATEX II on- and off-street parking data for about 25 cities, i.e. real off-street feeds.
- **Belgium (transportdata.be)**, **Luxembourg** and **Switzerland** mainly have Park & Ride or railway-station parking.
- Spain and Italy were not covered by the source.

### Cited Findings
- EPA July 2024 study — [EPA study](https://europeanparking.eu/wp-content/uploads/2025/01/A-Study-Of-Parking-Data-On-The-Naps-July-2024.pdf):
  - Germany: on- and off-street parking from 25 cities on Mobilithek, DATEX II.
  - Belgium: rail/P+R data "appear to be complete", no car-parking data.
  - Luxembourg: P+R "appear to be complete", no on- or off-street car parking.
  - Switzerland: railway station parking "comprehensive", no on- or off-street car parking.
- NAP portals:
  - Germany: [Mobilithek](https://www.bmv.de/SharedDocs/EN/Articles/G/mobilithek.html)
  - Belgium: [transportdata.be](https://transportdata.be/pages/about)
  - Luxembourg: parking data collection report from 2019 (old) — [transports.public.lu](https://transports.public.lu/dam-assets/planifier/strategie/parking-data-collection-luxembourg-2019.pdf)
- France-side border dataset: Saint-Louis Agglomération (near Basel), "Parkings publics communautaires", lov2 — [transport.data.gouv.fr API](https://transport.data.gouv.fr/api/datasets)

### Inferences
- OSM is the only uniform source covering overseas territories and all border zones. Zelo should treat OSM as the base layer everywhere and add official feeds where they exist.

### Gaps
- Overseas car-park data (city portals in Saint-Denis, Fort-de-France and others) was not searched.
- The Swiss NAP (opentransportdata.swiss), the Spanish NAP (nap.dgt.es / nap.mitma.es) and the Italian NAP were not checked. The EPA data is from 2024 and may be outdated.
