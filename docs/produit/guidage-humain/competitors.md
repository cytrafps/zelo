# Concurrents du guidage humain

Relevé du 29/11/2026, sources publiques, liens dans `competitors.csv`. À lire avec `../idees-camera/competitors.md` (premier passage des 5 idées).

**Verdict en une ligne :** la base de l'idée, un guidage dessiné sur ce que voit la caméra du téléphone, existe en France depuis 2017 (Sygic), et la start-up qui la faisait le mieux avec l'IA (Phiar) a été rachetée par Google. Il ne reste qu'un trou étroit : la voie **lue** par la caméra du téléphone (et pas tirée de la carte), dite en consignes vocales simples, avec un état d'incertitude honnête.

## Ce que le premier passage avait manqué

- **Sygic Real View Navigation**, depuis 2017 : l'app dessine l'itinéraire sur l'image de la caméra du téléphone. Elle est disponible en France, dans l'abonnement Premium+ à 19,99 €/an, qui comprend aussi un assistant de voie et la lecture des panneaux. En 2019, Sygic a montré une démo de segmentation d'image sur le téléphone qui reconnaissait les voies et les panneaux.
- **Phiar** : une app iPhone (bêta en 2020) qui reconnaissait voies, voitures et piétons dans l'image de la caméra du téléphone. L'équipe est ensuite passée aux constructeurs (Panasonic, Qualcomm, TomTom), puis **Google l'a rachetée** (rachat confirmé par Google). Google possède donc la technologie, les repères de Street View et la Live Lane Guidance de la Polestar.

## Le tableau, du plus direct au plus lointain

| Acteur | Ce qu'il fait | Prix | Ce qui lui manque pour nous |
|---|---|---|---|
| **Sygic Real View** | Itinéraire sur l'image de la caméra du téléphone ; assistant de voie ; panneaux | 19,99 €/an | Le trajet est **posé** sur l'image, d'après le GPS et la carte. Rien n'indique que la voie est lue par la caméra. Les consignes restent classiques. |
| **Phiar → Google** | Voies et objets lus par la caméra du téléphone, chemin peint sur la voie | — (racheté) | Plus d'app grand public. La technologie est chez Google. |
| **Google, repères** | « Après tel restaurant », d'après Street View | Gratuit | États-Unis seulement ; repères fixes et pas vus en direct |
| **Google, Live Lane Guidance** | Voie lue par la caméra de la voiture | Inclus | Polestar 4 seulement |
| **Mercedes MBUX AR** | Flèches sur la vidéo de la caméra | Option | Mercedes seulement |
| **Hudway Go** | Route reflétée sur le pare-brise | Gratuit, 2,99 $/an | Pas de caméra |
| **Waze, Google Maps, Apple Plans** (substitut) | Voie conseillée d'après la carte | Gratuit | Ne savent pas dans quelle voie tu es |

## Prix

De 0 € (Google, Waze, Hudway) à 19,99 €/an (Sygic Premium+). Médiane : gratuit. Zelo gratuit est cohérent, mais il n'a rien à gagner sur le prix.

## Positionnement

Axe horizontal : d'où vient la consigne (la carte → ce que la caméra voit). Axe vertical : disponible sur un téléphone en France (non → oui).

```
 téléphone, France
     ▲
     │ Waze, Google, Apple       Sygic Real View          ○ trou étroit :
     │ (voie d'après la carte)   (trajet posé sur          voie LUE par la caméra
     │ Hudway                     l'image)                 du téléphone + consigne
     │                                                     dite simplement
     │ Google repères (US)                    Phiar → Google
     │ Mercedes AR (option)                   Polestar Live Lane
 non ───────────────────────────────────────────────────────────────►
     la carte décide                              la caméra décide
```

## Les plaintes, classées

1. **Le guidage de voie se trompe** : Waze annonce la droite alors que le panneau indique la gauche, et se trompe à chaque séparation de voies, au point que l'utilisateur repasse sur Google Maps. Un autre trouve Apple Plans plus juste que Waze dans les voies express. *Mince, 2 témoignages, mais c'est exactement le problème que la caméra résout.*
2. **Les apps AR et HUD sont instables** : pour Hudway, les avis parlent surtout de navigation cassée et de fonctions premium non livrées. Chez Sygic, un utilisateur note que les indications manquent de précision au prix demandé, un autre que l'app consomme énormément d'énergie. *Mince par fonction : aucune plainte ne vise Real View en particulier.*
3. **Les licences et la confiance** chez Sygic : plusieurs avis Trustpilot sur des licences à vie (dont Real View) restreintes après le passage à l'abonnement, note de 1,5/5 sur 706 avis.
4. **La navigation AR réagit lentement** : chez Mercedes, flèches lentes aux ronds-points et option à désactiver à chaque trajet (premier passage). *Mince.*

## Le trou

Il est **étroit**. Sygic montre l'image de la route depuis 9 ans, et Google possède à la fois la technologie de Phiar, les repères et la lecture des voies par caméra. Ce que personne ne fait sur un téléphone en France, d'après ce qu'on a trouvé, c'est **dire au conducteur dans quelle voie il est, d'après la caméra, et laquelle il lui faut**, en une phrase vocale. Sans lui demander de regarder l'image, et en se taisant quand la caméra doute. Les repères vus en direct et les objets en mouvement restent sans concurrent, mais sans preuve qu'ils servent, et avec un vrai risque de sécurité.

## La menace

**Google**, de loin. Il a déjà les trois briques (Phiar, Street View avec Gemini, Live Lane Guidance) et Google Maps sur tous les téléphones Android. Le jour où il active la lecture de voie avec la caméra du téléphone, le trou se ferme. **Sygic** n'aurait qu'à brancher sa démo de 2019 sur son Real View.

Sources principales : [Sygic Real View](https://www.sygic.com/what-is/real-view-navigation) · [Sygic, démo IA 2019](https://www.sygic.com/blog/2019/augmented-intelligent-integrated) · [Sygic, App Store FR](https://apps.apple.com/FR/app/id585193266) · [Sygic, Trustpilot](https://www.trustpilot.com/review/sygic.com) · [Phiar, bêta](https://mobilemarketingmagazine.com/?p=113625) · [Phiar, rachat par Google (CB Insights)](https://www.cbinsights.com/company/phiar) · [Waze, plainte de voie](https://www.waze.com/discuss/t/wrong-information/70712) · [Hudway, synthèse des avis](https://chrome-stats.com/d/id1080193989)
