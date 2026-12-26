# À propos : jury simulé

Maquette : `docs/maquettes/apropos.html` (#363). Le jury est une **simulation** : 1 000 personas fictives jugées par Claude, voir [`jury-profils.md`](jury-profils.md).

## V2 : 17,5 / 20

La V1 (#382) n'était jamais passée devant le jury. Notée telle quelle : 14 / 20. Défauts relevés :
1. L'écran Réglages ne correspondait plus à l'app (« Ton véhicule », pas de « Maison et Travail » ni de « Quand partir »), et tutoyait alors que les textes de l'app sont neutres depuis #442.
2. Les sous-titres alignaient des points médians (« Ministère de l’Économie · Licence Ouverte · il y a 6 min »), interdits dans l'app par le test des textes.
3. La fiche d'une source expliquait « ce qu'il n'en tire pas » : un texte qui ne sert à aucune décision.
4. Dans une première V2, l'âge des données à droite de chaque ligne (« 6 min », « ce matin ») ne disait pas de quoi il s'agissait (11 % ne le comprenaient pas).

V2 :
- Réglages repris de l'app réelle, avec « À propos » en dernière section.
- Une ligne par source : la donnée en gros, « producteur, licence » en petit, sans point médian ni âge.
- La fiche garde trois lignes : « Utilisé pour », « Mis à jour » (la date exigée par la Licence Ouverte) et « Source et licence », puis « Voir la source ».
- Version et « Projet annuel, ESGI Reims » sur deux lignes.

Par profil : client idéal 17,5 · débutant 17 · expert 18 · fidèle Waze 17 · sceptique 18,5 · pressé 17 · malvoyant 17,5 · designer 17,5. Le sceptique est le plus conquis : chaque donnée dit d'où elle vient. Reste un souhait (5 %) : voir aussi la date de mise à jour dans la liste ; refusé pour garder la liste lisible, la fiche la donne en un appui.
