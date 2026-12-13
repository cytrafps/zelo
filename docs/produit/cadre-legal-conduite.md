# Cadre légal : écran, voix et partage pendant la conduite (#152)

Note de recherche du 11 décembre 2026, faite sur les textes en vigueur et les publications de la CNIL. **Ce n'est pas un avis d'avocat** : avant une publication sur le Play Store, il faudra la faire relire par un enseignant de droit du numérique de l'ESGI.

## En bref

| Question | Verdict | Ce qu'il faut changer |
|---|---|---|
| Vue 3D de synthèse en roulant | **Permise**, si elle sert la conduite ou la navigation | Rien. La décision de ne jamais afficher la vidéo reste la bonne |
| Consignes vocales | **Permises** par le haut-parleur du téléphone ou de la voiture | Ne jamais proposer d'oreillette ni de casque |
| Toucher l'écran en roulant | **Zone grise** : le téléphone n'est pas tenu en main, mais le conducteur doit rester en position de conduire | Garder les actions en roulant à un seul geste, et bloquer la saisie de texte |
| Signaler la police, un radar ou un contrôle | **Interdit**, déjà refusé par l'API | Rien |
| Partage activé par défaut | **À éviter** : rien n'est partagé sans un geste aujourd'hui, et c'est conforme | Garder l'aide au trafic et les repérages de la caméra désactivés par défaut |

## 1. L'écran

Le Code de la route interdit de placer dans le champ de vision du conducteur un appareil à écran en fonctionnement **qui ne constitue pas une aide à la conduite ou à la navigation** (art. R412-6-2). C'est une contravention de 5ᵉ classe : jusqu'à 1 500 €, 3 points et la confiscation possible de l'appareil.

Ce que ça veut dire pour Zelo :

- La carte, le guidage, la vue 3D de synthèse (ADR 0013, ADR 0015) et l'alerte de fin de stationnement sont des aides à la navigation : ils sont permis.
- **L'ADR 0013 allait un peu trop loin dans sa formulation.** L'article n'interdit pas « une vidéo » en tant que telle : il interdit un écran qui n'aide pas à conduire. Une vidéo brute de la route est en revanche difficile à défendre comme une aide, et elle distrait plus qu'une vue de synthèse. La décision reste la même ; sa justification est corrigée dans l'ADR 0013.
- Ce qui n'aide pas à conduire ne doit pas s'afficher en roulant : prix détaillés, fiche d'un parking à lire, réglages. À vérifier écran par écran pendant le guidage.

Le support du téléphone ne doit pas réduire le champ de vision (art. R412-6, II). La grille d'aération ou le bas du pare-brise posent moins de questions qu'un support au milieu de la vitre. C'est à dire dans le réglage du support (#130).

## 2. La voix et les mains

L'usage d'un téléphone **tenu en main** est interdit en circulation, comme tout dispositif porté à l'oreille (art. R412-6-1) : 135 € et 3 points.

- Consignes vocales : permises par le haut-parleur du téléphone ou par le système de la voiture (Android Auto, Bluetooth). Zelo ne doit jamais conseiller d'oreillette.
- Toucher le téléphone posé sur son support n'est pas « le tenir en main ». En revanche, le conducteur doit rester « en état et en position d'exécuter commodément et sans délai toutes les manœuvres » (art. R412-6). Taper une adresse en roulant peut être verbalisé sur ce fondement. Pour Zelo :
  - « Signaler » doit tenir en **un appui** en roulant, ou à la voix (c'est le choix de la maquette `signaler.html`) ;
  - la recherche d'adresse en roulant passe par la voix, ou est désactivée au-dessus d'une vitesse faible ;
  - « Elle marche ? » n'est posée qu'une fois garé (#160, déjà le cas).

## 3. Police, radars et zones de danger

Deux textes, qui ne visent pas la même personne.

- **Le conducteur** : il est interdit de détenir ou d'utiliser un appareil qui signale la présence de radars (art. R413-15, depuis le décret du 3 janvier 2012). Les « assistants d'aide à la conduite » restent légaux tant qu'ils signalent des **zones de danger** et non l'emplacement d'un radar.
- **L'éditeur** : depuis la loi d'orientation des mobilités (2019), le préfet peut interdire à une app de rediffuser les signalements de certains contrôles (art. L130-11, décret n° 2021-468). Ces contrôles sont l'alcoolémie, les stupéfiants, certaines recherches de personnes. L'interdiction dure 2 h ou 12 h selon le cas. L'éditeur qui ne la respecte pas risque une peine de prison et 30 000 € d'amende (art. L130-12). Les contrôles de vitesse ne font pas partie de la liste (Conseil constitutionnel, 24 novembre 2021).

Depuis l'ADR 0027 (13/12/2026), Zelo propose une « zone de danger » sans position précise (sections d'au moins 300 m, 2 km ou 4 km), comme les assistants d'aide à la conduite. Les types `police` et `radar` restent refusés par l'API (`TestAddReportRejects`). En contrepartie, Zelo **doit** appliquer les interdictions des préfets : dans une zone interdite, plus aucun signalement n'est rediffusé. **La caméra ne doit jamais créer de signalement de contrôle**, même si un modèle de vision venait à reconnaître une voiture de police : la règle va dans #164.

En revanche, l'**arrêté du 24 mars 2026** rend prioritaire l'information sur la présence de personnel d'intervention ou d'une zone d'accident non sécurisée, à des distances fixées. Par exemple, hors agglomération : 0,5 km en amont, puis répétée à 100 m. C'est l'objet de #223.

## 4. Partage et protection des données par défaut

Le RGPD impose de ne traiter par défaut que les données nécessaires à chaque finalité (art. 25, paragraphe 2 ; lignes directrices 4/2019 du CEPD).

Pour la géolocalisation, la CNIL rappelle :

- l'autorisation donnée au niveau du système d'exploitation ne vaut pas, à elle seule, consentement ;
- le consentement n'est pas nécessaire quand la position est indispensable au service demandé, comme le calcul d'un itinéraire ;
- il faut choisir la précision réellement nécessaire et ne pas garder les positions plus longtemps que nécessaire ;
- elle recommande de traiter les données sur le téléphone quand c'est possible (fiche du 7 juillet 2026, recommandation sur les applications mobiles, 2024, mise à jour le 8 avril 2025).

État de Zelo au 11/12 :

- **rien ne part sans un geste** : chaque signalement est envoyé à la main, « Elle marche ? » est une question ;
- l'aide au trafic (ADR 0019) et les repérages de la caméra (ADR 0013) sont prévus **désactivés par défaut** (`accessibilite-vie-privee.md`) ;
- la mémoire de la route reste sur le téléphone (ADR 0018) ;
- la position est demandée au premier geste qui en a besoin (#283) ;
- la recherche envoie une position arrondie à 1 km (#281).

**Verdict** : ne pas activer le partage par défaut. Pour les vitesses anonymes (#172), une activation par défaut ne pourrait reposer que sur l'intérêt légitime, avec une analyse d'impact (AIPD), puisqu'il s'agit de données de localisation à grande échelle. C'est disproportionné pour un projet étudiant. Un interrupteur clair dans Réglages › Vie privée suffit, comme dans la maquette.

## Ce que cette note ouvre

- [x] ADR 0013 : justification de « jamais la vidéo » corrigée dans cette PR (section 1).
- [ ] Désactiver la recherche par texte au-dessus de 10 km/h, ou la remplacer par la voix (section 2). Ticket à ouvrir si l'équipe valide.
- [ ] #164 : la caméra ne crée jamais de signalement de contrôle (section 3).
- [ ] #130 : conseiller l'emplacement du support (section 1).

## Sources

- Code de la route, art. R412-6, R412-6-1, R412-6-2, R413-15, L130-11, L130-12 (Légifrance), lus à travers les fiches de [L'argus](https://www.largus.fr/actualite-automobile/regarder-une-video-en-voiture-est-ce-legal-10948391.html), [Legipermis](https://www.legipermis.com/infractions/appareil-champ-vision-amende.html) et [Selectra](https://selectra.info/telecom/actualites/marche/telephone-dans-la-voiture-ce-qui-est-autorise), à vérifier sur Légifrance avant publication.
- Décret n° 2021-468 du 19 avril 2021 et décision du Conseil constitutionnel n° 2021-948 QPC du 24 novembre 2021 ([service-public.fr](https://www.service-public.fr/particuliers/actualites/A14846?lang=en), [Conseil d'État](https://www.conseil-etat.fr/fr/arianeweb/CE/decision/2024-03-06/453763)).
- Arrêté du 24 mars 2026 sur les données de circulation et de sécurité routières ([Banque des Territoires](https://www.banquedesterritoires.fr/ouverture-des-donnees-de-circulation-et-de-securite-routieres-larsenal-reglementaire-se-precise)).
- CNIL, [Géolocalisation et applications mobiles : quelles règles](https://cnil.fr/fr/geolocalisation-applications-mobiles-quelles-regles) (7 juillet 2026) et [recommandations sur les applications mobiles](https://www.cnil.fr/fr/recommandations-applications-mobiles).
- CEPD, [lignes directrices 4/2019 sur l'article 25](https://edps-edpb.acc.fpfis.tech.ec.europa.eu/system/files/2021-04/edpb_guidelines_201904_dataprotection_by_design_and_by_default_v2.0_fr.pdf).
