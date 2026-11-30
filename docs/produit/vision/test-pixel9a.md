# Test de 2 semaines — la caméra tient-elle sur un téléphone ?

**But.** Décider, avec des chiffres, si on construit Zelo autour de la caméra, ou si on revient au moteur de confiance sans caméra.
**Appareil.** Pixel 9a, posé sur un support de pare-brise, en charge.
**Règle.** Les seuils ci-dessous sont validés par le groupe **avant** le premier essai et ne bougent plus ensuite.

## Les seuils (proposés le 30/11/2026, à valider en groupe)

| Mesure | Seuil pour continuer | Comment on mesure |
|---|---|---|
| Cadence de détection | ≥ 10 images/s, de bout en bout | Compteur dans l'app, médiane sur 30 min |
| Temps d'inférence | ≤ 40 ms par image | Chronométrage du modèle, 95e centile |
| Chauffe | Jamais au-delà de l'état thermique « modéré » d'Android en 45 min, en charge | État thermique du système, enregistré chaque seconde |
| Batterie | Ne baisse pas en charge, ou −15 % par heure au pire | Niveau enregistré chaque minute |
| Voitures de jour (< 25 m) | Précision ≥ 0,85, rappel ≥ 0,80 | 300 images tirées au hasard, annotées à la main |
| Voitures de nuit | Précision ≥ 0,70 | Idem, un trajet de nuit |
| Borne bloquée | 8 passages justes sur 10 | 10 bornes de Reims dont l'état est noté sur place |
| Place libre | Précision ≥ 0,80 sur une rue | Une rue, places comptées à la main au même moment |
| Placement dans la vue 3D | Côté (gauche, devant, droite) et distance à ±3 m pour 90 % des véhicules | Comparaison avec la vidéo |
| Lignes de notre voie, de jour | Deux lignes trouvées et validées ≥ 85 % du temps roulé en visibilité « bonne » ; saut d'une ligne à 10 m ≤ 10 cm (95ᵉ centile) | Colonnes `lignes_pct` et `visibilite` du journal ; saut mesuré en rejouant la vidéo du trajet dans `outils/evaluer_voie.py` |
| Limitations de vitesse | ≥ 85 % des panneaux de limitation croisés affichés avec la bonne valeur ; aucune valeur fausse affichée plus de 2 s | Enregistrement de l'écran du téléphone pendant le trajet : chaque panneau croisé est comparé au badge affiché |
| Couleur des feux | Juste pour ≥ 90 % des feux à moins de 30 m | Même enregistrement de l'écran : chaque feu à moins de 30 m est comparé à son étiquette |
| Visibilité | Niveau juste ≥ 90 % des minutes (jour clair : « bonne » ; nuit sans éclairage, pluie forte : au moins « réduite ») | Colonne `visibilite` du journal, minute par minute, comparée à la vidéo et à la météo |

### La mémoire de la route ([ADR 0018](../../adr/0018-memoire-de-la-route.md))

| Seuil | Valeur | Pourquoi |
|---|---|---|
| **S**, écart maximal | **30 cm** de décalage latéral à 10 m devant la voiture, au 95ᵉ centile | Une voiture de 1,8 m dans une voie de ville de 3 m laisse 60 cm de chaque côté. Avec 30 cm d'erreur au plus, une ligne mémorisée reste du bon côté de la roue : elle ne peut pas faire croire qu'on est dans la voie voisine. |
| **A**, âge maximal | **30 jours** | Assez long pour couvrir les trajets répétés d'un mois (domicile, travail, Soissons), assez court pour qu'un chantier ou un nouveau marquage ne survive pas longtemps. Au-delà, la ligne redevient « estimée ». |
| Mémorisation | Une ligne n'est mémorisée qu'après **2 passages** en visibilité « bonne » qui s'accordent à moins de S | Un seul passage peut être faux (voiture garée sur la ligne, ombre). |

**Comment on mesure S** : par temps clair, on compare la ligne mémorisée lors d'un passage précédent à la ligne vue par la caméra au passage suivant, tous les 10 m. S est tenu si le 95ᵉ centile de l'écart reste sous 30 cm sur l'ensemble des trajets de référence (banc #148).

**Critère d'arrêt** : si S n'est pas tenu, la mémoire de la route n'est pas montrée au jury. On garde l'affichage « vu » ou « estimé », et on revoit le cœur du *pendant*.

### Validation

Les seuils ne bougent plus une fois cochés par les quatre membres. Ils ont été proposés le 30/11/2026, après les premiers essais sur écran filmé du 29/11, et fusionnés avant d'être cochés : ils ne valent qu'une fois les quatre cases cochées, avant le premier vrai trajet de test.

- [ ] Luka
- [ ] Cyber 1
- [ ] Cyber 2
- [ ] Dev

Date de validation : à remplir.

Pour le placement : les objets sont dessinés **autour de notre voiture**, à partir de la géométrie de la caméra, et non à leur position GPS. Comme Tesla, la vue reste juste même quand le GPS dérive de plusieurs mètres.

## Le déroulé

| Jours | Quoi | Qui |
|---|---|---|
| 1–3 | App de capture : vidéo + GPS + accéléromètre + boussole enregistrés ensemble. Trois trajets de référence dans Reims : jour, nuit, et un passage devant les 10 bornes. | Dev + toi |
| 4–7 | Modèle de détection léger (famille YOLO, version « nano », quantifié) intégré dans l'app avec un module natif de caméra. Mesure sur les trajets rejoués, sur le téléphone. | Dev |
| 4–7 | Scripts de mesure : annotation des images tirées au hasard, calcul de précision et de rappel, courbes de chauffe et de batterie. | Toi |
| 4–7 | Floutage des visages et des plaques sur le téléphone : coût en millisecondes par image. | Cyber 1 |
| 8–10 | Essais en conditions réelles, en direct, sur les mêmes parcours. | Tout le monde |
| 11–12 | Annotation, calcul des chiffres. | Toi + cyber 2 |
| 13–14 | Bilan d'une page : chaque seuil atteint ou non, et la décision. | Groupe |

## Les décisions possibles

- **Tous les seuils sont atteints** : la caméra devient le cœur du projet.
- **La cadence ou la chauffe ne passent pas, mais la détection est juste** : mode économe. On ne détecte que près des bornes et de la destination, 5 fois par seconde. Puis on refait les mesures.
- **La détection des bornes bloquées ou des places ne passe pas** : on garde la vue 3D comme moment de démo, et le moteur de confiance repose sur les données ouvertes et la prédiction.
- **Rien ne passe** : retour à Zelo V2, sans caméra.

## Ce que ce test produit en plus

Les trois trajets de référence enregistrés servent directement de **plan B de la démo** : ils se rejouent à l'identique devant le jury. Ils serviront aussi de jeu de test permanent du modèle.
