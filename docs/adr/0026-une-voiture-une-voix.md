# 0026. Une voiture, une voix : la clé du jour attestée par Play Integrity

Statut : Proposée
Date : 2026-12-11

## Contexte

Zelo n'a pas de compte (0007). Une voix est aujourd'hui un **réseau** (/24 ou /64, 0023) : inventer des identifiants d'appareil ne donne pas plus de voix, mais changer de réseau, si. Le [modèle de menace](../securite/modele-de-menace.md) le montre (points M1 et M2), et la caméra va multiplier les événements automatiques (0013, [format signé](../securite/evenement-signe.md)). Une clé Ed25519 prouve qu'un message n'a pas été modifié, pas qu'il vient d'un vrai téléphone : un script peut tirer mille clés par jour (#126).

Les pistes comparées :

| Piste | Arrête un script | Arrête un téléphone qui change de réseau | Vie privée | Coût pour nous |
|---|---|---|---|---|
| Compte utilisateur | oui | oui | **non** (contraire à 0007) | élevé |
| Preuve de trajet (GPS) | faiblement : un GPS se falsifie | non | trajet envoyé | moyen |
| Jetons anonymes limités (Privacy Pass, draft IETF « rate-limited tokens ») | oui | oui | très bonne | **trop élevé** : émetteur et attesteur séparés à opérer |
| **Play Integrity, une fois par jour** | oui | oui, avec « recent device activity » | Google sait que l'app demande un verdict, rien de plus ; Zelo ne reçoit aucun identifiant | faible |

## Décision

Chaque matin, à la création de sa **clé du jour**, le téléphone fait **une** demande Play Integrity (standard) dont le `requestHash` est l'empreinte SHA-256 de la clé publique. Il envoie le jeton à `POST /v1/cles`. L'API le fait déchiffrer par Google, puis accepte la clé seulement si :

- `appIntegrity` vaut `PLAY_RECOGNIZED` : c'est notre APK, pas un script ;
- `deviceIntegrity` contient `MEETS_DEVICE_INTEGRITY` : vrai appareil certifié, pas un émulateur ;
- `recentDeviceActivity` est au plus `LEVEL_2` : un appareil qui demande des dizaines de verdicts en une heure fabrique des clés ;
- le `requestHash` correspond à la clé.

L'API ne garde que **l'empreinte de la clé et son jour**, 2 jours. Ensuite, une clé acceptée compte pour une voix sur les signalements, les votes, les « elle marche ? » et les événements de la caméra. Le réseau reste un second filtre (0023).

## Conséquences

- **Coût** : une demande par téléphone et par jour. Le quota par défaut (10 000 demandes par jour) couvre 10 000 conducteurs actifs par jour, et Google accorde une hausse sur demande.
- **Vie privée** : Play Integrity ne donne à Zelo aucun identifiant d'appareil. Le jeton ne sert qu'une fois, et rien ne relie la clé de lundi à celle de mardi. Il faudra le mentionner dans la politique (#246) : Google reçoit une demande par jour.
- **APK hors Play Store** : l'APK `preview` installé à la main et la démo n'auront pas `PLAY_RECOGNIZED`. Une clé non attestée garde le poids d'aujourd'hui (une voix par réseau), mais **seules les clés attestées peuvent retirer un signalement** (M2). La démo reste possible, et l'attaque M2 devient chère.
- **iOS** : App Attest d'Apple joue le même rôle. Ce sera une décision à part, le jour où une version iOS existera.
- **Ce que ça n'arrête pas** : une ferme de vrais téléphones certifiés. C'est hors de portée d'un projet étudiant, et de la plupart des attaquants de Zelo.
- **Device recall** (bêta), qui garde trois bits par appareil sans identifiant, permettrait plus tard de marquer un appareil abusif. Pas maintenant : l'outil est en bêta, et il ne répond que si l'utilisateur a installé l'app par le Play Store.
