# Routes parcourues : jury simulé

Maquette : `docs/maquettes/routes.html` (#460). Idée de Luka, 26/12/2026. Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

## V1 : 17 / 20

Première version (15 / 20), défauts :
1. Vue France : les carrés découverts étaient blancs sur une brume gris clair. À cette échelle, un carré de 10 km fait 3 px : on ne voyait que les traits des routes, pas ce qui était « découvert » (14 %).
2. Le chiffre ne se reliait à rien sur la carte : « 23 départements » sans les voir (8 %).

Corrigé :
- les carrés découverts sont teintés de bleu, dans les deux thèmes ;
- les départements traversés sont légèrement éclaircis sur la vue France ;
- les routes sont plus fines à cette échelle, plus épaisses sur un département.

Choix tenus :
- **Carrés de 10 km**, pas de pourcentage des routes : 1 500 km de routes couvrent 3,3 % des carrés de France, contre un pour mille au kilomètre près. Le chiffre reste motivant et le relevé plus grossier, donc moins sensible.
- **Sans date ni heure** : la carte montre où, jamais quand.
- **Éteint au premier lancement**, sur le téléphone seulement, effaçable d'un appui dans Vie privée.
- Départements triés par kilomètres ; pas de part pour ceux de moins de 10 carrés (Paris, Seine-Saint-Denis).

Par profil : client idéal 17,5 · débutant 17 · expert 16,5 · fidèle d'un concurrent 16,5 · sceptique 17,5 · pressé 17 · malvoyant 16,5 · designer 17,5.
- Le sceptique est rassuré par l'interrupteur éteint et l'absence de dates.
- Le fidèle de Fog of World regrette la précision : des traces au mètre près et non des carrés de 10 km. Refusé : c'est justement ce qui rend le relevé peu sensible. Le tracé des routes reste précis.
- Souhait (6 %) : partager sa carte en image. Hors périmètre ; à décider avec la vie privée, car une image peut montrer le domicile.
