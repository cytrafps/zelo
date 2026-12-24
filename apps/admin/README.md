# Zelo Admin

Le tableau de bord de l'équipe : voir si Zelo marche, et agir. Maquette : `docs/maquettes/admin.html`. Décisions : ADR 0033 à 0036.

React et Vite, comme `apps/web`. La page est servie par Cloudflare Pages, hors du serveur qu'elle surveille, et parle à l'API avec la connexion GitHub de la personne. Mise en place : `infra/README.md`.

| Fichier | Rôle |
|---|---|
| `src/etat.ts` | Ce qu'il y a à régler, l'état des services, le journal : toute la logique, testée |
| `src/use-zelo.ts` | La lecture toutes les 30 s, et ce qui compte comme une panne |
| `src/sources.ts` | Le nom de chaque collecte. Une collecte ajoutée à l'API s'affiche sans rien changer ici, sous son nom technique |
| `src/vues/` | Un fichier par écran |
| `public/_headers` | La politique de contenu : une nouvelle adresse à joindre s'ajoute là |

```sh
npm install
npm test && npm run build
VITE_API=http://localhost:8080 npm run dev   # http://localhost:5174
```

En local, l'API demande `ADMIN_URL=http://localhost:5174`, `ADMIN_TEAM`, et une application OAuth de GitHub à part, dont le retour est `http://localhost:8080/v1/admin/callback`.

Les textes suivent la règle de l'app : phrases courtes et neutres, sans « tu » ni « vous ».
