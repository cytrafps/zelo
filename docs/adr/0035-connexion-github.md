# 0035. Se connecter au tableau de bord avec un compte GitHub

Statut : Proposée
Date : 2026-12-24

## Contexte

L'administration s'ouvre avec un jeton par personne ([0033](0033-administration.md)) : il se crée à la main, se copie, et ne se ferme pas. La maquette validée du [tableau de bord](../maquettes/admin.html) prévoit « Continuer avec GitHub », le nom de la personne connectée et le dernier passage de chacun. Toute l'équipe a déjà un compte GitHub. La page sera hébergée hors du serveur ([0034](0034-etat-de-zelo.md)), donc sur une autre adresse que l'API.

## Décision

1. **L'API fait la connexion** (OAuth de GitHub, avec PKCE), sans bibliothèque de plus. Elle ne demande aucune permission : elle lit le numéro du compte, puis oublie le jeton de GitHub.
2. **L'équipe est une liste de numéros de compte** (`ADMIN_TEAM`, « Luka:numéro »). Un pseudo se change, et quelqu'un d'autre peut alors le reprendre ; le numéro, jamais. La liste est relue à chaque requête : retirer quelqu'un ferme aussi ses connexions en cours.
3. **La connexion tient dans un cookie que la page ne peut pas lire** (`__Host-`, `HttpOnly`, `SameSite=Strict`), pendant 7 jours. La base n'en garde que l'empreinte (`admin_session`) : une sauvegarde volée n'ouvre rien. « Se déconnecter » ferme la connexion côté serveur, pas seulement le cookie.
4. **Une seule page peut lire et agir**, celle d'`ADMIN_URL`. Un navigateur joint aussi le cookie aux requêtes d'un sous-domaine voisin : leurs actions sont refusées (`http.CrossOriginProtection`, bibliothèque standard) et leurs lectures, bloquées par le navigateur.

## Conséquences

- La page doit être sur un sous-domaine de `skadetweaks.com`, comme l'API. Sur `vercel.app` ou `github.io`, le cookie viendrait d'un autre site et ne partirait pas.
- Sans `GITHUB_CLIENT_ID`, rien ne change : les jetons restent la seule entrée. Ils partiront une fois la page en ligne.
- GitHub en panne empêche une nouvelle connexion, pas celles déjà ouvertes.
- Un compte refusé laisse son numéro dans les journaux de l'API : c'est celui à ajouter pour faire entrer la personne.
- Changer l'équipe demande encore de redémarrer l'API.
- Le dernier passage se garde 60 jours après la fin de la connexion.
