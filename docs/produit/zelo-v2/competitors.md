# Concurrents — Zelo V2

Relevé du 28/11/2026, sources publiques uniquement (liens dans `competitors.csv`). Une seule page store n'a pas pu être lue : celle de Chargemap. Sa note n'est donc pas renseignée.

## Le résultat qui change tout

**Le cadrage d'octobre dit « aucun acteur ne combine carburant, recharge vérifiée, stationnement local et localisation de la voiture sans pub ». C'est faux depuis 2026.** Roole Map fait déjà presque tout cela :
- gratuit, sans pub ;
- prix des carburants, bornes avec disponibilité et prix selon le badge ;
- parkings et stationnement en voirie, avec tarifs et règles ;
- « ma voiture », signalements de la communauté, coût du trajet péages compris ;
- CarPlay et Android Auto.

Il note 4,6/5 avec environ 8 700 avis sur l'App Store ([fiche](https://apps.apple.com/fr/app/id1621923838)) et est passé devant Waze et Google Maps dans les téléchargements en France début 2026 ([Clubic](https://www.clubic.com/actualite-622741-j-ai-remplace-waze-par-cette-alternative-francaise-et-je-ne-peux-plus-faire-marche-arriere.html)).

L'objection du prof, « ça existe déjà », est donc **vraie pour l'app**. Elle ne l'est pas encore pour ce qui est décrit plus bas, dans la section « Le trou ».

## Le tableau (du plus direct au plus lointain)

| Acteur | Type | Ce qu'il couvre | Prix | Note |
|---|---|---|---|---|
| **Roole Map** | direct | Carburant, bornes (dispo + prix par badge), parkings, voirie (ville par ville), ma voiture, signalements, coût du trajet | Gratuit, sans pub | 4,6 · 8,7 k |
| **Chargemap** | direct (recharge) | Bornes, avis, planificateur, badge ; « plus de 3 millions de conducteurs » | Gratuit + achats | n. c. |
| **Google Maps** | indirect | Navigation ; dispo en direct de Tesla, Ionity, Electra et Fastned en France | Gratuit, pub | — |
| **Waze** | indirect | Navigation communautaire, stations, bornes ; repères sponsorisés depuis le 28/09/2026 | Gratuit, pub | 4,5 · 9,4 M |
| **Fuel Flash** | indirect (carburant) | Prix, alertes, historique | Gratuit + achats | 4,5 Play · 127 k |
| **Essence / Gasoil Now** | indirect (carburant) | Station la moins chère | Gratuit + achats | 3,9 Play · 77 k |
| **Essence&CO** | indirect (carburant) | Prix communautaires depuis 2008 | Gratuit, pub | n. c. |
| **EasyPark** | indirect (voirie Reims) | Paiement du stationnement à Reims, abonnements résidents | Gratuit (frais) | — |
| **PayByPhone** | indirect (voirie) | Paiement, rappel de fin ; 260 villes | Gratuit (SMS payant) | — |
| **Yespark** | indirect (parking privé) | Places en parkings privés à Reims | Variable | — |
| **ABRP** (A Better Routeplanner, Rivian) | indirect (longs trajets en électrique) | Planification des recharges selon la voiture (plus de 1 000 modèles), carte mondiale des bornes avec dispo en direct, navigation ; note de fiabilité des bornes Rivian (A à F) aux États-Unis et au Canada | Gratuit ; Premium à partir de 5 €/mois (CarPlay, Android Auto, Android Automotive) | n. c. |
| **PlugShare** | substitut | Carte et avis de bornes | Gratuit + achats | n. c. |
| **Apps des opérateurs** | substitut | Statut temps réel de leur seul réseau | Gratuit | — |

Ajouté le 30/11/2026 : ABRP, racheté par Rivian en 2023 ([Business Wire](https://www.businesswire.com/news/home/20230621721913/en)), et sa **note de fiabilité des bornes** (*Charging Score*). Une Rivian qui se branche sur une borne rapide enregistre la vitesse atteinte, la réussite du paiement et celle de la session. Quand assez de sessions sont réunies, le site reçoit une note de A à F, et le planificateur privilégie les sites notés A et B ([Rivian](https://rivian.com/stories/software-spotlight-charging-reliability)). ABRP l'affiche gratuitement aux États-Unis et au Canada depuis sa version 5.0 de juin 2024 ([ABRP](https://abetterrouteplanner.com/resources/article/2024-06-20_abrp-5-0)). Étude complète : [`abrp.md`](abrp.md).

Autres substituts : le GPS de la voiture, le duo Waze + Chargemap, et l'habitude (la station de l'hypermarché, le même parking).

## Prix

Pour le conducteur, tout le marché est **gratuit**. Le minimum, la médiane et le maximum valent 0 €. Le marché se finance par la pub (Waze, Google, Essence&CO), par la vente de recharge ou de badges (Chargemap, opérateurs), par le paiement du stationnement (EasyPark, PayByPhone) ou par un club auto adossé (Roole). Personne ne fait payer l'information. Zelo ne le fera pas non plus.

## Carte de positionnement

Axe horizontal : nombre de couches couvertes (une seule → toutes).
Axe vertical : confiance affichée dans la donnée (statut brut → statut vérifié, daté, prédit).

```
 vérifié, daté, prédit
        ▲
        │                                   ○ zone libre
        │
        │   Chargemap (avis, check-in)
        │   apps opérateurs (leur réseau seulement)
        │                     Google Maps (grands réseaux en direct)
        │
        │   Fuel Flash, Gasoil Now, Essence&CO        Roole Map
        │   EasyPark, PayByPhone                      Waze
 brut   └──────────────────────────────────────────────────────►
         une couche                                     toutes
```

Le coin en haut à droite est vide : toutes les couches, avec une confiance lisible sur chaque statut.

## Les plaintes, classées

1. **Statuts de bornes faux ou périmés.** Le sujet est bien documenté par les chiffres, mais il y a peu de verbatims : moins de trois avis relevés, donc mince.
   - Un avis IZIVIA : « Dans l'application, les statuts des bornes ne sont pas à jour » ([App Store](https://apps.apple.com/in/app/izivia/id1457686479)).
   - Sur Chargemap, l'état des bornes non compatibles badge dépend des check-ins, et un utilisateur note que tout le monde ne les fait pas ([forum Automobile-Propre](https://forums.automobile-propre.com/topic/fiabilit%C3%A9-application-chargemap-35829/)).
   - Les chiffres : 9 % des points indisponibles plus de 7 jours consécutifs en juillet 2026 selon l'Avere ([Automobile-Propre](https://www.automobile-propre.com/articles/voitures-electriques-les-bornes-de-recharge-ont-connu-un-mois-historique/)). En 2025, 68,5 % des bornes seulement étaient disponibles en permanence ([Que Choisir](https://www.quechoisir.org/action-que-choisir-ensemble-bornes-de-recharge-electrique-que-choisir-ensemble-appelle-les-pouvoirs-publics-a-sortir-les-consommateurs-de-la-jungle-tarifaire-n176450/)).
   - À corriger dans le cadrage : le chiffre « environ un quart des statuts erronés » n'a pas été retrouvé dans les baromètres. Ceux-ci mesurent l'indisponibilité, pas l'erreur d'affichage. Il faut retrouver la source ou retirer le chiffre.
2. **Pub et détours commerciaux.**
   - Waze affiche des repères sponsorisés sur l'itinéraire depuis le 28/09/2026 ([blog Google France](https://blog.google/intl/fr-fr/nouveautes-produits/soutien-aux-entreprises/linventaire-publicitaire-de-waze-est-desormais-disponible-dans-performance-max-en-france/)), sans données publiées sur la distraction ([L'Automobiliste](https://lautomobiliste.fr/02/10/2026/waze-publicites-sponsorisees/)).
   - Essence&CO : publicités et pop-up jugés envahissants ([Caroom](https://www.caroom.fr/blog/economies-de-carburant-les-applications-a-telecharger-de-toute-urgence-pour-faire-des-economies-21433.html)).
3. **Communauté trop petite pour être réactive (Roole Map).** Deux sources. La communauté encore modeste ne permet pas la même réactivité que Waze sur les signalements, surtout sur les petites routes ([iPhon](https://www.iphon.fr/?p=229040), [Clubic](https://www.clubic.com/actualite-622741-j-ai-remplace-waze-par-cette-alternative-francaise-et-je-ne-peux-plus-faire-marche-arriere.html)). C'est exactement le problème de démarrage à froid qu'aurait Zelo.
4. **Bugs d'app.**
   - Chargemap : « impossible de planifier un itinéraire » (mai 2026), app figée au lancement ([TotalBug](https://www.totalbug.com/chargemap)).
   - Roole Map sous CarPlay : la position revient sur Paris, l'affichage se dégrade en multi-fenêtre, la voix est accélérée ([App Store](https://apps.apple.com/fr/app/id1621923838), [TotalBug](https://www.totalbug.com/roole-map/)).
5. **Données de route approximatives (Roole Map).**
   - Un avis : « Les limitations de vitesse ne sont pas toujours fiables » ([App Store](https://apps.apple.com/fr/app/id1621923838)).
   - Un lecteur : feux et stops absents aux carrefours ([commentaire Clubic](https://www.clubic.com/actualite-622741-j-ai-remplace-waze-par-cette-alternative-francaise-et-je-ne-peux-plus-faire-marche-arriere.html)). Mince, mais Zelo le fait déjà : consignes au feu, au stop, au cédez-le-passage.
6. **Frais cachés du stationnement.** Chez PayByPhone, le prix du rappel par SMS n'est pas affiché au moment de le choisir ([Que Choisir](https://www.quechoisir.org/actualite-applications-de-stationnement-attention-aux-frais-caches-n173474/)). Une seule source : mince.
7. **Vie privée annoncée mais pas vérifiable.** Roole promet que la navigation reste sur le téléphone, mais la fiche Google Play mentionne une collecte liée à l'activité, et des lecteurs citent un rapport Exodus non vérifié ([Clubic](https://www.clubic.com/actualite-622741-j-ai-remplace-waze-par-cette-alternative-francaise-et-je-ne-peux-plus-faire-marche-arriere.html)). Mince.

## Le trou

Un trou existe, mais pas là où le cadrage le plaçait.

1. **Une confiance lisible sur chaque statut.** Aucun acteur relevé en France n'affiche, pour une borne ou un parking, l'âge de l'information, le nombre de confirmations et une probabilité d'être réellement disponible à l'arrivée. Ils affichent un statut brut (flux de l'opérateur) ou des avis. C'est la plainte n°1 et elle est mesurable. **L'idée a un précédent** : la note A à F de Rivian, reprise par ABRP. Mais elle ne vaut qu'en Amérique du Nord, pour les bornes rapides, avec les données d'une flotte de voitures connectées d'une seule marque. Elle ne voit ni une voiture garée devant une borne sans recharger, ni une borne lente de ville, ni un parking. C'est la preuve que le problème compte assez pour qu'un constructeur le traite, et la place de Zelo : la même idée en France, pour n'importe quelle voiture, sans flotte connectée.
2. **La prédiction.** Personne n'annonce « libre à 80 % dans 20 min ». C'est cohérent avec le différenciateur « prédiction par créneau » du cadrage.
3. **Reims, maintenant.** En août 2026, Roole déploie le stationnement en voirie ville par ville (Strasbourg, Montpellier, Nantes) et Reims n'est pas annoncée ([notes de version](https://apps.apple.com/fr/app/id1621923838)). Les zones, le FPS et les parkings relais + tram Citura en temps réel sont donc libres à Reims. C'est une fenêtre, pas un fossé : elle peut se fermer à la prochaine mise à jour de Roole.
4. **L'ouverture.** Aucun acteur n'est open source, ne publie une API pour la ville ni ne rend les données agrégées. La vie privée devient vérifiable dans le code, pas seulement promise.

Pour le jury, la réponse à « ça existe déjà » tient en une phrase : *Roole Map affiche le statut que l'opérateur publie. Zelo mesure s'il est vrai, dit depuis quand, et prédit s'il le sera encore à l'arrivée.*

## La menace

- **Roole Map** peut copier le plus vite. Le produit est déjà à 90 %, l'équipe déploie le stationnement par ville, et elle a ajouté les signalements en quelques mois. Si Zelo se bat sur la combinaison de couches, il perd.
- **Chargemap** a la matière pour un score de confiance : 433 775 avis collectés en 2025 ([Motorsactu](https://motorsactu.com/classement-chargemap-2026-des-meilleurs-reseaux-de-recharge-pour-voitures-electriques-en-europe/)). Il ne l'affiche pas par statut aujourd'hui.
- **ABRP** a déjà la note de fiabilité des bornes et la planification des longs trajets électriques. S'il étend la note à l'Europe, il prendra la place des bornes rapides. Zelo ne refait pas de planificateur de longs trajets et renvoie vers ABRP pour ces trajets.
- **Google Maps** a déjà la dispo en direct des grands réseaux rapides en France ([iPhoneSoft](https://iphonesoft.fr/2025/11/13/google-maps-utilisation-superchargers-telsa-temps-reel?AMP=1)), mais rien sur les bornes lentes de ville ni sur le stationnement local.

Conséquence pour Zelo V2 : ne pas présenter « une app de plus qui combine tout ». Présenter le moteur qui rend la donnée fiable, et la mesure qui le prouve à Reims.
