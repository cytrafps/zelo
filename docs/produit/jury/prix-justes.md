# Prix justes : jury simulé

Maquette : `docs/maquettes/prix-justes.html` (étude « Autres concurrents de Zelo », changements n° 1 à 4). Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md). Sources vérifiées le 14/12/2026 : flux officiel des prix des carburants (data.gouv.fr), DGCCRF et SignalConso, règlement (UE) 2023/1804 (AFIR), grille Sanef au 1er février 2026.

Le n° 5 de l'étude (zones privées pour la caméra) n'a pas d'écran : la caméra ne partage encore rien. Il est fixé par l'ADR 0029.

## V6 : avis honnête et corrections, 16,5 / 20

Un avis honnête sur la maquette entière (V5) l'a ramenée à 14 / 20 : le 18,5 du jury précédent était trop gentil. Défauts relevés :
1. L'alternative avait deux libellés (« Plutôt Total, à 400 m » / « Préférer 45 avenue de Laon, à 600 m »). Une adresse ne dit pas quelle station, ni si elle est ouverte.
2. Le gris voulait dire « prix anciens » et « station fermée », alors que les prix d'une station fermée sont vrais.
3. La fiche prenait 75 % de l'écran, moitié basse vide, et on ne voyait plus la station sur la carte.
4. L'aperçu : coût sur 3 lignes avec « (tarif 2026) » orphelin, bouton noir au lieu du bleu, « Le moins cher » en bleu lien.
5. Sous-titres sans règle (« Avenue de Laon · 2,1 km » / « Reims, 1,3 km ») et tous les prix en orange sans raison.

V6 corrige les cinq :
- une seule ligne d'état, toujours au même endroit (vaut le détour, ne vaut pas, prix anciens, fermée, carte 24 h/24, places libres) ; seul « Vaut le détour » est vert, seul « Fermée » est rouge ;
- l'alternative s'écrit partout « Aller chez Total, à 400 m » ; Zelo ne propose jamais une station fermée, donc le bouton ne le précise pas ;
- le gris ne veut plus dire que « prix anciens » ;
- la fiche s'ajuste à son contenu, et la carte montre ta position, la station (prix en épingle) et l'alternative ;
- sous-titre « rue · distance » partout, prix en couleur de texte, aperçu remis à plat avec bouton bleu.

Textes revus ensuite, en deux passes, pour retirer les tics de texte généré : plus de « · » ni de « ≈ » dans les phrases, des tournures françaises entières. « Vaut le détour : 2,70 € d’économie sur le plein », « Fermée jusqu’à 7 h », « Prix relevés il y a 12 jours », « Environ 32,90 €, dont 14,60 € de péage », « Avenue de Laon, à 2,1 km », « Signaler une erreur de prix ». Les règles à côté de l'écran passent en liste de définitions, sans intertitres en gras.

Jury simulé V6 : 16,5 / 20. Par profil : client idéal 17,5 · débutant 16 · grand rouleur 15,5 · fidèle Waze 15 · sceptique 15 · pressé 17 · malvoyant 16 · designer 16. Restes : le fidèle Waze ne voit toujours pas de raison de changer d'app pour cette seule fiche, et le sceptique veut la date des prix frais aussi (refusé : elle n'aide pas à décider tant qu'elle a moins de 7 jours).

## V5 : fiche d'une station fermée (#367), 18,5 / 20

Deux états ajoutés à la fiche station, avec les données des horaires déjà servies par l'API (#374) et la même règle que la carte et la liste « Pour ton plein » (#383).

- **Fermée** : « Fermée, ouvre à 7 h » en rouge, prix en gris, pas de verdict. Le bouton principal mène à la station ouverte la plus proche qui vend ton carburant (« Préférer 45 avenue de Laon, à 600 m ») ; « Y aller » passe en second, pour qui part à l'ouverture.
- **La nuit, carte bancaire 24 h/24** : affiché seulement quand d'autres stations autour sont fermées.

V1 (17 / 20), défauts :
1. « Y aller » en bouton plein vers une station fermée : l'écran pousse vers la mauvaise action (9 %).
2. « Automate 24/24 » : un mot de pompiste, compris comme « station automatique sans personnel » ou pas compris (6 %).

V2 corrige les deux. Par profil : petits budgets 19 · 70 ans et plus 18,5 · grands rouleurs 18,5 · designers 18,5 · accessibilité 18 · hors Grand Est 18,5. Reste un souhait (3 %) : l'heure de fermeture d'une station ouverte qui ferme bientôt (« ferme à 20 h »).

## V4 : 18,5 / 20

Corrige les trois défauts de la V3 :
- **« Vaut le détour · 2,70 € de moins sur le plein »** : le gain du conducteur, sans nommer une station qu'il ne voit pas. La station comparée n'apparaît que dans « Plutôt Total, à 400 m ».
- **L'âge une seule fois** : « prix d'il y a 12 jours » dans le sous-titre quand tous les prix ont le même âge.
- **« Plein habituel »** au lieu de « Plein », qui se lisait comme la contenance du réservoir.

Par profil : petits budgets 19 · 70 ans et plus 18,5 · conducteurs électriques 18 · grands rouleurs 18,5 · designers 19 · accessibilité 18,5 · hors Grand Est 18,5.

Restent des souhaits, pas des défauts (part du jury qui le cite) :
1. La distance par la route plutôt qu'à vol d'oiseau majorée de 30 % (4 %). Cela ne change le verdict qu'à la marge, puisqu'il n'apparaît qu'au-delà de 1 € d'écart.
2. Un verdict « vaut le détour » entre deux bornes (3 %). C'est une autre fonction.

## V3 : 18 / 20

Refonte après le retour de Luka : la V2 expliquait trop. Une information par ligne, aucun calcul ni aucune consigne à l'écran. Ce qui ne change pas la décision n'est pas affiché :
- le verdict n'apparaît qu'au-delà de 1 € d'écart ;
- l'âge d'un prix n'apparaît qu'au-delà de 7 jours ;
- la date du péage n'apparaît que quand la grille est périmée.

Les apports de cette refonte :
- « Ne vaut pas le détour » propose la bonne station en second bouton.
- Le plein se règle dans Ton véhicule, plus sur la fiche.

Ce qui plaît : on lit la fiche en deux secondes (44 %) ; « Plutôt Total, à 400 m » donne une action au lieu d'un refus (21 %) ; le prix ancien en gris, sans phrase (14 %) ; plus aucun texte de précaution (11 %).

Défauts (part du jury qui le cite) :
1. « 2,70 € de moins qu'à Total » : quel Total ? Reims en a plusieurs (8 %).
2. « Il y a 12 jours » répété sur chaque ligne (3 %).
3. « Plein » se lit comme la contenance du réservoir (4 %).

## V1 et V2 : 15,5 puis 17,5 / 20

Le fond était juste (verdict en euros, âge par carburant, péage daté, prix sans abonnement), mais la fiche portait le calcul, des consignes (« à vérifier sur place ») et des pieds de page explicatifs. Luka les a jugés inutiles pour le conducteur.
