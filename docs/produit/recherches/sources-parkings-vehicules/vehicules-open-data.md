# Open data sources for vehicle dimensions (height/length) by make/model/version, for Zelo's "Ton modèle" screen (state Dec 2026)

Method: live queries on 2026-12-02 against the RDW Socrata API, the ADEME data-fair API, NHTSA vPIC and the Wikidata SPARQL endpoint, plus primary dataset pages. The EEA services (discodata, co2cars viewer) were down on that date ("Temporary disruption to EEA online services"), so the EEA field list could not be checked live (see below).

## 1. RDW Open Data (Netherlands): "Gekentekende voertuigen", the most promising source

### Takeaway
RDW publishes per-plate technical data with `lengte`, `breedte`, `hoogte_voertuig` (cm), `wielbasis`, masses and the type-approval keys, in the public domain, through a free Socrata API with server-side GROUP BY. Grouped by `typegoedkeuringsnummer` + `variant`, it gives clean dimensions per version that match the makers' figures for cars from about 2015 onward. Coverage of older cars (2000–2014) is poor for height.

### Cited Findings
- Dataset `m9d7-ebf2` "Gekentekende voertuigen". JSON endpoint: `https://opendata.rdw.nl/resource/m9d7-ebf2.json`. Metadata: `https://opendata.rdw.nl/api/views/m9d7-ebf2.json`. The metadata gives licence = "Public Domain" (licenseId `PUBLIC_DOMAIN`), attribution "Team Open Data RDW", and rows updated on 2026-12-02, which points to a daily refresh. — [RDW metadata API](https://opendata.rdw.nl/api/views/m9d7-ebf2.json)
- Dimension and type fields, confirmed in the column list:
  - Dimensions: `lengte`, `breedte`, `hoogte_voertuig`, `wielbasis`, plus the ranges `lengte_voertuig_minimum/maximum`, `breedte_voertuig_minimum/maximum`, `hoogte_voertuig_minimum/maximum`, `wielbasis_voertuig_minimum/maximum`
  - Masses: `massa_ledig_voertuig`, `massa_rijklaar`, `toegestane_maximum_massa_voertuig`, `technische_max_massa_voertuig`
  - Identity and type keys: `merk`, `handelsbenaming`, `voertuigsoort`, `inrichting`, `europese_voertuigcategorie`, `type`, `typegoedkeuringsnummer`, `variant`, `uitvoering`, `datum_eerste_toelating`, `catalogusprijs`, `aantal_zitplaatsen`
  
  Sample record: Peugeot 208 from 2014 with `lengte`=396 and `wielbasis`=254, so the unit is cm. — [RDW API](https://opendata.rdw.nl/resource/m9d7-ebf2.json?$limit=1)
- Linked datasets, joined on `kenteken`:
  - Fuel `8ys7-d773`. Fields include `brandstof_omschrijving`, `brandstof_verbruik_gecombineerd_wltp`, `emissie_co2_gecombineerd_wltp`, `elektrisch_verbruik_enkel_elektrisch_wltp` (Wh/km), `actie_radius_enkel_elektrisch_wltp`, `actie_radius_extern_opladen_wltp`, `netto_max_vermogen_elektrisch`, `klasse_hybride_elektrisch_voertuig`.
  - Also: axles `3huj-srit`, body `vezc-m2t6`, specific body `jhie-znh9`, vehicle class `kmfi-hrps`.
  - There are no battery-capacity or plug-type fields. — [RDW brandstof metadata](https://opendata.rdw.nl/api/views/8ys7-d773.json)
- Share of passenger cars (`voertuigsoort`="Personenauto") with height filled, by year of first registration:

  | First registration | Height filled | Length filled |
  |---|---|---|
  | 2000 | 754 of 69,835 (≈1%) | 44,264 of 69,835 (≈63%) |
  | 2010 | 17,019 of 444,120 (≈4%) | — |
  | 2014 | 27,972 of 430,456 (≈6.5%) | — |
  | 2015 | 112,452 of 476,025 (≈24%) | — |
  | 2016 | 344,951 of 466,524 (≈74%) | — |
  | 2019 | 471,467 of 574,572 (≈82%) | — |
  | 2023 | 465,925 of 493,075 (≈94.5%) | — |
  | 2026 | 350,301 of 353,879 (≈99%) | — |

  — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Filled values by vehicle kind (`voertuigsoort`):

  | Vehicle kind | Plates | Height filled | Length filled |
  |---|---|---|---|
  | Personenauto | 10,849,489 | 5,005,432 | 7,971,033 |
  | Bedrijfsauto (LCV/truck) | 1,496,858 | 756,238 | 1,268,901 |
  | Motorfiets | 900,459 | 158,300 | 344,909 |
  | Bromfiets (includes L6e microcars) | 1,375,724 | 361,204 | — |

  — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Grouping by type approval gives clean values. VW Polo:

  | `typegoedkeuringsnummer` | `variant` | Plates | L × W × H (cm) | Height spread |
  |---|---|---|---|---|
  | e1*2007/46*1783*40 | ABDUSB | 5,404 | 407 × 175 × 144 | min = max |
  | e1*2007/46*1783*16 | ABDKLA | — | 405 × 175 × 143 | — |
  | e1*2001/116*0510*27/28/29 (Polo 6C, 2015–2016) | ABCHZB | — | 397 × 168 × 146 | min = max |

  Grouped only by `handelsbenaming`="POLO", the result is polluted: 288,215 plates, height min 14 and max 201 cm, average 143.8. So outliers have to be filtered, using the mode per type. — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Other French-market models, averaged across generations (cm):

  | Model | `voertuigsoort` | Plates | L × W × H (cm) |
  |---|---|---|---|
  | Renault Clio | Personenauto | 155,133 | avg H 144.6 (70,541 with H) |
  | Peugeot 208 | Personenauto | 113,688 | avg H 145.6 |
  | Tesla Model Y | Personenauto | 60,890 | 476 × 192 × 162 (60,862 with H) |
  | Dacia Sandero | Personenauto | 31,000 | H 151.8 |
  | Renault Trafic | Bedrijfsauto | 51,939 | avg 502 × 195 × 195 |
  | Renault Kangoo | Bedrijfsauto | — | H 181 |
  | Citroën Ami | Bromfiets | 1,380 | 243 × 139 × 153 |

  — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Clio by type-approval prefix:

  | Type approval | Plates | Period | L × W × H (cm) |
  |---|---|---|---|
  | `e2*2001/116*0327*8` (Clio IV, hatch/estate mix) | 22,253 | 2017–2020 | ~414 × 173 × 145 |
  | `e2*2007/46*0676*` (Clio V) | — | — | 405 × 173 × 144 |
  | `e6*2018/858*00350*` (new Clio, first registrations 2025-10 → 2026-12) | 3,904 | 2025–2026 | 412 × 177 × 144 |

  — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Trafic 2022+ grouped by `variant`/`uitvoering`: `variant` FAM9R, length 548 (L2) or 508 (L1), height 194 cm. The `uitvoering` code tells the body versions apart. — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Voitures sans permis are in RDW as "Bromfiets":

  | Make | Plates | Height filled | Avg H (cm) |
  |---|---|---|---|
  | Aixam | 9,605 | 3,611 | 155.8 |
  | Ligier | 5,802 | — | 152.3 |
  | Microcar | 5,238 | — | — |
  | Chatenet | 529 | — | — |

  — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Camping-cars: `inrichting`="kampeerwagen", 222,592 plates, 54,588 with height, average 267.7 cm.

  | Make / model | Plates | Avg H (cm) | H min–max (cm) |
  |---|---|---|---|
  | VW California | 2,773 | 198.9 | 197–257 |
  | Fiat Ducato | 981 | 253.7 | 205–350 |
  | Weinsberg R57 | 797 | 277 | — |
  | Knaus R07 | 705 | 264 | — |

  Camper conversions often register the chassis maker in `merk`. — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Motorbikes, `voertuigsoort`="Motorfiets" (L × H, cm):

  | Model | Plates | L × H (cm) |
  |---|---|---|
  | Kawasaki Z900 | 5,577 | 207 × 108 |
  | BMW R 1250 GS | — | 221 × 149 |
  | BMW R 1250 GS Adventure | — | 227 × 152 |

  — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)
- Cross-check with Wikidata (manufacturer figures in mm):

  | Model | Wikidata L / H (mm) | RDW L / H (cm) |
  |---|---|---|
  | Polo VI | 4053 / 1461 | 405 / 143 |
  | Clio V | 4048 / 1440 | 405 / 144 |
  | Model Y | 4750 / 1623 | 476 / 162 |
  | Ami | 2410 / 1520 | 243 / 153 |

  — [Wikidata SPARQL](https://query.wikidata.org/)

### Inferences
- RDW looks truncated to the cm, and its height can sit 1–2 cm below the brochure figure (Polo 143 vs 1461 mm). This is plausibly height at a type-approval mass or without roof bars. For parking clearance, Zelo should add a margin of about 5–10 cm and say that the figure excludes roof boxes and bars.
- Suggested pipeline:
  1. Run one SoQL query per vehicle kind with `GROUP BY merk, handelsbenaming, typegoedkeuringsnummer, variant`.
  2. Take the mode (or median) of `hoogte_voertuig` and `lengte`, filtering values below 100 cm for cars and zeros.
  3. Add the min/max year from `datum_eerste_toelating`.
  4. Build a static table, for example a Supabase table or a JSON bundled with the app.

  Licence cost: zero.
- Mapping to the French market works directly: the EU type-approval number (`e2*` = France, `e1*` = Germany, `e6*` = Belgium…) is the same as on the French carte grise (field K), and the `variant` code matches field D.2. `merk`/`handelsbenaming` match D.1/D.3 in most cases. Models sold only in France (rare) or rare in the Netherlands will be missing.
- For 2000–2014 cars, RDW length is usable (~60%) but height is mostly missing. The fallback is Wikidata, or a per-segment default (citadine ~145 cm, SUV ~165 cm, van H1 ~190 cm, H2 ~250 cm).

### Gaps
- I did not find a written RDW data dictionary that defines exactly how `hoogte_voertuig` is measured (laden or unladen, with or without antenna).
- I did not measure what share of the French fleet's make/model/type combinations are present in RDW.
- The "Typegoedkeuring" (type-approval) datasets on RDW were not inspected.

## 2. ADEME Car Labelling (data.gouv.fr)

### Takeaway
There are no dimensions. It has consumption, CO2, range, empty mass and price for cars currently sold new in France, under Licence Ouverte. It is useful for the energy and consumption fields, not for height or length.

### Cited Findings
- Licence Ouverte v2.0, producer ADEME, last update 28 Nov 2026. The page is inconsistent on frequency: "deux fois par an" in one section, "quarterly (Jan/Apr/Jul/Oct)" in the description. — [data.gouv.fr ADEME Car Labelling](https://www.data.gouv.fr/datasets/ademe-car-labelling/informations)
- The data-fair schema has 3,604 rows (updated 2026-11-15). The fields are:
  - Identity: `Marque`, `Libellé_modèle`, `Modèle`, `Groupe`, `Description_Commerciale`, `Energie`, `Carrosserie`, `Gamme`
  - Engine and gearbox: `Cylindrée`, `Puissance_fiscale`, `Puissance_maximale`, `Puissance_nominale_électrique`, `Type_de_boite`, `Nombre_rapports`
  - Masses: `Poids_à_vide`, `Rapport_poids-puissance`, `Masse_OM_Min/Max`
  - Consumption: `Conso_*_vitesse_Min/Max`, `Conso_vitesse_mixte_Min/Max`, `Conso_elec_Min/Max`
  - Range: `Autonomie_elec_Min/Max`, `Autonomie_elec_urbain_Min/Max`
  - CO2 and emissions tests: `CO2_*`, `CO2_vitesse_mixte_Min/Max`, `Essai_*`
  - Price and bonus-malus: `Bonus-Malus`, `Barème_Bonus-Malus`, `Prix_véhicule`
  
  There is no length, width or height field. — [ADEME data-fair API](https://data.ademe.fr/data-fair/api/v1/datasets/ademe-car-labelling)

### Inferences
- It covers only the current new-car catalogue (about 3.6k versions), with no history for 2000–2015 cars, LCVs, motorbikes or camping-cars.

### Gaps
- None material.

## 3. EEA CO2 monitoring, passenger cars and vans (Regulation 2019/631)

### Takeaway
I could not verify it live on 2026-12-02 because the EEA services were down. From the public schema as known before this date, the dataset has wheelbase, axle widths, mass, WLTP CO2, energy consumption and electric range, but no height or length. Treat the field list as unverified.

### Cited Findings
- The dataset page lists the fields per registered car as "manufacturer name, type approval number, type, variant, version, make and…". The latest dataset is 2025 (provisional), published 25 Jun 2026, and the page was modified 25 Sep 2026. — [EEA datahub](https://www.eea.europa.eu/en/datahub/datahubitem-view/fa8b1229-3db6-495d-b18e-9c9b3267c02b)
- The SQL table is named `[CO2Emission].[latest].[co2cars_2025Pv31]`. The discodata endpoint returned an "EEA temporary disruption" page on 2026-12-02. — [EEA CO2 cars 2019 page](https://www.eea.europa.eu/data-and-maps/data/co2-cars-emission-19/co2-emissions-cars-2019-final)
- The co2cars viewer mentions only the `erwltp` field and points to the underlying EEA dataset. It links to a CC BY 2.5 DK licence and to the EEA legal notice. — [co2cars.apps.eea.europa.eu](https://co2cars.apps.eea.europa.eu/)

### Inferences
- Unverified, from prior knowledge of the CSV header: `Mk`, `Cn`, `Tan`, `T`, `Va`, `Ve`, `m (kg)`, `Mt`, `Ewltp (g/km)`, `W (mm)`, `At1 (mm)`, `At2 (mm)`, `Ft`, `Fm`, `ec (cm3)`, `ep (KW)`, `z (Wh/km)`, `Electric range (km)`, `Fuel consumption`. No height or length. EEA data is normally reusable with attribution (EEA standard re-use policy, CC BY).
- Use it for `z` (Wh/km) and electric range per TAN/variant/version (the same keys as RDW). It is not useful for height.

### Gaps
- I could not confirm the exact column list or licence text live. Re-check when the EEA services are back.

## 4. Other national registers (Norway, Denmark, Belgium, UK, Switzerland, France SIV)

### Takeaway
Norway has dimensions ("ytre mål"), but only through a per-plate lookup API that needs an API key ordered with a Norwegian eID, so it cannot be used for bulk aggregation from France. The French SIV is not open data. I did not verify Denmark, Belgium, UK or Switzerland.

### Cited Findings
- Statens vegvesen "API for tekniske kjøretøyopplysninger":
  - Single lookup by registration or chassis number.
  - The API key has to be ordered using a Norwegian eID (BankID, Buypass, Commfides). Companies go through the Altinn service "Kjøretøyoppslag".
  - The data includes "ytre mål" (external dimensions).
  
  — [vegvesen.no](https://www.vegvesen.no/kjoretoy/kjop-og-salg/kjoretoyopplysninger/api-er-for-tekniske-kjoretoyopplysninger/api-for-tekniske-kjoretoyopplysninger/)
- France SIV: data goes to the authorities listed in L.330-2 to L.330-4 of the Code de la route, and to third parties for reuse in commercial prospecting through a "licence commerciale". Owners can opt out. The CNIL page does not say that any part of the SIV is open data. — [CNIL SIV](https://www.cnil.fr/fr/siv-systeme-dimmatriculation-des-vehicules); see also [Ministry guide on SIV data reuse (PDF)](https://interieur.gouv.fr/content/download/131721/1046651/file/Guide-reutilisation-donnees-siv-MAJ-30.05-2022.pdf)

### Inferences
- A free plate-to-model lookup for French cars is not available. Zelo will have to rely on a make/model/version picker filled from RDW.

### Gaps
- The Denmark (DMR/Motorregister), Belgium, UK DVLA VES and Swiss registers were not checked in this pass. From prior knowledge, DVLA VES has no dimensions; this is unverified.

## 5. Wikidata

### Takeaway
CC0 data with manufacturer dimensions in mm per model generation. Coverage is partial (~28% of car-model items have a height) but good for popular models. It is a useful fallback for older generations.

### Cited Findings
- Items that are instances of a subclass of automobile model (Q3231690): 13,592. With height (P2048): 3,788. With length (P2043): 4,533. — [Wikidata SPARQL](https://query.wikidata.org/)
- Examples:

  | Item | Model | Length (mm) | Height (mm) |
  |---|---|---|---|
  | Q30349121 | Volkswagen Polo VI | 4053 | 1461 |
  | Q48756503 | Renault Clio V | 4048 | 1440 |
  | Q42298250 | Tesla Model Y | 4750 | 1623 |
  | Q86733857 | Citroën Ami | 2410 | 1520 |

  — [Wikidata SPARQL](https://query.wikidata.org/)

### Inferences
- The granularity is the generation, not the version or body variant. Units vary between items (mm or m), so they must be normalised.

### Gaps
- Coverage for LCVs, camping-cars and motorbikes was not measured.

## 6. OpenEV Data (EVs only)

### Takeaway
There are two different projects:
- **KilowattApp/open-ev-data**: battery and charging data only, no dimensions. MIT licence with an attribution requirement.
- **open-ev-data.github.io**: a newer project whose schema includes length, width, height, curb weight, battery and ports. Licence CDLA-Permissive-2.0, but completeness is not guaranteed.

### Cited Findings
- KilowattApp: the dataset is `data/ev-data.json` (V2 in `data/v2/`). Each entry has brand, model, variant, release year, battery, AC/DC charging and energy consumption. The README says "mostly charging related data". Licence: "MIT License with Attribution Requirement". — [GitHub README](https://github.com/KilowattApp/open-ev-data)
- open-ev-data.github.io:
  - Schema categories: dimensions (length, width, height), weight (curb, GVWR), battery (gross/net capacity, chemistry), charge ports (Type 2, CCS2, CHAdeMO…), WLTP/EPA consumption.
  - Licence CDLA-Permissive-2.0, maintained by "OpenEV Data Contributors".
  - Coverage is described as the scope it "aims to cover".
  
  — [OpenEV Data docs](https://open-ev-data.github.io/1.4.x/documentation/dataset)

### Inferences
- For Zelo's EV fields (battery, plugs, consumption), KilowattApp is the more mature source. Dimensions should still come from RDW.

### Gaps
- I did not count how many vehicles in open-ev-data.github.io actually have dimensions filled.

## 7. NHTSA vPIC (US)

### Takeaway
It is not useful. vPIC has no overall height or length for cars, and it is US-market VIN decoding.

### Cited Findings
- `GetVehicleVariableList` dimension and weight variables:
  - Bed Length (inches)
  - Curb Weight (pounds)
  - Trailer Length (feet)
  - Bus Length (feet)
  - Track Width (inches)
  - GVWR / GCWR ranges
  
  There is no overall vehicle height or length. — [NHTSA vPIC API](https://vpic.nhtsa.dot.gov/api/vehicles/GetVehicleVariableList?format=json)

### Inferences
- Exclude it.

### Gaps
- None.

## 8. Motorbikes, camping-cars and voitures sans permis

### Takeaway
I found no dedicated open dataset. RDW covers all three, filtered by `voertuigsoort` (Motorfiets, Bromfiets) or `inrichting` (kampeerwagen). Camping-car heights vary widely within one chassis model, so the user should confirm or enter their own height.

### Cited Findings
- See the RDW figures in section 1: camping-cars 54,588 with height, Ducato-based 205–350 cm; motorbikes 158,300 with height; Aixam/Ligier/Microcar as Bromfiets. — [RDW SoQL query](https://opendata.rdw.nl/resource/m9d7-ebf2.json)

### Inferences
- For camping-cars, prefill with the coachbuilder make/model from RDW when it exists (Weinsberg, Knaus…), otherwise ask for manual entry. Height is the critical value for a GPS that warns about clearance.

### Gaps
- I did not search for dedicated motorbike or camping-car open datasets beyond RDW.
