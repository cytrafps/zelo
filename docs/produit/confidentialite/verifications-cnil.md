# Vérifications CNIL (#246)

Passage ligne par ligne de la fiche de la CNIL du 7 juillet 2026, « Géolocalisation et applications mobiles : quelles règles pour protéger les données des utilisateurs ? ». Fait le 14 décembre 2026, sur le code de `main` et les PR #338 et #339. ✓ : conforme, preuve à côté. ✗ : écart, avec ce qui le règle.

La recommandation du 30 juin 2026 sur les véhicules connectés vise les constructeurs et les boîtiers. Sa liste de vérifications (ODT) n'a pas pu être lue depuis la session. Ses principes recoupent ceux ci-dessous : base légale, minimisation, conservation, sécurité, anonymisation.

| Règle de la CNIL | Zelo | Preuve |
|---|---|---|
| **Base légale** adaptée à chaque traitement | ✓ Exécution du service (itinéraire, météo), intérêt légitime (signalements, anti-abus) | [registre](registre.md) |
| **Consentement** quand la position n'est pas strictement nécessaire (publicité, revente) | ✓ Sans objet : ni publicité ni revente. La position sert au service demandé (carte, itinéraire, signalement) | `apps/mobile/package.json` : aucun SDK de pub ni d'audience ; #339 le vérifie à chaque build |
| L'autorisation du système **ne vaut pas consentement** pour la pub ou le partage | ✓ Sans objet, rien n'est partagé à des fins commerciales | — |
| **Information** : quoi, pourquoi, qui reçoit, combien de temps, quels droits | ✓ en partie. Publiée par l'API sur `/confidentialite`, avec « Quand partir ». ✗ Adresse de contact à écrire, lien depuis Réglages › Vie privée à coder (maquette `reglages.html`) | [politique](politique.md) |
| Information **au bon moment**, usages **séparés** | ✓ Position demandée au premier geste qui en a besoin, avec sa raison (#283). Vie privée sépare « Sur ce téléphone seulement » et « Partagé sans ton nom » (#285) | `app/reglages/vie-privee.tsx` |
| **Minimisation, précision nécessaire**, saisie manuelle possible | ✓ Recherche d'adresse sans GPS. Position arrondie à 1 km pour l'IGN, à 4 km pour la météo. Zone de danger : jamais le point signalé (ADR 0027) | `api/geocode.ts`, ADR 0027 |
| **Traitement local** de préférence | ✓ Voiture garée, minuteur, mémoire de la route, carnet d'entretien, réglages : sur le téléphone. Caméra : analyse sur le téléphone, et zones privées avant tout envoi automatique (ADR 0029) | [registre](registre.md), ADR 0029 |
| **Arrière-plan** seulement si nécessaire | ✓ Pendant un guidage, avec une notification visible, ou pour « Retenir où je me gare » si on l'active. « Partir plus tôt » : tâche de fond sans position, dans les 3 h avant un départ prévu, arrêtable (ADR 0031) | `location/navigation-task.ts`, réglage Bluetooth, `partir/recalcul.ts` |
| **Durée** : pas plus que nécessaire | ✓ Rien de gardé pour la carte et les itinéraires. Signalements : durée de vie, plus un jour. Empreintes des bornes : 4 jours pour l'appareil, 90 jours pour le réseau | `store.PruneChargeHistory`, [registre](registre.md) |
| **Tiers** : pas de partage publicitaire | ✓ Aucun. OpenFreeMap et l'IGN reçoivent l'IP et la zone regardée pour servir la carte ; Open-Meteo, une maille de 4 km sans l'IP | [registre](registre.md) |
| **Réidentification** : des données pseudonymes peuvent se recroiser | ✓ Avec l'ADR 0030 : chaque empreinte est propre à un signalement ou à un point, rien de gardé ne relie deux lieux. Avant, une même empreinte reliait les votes d'une journée | ADR 0030, `TestVoterScopedPerReport` |
| **Sécurité** | ✓ HMAC sous une clé hors de la base (ADR 0023), HTTPS par Cloudflare Tunnel, sauvegardes chiffrées | ADR 0023, `infra/compose.yaml` |
| **Droits** : accès, effacement, opposition, faciles | ✓ en partie. « Tout effacer de ce téléphone » ; l'identifiant affiché dans Vie privée permet de retrouver ses contributions sur le serveur. ✗ L'adresse de contact n'existe pas encore | `app/reglages/vie-privee.tsx`, ADR 0030 |
| **Permissions du système** : précise ou approximative, pendant l'utilisation, modifiables | ✓ « Pendant l'utilisation » suffit ; en position approximative, la recherche et les prix restent utilisables | maquette `reglages.html` V6 |
| **Pas de pisteur** (pub, audience, plantage) | ✓ εxodus sur l'APK de release à chaque build : 0 pisteur. Quatre permissions inutiles retirées (stockage externe, superposition, source d'installation) | #339, étape « Pisteurs (εxodus) » de `mobile.yml` |

## Ce qui reste pour fermer #246

1. Une adresse e-mail de contact pour les demandes d'accès et d'effacement (à créer par l'équipe).
2. Sauvegardes distantes : Google Drive d'après Luka, écrit dans la politique. Il faut vérifier sur la VM que le remote rclone est bien de type `crypt` (chiffré avant l'envoi), sinon corriger la phrase ou la configuration.
3. ~~Publier la politique~~ : servie par l'API sur `/confidentialite`. Reste à la lier depuis Réglages › Vie privée (maquette `reglages.html`, à valider avant le code) et depuis la fiche du Play Store.
4. AIPD : pas requise tant que rien ne relie des positions dans le temps (ADR 0030). À revoir avec les vitesses anonymes (#172) et les événements de la caméra (#164).
