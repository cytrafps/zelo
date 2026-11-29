# 0016. Pluie, nuit, neige, brouillard : la caméra dit ce qu'elle voit, la météo et la carte complètent

Statut : Proposée
Date : 2026-11-29

## Contexte

Le téléphone voit comme le conducteur : mal de nuit hors des phares, sous la pluie (reflets, gouttes), dans la neige (lignes couvertes) et dans le brouillard (portée réduite). Aucune caméra seule ne règle ces cas ; une vue 3D qui afficherait alors des lignes inventées serait pire que pas de vue du tout. Le projet a déjà, côté serveur, Open-Meteo (`services/api/internal/weather`, modèles Météo-France), Overpass et Valhalla auto-hébergé sur le graphe OpenStreetMap ([0009](0009-itineraires-valhalla.md), [0012](0012-couverture-par-departement.md)).

## Décision

1. **Le téléphone juge lui-même ce qu'il voit** et c'est ce jugement qui décide de l'affichage : luminosité, contraste et netteté de l'image, part des lignes validées (`Visibilite.kt`, app de mesure). Trois niveaux : bonne, réduite (avec la raison), faible. Moins on voit, plus les lignes s'effacent ; au niveau faible, la vue 3D n'affiche plus de lignes.
2. **La météo explique, elle ne décide pas.** L'API étend son client Open-Meteo au code météo, à la visibilité et au jour ou à la nuit au point du téléphone, avec un cache par maille. Le téléphone ne l'appelle jamais directement : la limite gratuite d'Open-Meteo (10 000 appels par jour) vaut pour toute l'application, et la position reste à notre serveur.
3. **La carte donne la forme de la route quand les lignes disparaissent.** L'API relaie la mise en correspondance de Valhalla (`trace_attributes`) : nombre de voies, classe de route et tracé à la position du téléphone. La vue 3D les affiche comme « estimés », jamais comme vus. Pas d'Overpass public pour ça : ses règles d'usage visent une application qui l'interroge régulièrement à moins de 100 requêtes par jour.
4. **Le lever et le coucher du soleil se calculent sur le téléphone** (position du soleil d'après la date et le GPS) : pas d'API pour une formule.
5. **Les modèles apprennent les conditions difficiles.** YOLO est réentraîné et comparé sur BDD100K, qui étiquette la météo et le moment de la journée ; TwinLiteNet en vient déjà. Évaluation sur les trajets de référence filmés à Reims (#123).

## Conséquences

- La démonstration peut montrer, chiffres à l'appui, que le système connaît ses limites, plutôt que de les cacher.
- Les seuils de visibilité sont des seuils de départ, mesurés sur des images simulées : à recaler sur de vrais trajets de nuit et sous la pluie.
- BDD100K est sous licence de recherche, non commerciale : valable pour le projet d'école, à revoir si Zelo devenait un produit.
- Plus il fait mauvais, plus le réseau compte : les événements confirmés par une 2ᵉ voiture prennent le relais de la caméra au-delà de sa portée.
