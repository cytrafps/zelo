# Concurrents des 5 fonctionnalités caméra

Relevé du 29/11/2026, sources publiques uniquement, liens dans `competitors.csv` et ci-dessous. La concurrence du socle (dashcams, places, bornes) est dans `../vision/competitors.md`.

**Verdict en une ligne :** deux idées sur cinq ont encore un vrai trou en France sur un simple téléphone (1 et 3). La 2 existe déjà à grande échelle en Chine et arrive à l'étranger. La 4 est en partie faite par Google. La 5 est déjà faite par Mapillary et Osmose.

## Le tableau, du plus direct au plus lointain

| Idée | Acteur | Ce qu'il fait | Prix | Ce qui lui manque pour nous |
|---|---|---|---|---|
| 2 | **Amap (Gaode)** | Compte à rebours des feux prédit par IA depuis mai 2022, ouverture annoncée hors de Chine en mai 2026 | Gratuit | Pas en France à ce jour (pays visés non précisés) |
| 2 | **SignalGuru** (recherche, 2011) | Exactement l'idée 2 : des iPhone sur le pare-brise filment les feux, partagent les passages au vert et prédisent le cycle | — | Prototype : 5 voitures, 3 carrefours, 3 h |
| 2 | **Audi Traffic Light Information** | Time-to-Green et GLOSA avec les données fournies par la ville | Abonnement Audi connect PRIME | Audi seulement, villes équipées seulement (Ingolstadt, Düsseldorf, villes US) |
| 2 | **EnLighten** | App de compte à rebours dans des villes US partenaires | Gratuit | Dépend des données de la ville |
| 3 | **Nexar Collision Insights** | Reconstitution automatique d'accident pour les assureurs | App gratuite, offre VTC NYC à 9,49 €/mois | US et Japon, vidéo envoyée dans le cloud, pensé pour l'assureur et pas pour le conducteur |
| 3 | **Visionneuses dashcam Tesla** (Camzy, RedDash…) | Vidéo Tesla + télémétrie (vitesse, freins, FSD) | Gratuit, 5,99 $/mois ou 24,99 $ à vie (Camzy) | Tesla seulement, vidéo brute, aucune preuve d'intégrité |
| 3 | **e-constat auto** (substitut) | Constat amiable numérique officiel des assureurs français, croquis dessiné à la main | Gratuit | Le croquis reste un dessin du conducteur, sans données |
| 3 | **C2PA / Sony** (brique) | Signature matérielle de photos et vidéos à la prise de vue | — | Brique technique, pas un produit pour conducteurs |
| 1 | **Mobileye REM** | Carte des voies construite par des millions de voitures ; maintien dans la voie sans marquage ou par faible visibilité | B2B | Réservé aux constructeurs ; sert à piloter la voiture, pas à montrer la route au conducteur |
| 1, 5 | **Hivemapper Bee** | Dashcam de cartographie : panneaux, feux, marquages, API | 589 $ | Matériel dédié, public « drive-to-earn », pas une app de conduite |
| 5 | **Mapillary + Osmose** | Panneaux détectés sur des photos, comparés à OSM et proposés aux contributeurs | Gratuit | Pas intégré à la conduite, mais fait déjà l'essentiel de l'idée 5 |
| 4 | **Google Maps, guidage par repères** | « Tournez à droite après le Thai Siam Restaurant », repères tirés de Street View | Gratuit | États-Unis seulement ; repères fixes (commerces), pas ce qui roule autour |
| 4 | **Google Maps, Live Lane Guidance** | Voie actuelle lue par la caméra de la voiture | Inclus | Polestar 4 seulement (US, Suède), autoroute d'abord |
| 4 | **Mercedes MBUX AR** | Flèches, noms de rue et numéros incrustés sur la vidéo | Option | Mercedes seulement, vidéo affichée au conducteur |

## Prix

Tout ce qui s'adresse au conducteur est gratuit ou inclus dans la voiture : Amap, EnLighten, Google, e-constat. Ce qui est payant vise un autre acheteur : l'assureur ou le VTC chez Nexar (9,49 €/mois), le propriétaire de Tesla (24,99 $ à vie chez Camzy), le cartographe (Bee à 589 $), le constructeur (Mobileye). **Zelo gratuit est cohérent.** Pour le conducteur, la valeur n'est pas dans le prix.

## Positionnement

Axe horizontal : le matériel nécessaire (voiture précise ou boîtier dédié → un téléphone). Axe vertical : disponible en France aujourd'hui (non → oui).

```
 en France
     ▲
     │  e-constat (croquis à la main)         Mapillary/Osmose (web)
     │  Mercedes AR (option)
     │  Audi TLI (Düsseldorf, pas FR)          ○ ZONE LIBRE
     │                                         téléphone seul + France :
     │                                         mémoire de route, replay signé
     │  Mobileye REM (OEM)   Hivemapper Bee
     │  Polestar Live Lane   Nexar (US/JP)     Amap (arrive à l'étranger)
     │                                         Google repères (US)
 pas en France ──────────────────────────────────────────────────►
     voiture ou boîtier dédié                         un téléphone
```

## Les plaintes, classées

1. **Les comptes à rebours des feux se trompent** (idée 2). Consumer Reports a testé Audi TLI et EnLighten : les deux annonçaient parfois un feu vert alors qu'il était rouge, et l'inverse. Les comptes à rebours changeaient plusieurs fois pendant l'arrêt, ou le feu restait rouge longtemps après zéro. Ils marchaient mieux aux carrefours simples et à cycle fixe. Un appel piéton ou une flèche de tourne-à-gauche suffit à fausser la prédiction. CR conclut qu'il vaut mieux regarder la route. SignalGuru donne les mêmes limites avec la caméra : 7,8 % à 12,4 % de fausses détections, un modèle à réentraîner tous les deux mois environ, et une détection limitée à environ 50 m du carrefour. *Une source de test et un article de recherche : signal solide mais peu d'avis d'usagers.*
2. **Les apps dashcam sur téléphone vident la batterie et chauffent** (idées 1, 2, 3). Nexar Classic : 4 avis concordants sur les App Store irlandais, britannique et néerlandais, dont un qui passe de 30 h à moins de 6 h d'autonomie ; Nexar publie lui-même deux articles d'aide sur la batterie et la chauffe. Un autre avis note que le téléphone devient brûlant, seulement en voiture. C'est le risque n°1 du test Pixel 9a.
3. **Les repères de Google gênent certains utilisateurs** (idée 4). Des utilisateurs de Reddit cités par BGR trouvent gênants les noms de commerces dans les consignes, et un autre signale un « repère » qui est en réalité un entrepôt. *Mince : moins de trois témoignages.*
4. **La lecture automatique des panneaux se trompe de panneau** (idée 5) : limitation d'une bretelle prise pour celle de la route principale, panneau indicatif pris pour une limitation obligatoire, limitations de l'Ontario mal reconnues. *Mince.*
5. **La navigation en réalité augmentée réagit lentement** (idée 4) : les flèches de Mercedes sont lentes aux ronds-points selon CAR, et un propriétaire doit couper les numéros de rue à chaque trajet pour que le système fonctionne. *Mince.*

## Le trou, idée par idée

| Idée | Trou ? | Pourquoi |
|---|---|---|
| **1. Mémoire de la route** | **Oui** | Mobileye prouve que l'idée marche : son système garde la voie même sans marquage ou par faible visibilité. Mais il s'en sert pour piloter la voiture, chez les constructeurs. Personne ne *montre* au conducteur la route déjà vue, datée, sur un téléphone. Elle marche aussi **avec une seule voiture**, puisque tes propres passages sur Reims–Soissons suffisent : elle ne dépend pas d'une base d'utilisateurs. |
| **2. Feux qui annoncent le vert** | **Faible** | L'idée n'est pas neuve : SignalGuru l'a faite avec des caméras de téléphone en 2011, et Amap le fait pour des centaines de millions d'utilisateurs avant d'arriver à l'étranger. Le trou en France existe aujourd'hui, mais il est temporaire, et la précision est la plainte n°1 de la catégorie. Avec 4 voitures, il faut viser 3 ou 4 feux à cycle fixe à Reims. |
| **3. Replay 3D signé** | **Oui** | Nexar reconstitue les accidents, mais pour l'assureur, aux US et au Japon, avec de la vidéo envoyée dans le cloud. Les visionneuses Tesla montrent de la vidéo, sans preuve d'intégrité. En France, e-constat se contente d'un croquis à la main. Personne ne fait une scène 3D sans vidéo, signée sur le téléphone, qui donne au conducteur de quoi remplir son constat. |
| **4. Guidage en langage humain** | **Partiel** | Google cite des repères fixes, aux US seulement. La lecture de la voie par caméra existe sur une seule voiture (Polestar 4). Personne ne cite les objets qui bougent (« la file du bus »), mais ce n'est peut-être pas un oubli : un repère mobile est plus risqué. Le vrai trou est la **voie lue par la caméra d'un téléphone**, déjà dans le plan de Zelo. |
| **5. Carte qui se corrige seule** | **Non** | Mapillary détecte plus de 1 500 types de panneaux, et Osmose les compare déjà à OSM, avec des filtres (au moins 3 images, moins de 2 ans). Hivemapper vend la même chose par API. Zelo n'ajouterait que la confirmation par une 2ᵉ voiture. |

## La menace

- **Amap** a déjà la fonction feux, une précision travaillée depuis 2019 et l'annonce d'une sortie à l'étranger. S'il arrive en France, l'idée 2 devient un « moi aussi ».
- **Google** a déjà les deux briques de l'idée 4 (repères et voie par caméra). Il lui suffit de les étendre hors des US et de la Polestar.
- **Nexar**, qui fusionne avec Nauto (annonce du 1er juillet 2026), a le réseau et les assureurs pour l'idée 3. Mais il travaille avec de la vidéo, à l'opposé du parti pris « aucune image ne sort ».
- Pour un projet d'école, la meilleure défense est la même partout : **une précision mesurée et publiée sur de vrais trajets à Reims**, là où les autres ne publient rien de vérifiable.

Sources principales (en plus du CSV) : [Consumer Reports, test Audi TLI et EnLighten](https://www.consumerreports.org/automotive-technology/apps-designed-to-help-drivers-catch-green-lights-arent-always-accurate) · [Nexar Classic, avis App Store IE](https://apps.apple.com/ie/app/nexar-classic/id996931497) · [Nexar, avis App Store NL](https://apps.apple.com/nl/app/nexar-classic/id996931497) · [Nexar, aide batterie](https://help.getnexar.com/en/articles/8485044-managing-phone-battery-usage) · [BGR, avis Reddit sur Google Maps](https://www.bgr.com/tech/google-maps-features-ads-in-navigation-search-results/) · [Journal OSM, erreurs de détection](https://api.openstreetmap.org/user/mvexel/diary/43942) · [CAR magazine, MBUX AR](https://carmagazine.co.uk/car-news/tech/mercedes-augmented-reality-navigation-how-does-it-work) · [Wikipédia, Nexar](https://en.wikipedia.org/wiki/Nexar)
