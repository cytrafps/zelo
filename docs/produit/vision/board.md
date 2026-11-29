# Board — « Zelo voit la route »

**Vote : 3 FUND IF, 0 PASS. Moyenne 5,3/10** (Offres 6, Monopole 5, Produit 5). La V2 avait obtenu 5/10.

La caméra ne fait pas monter la note de beaucoup. Elle change en revanche la nature des risques : la question n'est plus « personne ne l'utilisera », mais « est-ce que ça tient sur un téléphone, et est-ce que quatre voitures suffisent ».

## Risques soulevés par plus d'un membre

1. **Aucune preuve que ça tient sur un téléphone** (les 3) : chauffe, batterie, cadence, nuit, support qui tremble. Le Produit ajoute le recalage : une voiture détectée qui flotte à côté de la chaussée transforme le « waouh » en bug.
2. **Cinq choses au lieu d'une** (les 3) : vue 3D, dashcam, capteur passif, moteur de confiance et socle V1. On risque de passer de « trop petit » à « dispersé, rien n'est fini ».
3. **La densité nécessaire est inconnue** (les 3). Combien de passages par rue et par heure pour qu'une place détectée soit encore libre à l'arrivée ? Les quatre voitures y arrivent-elles sur un quartier ? La caméra supprime l'effort de signaler, pas le besoin d'avoir des conducteurs.
4. **La dashcam est la couche la moins défendable** (les 3). Nexar et Navmii la font déjà. Elle n'apporte rien au moment fort de la démo.
5. **La démo en direct peut caler** (Offres, Produit). Il faut un trajet de référence rejouable.

## Désaccords, gardés

- **Quel est le cœur ?**
  - Monopole : le **capteur passif**, c'est-à-dire la vérification des bornes et des places. C'est la seule pièce sans concurrent relevé, et la vue 3D n'en est que l'interface.
  - Produit : la **vue 3D en direct**, plus une seule information utile qui en découle. C'est elle que le jury retient sans explication.
  - Offres : les deux ensemble, la vue façon Tesla alimentant le moteur de confiance.
- **La dashcam.** Offres l'accepte comme bonus. Produit la sort du périmètre.
- **La défense contre une copie.** Pour Monopole, rien n'empêche Roole ou Nexar d'ajouter la détection de places en six mois. Offres et Produit jugent qu'un projet d'école n'a pas besoin de cette défense pour réussir sa soutenance.

## Conditions à cocher

- [ ] **Fixer par écrit, avant le test, les seuils du Pixel 9a** :
  - images par seconde, température et autonomie sur 1 h de route en charge ;
  - précision de jour et de nuit pour une voiture, une place libre et une borne occupée ;
  - recalage des objets détectés dans la 3D.
  Si les seuils ne sont pas atteints, on arrête la caméra et on revient au moteur de confiance sans caméra.
- [ ] **Écrire une seule chose, en une phrase sans virgule.** Tout le reste passe en arrière-plan ou sort.
- [ ] **Dashcam : la passer en bonus, ou la couper.**
- [ ] **Chiffrer la densité nécessaire** et choisir un périmètre où quatre voitures l'atteignent vraiment (un quartier, ou les bornes de Reims).
- [ ] **Écrire le storyboard de la démo minute par minute** avant de coder, avec un plan B rejoué à partir d'un vrai trajet enregistré, prêt dès l'alpha de mai.
- [ ] **Concevoir l'écran d'erreur** pour une détection ou une position incertaine.
- [ ] **Obtenir du prof une validation écrite** de cette direction avant de construire.
- [ ] **Écrire un plan de distribution** pour les 100 premiers utilisateurs rémois, et nommer la défense contre une copie : historique local des données, modèle mesurablement meilleur, ou partenariat avec la ville.

## La version la plus forte que le board voit

Ce n'est pas tout à fait ce qui a été présenté. Zelo devient **la caméra qui vérifie la ville pendant que tu roules**. En passant devant une borne, une place ou un panneau, le téléphone constate leur état sans aucun geste. La maquette 3D montre en direct ce qu'il a vu, et l'information arrive aux autres conducteurs avec son âge et sa fiabilité.

Pour la démo :
- la vue façon Tesla est le moment qui accroche le jury ;
- le chiffre mesuré sur les quatre voitures (« x bornes bloquées détectées, y places confirmées, en z minutes ») est la preuve.

La dashcam, que le porteur aime beaucoup, ne fait pas partie de ce cœur. Elle ne revient que si le test sur téléphone laisse de la marge et que le cœur est fini.

Prochaine étape : founder-competitors sur la couche caméra, puis l'offre et le plan du test.
