# Mon véhicule — analyse et jury simulé (2 déc. 2026)

Maquette : [`docs/maquettes/vehicule.html`](../../maquettes/vehicule.html), V10 validée. Jury = simulation, composition dans [`jury-profils.md`](jury-profils.md). Sources de données : [`../sources-parkings-vehicules.md`](../sources-parkings-vehicules.md), décision : [ADR 0024](../../adr/0024-dimensions-vehicules-et-sources-parkings.md).

## Décisions
- Parkings : plan par étapes (OSM + Indigo + Saemes + saisie de Reims → connecteurs temps réel par ville → Yespark/Zenpark → hauteurs contributives + demande à Champagne Parc Auto → Parkopedia si financement).
- Véhicules : RDW (registre néerlandais, domaine public) pour hauteur et longueur, Wikidata avant 2015, ADEME pour l'énergie ; pas de recherche par plaque.
- Mode expert : cases K (réception CE) et D.2 (type, variante, version) de la carte grise → correspondance exacte dans RDW (`typegoedkeuringsnummer` + `variant`), par scan (reconnaissance sur le téléphone, photo ni gardée ni envoyée) ou au clavier. Le VIN (case E) n'est pas demandé : il ne donne pas les dimensions et c'est un identifiant personnel. Format exact de D.2 sur une carte grise française : à vérifier.
- Sécurité : ne jamais présélectionner une valeur qui baisse la hauteur ; sans réponse, Zelo garde la plus haute et bloque la validation.
- Écriture : phrases courtes, une idée par ligne, rien que l'écran montre déjà ; une phrase courte doit rester compréhensible seule.
- Liens : jamais deux liens bleus empilés. Une action secondaire = une ligne de liste (icône, libellé, chevron) ; une action de repli = texte gris (réf. Tesla : liens tertiaires gris, le bleu réservé à l'action principale).

## Dimensions relevées dans RDW (2 déc. 2026)
Valeur la plus fréquente par réception et variante (requête : [`../recherches/rdw-dimensions.py`](../recherches/rdw-dimensions.py)).

| Modèle | Hauteur × longueur |
|---|---|
| Volkswagen Polo VI, 2017-2021 | 1,43 × 4,05 m |
| Volkswagen Polo VI, depuis 2022 (e1*2007/46*1783*40, variante ABDUSB, largeur 1,75 m) | 1,44 × 4,07 m |
| Renault Clio V, 2019-2025 / depuis 2026 | 1,44 × 4,05 / 4,12 m |
| Tesla Model Y, 2021-2024 / depuis 2025 | 1,62 × 4,75 / 4,79 m |
| Renault Trafic depuis 2022 : L1H1 / L2H1 / L2H2 | 1,94 × 5,08 / 1,94 × 5,48 / 2,48 × 5,48 m |
| Citroën Ami, 2020-2024 / depuis 2025 | 1,53 × 2,41 / 2,46 m |
| Yamaha MT-07 | 1,09 × 2,09 m |

## Notes du jury
| Version | Jury | Analyse | Points clés |
|---|---|---|---|
| V1 | 8,4 | 8,2 | premier jet |
| V2 | 8,6 | 8,7 | premier jury national |
| V3 | 8,9 | 8,8 | erreur Boulingrin trouvée |
| V4 | 9,0 | 9,0 | écran « Ton modèle » |
| V5 | 9,2 | 9,1 | vraies dimensions RDW, carte grise |
| V6 | 9,3 | 9,2 | scan, toit du Trafic, citadine 3D |
| V7 | 9,4 | 9,3 | défaut de sécurité corrigé (toit précoché) |
| V8 | 9,5 | 9,4 | lecture automatique, type replié |
| V9 | 9,5 | 9,4 | textes raccourcis |
| V10 | 9,6 | 9,5 | carte grise en ligne de liste, plus de liens bleus empilés |

Concurrents (réglage du véhicule) : Sygic Truck 7,8 · Apple Plans 7,2 · Google Maps 7,0 · Roole Map 6,5 · Waze 6,0.

V10 par zone : Reims 9,7 ; Paris, grandes villes, campagne, montagne, littoral 9,6 ; outre-mer et frontaliers 9,4. Par profil : camping-caristes 9,6 ; artisans, designers, experts 9,5 ; seniors et lecteurs d'écran 9,4 ; motards et sans permis 9,3 ; caravanes 9,0.

## Restes à faire (V10)
1. Recherche vide : liste plate ; avec des milliers de modèles, prévoir « Les plus courants » ou une liste de marques (8 %).
2. Le contour du champ de recherche est coupé en haut au focus : 4 px de marge (4 %).
3. « Règle tout d'un coup » se lit aussi « une règle » : « Remplit tout d'un coup » (4 %).
4. Données, dans le code : une seule correspondance carte grise branchée, consommations estimées (ADEME à brancher), catalogue à importer (RDW + Wikidata).

## Erreur de données trouvée (V3)
Boulingrin : 2,00 m (Parkito, ParkMe), pas « plein air » ; OSM sans `maxheight`. Corrigé dans Mon véhicule, les notifications et Signaler. Leçon : ne jamais déduire « sans limite » d'un parking de surface.

## Direction
- Produit : le GPS qui choisit le parking, la pompe et la borne qui vont à ta voiture.
- Caractère : exact, rassurant, un peu technique.
- Monde : l'entrée d'un parking souterrain, la barre « Hauteur 1,90 m ».
- Moment : ta voiture de profil (rendu des modèles 3D) sous les barres de hauteur.
- Signature : la barre de hauteur à damier rouge et blanc.

## V11 (27 déc. 2026, #462) : 17,5 / 20

Reprise de la V10 validée, avant de coder la fiche véhicule complète.
- **Textes neutres** comme l'app depuis #442 : « Véhicule », « Modèle », « Carte grise », « 1,50 m avec la marge », « À proximité ». Plus de point médian.
- **Une phrase fausse corrigée** : « Rien ne quitte ce téléphone » sous la saisie de la carte grise. Les cases K et D.2 partent bien à l'API pour retrouver la version. L'écran dit maintenant : « Photo ni gardée ni envoyée. Seuls K et D.2 servent à la recherche : ils désignent un modèle, pas une voiture. » Sur l'écran Véhicule : « Gardé sur ce téléphone ».
- **Carte grise lue en entier** : « Cases K, D.2, B, P.3 et V.9 lues ». B, P.3 et V.9 donnent un Crit'Air exact au lieu de l'estimation par l'année. Jamais A, C ni E.
- **Seconde source** : RDW pour les dimensions, et le suivi CO2 des voitures neuves de l'Agence européenne pour l'environnement (depuis 2010) pour l'énergie, le CO2, la puissance et la consommation, d'où « Consommation estimée ».

Jury simulé : 16,5 sans la correction de la phrase sur la vie privée. Le sceptique la relève dès qu'il comprend que la recherche passe par l'API. 17,5 avec. Par profil : client idéal 18 · débutant 17,5 · expert 18 · fidèle d'Immatriculation Scanner 16,5 · sceptique 18 · pressé 17,5 · malvoyant 17 · designer 17,5. Le fidèle d'Immatriculation Scanner regrette la recherche par plaque ; refusée (ADR 0024 : licence et redevance du ministère, et donnée personnelle).


## V12 (27 déc. 2026, #462) : 16 / 20, maquette `vehicule-revelation.html`

Avis honnête sur la V11 : 12 / 20 et non 17,5. Correcte et exacte, mais une suite de listes grises sans moment fort ; le jury de la V11 était trop gentil. La V12 garde ses règles (cases lues, phrase sur la vie privée, sources) et change la forme.
- **Scanner vivant** : la caméra voit une vraie carte grise ; K, D.2, B, P.3 et V.9 s'entourent de vert l'une après l'autre, « 1 case sur 5 » jusqu'à « Cases K, D.2, B, P.3 et V.9 lues ». A, C et E restent hachurées.
- **Révélation** : la citadine maison en 3D (reims-3d/modeles), qui tourne lentement, dans une des huit couleurs ; le nom en grand ; quatre tuiles dont les chiffres défilent (1,45 m, Crit'Air 1 dessinée comme la vraie vignette, 4,6 L/100 km, 95 ch) ; une seule comparaison : « Moins gourmande que 71 % des voitures essence de 2016 ».
- **Caractéristiques** en quatre sections avec leur source : Dimensions (RDW), Moteur, Environnement, Carte grise. Seize valeurs.
- **Carte Véhicule** : la voiture en 3D, le nom, trois puces (hauteur, Crit'Air, consommation).
- Silhouette générique par type de carrosserie, jamais une fausse Polo : la Car Concept (supercar) a été essayée puis écartée.

Jury simulé : client idéal 18 · débutant 16 · expert 15 · fidèle d'Immatriculation Scanner 15 · sceptique 17 · pressé 16 · malvoyant 15 · designer 16. Moyenne pondérée 16,3.
- Gardé : la révélation et la vignette Crit'Air (client idéal, designer), les cases hachurées (sceptique).
- Reproché : la citadine reste un volume simple vue de près (designer, expert) ; huit couleurs à choisir, un pas de plus (pressé).
- Manque : dimensions des pneus et poids remorquable (expert) ; valeur de revente, refusée car elle demande la plaque (fidèle d'Immatriculation Scanner).

## Restes à faire (V12)
1. Une silhouette plus fine par carrosserie (capot, vitrages, rétroviseurs) avant d'en faire le moment fort de l'app.
2. Couleur : proposer celle de la dernière voiture de la liste et ne montrer les autres que sur demande.
3. Pneus (case non présente sur la carte grise) : à chercher côté RDW avant de les promettre.
