# 0031. « Partir plus tôt » : une tâche de fond, seulement pour une rue fermée

Statut : Proposée le 15 décembre 2026 (#344)
Date : 2026-12-15

## Contexte

« Quand partir » calcule l'heure de départ quand l'app est ouverte, puis programme le rappel sur le téléphone (#348, #349). Entre ce calcul et le départ, une rue du trajet peut fermer : l'itinéraire contourne alors la fermeture et dure plus longtemps. App fermée, le rappel partirait à l'ancienne heure.

Il n'y a pas de trafic en direct autour de Reims (ADR 0019). Le seul écart que Zelo sait expliquer vient des fermetures : celles publiées dans DiaLog, et les signalements « route fermée » qui ne sont pas plus infirmés que confirmés. L'API les contourne déjà à l'heure demandée.

## Décision

**Une tâche de fond `expo-background-task`, au mieux toutes les 15 min**, inscrite tant qu'un agenda est lu et que « Partir plus tôt si besoin » est allumé.
- Elle ne travaille que dans les 3 h avant le départ prévu. Elle redemande l'itinéraire avec la même origine, le même arrêt, le même véhicule et la même heure de départ.
- Elle prévient seulement si le départ avance d'au moins 5 min **et** qu'une fermeture en vigueur à la nouvelle heure coupe le tracé prévu, à 30 m près. La notification donne cette raison. Sans raison, elle ne dit rien.
- Elle avance alors le rappel, et le tracé du détour devient la référence.
- Ce qu'elle relit est gardé sur le téléphone (`zelo.partir.prevu`) : le rendez-vous réduit à sa clé, l'heure, les points de départ, d'arrêt et d'arrivée, et le tracé allégé (un point tous les 50 m). Ni titre ni invités. « Tout effacer » l'efface.

## Conséquences

- Le système décide quand la tâche tourne : sur Android, rarement moins de 15 min entre deux passages ; sur iOS, souvent bien plus. Un départ avancé peut donc arriver tard, ou pas du tout. Ce n'est pas une garantie, et l'interface ne le présente pas comme telle.
- La météo n'avance pas le départ : Valhalla ne ralentit pas un trajet sous la pluie, et une vigilance sans durée en plus n'aurait pas d'heure à proposer.
- L'origine est celle du dernier calcul, app ouverte. Parti d'ailleurs, le conducteur recevrait un départ calculé depuis ce premier point.
