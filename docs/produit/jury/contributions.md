# Mes contributions — analyse et jury simulé (2 déc. 2026)

Maquette : `docs/maquettes/contributions.html` (PR #212, correctif #215). Jury = simulation de 1 000 profils, pas une étude réelle.

## Version poussée (V4 + 3 points)
- « Même prix que l'officiel, rien à envoyer » quand la correction ramène au prix affiché.
- Suggestion « Tu voulais dire » plus lisible (16 px, gras).
- EN : « Price reported » ; DE : « Gemeldeter Preis ».
- Vie privée corrigée selon l'API réelle : le serveur garde un identifiant d'appareil sans compte (`Voter.Device`, `services/api/internal/store/reports.go`) pour bloquer l'auto-confirmation. On ne dit plus « Zelo ne sait pas qui a signalé », mais « Zelo ne sait pas qui tu es ».
- Reste à faire côté API : une route qui publie les totaux par signalement (alertes reçues, contournements) sans les lier à l'appareil.

## Notes
V4 : jury 9,5, analyse 9,4. Concurrents : Google Maps 7,4 · Waze 6,6 · Apple Plans 4,5 · Roole Map 3,5.
V3 : 9,1 · V2 : 8,6 · V1 : 7,6 (tous les défauts corrigés à la version suivante).
