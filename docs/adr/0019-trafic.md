# 0019. Trafic : les données publiques maintenant, les vitesses des utilisateurs plus tard

Statut : Proposée
Date : 2026-11-30

## Contexte

Face à Waze, le trafic en direct est le seul point où Zelo perd clairement : dans le jury simulé de la revue de l'accueil (`docs/maquettes/accueil.html`), les fidèles de Waze, les VTC et les livreurs restent sur Waze pour cette seule raison. Waze et Google calculent le trafic à partir des vitesses envoyées par des millions de téléphones. Avec quelques dizaines d'utilisateurs à Reims, une rue ne serait mesurée que de temps en temps : la méthode ne marche qu'à partir de plusieurs voitures par tronçon toutes les quelques minutes.

Deux choses existent déjà :
- **Valhalla**, notre moteur d'itinéraires ([0009](0009-itineraires-valhalla.md)), prend en charge le trafic en direct et le trafic habituel dans toutes ses API, sauf le calcul multimodal ([documentation](https://valhalla.github.io/valhalla/mjolnir/historical_traffic)). Il lit des vitesses par tronçon dans un fichier `traffic.tar` qu'on peut mettre à jour sans le redémarrer.
- **Bison Futé** publie en open data l'état de circulation en temps réel du réseau national non concédé : vitesses moyennes et débits par station de comptage (`qtvDir.xml`), état du trafic autour des grandes agglomérations (Traficolor), et le référentiel des stations (`refDir.csv`), au format DATEX II, sous licence ouverte ([jeu de données](https://www.data.gouv.fr/datasets/626113a9e7a3010e25422e7f)). Il ne couvre ni les autoroutes concédées (A4) ni les rues de Reims.

L'API collecte déjà les fermetures de DiaLog (`internal/closure`), les prix des carburants, les bornes IRVE statiques et dynamiques, et la vigilance météo. Il ne lui manque que le trafic.

## Décision

1. **Maintenant : le trafic du réseau national.** Un paquet `internal/traffic` lit les vitesses DATEX II de Bison Futé toutes les 6 minutes, les rattache aux tronçons Valhalla des routes concernées (recalage par `trace_attributes`, comme la mémoire de la route) et les écrit dans `traffic.tar`. Les itinéraires tiennent alors compte des ralentissements sur ces axes, et l'app les colore sur le trajet.
2. **L'app dit d'où vient le trafic.** Trafic affiché seulement là où une mesure existe, avec son âge ; ailleurs, aucune couleur (jamais de « fluide » inventé).
3. **Plus tard : les vitesses des utilisateurs**, quand il y aura assez de voitures. Règles fixées dès maintenant :
   - le téléphone envoie une vitesse moyenne par tronçon, jamais un trajet ni une position brute ;
   - le serveur ne garde que des moyennes par tronçon et par tranche de 5 minutes, et n'affiche un tronçon que si au moins 5 voitures différentes y sont passées ;
   - les identifiants des téléphones changent chaque jour, pour qu'un trajet ne puisse pas être reconstitué ;
   - envoi désactivé par défaut, activé par l'utilisateur (RGPD, art. 25 ; voir #152).

## Conséquences

- Zelo a un premier trafic réel sans attendre de base d'utilisateurs, et la chaîne complète (collecte, recalage, Valhalla, affichage) est en place le jour où les vitesses des utilisateurs arrivent.
- Le volet « plus tard » est un vrai chantier pour les profils cyber : anonymisation, seuil de 5 voitures, résistance aux fausses vitesses envoyées en masse.
- La couverture autour de Reims reste à mesurer avec `refDir.csv` (#170) : si peu de stations couvrent la RN31 et l'A34, l'apport sera limité aux grands axes.
- À surveiller : la fraîcheur du flux Bison Futé (servi en HTTP, sans garantie de disponibilité) ; si le flux manque, l'app retombe sur les temps de parcours sans trafic, et le dit.
