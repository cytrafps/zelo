# Commercial parking data APIs and operator data offers for a French consumer GPS app (Zelo), as of Dec 2026

## Q1. Global data vendors: Parkopedia, TomTom, HERE, INRIX, Google Places, Mapbox

### Takeaway
All of the vendors that do carry max height plus off-street prices plus live availability (Parkopedia, TomTom Parking API, HERE Parking, INRIX) are sales-only, or OEM/automotive-only. None of them has a self-serve free tier for parking data. Google Places, which is self-serve, carries only parking booleans and no height, prices or counts of free spaces.

### Cited Findings
**Parkopedia**
- Static data includes "the number of spaces, prices, hours of operation" and height restrictions. Dynamic data covers occupancy and a "probability to find parking" for street segments and off-street facilities, including where no sensors exist. Source: [Parkopedia Business – Parking Data](https://business.parkopedia.com/data)
- Claimed coverage is "90 million parking spaces globally and 90 countries". The page gives no separate count of car parks and no France breakdown. Source: [Parkopedia Business – Parking Data](https://business.parkopedia.com/data)
- Access: "Our global parking services are available via Parkopedia parking API or feed". The only route is a "Contact Sales" form. No public pricing, free tier or self-serve dev portal was found. Source: [Parkopedia Business – Parking Data](https://business.parkopedia.com/data)
- Parkopedia's consumer site does list Reims car parks (for example Parc de Champagne, Cathédrale, Buirette). This shows Reims is covered, but the data cannot be reused without a licence. Sources: [parkopedia.fr Parc de Champagne](https://www.parkopedia.fr/parking/parc_de_stationnement/parc_de_champagne/51100/reims/), [parkopedia.fr Buirette](https://www.parkopedia.fr/parking/parc_de_stationnement/buirette/51100/reims/)

**TomTom**
- The Parking API "brings together TomTom's on-street and off-street parking services into a single offering". It has three services:
  - On-Street Parking (probability of finding a space)
  - Parking Availability (off-street, "refreshed every 10 minutes")
  - Parking Prices (estimated off-street stay prices, payment methods, pricing structures)

  Source: [TomTom Parking API intro, last edit 2026-07-10](https://docs.tomtom.com/parking-api/documentation/product-information/introduction)
- Access: "This API is not available as part of our free evaluation or Pay As You Grow (PAYG) offering". Access goes through a "Request Access" form, and the page is labelled "Automotive only". The page mentions no height field. Source: [TomTom Parking API intro](https://docs.tomtom.com/parking-api/documentation/product-information/introduction)
- The free tier as of 2026 is monthly, with no credit card needed. Monthly free quotas:

  | API | Free requests per month |
  |---|---|
  | Search API | 2,500 (Places Search API is recommended for new projects) |
  | Places Search: Suggest | 10,000 |
  | Places Search: Details | 5,000 |
  | Places Search: Discover | 5,000 |
  | Routing, Geocoding | 20,000 |
  | Map tiles | 200,000 |

  Source: [TomTom pricing](https://docs.tomtom.com/pricing). There is also a [price announcement](https://docs.tomtom.com/pricing/price-announcement) that was not read. This is a change from the older "2,500 free requests per day" model, so treat any daily-quota claims as stale.
- None of the pages consulted showed that TomTom's Search/POI results return a car-park height. This was not confirmed either way; see Gaps.

**HERE**
- The Off-Street Parking API gives "Facility details, such as location, address, type, opening hours, restrictions, and pricing". It also gives availability ("whether spaces are available and, when provided, the number of available spaces") with a last-update time. For country coverage, the documentation says to "contact your HERE representative". Source: [HERE Off-Street Parking intro](https://docs.here.com/parking/docs/introduction-off-street-parking)
- A HERE developer blog post (23 Feb 2023) states: "HERE Parking API is only available to automotive OEMs for in-vehicle applications." Its sample off-street response includes `driveMaxHeight` (1.8), per-duration prices, `spacesTotal` and an `available` flag. Source: [HERE blog – 5 things about HERE Parking](https://www.here.com/developer/blog/5-things-you-need-to-know-about-here-parking)
- The current documentation neither confirms nor removes the OEM-only restriction. The 2023 statement may be stale, but nothing newer contradicts it.

**INRIX**
- The old INRIX parking docs say "This API is legacy and no longer supported". They point to INRIX Parking Services (IPS) 3.0 at parking-api.inrix.com/doc/v3/bulk/. The service "focuses on providing key information for off-street parking facilities throughout North America and Europe". The page gives no self-serve or pricing information; the only contact is support@inrix.com. Source: [INRIX parking general info](https://docs.inrix.com/parking/general_info/)

**Google Places**
- `parkingOptions` contains booleans only: onsiteParking, freeParkingLot, paidParkingLot, freeStreetParking, paidStreetParking, valetParking, freeGarageParking, paidGarageParking. It also has an availability-difficulty enum (PLENTY / SOMEWHAT_DIFFICULT / DIFFICULT). There is no height and no price amount. Source: [Google – Get parking information](https://developers.google.com/maps/documentation/geocoding/parking-options)

### Inferences
- For Zelo, the "big vendor" route to max height means a sales contract (Parkopedia) or is closed to non-OEM apps (HERE, and TomTom's "Automotive only" label). It is not realistic on a near-zero budget.
- TomTom's free PAYG tier is usable for generic POI/search (to find car parks), but not for parking prices or availability.

### Gaps
- Mapbox: I did not verify whether Mapbox Search returns any car-park attributes such as height or prices. No source was consulted.
- I found no public Parkopedia pricing and no student/startup programme. The exact France car-park count is also missing.
- TomTom: I did not confirm whether Places Search returns a car-park height, and I did not read the coverage pages for Parking Availability and Parking Prices in France.
- HERE: I did not find an official current statement of the access model (OEM-only versus open to apps). The HERE freemium quotas were not checked.

## Q2. Booking and marketplace players with partner APIs

### Takeaway
The Yespark Group (Yespark plus Zenpark, which merged) is the most accessible. It publishes a developer API with search, pricing, booking and MCP, and gives out sandbox keys by email. It also runs a simple affiliate programme at €20 per subscriber with a product feed. Parclick offers a white-label booking API to partners. None of them documents a max-height field.

### Cited Findings
- **Yespark / Zenpark API** (developers.zenpark.com now redirects to docs.yespark.com):
  - What it does: parking search ("Find parkings around an address with our KNN search"), facility pricing, geolocation and photos, short-term reservations (book/modify/cancel), member provisioning, remote door opening, overstay fees, an embeddable search iframe, and an MCP server "backed by the Yespark Group parking network (Yespark & Zenpark)".
  - What the page does not mention: max height, availability or hours.
  - Access: "Need a sandbox key or have a question? Email tech-support@yespark.fr". The page gives no public pricing and no self-serve sign-up.

  Source: [docs.yespark.com](https://docs.yespark.com/)
- **Yespark affiliation**: a fixed €20 per new subscriber, a 30-day cookie, sign-up through a form with validation by Yespark, and tracked links, banners and a "flux produit" (product feed). Source: [Yespark programme d'affiliation](https://www.yespark.fr/programme-affiliation)
- Yespark and Zenpark both list Reims car parks, for example the Zenpark Cathédrale Paul Doumer and Gare Courcelles pages, and the Yespark Parc des Dragons and Parc de la Haubette pages. Sources: [zenpark.com Reims Cathédrale](https://zenpark.com/parkings/parking-reims-cathedrale-paul-doumer), [yespark.fr Parc des Dragons Reims](https://www.yespark.fr/parkings/5313-parc-des-dragons-reims)
- **Parclick**:
  - What it is: an API integration for partners, with booking under the partner's brand ("personnaliser la mise en page, le flux et les passages avec votre logo").
  - Coverage claimed: "connectée à plus de 3 000 parkings dans plus de 300 villes" (no France breakdown).
  - Not documented: height, an explicit price field, and the commission model. There are separate "Affiliés" and "Professionnels" pages.

  Source: [Parclick – Intégrations API](https://parclick.fr/partnership/integrations)
- **Onepark** publishes ranking criteria and terms of use. No public API or affiliate page was found in this search. Onepark is linked to TotalEnergies (press interview). Sources: [Onepark ranking criteria](https://www.onepark.co/ranking-criteria), [Voyages d'Affaires interview](https://www.voyages-d-affaires.com/?p=211281)

### Inferences
- For a student app, the Yespark/Zenpark sandbox plus affiliation is the cheapest legal way to show bookable prices and deep-link to booking, and it can even earn revenue.
- Height still has to come from somewhere else, such as OSM `maxheight` or operator pages.

### Gaps
- I did not research EasyPark, PayByPhone, Flowbird, OPnGO or ParkingMap, so their partner API status is unknown.
- Onepark's API or affiliate offer is not confirmed.
- I did not read the Yespark API terms on caching, display and mixing with OSM.

## Q3. Car-park operators: open data and APIs (Indigo, Effia, Saemes, Q-Park, Interparking, Champagne Parc Auto)

### Takeaway
Indigo and Saemes publish open data on data.gouv.fr. Indigo's is NeTEx/APDS under ODbL, with location, capacity and hours. Saemes's is under Licence Ouverte, with location, hours, services and hourly tariffs. Neither dataset description mentions max height or real-time spaces. Real-time free spaces in France come mostly from city or metropolis open data, not from operator APIs.

### Cited Findings
- **Indigo**: "Indigo-Open-Data-Parkings" publishes car parks in NeTEx 1.3.1 and APDS format.
  - Fields: identification, location, capacity, accessibility and "conditions d'usage (horaires)".
  - Licence: ODbL. The dataset was last updated on 9 Nov 2026.
  - The description does not mention height, tariffs or real-time data.

  Source: [data.gouv.fr – Indigo Open Data Parkings](https://www.data.gouv.fr/datasets/indigo-open-data-parkings)
- **Saemes**: "localisation, les horaires, les services, les tarifs horaires (à partir de 15 minutes)" plus subscription rates.
  - Licence: Licence Ouverte. Last updated 5 May 2026; update frequency is not stated.
  - Real-time data is referred to separate datasets. Height is not mentioned.

  Sources: [data.gouv.fr – Référentiel parkings Saemes](https://www.data.gouv.fr/en/datasets/referentiel-parkings-saemes-1/), [transport.data.gouv.fr – Parkings Saemes](https://transport.data.gouv.fr/datasets/parkings-saemes?locale=en)
- **Real-time open data from cities** exists, for example:
  - [Strasbourg](https://data.strasbourg.eu/explore/dataset/occupation-parkings-temps-reel/)
  - [MEL (Lille)](https://data.gouv.fr/fr/datasets/disponibilite-temps-reel-des-parkings-mel-3)
  - [Rennes](https://www.data.gouv.fr/datasets/api-parkings-rennes-metropole), plus [Rennes occupation and tariffs](https://data.gouv.fr/en/datasets/occupation-et-tarifs-des-parkings-rennes)
  - [Lyon](https://www.data.gouv.fr/en/datasets/parkings-de-la-metropole-de-lyon-disponibilites-temps-reel/)
  - [Bordeaux](https://data.gouv.fr/en/datasets/disponibilite-parking-de-la-cub-en-temps-reel1)
- **Effia** has a consumer app (EFFIA Parking). No public API was found. Source: [App Store – EFFIA Parking](https://apps.apple.com/app/id6505111950)
- **Champagne Parc Auto (Reims)**: a Grand Reims document about CPA exists, but it could not be read (JS-gated). An EPL article, "des parkings intelligents pour Reims", also exists but was not read. Sources: [Grand Reims CPA note 2023-11-08](https://www.grandreims.fr/fileadmin/grandreims/MEDIA/Le_Grand_Reims/Vie_institutionnelle/Les_instances_de_concertation/Parcs_auto/2023_11_08_CPA_note.pdf), [lesepl.fr – parkings intelligents Reims](https://lesepl.fr/epl-en-action/des-parkings-intelligents-pour-reims/?pdf=77171)

### Inferences
- Indigo's ODbL data is compatible with mixing with OSM, since both use the same licence family; share-alike applies to derived databases. Saemes's Licence Ouverte only requires attribution.
- These two datasets plus city real-time feeds are the zero-cost base for France. Max height remains the weak point, so it has to come from OSM `maxheight`, operator websites (scraping needs a check of their terms) or crowdsourcing.

### Gaps
- Q-Park, Interparking and Effia: no open data or API was confirmed in this pass.
- Whether the Indigo NeTEx file contains a height attribute was not verified; the file itself was not opened.
- I found no Reims or Grand Reims real-time car-park open data or CPA API in this pass.

## Q4. Best France coverage of max height and prices at lowest cost for a student project

### Takeaway
No free commercial source provides max height across France. The lowest-cost combination is:
- Indigo (ODbL) and Saemes (Licence Ouverte) open data for locations, hours and tariffs
- city real-time feeds
- the Yespark/Zenpark API sandbox or affiliate feed for bookable prices
- OSM `maxheight` for height

Parkopedia is the only vendor clearly offering height plus prices across France to non-OEM apps, and it is sales-only.

### Cited Findings
- Parkopedia: height, prices and hours via API or feed, sales-only. Source: [Parkopedia data](https://business.parkopedia.com/data)
- TomTom Parking API: excluded from the free tier and PAYG, "Automotive only". Source: [TomTom](https://docs.tomtom.com/parking-api/documentation/product-information/introduction)
- HERE Parking: OEM-only per its 2023 blog. Source: [HERE blog](https://www.here.com/developer/blog/5-things-you-need-to-know-about-here-parking)
- Yespark API sandbox on request by email. Source: [docs.yespark.com](https://docs.yespark.com/)

### Inferences
- The most promising next step is to email tech-support@yespark.fr for a sandbox key and contact Parkopedia sales, asking about academic or student terms, which none of their pages mention.

### Gaps
- No academic or startup programme was found for Parkopedia, TomTom, HERE or INRIX. This is unverified rather than confirmed absent.
- Outre-mer coverage was not established for any provider.
