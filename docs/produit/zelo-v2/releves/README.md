# Relevés terrain des bornes de Reims (#159)

Le but : mesurer quelle part des statuts officiels des bornes de Reims est fausse, avant de construire la solution. C'est le premier chiffre du rapport et l'objectif 1 du livrable 1. Si cette part est faible, l'angle « statuts vérifiés » ne tient pas, et on le dira.

## Les 20 bornes

La liste est dans [`bornes.csv`](bornes.csv). Elle a été tirée le 9 décembre 2026 des deux fichiers consolidés de transport.data.gouv.fr (IRVE statique et dynamique), qui sont aussi ceux que lit l'API.

- Reims compte 68 stations dans l'IRVE statique. **39** ont un statut dynamique, et 28 de celles-là sont en accès libre.
- **16 stations** ont un statut à jour (moins de 24 h) et couvrent 11 opérateurs.
- **2 stations Electra** sont marquées « accès réservé » dans l'IRVE alors qu'elles sont ouvertes au public : c'est déjà une erreur de données à noter.
- **3 stations** ont un statut figé depuis août ou octobre 2026. On vérifie sur place ce que vaut un statut qui ne bouge plus.
- Elles sont toutes entre 1,0 et 4,3 km de la place d'Erlon. Le centre-ville n'a aucune borne avec un statut dynamique : c'est un constat en soi.

## Le protocole

- **Quand** : 7 jours de suite, 2 passages par jour. Le matin entre 8 h et 10 h, et le soir entre 17 h et 19 h, aux heures où on recharge le plus.
- **Ordre de passage** : 1, 2, 3, 5, 6, 8, 10, 18, 19, 20, 7, 9, 15, 4, 11, 12, 13, 14, 17, 16. Cet ordre suit à chaque fois la borne la plus proche. Le tour fait 23 km à vol d'oiseau, donc un peu plus par la route. Quand on est deux, l'un prend les dix premières bornes de cet ordre et l'autre les dix suivantes.
- **Sur place, pour chaque station**, on compte les points de charge dans chaque cas :
  - `libres` : place libre, borne allumée, prise disponible ;
  - `en_charge` : une voiture branchée ;
  - `bloquees` : une voiture garée **sans câble**, ou thermique, sur la place de recharge ;
  - `en_panne` : écran éteint, message d'erreur, câble arraché, ou impossible de lancer une charge.
- **On note l'heure exacte** au moment où on regarde, et on ajoute une photo si quelque chose est bizarre. Pas de plaque ni de visage sur la photo.
- **Sur papier** : la [feuille de tournée](feuille-de-tournee.pdf), une page A4 avec les 20 stations dans l'ordre de passage, à imprimer pour chaque passage. Elle se régénère depuis `feuille-de-tournee.html`.
- **Ensuite**, on saisit une ligne par station dans [`saisie.csv`](saisie.csv). L'heure s'écrit en ISO avec le fuseau, par exemple `2027-01-11T08:42+01:00`.
- Les passages en voiture avec Zelo Mesure (#123) comptent aussi : ils donnent des images pour la détection des bornes bloquées (#164).

On ne relève pas le statut officiel sur place : l'API l'historise déjà à chaque changement, dans `charge_status_history` (ADR 0020). À la fin de la semaine, on exporte l'historique des 20 stations depuis la VM :

```sql
\copy (SELECT p.station_id, h.id, h.state, h.occupancy, h.observed_at
       FROM charge_status_history h JOIN charge_point p ON p.id = h.id
       WHERE p.station_id IN (SELECT unnest(string_to_array(:'stations', ',')))
         AND h.observed_at > now() - interval '40 days'
       ORDER BY h.observed_at) TO 'historique.csv' CSV HEADER
```

Enregistre ce bloc dans `requete.sql`, puis lance-le depuis le dossier `infra/` :

```sh
STATIONS=$(tail -n +2 ../docs/produit/zelo-v2/releves/bornes.csv | cut -d, -f2 | paste -sd,)
sudo docker compose exec -T db psql -U zelo -d zelo -v stations="$STATIONS" -f - < requete.sql
```

## Ce qu'on compte comme faux

On juge à l'échelle de la **station**, car c'est ce que le conducteur voit : est-ce qu'il y aura une place pour lui ?

- **Faux** : la station annonce au moins un point libre, mais aucun n'est utilisable. Le type d'erreur dit pourquoi : occupée, bloquée par une voiture, en panne.
- **Faux** aussi : la station annonce zéro point libre, alors qu'on en voit un.
- **Inconnu** : aucun statut officiel avant l'heure du passage. Ce relevé n'est pas compté.

Le statut officiel retenu est le dernier état connu de chaque point **avant** l'heure du passage, jamais après.

## Le calcul

```sh
node scripts/releves.mjs docs/produit/zelo-v2/releves/saisie.csv historique.csv
```

Le script sort deux tableaux en Markdown, prêts à coller dans `resultats.md` :
- la part de statuts faux, pour l'ensemble et par opérateur, avec un intervalle de confiance à 95 % (méthode de Wilson, qui reste juste avec peu de relevés) ;
- le nombre d'erreurs par type.

Avec 280 relevés (20 stations × 14 passages), l'intervalle sur l'ensemble fait entre ±4 et ±6 points selon la part trouvée. Par opérateur, il reste large : on le dit dans le rapport au lieu de surinterpréter.

Le test du script : `node --test scripts/releves.test.mjs`.
