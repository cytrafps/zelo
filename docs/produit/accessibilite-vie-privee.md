# Accessibilité et vie privée

Choix de design retenus pour toute l'app (décembre 2026). Maquettes : [`reglages.html`](../maquettes/reglages.html), et les états « très grand texte » et « signal visuel » de l'accueil, du guidage et de l'arrivée.

## Vie privée

- **Autorisations au moment où elles servent.** La position est demandée au premier « Partir », jamais au lancement ; « pendant l'utilisation » suffit, car le guidage garde Zelo ouvert jusqu'à la place. La position « toujours » n'est proposée qu'une fois, après un trajet fait sans Zelo où la place n'a pas pu être notée.
- **Position refusée :** la recherche, les prix et les parkings restent utilisables ; une seule ligne propose de réactiver.
- **Sur le téléphone seulement :** voiture garée (place, niveau, photo), mémoire de la route, recherches, profil d'accessibilité ([ADR 0005](../adr/0005-voiture-sur-le-telephone.md)).
- **Partagé sans nom, désactivé par défaut :** aide au trafic ([ADR 0019](../adr/0019-trafic.md)) et repérages de la caméra ([ADR 0013](../adr/0013-vision-embarquee.md)), sans vidéo, photo ni trajet. Les signalements partent un par un, sans compte ([ADR 0007](../adr/0007-signalements-sans-compte.md)). RGPD, art. 25 : protection des données par défaut.
- **Tout effacer** efface tout : il n'y a ni compte ni copie sur nos serveurs.
- **Niveau du parking :** le baromètre ne demande aucune autorisation sur Android ; sur iOS, l'altitude relative passe par « Mouvements et forme ».

## Accessibilité

- **Profil à l'arrivée :** standard, fauteuil roulant (places adaptées, chemins sans marche), marche difficile (parking le plus proche). Avec la carte mobilité inclusion : stationnement gratuit dans la rue. Ces données décrivent un handicap (RGPD, art. 9) : elles restent sur le téléphone, ne sont jamais demandées à l'installation et sont désactivées par défaut.
- **Malvoyants :** consignes vocales détaillées ; le texte suit la taille choisie dans le téléphone, jusqu'au très grand texte, et la mise en page passe sur plusieurs lignes au lieu de couper.
- **Sourds et malentendants :** signal visuel avant chaque manœuvre (le bandeau s'allume, la distance grossit ; bleu clair la nuit pour ne pas éblouir). Pas de vibration : elle ne se sent pas sur un téléphone posé sur son support. Sur Android Auto et CarPlay, c'est la voiture qui dessine la manœuvre.
- **Réglages du téléphone respectés, sans doublon :** taille du texte, contraste, réduction des animations.
- **Règles vérifiées sur toutes les maquettes du trajet :** contraste WCAG 2.1 AA, zones d'appui d'au moins 44 px, texte d'au moins 11 px, nom et état annoncés pour chaque commande (contrôle axe-core sans défaut, tous états compris).

## À vérifier dans l'app

- Essai réel avec TalkBack (Pixel 9a) et VoiceOver.
- Limiter l'agrandissement du bandeau de guidage (`maxFontSizeMultiplier`) pour qu'il ne cache pas la route.
- Détection du niveau par baromètre : essai dans un escalier, puis au parking Erlon.
