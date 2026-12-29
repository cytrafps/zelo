# En route : avis et jury simulé (29 déc. 2026, #345)

Maquette : `docs/maquettes/en-route.html`. Jury = simulation de 1 000 profils, pas un test réel.

## V4 : 16 / 20

La V3 datait d'avant le guidage actuel : autres couleurs, tutoiement, un bouton « Ajouter un arrêt » sans rien derrière. La V4 part de l'app telle qu'elle est et ne montre que ce qui manque.

- **La frise disparaît.** Elle répétait la liste dessous. À la place, une seule ligne verticale, de la voiture au parking : les événements dans l'ordre, la zone de danger sur sa longueur.
- **Pas de troisième bouton** dans la barre du bas : le trajet s'ouvre en la tirant.
- **La barre de distance** entre dans la carte d'alerte existante.
- **La voix** : Complète, Réduite, Alertes seulement, Coupée. « Moins bavarde » était familier.

| Profil | Voix | Note | Tâche et résultat | Avis | Reste ou part |
|---|---|---|---|---|---|
| Conducteur du quotidien, Reims | 240 | 17 | Voir ce qui l'attend : tire la barre, lit la ligne | Comprend sans légende | Reste |
| Débutant | 130 | 15 | Trouver le trajet complet | Ne pense pas à tirer la barre ; touche l'heure, qui l'ouvre aussi | Reste |
| Commercial, 40 000 km par an | 140 | 17 | Réduire la voix | Deux appuis, et le choix est gardé | Reste |
| Fidèle de Waze | 150 | 15 | Couper la voix en vitesse | Un appui suffisait avant, il en faut deux | Reste, râle |
| Sceptique | 90 | 16 | Chercher une promesse exagérée | « Aucun signalement » ne dit pas « route libre » : honnête | Reste |
| Pressé | 100 | 16 | Lire l'alerte en roulant | La barre se lit sans chiffre | Reste |
| Malvoyant, très grand texte | 70 | 15 | Lire le trajet | Tout tient, la ligne aide moins que les distances | Reste |
| Designer exigeant | 80 | 16 | Cohérence | Une seule idée par écran ; les icônes 3D jurent un peu avec la ligne plate | Reste |

Moyenne pondérée : 16,0.

Principal désaccord : le fidèle de Waze veut couper la voix en un appui. Il a raison en roulant : un appui long sur le bouton coupera ou rendra la voix.

## Points à surveiller au moment de coder
1. Les signalements sur le trajet (travaux, bouchon, objet, route fermée) n'ont aujourd'hui aucune alerte pendant le guidage : c'est le plus gros morceau.
2. Trop d'alertes lassent : une seule carte à la fois, accidents et secours d'abord, puis zone de danger, signalement, météo.
3. Le rappel dépend de la fin du Bluetooth, notée par `zelo-auto` ; app fermée, la notification doit partir du module natif.
