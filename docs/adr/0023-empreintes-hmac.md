# 0023. Empreintes des appareils et des réseaux en HMAC sous une clé hors de la base

Statut : Proposée
Date : 2026-12-02

## Contexte

Pour limiter les abus sans compte, l'API garde qui a signalé, voté ou répondu à « elle marche ? » : l'appareil (identifiant aléatoire de l'app, ou à défaut l'IP) et son réseau (/24 en IPv4, /64 en IPv6). Elle n'en garde que des empreintes SHA-256 sans clé.

Une empreinte sans clé se retourne. Il n'y a que 16,7 millions de réseaux /24 en IPv4 : avec une copie de la base, on retrouve le réseau de chaque contributeur en quelques secondes. Ce sont donc des données pseudonymes au sens du RGPD, pas anonymes (défaut relevé dans l'inventaire du 30/11).

## Décision

Les empreintes deviennent des **HMAC-SHA256** sous une clé de 32 octets au moins, `VOTER_KEY`. Elle est rangée dans le secret Kubernetes `zelo-voter`, jamais dans la base ni dans Git.

- Avec la clé, une copie de la base seule ne permet plus de retrouver une IP : il faut aussi la clé.
- **Pas de rotation.** Les empreintes servent à reconnaître un même appareil sur la durée de vie de ce qu'il a fait : un vote pendant la vie d'un signalement, une preuve terrain pendant 4 jours, la fiabilité d'un opérateur sur 90 jours (ADR 0022). Changer de clé ferait compter deux fois chaque appareil. On change la clé seulement si elle fuit.
- **Sans clé**, l'API garde les SHA-256 d'aujourd'hui et l'écrit au démarrage. Le déploiement ne casse pas tant que le secret n'est pas créé.
- **Clé trop courte ou mal formée** : l'API refuse de démarrer, plutôt que de tourner avec une clé faible.

## Conséquences

- Il faut créer le secret une fois : `kubectl -n zelo create secret generic zelo-voter --from-literal=key="$(openssl rand -hex 32)"`, puis redémarrer l'API.
- Au passage à la clé, toutes les empreintes changent. Un appareil peut alors voter une fois sur son propre signalement encore en cours, et une preuve terrain de moins de 10 min peut être enregistrée deux fois. C'est sans effet durable.
- Les empreintes restent des données pseudonymes pour qui détient la clé. L'analyse d'impact (AIPD) et le modèle de menace (#127) doivent le dire.
- L'identifiant d'appareil reste inventable par le client. La défense contre une seule personne qui se fait passer pour plusieurs reste la limite par réseau, et #126.
