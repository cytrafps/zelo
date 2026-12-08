# Jury simulé : stationnement en voirie (#163)

Simulation : 1 000 profils de `jury-profils.md`, notes estimées, pas un vrai panel.

## Sources des règles

- Payant lun.–sam. 9–12 h et 14–19 h ; gratuit 12–14 h, 19–9 h, dimanche et fériés.
- Durée max : 2 h 15 en orange et rouge, 5 h 15 en verte. FPS 25 € (y compris dépassement).
- 15 min offertes une fois par jour et par véhicule.
- Grille Ville de Reims du 2 avril 2024, reprise par reims.cc (pages Ville mises à jour en 2026). PDF officiel non lu : montants à revérifier avant la mise en prod.
- Inconnu : le temps payé avant midi reprend-il à 14 h ? Zelo prend l'heure de fin du ticket, sans recalculer.

## V1 : 8,6

- Texte très grand : « 2 h 15 » coupé en fin de ligne. Corrigé (espaces insécables).
- « Pas de ticket » ambigu : le cas des 15 min offertes n'avait pas d'action.
- Titre de notification en `h3` sans `h2` : ordre des titres invalide (axe). Corrigé.

## V2 : 9,3

- Bouton secondaire « Juste 15 min, offertes » : alerte à +10 min, sans ticket.
- Restes : fond de carte repris de l'aperçu (voiture en mouvement), sans effet sur le code.
