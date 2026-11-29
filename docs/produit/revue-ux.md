# Revue UX des maquettes — 29/11/2026

Revue de `docs/maquettes/parcours-android.html` (10 écrans Android) et `docs/maquettes/mode-camera.html` (3 écrans iOS), rendus dans Chrome et lus écran par écran. Les problèmes sont classés du plus grave au plus léger.

## 1. Le système ne montre jamais ses limites
C'est le principe n°1 du projet (ADR 0016 : visibilité bonne / réduite / faible), et aucun écran ne le montre. De nuit, la vue est exactement aussi sûre d'elle que de jour. Il manque un état pour :
- la caméra qui voit mal (nuit, pluie, contre-jour, pare-brise sale) ;
- le GPS qui dérive (tunnel, centre de Reims) ;
- la route « estimée par la carte » quand la caméra ne voit plus les lignes ;
- le téléphone trop chaud, avec une cadence réduite ;
- la caméra masquée ou un support qui a bougé.

À faire : un seul indicateur, toujours au même endroit (la pastille « Caméra active » existe déjà), qui passe de *vu* à *réduit* à *estimé*, et des lignes dessinées différemment selon leur source (pleines si vues, pointillées si estimées). Le comité l'avait demandé aussi : c'est l'état d'erreur qui fait qu'une démo paraît finie.

## 2. L'atout de Zelo (la voie) n'apparaît pas dans le guidage
Le bandeau Android n'affiche qu'une flèche, une distance et une rue (« 350 m · Rue Libergier »). La version iOS a deux petites flèches de voies, illisibles. Or la caméra connaît la voie : c'est la seule chose que Google Maps ne sait pas sur un téléphone.
À faire : une bande de voies dans le bandeau, avec la voie actuelle marquée et la bonne voie en couleur, plus la manœuvre suivante (« puis à gauche ») quand deux manœuvres sont proches.

## 3. Une alerte efface la manœuvre
« Freinage devant » remplace le bandeau de guidage. Si un virage arrive pendant l'alerte, le conducteur perd l'information au pire moment.
À faire : l'alerte se place **sous** le bandeau, ou le réduit à sa flèche, mais ne le cache jamais complètement.

## 4. La vue 3D est trop pâle, et la voiture du conducteur trop grosse
- De jour : bâtiments, chaussée et voitures sont tous gris clair sur blanc. Au premier coup d'œil, rien ne se détache, sauf le chemin bleu.
- La voiture du conducteur prend environ un tiers de la hauteur de la route visible. La caméra est trop proche : on voit peu loin devant, alors que c'est devant que tout se passe.
- De nuit, la voiture du conducteur reste blanc vif et éblouit dans un écran sombre.
- Les chevrons bleus sont très chargés. Un ruban plein et plus fin se lit plus vite.

À faire : reculer et relever la caméra virtuelle (voir environ 2 fois plus loin devant), réduire la voiture du conducteur, assombrir la chaussée par rapport aux trottoirs, mettre les véhicules détectés en gris plus foncé et les éléments importants (freinage, piéton) en couleur. De nuit, utiliser une voiture sombre avec un contour.

## 5. Les textes sont trop petits pour être lus en conduisant
Pastilles « Caméra active », « Le feu est passé au vert », « Zone de danger · 2 km », sous-titres des signalements : tout cela est écrit autour de 11 à 12 pt. Le téléphone est sur un support, à environ 60–70 cm. En conduisant, seuls la distance, la vitesse et l'heure d'arrivée sont lisibles. Les recommandations courantes sur l'interface en voiture demandent des textes courts, lisibles en moins de 2 secondes d'un coup d'œil.
À faire : en roulant, aucun texte sous ~16 pt, au plus 3 ou 4 mots par message, une icône d'abord et les détails seulement à l'arrêt.

## 6. Deux langages visuels différents
La maquette iOS (tons chauds, arbres, voitures claires, voiture du conducteur noire) et la maquette Android (gris, sans arbres, voiture blanche) ne semblent pas venir de la même app. Les composants natifs peuvent différer (Liquid Glass ou Material 3), mais **la scène 3D doit être la même** : c'est l'identité de Zelo.
À faire : figer une seule direction pour la scène 3D (palette, voiture du conducteur, caméra virtuelle) dans un petit document de design.

## 7. Des écrans manquent
Le parcours commence au premier lancement et passe directement « en roulant ». Il manque :
- l'**accueil** : chercher une destination, les trajets récents, le choix d'itinéraire. C'est le premier écran vu à chaque utilisation, et il n'est pas dessiné ;
- l'**arrivée** : se garer, la fin de trajet ;
- les **états dégradés** du point 1 ;
- le **refus de la caméra**, où l'app doit rester un GPS correct ;
- le **phone + Android Auto ensemble** : sur la Polo, le téléphone filme sur son support pendant que l'écran de la voiture affiche la vue. Que montre alors le téléphone ? Probablement rien, ou un écran noir pour limiter la chauffe ;
- le **rond-point à plusieurs voies**, le cas le plus difficile du guidage et le plus démonstratif.

## 8. Des détails qui comptent
- **« Terminer »** est un gros bouton atteignable en roulant : un appui accidentel arrête la navigation. Il faut un appui long, ou une confirmation à l'arrêt seulement.
- **Le partage activé par défaut** au premier lancement : vérifier que c'est compatible avec la « protection des données par défaut » du RGPD (art. 25). Je ne suis pas juriste. Les événements sont anonymes, mais le choix par défaut sera questionné par les profils cyber du jury.
- **Le réglage du support** est bien pensé (horizon, capot, coches). Ajouter une vérification automatique en roulant (« support bougé, recalibre à l'arrêt ») qui rejoint le point 1.
- **L'écran « Vie privée »** est excellent (« 0 image envoyée, 14 événements », dernier envoi affiché en JSON). C'est l'écran le plus fort pour le jury, à garder tel quel.
- **La fiche borne iOS** (opérateur « libre », caméra « bloquée », et l'explication de l'écart) est le meilleur exemple dans les maquettes de « montrer d'où vient l'information ». C'est le modèle à généraliser au point 1.

## Priorités
1. États « vu / réduit / estimé » (point 1) : sans eux, la promesse du projet n'est pas visible.
2. La voie dans le bandeau et l'alerte qui ne cache pas la manœuvre (points 2 et 3).
3. Caméra virtuelle, contraste et tailles de texte (points 4 et 5).
4. Les écrans manquants, en commençant par l'accueil et le rond-point (point 7).
