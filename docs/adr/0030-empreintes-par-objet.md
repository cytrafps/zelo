# 0030. Des empreintes propres à chaque signalement et à chaque point de charge

Statut : Proposée le 14 décembre 2026 (#246)
Date : 2026-12-14

## Contexte

Pour limiter les abus sans compte, l'API garde des empreintes HMAC de l'appareil et du réseau (ADR 0023) :
- avec chaque signalement et chaque vote, jusqu'à un jour après la fin du signalement ;
- avec chaque réponse « Elle marche ? », 4 jours pour l'appareil et 90 jours pour le réseau.

La même empreinte revenait d'un objet à l'autre. Un téléphone qui vote « Toujours là ? » sur quatre signalements de l'A34, puis répond sur une borne de Bazancourt, laissait donc cinq lieux et cinq heures liés à une même empreinte. La CNIL le rappelle dans sa fiche du 7 juillet 2026 : quelques positions suffisent souvent à réidentifier quelqu'un. Pour qui détient la base et la clé, c'était un bout de trajet.

Or aucun calcul n'a besoin de relier deux objets. Chaque usage de l'empreinte se limite à un seul objet :
- un vote par appareil et par signalement ;
- pas de vote sur son propre signalement ;
- un réseau qui ne confirme pas le signalement de son auteur ;
- une preuve par appareil et par point de charge, sur 10 minutes ;
- pour la fiabilité des opérateurs, un réseau compté une fois par point.

## Décision

**L'empreinte est calculée pour un objet** : HMAC(clé, « zelo-voter:report:42: » + identifiant), et de même pour le réseau et pour les points de charge (« point:FR… »).
- Sur un même objet, le téléphone garde la même empreinte : tous les contrôles ci-dessus marchent comme avant.
- D'un objet à l'autre, les empreintes n'ont rien en commun, même pour qui a la base et la clé : rien de gardé ne relie deux lieux entre eux.
- Côté code : `store.Voter.For(scope)`. Pour un nouveau signalement, la base tire l'identifiant avant l'insertion, puisque l'empreinte de l'auteur en dépend.

## Conséquences

- La politique de confidentialité peut écrire une phrase simple et vraie : « rien de ce que Zelo garde ne relie deux lieux entre eux ».
- Une demande d'accès ou d'effacement reste possible : avec l'identifiant que la personne donne (Réglages › Vie privée), l'API recalcule l'empreinte pour chaque signalement et chaque point en base. Ce sont quelques milliers de calculs HMAC.
- Au déploiement, les empreintes déjà en base ne correspondent plus. Comme pour un changement de clé (ADR 0023), un appareil peut voter une fois de plus sur un signalement en cours, sans effet durable.
- Une limite par appareil sur plusieurs objets (par exemple « 10 signalements par heure ») ne pourra pas s'appuyer sur ces empreintes. Elle devra se compter en mémoire, sans rien écrire.
