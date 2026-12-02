# Guidage — repères : analyse et jury simulé (2 déc. 2026)

Maquette : `docs/maquettes/guidage.html` (PR #214). Jury = simulation de 1 000 profils, pas un test réel.

## V7 — jury 9,3, analyse 9,0
Concurrents (guidage en ville) : Google Maps nouveau guidage 8,6 · Apple Plans 8,3 · Waze 7,6 · Tesla 7,5.
Par profil : seniors 9,5 ; jeunes conducteurs 9,4 ; VTC 9,2 ; malvoyants 9,0 ; développeurs 9,0 ; juristes 9,4.

Corrections de la V7 : un seul feu par carrefour (feux OSM regroupés à moins de 40 m) ; accident affiché sur le trajet en vue d'ensemble ; source du trafic « à brancher » ; rang du feu seulement si chaque carrefour est confirmé par la mémoire de la route ; « puis » seulement à moins de 300 m ; noms de rues repris d'OSM (le virage à 121 m mène rue Chabaud, pas rue Hincmar).

Défauts traités ensuite (V8) : « après le feu » seulement si le virage est la première rue après le feu ou à moins de 120 m ; micro dans le guidage Android Auto et CarPlay ; étiquette « 20:06 · 2 min de moins » posée sur le trait.

## V6 — jury 9,0, analyse 8,7
Repères comptés à partir des feux OSM ; rue en cours sous la voiture ; trafic écrit dans la fiche ; vue d'ensemble pour le trajet plus rapide ; « contrôle » retiré de « Signaler » (ADR 0003) ; « 1000 m » → « 1,0 km ».
