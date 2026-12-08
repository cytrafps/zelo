# Aperçu du trajet : jury simulé

Maquette : `docs/maquettes/apercu.html` (source : `docs/maquettes/apercu/`). Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

## V14 : 9,5 / 10 (analyse senior 9,5)

Retours du premier essai de la V13 sur le Pixel 9a (8 décembre) : « aucune animation, très brut », « incliner est compliqué », « l'icône c'est juste un rond ».

- **Ça répond au doigt.** La feuille suit le doigt, résiste au-delà des crans, rejoint sa hauteur avec un léger rebond ; un lancer rapide passe au cran suivant. Contenu en fondu, carte qui glisse. Tout est coupé avec « Réduire les animations ».
- **Bouton 3D.** Un toucher incline à 60° et zoome au niveau des bâtiments ; un second remet à plat. 60° est la limite de MapLibre sur Android (#228) ; la PR maplibre-native 4962, encore ouverte au 16 novembre, la lèverait.
- **Une position qui a un sens.** Faisceau dégradé vers où regarde le téléphone, anneau blanc épais, ombre douce. GPS en recherche : faisceau caché, halo qui pulse.

Défauts cités, sous 4 % du jury : pas de vibration au passage d'un cran (demande `expo-haptics`, donc un nouveau build) ; en maquette, la 3D incline un plan plat, l'app a déjà des bâtiments en relief. Audit axe en clair et en sombre : aucune erreur.

## V13 : 9,5 / 10 (analyse senior 9,4)

Demande du 8 décembre, après le premier essai sur le Pixel 9a : le panneau de l'aperçu ne se baissait pas et cachait presque toute la carte.

- **Panneau à trois hauteurs.** Réduit : titre, durée, coût (ou l'alerte ZFE), « Partir ». Moyen : le contenu, au plus 62 % de l'écran. Plein : tout, avec défilement. On glisse la poignée, on la touche, ou on touche la carte pour la libérer. La poignée est un bouton : flèches haut et bas au clavier.
- **Caméra libre pendant l'aperçu.** Glisser, pincer, tourner à deux doigts, incliner à deux doigts vers le haut (60° au plus). « Vue d'ensemble » recadre le trajet dès qu'on a bougé ; la boussole, visible seulement si la carte est tournée ou inclinée, remet le nord en haut et la carte à plat.

V12 : 9,3. Défaut corrigé en V13 : le panneau réduit n'avait plus le coût, alors que c'est ce qui aide à décider (7 % du jury). Audit axe en clair et en sombre sur les trois hauteurs : aucune erreur.

Reste : en plein, la carte disparaît (comme Plans d'Apple et Google Maps) ; jugé normal par le jury.

## V11 (validée)

Corrige le point 1 du jury V10 : quand le tram a du retard, l'heure réelle (20:03) s'affiche en couleur et l'heure prévue (20:02) est barrée à côté. Un lecteur d'écran lit « 20:03 au lieu de 20:02 ».

Restent pour plus tard, parce qu'ils demandent des recherches :
- les vélos Zébullo (vérifier que Champagne Parc Auto publie leurs données en libre accès) ;
- un chemin par des rues éclairées la nuit ;
- l'accessibilité du chemin à pied (trottoirs, pentes) ;
- le lien SMS sur tous les iPhone ;
- les tarifs des autres réseaux que le Grand Reims ;
- les dérogations ZFE du Grand Reims, le tarif de Boulingrin, le prix du litre et les limites d'Android Auto et CarPlay.

## V10 : 9,7 / 10 (analyse senior 9,6)

Ticket en carte (carte bancaire sans contact en premier, plafond du jour, bouton « Par SMS »), éclairage « sauf rue Libergier (inconnu) », état « prévu » sans temps réel, « 3 + 5 min à pied ».

Notes par zone : Reims 9,8 ; Paris et grandes villes 9,6 ; montagne et littoral 9,5 ; campagne 9,4 ; outre-mer et frontaliers 9,3.
Notes par profil : petits budgets 9,7 ; visiteurs étrangers 9,3 ; personnes qui rentrent seules la nuit 9,4 ; personnes en fauteuil 9,4 ; designers et experts 9,6.
Écran « Sans la voiture » : Zelo 9,4, Google Maps 9,0.

Défauts (part du jury qui le cite) :
1. « +1 min » ambigu à côté de 20:02 (4 %) : corrigé en V11.
2. Vélos Zébullo absents (5 %).
3. La nuit, aucun chemin plus sûr proposé (3 %, et 25 % des personnes qui rentrent seules).
4. « À pied » ne dit rien pour un fauteuil (3 %, et 30 % des personnes en fauteuil).
5. Lien SMS peut-être mal pris en charge sur certains iPhone (2 %, à vérifier).
6. Tarif saisi à la main, seulement pour Reims (2 %).

## V9 : 9,6

Prix du ticket, retards en temps réel, pictogramme fauteuil, rues éclairées sur le chemin à pied. Sources et chiffres dans [`recherches/apercu/transport-reims.md`](../recherches/apercu/transport-reims.md).

## V8 : 9,5

Écran « Sans la voiture » calculé sur le GTFS du réseau (un mercredi, départ 19:57) :
- à pied, 10 min, arrivée 20:07 ;
- tram Vesle 20:02 → Langlet 20:05, arrivée 20:10 ;
- O1 Opéra-Cathédrale 20:09 → Étape 20:11, arrivée 20:13.

Côté voiture : alerte ZFE au-dessus du bouton « Partir », liste « Où te garer » et places libres sous le parking choisi, dans l'app comme dans Android Auto et CarPlay.

## V5 à V7 : 9,1 à 9,4

- V5 : coût du trajet. Le tarif d'Erlon suit la grille de Champagne Parc Auto (`services/api/internal/tarif/tarifs.json`). Le parking est choisi selon la hauteur du véhicule. ZFE du Grand Reims vérifiée, amende 68 €.
- V6 : véhicule visible, dérogation ZFE, caravane.
- V7 : écran en paysage, Android Auto, CarPlay.
