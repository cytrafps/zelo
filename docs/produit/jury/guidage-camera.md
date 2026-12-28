# Guidage avec la caméra : avis et jury simulé (28 déc. 2026, #129)

Maquette : `docs/maquettes/guidage-camera.html`. Jury = simulation de 1 000 profils, pas un test réel.

## V1 : 15 / 20

Le guidage V5 garde tout (bandeau, vitesse, limitation, heure à la porte, parking) aux mêmes places ; seul le fond change : au lieu de la carte, la scène 3D de la vision (vue Filament du module `zelo-vision`), avec le trajet bleu dans la voie et les flèches au sol. Cinq états : en ville, à 30 m du virage (caméra plus basse, virage visible), au feu rouge (le feu passe au rouge dans la scène, rien d'autre), premier réglage (carte sous le bandeau, lignes absentes tant que l'auto-réglage n'est pas calé), caméra masquée (scène grise, retour à la carte).

Choix délibéré : **aucune alerte tirée de la caméra** (collision, piéton, angle mort). Les distances restent approximatives sans réglage du support ; une alerte manquée serait pire qu'aucune alerte.

Concurrents : réalité augmentée de Google Maps (à pied seulement en France) ; navigation augmentée des Mercedes MBUX et Hyundai (intégrée à la voiture, vidéo réelle) ; visualisation Tesla (inspiration : mêmes volumes simples, mais tirée de 8 caméras). Waze et Apple Plans n'ont rien d'équivalent.

| Profil | Voix | Note | Tâche et résultat | Avis | Reste ou part |
|---|---|---|---|---|---|
| Client idéal (conducteur de Reims, curieux) | 220 | 17 | Suivre le virage rue de Vesle : réussi, les flèches au sol et la voiture devant aident à se situer | « On voit que l'app voit la route » | Reste |
| Débutant | 140 | 15 | Repasser à la carte : trouve « Carte » en bas à droite | Ne comprend pas tout de suite pourquoi la scène est grise (caméra masquée), la carte l'explique | Reste |
| Expert de la conduite | 120 | 13 | Juger l'apport réel | « Joli, mais je n'apprends rien de plus que par le pare-brise » | Part vers la carte |
| Fidèle de Waze | 130 | 14 | Comparer au guidage Waze | Préfère voir plus loin que 60 m ; aime la limitation et l'heure à la porte gardées | Hésite |
| Sceptique (vie privée) | 110 | 16 | Chercher ce qui est filmé | Rassuré par « jamais la vidéo » et le point vert du système, voudrait le lire dans l'app une fois | Reste |
| Pressé | 100 | 14 | Lire la consigne en roulant | Bandeau identique, lu sans effort ; la scène bouge plus que la carte | Reste |
| Malvoyant | 80 | 13 | Très grand texte | Bandeau et heure grandissent ; la scène n'apporte rien de lisible | Reste sur la carte |
| Designer exigeant | 100 | 17 | Cohérence avec le guidage V5 | Même langage, volumes propres, nuit réussie ; les bâtiments de nuit trop sombres | Reste |

Moyenne pondérée : 15,0.
- Gardé : le guidage identique d'un mode à l'autre (client idéal, pressé, designer) ; « jamais la vidéo » (sceptique).
- Reproché : n'apprend rien au conducteur que le pare-brise ne montre déjà (expert, fidèle de Waze) ; scène qui bouge plus que la carte (pressé).
- Manque : une raison concrète d'y rester, la voie à prendre lue par la caméra (#151) ou la borne bloquée vue en passant (#164), toutes deux après la soutenance.

Désaccord : le jury reste sur la carte pour conduire ; l'intérêt est surtout la démonstration et la confiance (« Zelo voit »). C'est juste pour le MVP : le mode caméra se défend en soutenance, il deviendra utile avec la consigne de file et la mémoire de la route.

## Restes à faire
1. Une phrase une seule fois, au premier passage en mode caméra : « Seuls les objets vus sont gardés, jamais l'image. »
2. Bâtiments de nuit un cran plus clairs.
3. Brancher la consigne de file (#151) dès qu'elle existe : c'est elle qui donnera une raison de rester en mode caméra.
