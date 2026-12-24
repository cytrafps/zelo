# 0036. Servir le tableau de bord hors du serveur, sur Cloudflare Pages

Statut : Proposée
Date : 2026-12-24

## Contexte

Le tableau de bord ([maquette](../maquettes/admin.html)) doit dire « Zelo ne répond plus » : servi par la machine qu'il surveille, il s'éteindrait avec elle ([0034](0034-etat-de-zelo.md)). Il lui faut une adresse sur `skadetweaks.com` ([0035](0035-connexion-github.md)). Ce domaine est déjà chez Cloudflare, qui porte aussi le tunnel vers l'API.

## Décision

1. **`apps/admin`, une page statique** (React et Vite, comme `apps/web`), construite par Cloudflare Pages à chaque fusion qui la touche. Aucun secret : tout passe par l'API, avec la connexion de la personne.
2. **La page lit tout en une fois, toutes les 30 s**, et toutes les 3 s pendant une collecte. Deux appels de suite sans réponse font une panne. Elle distingue le serveur muet, l'API qui ne rend que des erreurs, et l'appareil qui n'a plus Internet.
3. **Elle ne montre que ce qui est mesuré.** Avant le début du suivi, les cases restent vides et les courbes s'arrêtent : ni bon, ni mauvais, ni zéro.
4. **Une politique de contenu stricte** (`public/_headers`) : aucun script d'ailleurs, et trois adresses joignables seulement, l'API, les tuiles de la carte et l'IGN pour les noms de rues.

## Conséquences

- Si Cloudflare tombe, la page et le tunnel de l'API tombent ensemble. Restent les alertes Discord, que le serveur envoie lui-même.
- Le lieu d'une interdiction préfectorale ne sort pas de Zelo avec précision : sa commune est demandée à l'IGN avec une position arrondie à 1 km. Un signalement, déjà public, est situé à la rue.
- « Annuler » un retrait se fait dans la page, qui attend 7 s avant d'appeler l'API. Fermer l'onglet pendant ce délai fait partir le retrait.
- La carte des routes n'a pas de bouton « Relancer » : c'est la CI qui la construit.
- La règle de la loi (2 km en ville, 10 km ailleurs) est rappelée à l'écran, mais c'est l'API qui la fait respecter.
- Les jetons d'`ADMIN_TOKEN` pourront partir quand la connexion GitHub aura servi une fois en production.
