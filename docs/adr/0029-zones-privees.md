# 0029. Zones privées : rien de partagé près de chez soi, avant le premier envoi automatique

Statut : Proposée le 14 décembre 2026 (étude « Autres concurrents de Zelo », n° 5, validée par Luka)
Date : 2026-12-14

## Contexte

Aujourd'hui, Zelo ne partage que ce que le conducteur envoie lui-même : un signalement, une confirmation « Elle marche ? ». La caméra (vue 3D, panneaux, mémoire de la route) travaille sur le téléphone et n'envoie rien. Ça changera : la mémoire de la route et les panneaux lus par la caméra sont faits pour être partagés, sans geste du conducteur.

Un trajet commence et finit presque toujours au même endroit. Même sans nom, des événements envoyés depuis la même rue chaque matin désignent un domicile. Hivemapper (Bee Maps) répond par des zones privées où la collecte s'arrête, et ignore par défaut les 200 premiers mètres de chaque trajet. Mapillary floute les visages et les plaques après l'envoi, et ses contributeurs demandent que ce soit fait avant.

## Décision

1. **Rien ne part dans une zone privée.** Aucun événement automatique (caméra, mémoire de la route, vitesse, passage) n'est envoyé s'il a lieu :
   - à moins de 200 m de Maison ou de Travail, quand ils sont notés ;
   - sur les 200 premiers et les 200 derniers mètres d'un trajet, comptés le long du parcours.
2. **Le filtre tourne sur le téléphone**, avant l'envoi. L'API ne reçoit jamais le point, elle n'a rien à effacer.
3. **Les fins de trajet attendent.** Les événements des 200 derniers mètres ne sont connus qu'à l'arrivée : l'app garde les événements en file et n'envoie que ceux dont on sait qu'ils sont à plus de 200 m de l'arrivée, ou à la fin du trajet.
4. **Ce que le conducteur envoie lui-même passe.** Un signalement fait volontairement devant chez soi part, comme aujourd'hui : c'est un choix, pas une collecte.
5. **Pas de profil public, donc pas de pseudonyme.** Si un jour les contributions s'affichent, ce sera « ton signalement a servi à N conducteurs », jamais un classement ni de l'argent (étude des concurrents : Mapillary plutôt que Hivemapper).
6. **Écrit avant le code.** Le premier envoi automatique ne sera pas fusionné sans ce filtre et son test.

## Conséquences

- Réglages › Vie privée ne montre pas de ligne « Zones privées » tant qu'aucun envoi automatique n'existe (règle de l'écran : pas de ligne pour une fonction absente).
- Un conducteur sans Maison ni Travail garde les 200 m de début et de fin.
- 200 m ne cachent pas un domicile en zone peu dense. Le rayon pourra grandir hors agglomération, à décider avec les premières données.
