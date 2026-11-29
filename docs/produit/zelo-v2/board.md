# Board — Zelo V2

**Vote : 3 FUND IF, 0 PASS. Moyenne 5/10** (Offres 5, Monopole 4, Produit 6).

À comparer : successeur de MDT 5,7, capteur Wi-Fi 5, « SCCM libre » 5,3. Zelo n'a pas une meilleure note que les sujets infra. Il a en revanche ce qu'aucun d'eux n'avait : un socle qui tourne déjà. Les trois membres demandent la même chose avant de juger l'idée : savoir si le prof a vu ce socle.

## Les risques soulevés par plus d'un membre

1. **Le prof a refusé un pitch d'app, pas la plateforme** (les 3). « Waze s'arrête quand tu arrives » appelle lui-même la comparaison avec Waze. Tant que le sujet ressemble à une app, l'objection « ça existe déjà » tient.
2. **Pas de « seule chose »** (les 3). Quatre couches et des dizaines de fonctionnalités donnent « Waze en moins bien ». Le cadrage classe déjà le périmètre comme risque n°1. La démo en six moments ressemble à une visite guidée.
3. **La fiabilité promise ne repose sur rien au lancement** (les 3). Le score de confiance a besoin de signalements, et il n'y a pas de communauté le premier jour. Personne ne sait combien de confirmations rendent un statut crédible.
4. **Pas de distribution** (Offres, Monopole). Rien ne dit comment arrivent les 100 premiers utilisateurs, ni pourquoi quelqu'un ajouterait une app à côté de son GPS.
5. **Pas d'actif impossible à copier** (Offres, Monopole). Tout vient de données ouvertes que Google, Waze et Chargemap ont aussi. Le seul actif propre possible, c'est la vérité terrain : statut confirmé, prix payé par badge.

## Les désaccords, gardés

- **Quelle seule chose ?** Pour Monopole, la fiabilité des bornes (statut vrai, prix réel par badge), parce que c'est là qu'un 10x se mesure. Pour Produit, plutôt « arriver et se garer à Reims sans amende ni recherche », parce que c'est un parcours complet. Offres accepte 3 à 4 résultats démontrables.
- **Rôle de l'infra dans la démo.** Pour Offres et Monopole, la plateforme est le cœur du sujet et l'app sa vitrine. Pour Produit, la résilience doit rester une preuve en appui : le numéro principal, c'est un conducteur qui vit un parcours sans coupure.
- **Ambition produit.** Monopole accepte un projet d'école assumé si aucun actif durable n'est nommé. Produit et Offres jugent le produit viable s'il est resserré.

## Conditions à cocher (fusionnées)

- [ ] **Montrer au prof le socle qui tourne** (API, bascule, GitOps, supervision) avant tout nouveau pitch. Vérifier si le refus portait sur l'idée ou sur la présentation. Sans un oui explicite : PASS.
- [ ] **Requalifier le sujet** : une plateforme de fiabilité de données de mobilité en temps réel (fusion des sources officielles et du terrain, score de confiance, résistance aux pannes, vie privée). L'app la démontre. Retirer Waze du pitch.
- [ ] **Écrire la seule chose en une phrase, sans « et »**. Tout ce qui ne la sert pas passe après la soutenance, Android Auto et le tableau de bord ville compris.
- [ ] **Définir le seuil de fiabilité en chiffres** : combien de confirmations, quel âge maximum, et ce que voit le conducteur quand le statut est incertain.
- [ ] **Mesurer avant l'alpha de mai** : part des statuts officiels de bornes faux à Reims, comparés à des relevés sur place, et un premier groupe de testeurs rémois, même petit.
- [ ] **Écrire le plan de distribution** : un canal nommé pour les 100 premiers utilisateurs, son coût, et une démarche auprès de la ville ou de Citura avant mai.
- [ ] **Nommer l'actif qui ne se copie pas** : historique de confirmations locales, partenariat municipal, ou les deux.
- [ ] **Réduire la démo à un seul parcours de conducteur** de bout en bout, autour du signalement en direct, avec la panne serveur en preuve.

## La version la plus forte que le board voit

Ce n'est pas tout à fait ce qui a été présenté. Zelo V2 n'est pas « l'app de la fin du trajet », c'est **un moteur de vérité sur l'état des lieux où l'on s'arrête**. Il fusionne les flux officiels, que l'on sait faux dans environ un quart des cas pour les bornes, avec des confirmations sur place protégées contre la triche, et il prédit l'état dans les 30 prochaines minutes. Chaque statut affiche une confiance et un âge. La preuve se fait d'abord là où l'écart est mesurable : les bornes de Reims, avec un chiffre de départ (« x % des statuts officiels faux ») et un chiffre d'arrivée (« corrigés en y minutes »). Le carburant, utile à tous dès le premier jour grâce à l'open data, règle le démarrage à froid. Le stationnement et « ma voiture » réutilisent le même moteur. Pour le jury, le sujet devient de l'ingénierie de données distribuées et de la sécurité (anti-abus, faux comptes, vie privée) : cela donne un vrai lot aux deux profils cyber et une réponse précise à « ça existe déjà ».

Prochaine étape : founder-competitors pour vérifier qui fait déjà la vérité terrain sur les bornes, puis founder-offer.
