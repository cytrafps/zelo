# Signaler — versions et jury simulé (1er-2 déc. 2026)

Maquette : `docs/maquettes/signaler.html` (V3 : PR #205 ; V6 « parler d'abord » : PR #213).

## V6 — parler d'abord : jury 9,6, analyse 9,4
Micro rond à côté de « Signaler » sur Android Auto et CarPlay (écoute, relecture et confirmation dans la carte du bas) ; question posée « Avant de partir », voiture arrêtée ; si « Oui, parler », second écran avec la phrase à dire à l'assistant ; barre qui se vide en 6 s pendant l'écoute silencieuse.
Par profil : seniors 9,7 ; malvoyants 9,7 ; VTC et commerciaux 9,6 ; malentendants 9,1 ; juristes 9,4 ; développeurs 9,0.
Concurrents (signalement à la voix) : Google Maps (nouveau guidage) 8,1 · Waze 8,0 · Apple Plans 7,0 · Roole Map 3,0.

Défauts restants, mineurs :
1. Sur iPhone, double « Dis » (« Dis « Dis Siri, … » ») → « Dis simplement : « Dis Siri, signale un bouchon avec Zelo » » (9 %).
2. À vérifier avant de coder (14 %) : capture du micro de la voiture sur Android Auto (CarAudioRecord, Car App Library niveau 5 et plus) ; ce qu'Apple permet à une app de navigation hors Siri sur CarPlay.
3. Sur Android Auto, la carte « J'écoute » dépasse le bas du panneau d'arrivée (6 %).

## Historique
V5 9,5 (micro absent de l'écran de la voiture, question posée en roulant, délai de 6 s invisible) · V4 9,2 (toucher l'écran obligatoire, silence non prévu) · V3 9,1.

## Nouveau guidage Google Maps (captures du 2 déc.)
À reprendre : micro sur la carte dans CarPlay (fait) ; feux aux carrefours (« au 2e feu, à gauche ») ; nom de rue en pastille ; durée colorée selon le trafic ; itinéraire bis annoncé sur la carte.
À ne pas reprendre : colonne de quatre boutons ronds ; « Speed trap » (interdit en France, ADR 0003).
