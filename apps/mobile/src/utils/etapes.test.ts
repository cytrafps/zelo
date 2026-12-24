import assert from 'node:assert/strict';
import { test } from 'node:test';

import { etapes } from './etapes.ts';

// Réponses de l'API du 24/12/2026.
const LILLE_MARSEILLE = [
  {type: 1, distance: 105, instruction: 'Conduisez vers le nord-est sur Avenue Le Corbusier.', street: 'Avenue Le Corbusier'},
  {type: 15, distance: 293, instruction: 'Au feu, tournez à gauche dans Rue des Canonniers.', street: 'Rue des Canonniers'},
  {type: 10, distance: 266, instruction: 'Au feu, tournez à droite dans Boulevard Carnot.', street: 'Boulevard Carnot'},
  {type: 23, distance: 150, instruction: 'Gardez la droite pour rester sur Boulevard Carnot.', street: 'Boulevard Carnot'},
  {type: 10, distance: 43, instruction: 'Au feu, tournez à droite dans Boulevard de Leeds.', street: 'Boulevard de Leeds'},
  {type: 21, distance: 4517, instruction: 'Prenez la sortie M 651 sur la gauche.', toward: ['M 651']},
  {type: 24, distance: 19052, instruction: 'Gardez la gauche pour prendre A 1/Autoroute du Nord vers Paris/Reims/Lille Lesquin.', street: 'Autoroute du Nord', toward: ['Paris', 'Reims', 'Lille Lesquin']},
  {type: 24, distance: 18288, instruction: 'Gardez la gauche pour prendre A 1/E 17/Autoroute du Nord.', street: 'Autoroute du Nord'},
  {type: 20, distance: 319, instruction: 'Prenez la sortie A 26 vers Cambrai/Reims/Metz/Nancy.', toward: ['A 26', 'Cambrai', 'Reims']},
  {type: 24, distance: 416, instruction: 'Gardez la gauche pour rester sur E 17 vers Cambrai/Reims/Metz/Nancy.', toward: ['A 26', 'Cambrai', 'Reims']},
  {type: 23, distance: 157343, instruction: 'Gardez la droite pour prendre A 26 vers Cambrai/Reims/Metz/Nancy.', toward: ['A 26', 'Cambrai', 'Reims']},
  {type: 20, distance: 35142, instruction: 'Prenez la sortie A 4.', street: 'Autoroute de l’Est', toward: ['A 4']},
  {type: 20, distance: 96853, instruction: 'Prenez la sortie A 26 vers St Gibrien/Châlons en Ch.Rive gauche/Troyes/Lyon.', street: 'Autoroute des Anglais', toward: ['A 26', 'St Gibrien', 'Châlons en Ch.Rive gauche']},
  {type: 20, distance: 166898, instruction: 'Prenez la sortie E 17.', toward: ['E 17']},
  {type: 24, distance: 117936, instruction: 'Gardez la gauche pour prendre A 31 vers Lyon/Beaune.', toward: ['A 31', 'Lyon', 'Beaune']},
  {type: 24, distance: 49042, instruction: 'Gardez la gauche pour prendre A 6/E 15/Autoroute du Soleil vers Lyon/Villefranche-sur-Saône/Moulins/Mâcon-sud.', street: 'Autoroute du Soleil', toward: ['A 6', 'Lyon', 'Villefranche-sur-Saône']},
  {type: 24, distance: 31439, instruction: 'Gardez la gauche pour rester sur Autoroute du Soleil vers Clermont-Ferrand/Lyon-centre.', street: 'Autoroute du Soleil', toward: ['A 6', 'Clermont-Ferrand', 'Lyon-centre']},
  {type: 24, distance: 189255, instruction: 'Gardez la gauche vers Marseille/Genève/Grenoble.', street: 'Autoroute du Soleil', toward: ['Marseille', 'Genève', 'Grenoble']},
  {type: 24, distance: 79549, instruction: 'Gardez la gauche pour prendre A 7/E 714/Autoroute du Soleil vers Marseille.', street: 'Autoroute du Soleil', toward: ['Marseille', 'Orange', 'Avignon']},
  {type: 23, distance: 19556, instruction: 'Gardez la droite pour rester sur A 7/E 714/Autoroute du Soleil vers Marseille.', street: 'Autoroute du Soleil', toward: ['A 7', 'Marseille', 'Marignane']},
  {type: 24, distance: 4498, instruction: 'Gardez la gauche pour rester sur A 7/E 714/Autoroute du Soleil vers Toulon.', street: 'Autoroute du Soleil', toward: ['A 7', 'Toulon', 'Aix-en-Provence']},
  {type: 24, distance: 7842, instruction: 'Gardez la gauche pour rester sur A 7/Autoroute du Soleil vers Toulon.', street: 'Autoroute du Soleil', toward: ['Toulon', 'Marseille']},
  {type: 23, distance: 1921, instruction: 'Gardez la droite pour prendre A 7/E 712/Autoroute du Soleil vers Marseille-centre/Port de Marseille.', street: 'Autoroute du Soleil', toward: ['A 7', 'Marseille-centre', 'Port de Marseille']},
  {type: 24, distance: 2206, instruction: 'Gardez la gauche pour rester sur A 7/E 712/Autoroute du Soleil vers St Charles/Carmes.', street: 'Autoroute du Soleil', toward: ['St Charles', 'Carmes']},
  {type: 10, distance: 157, instruction: 'Au feu, tournez à droite dans Avenue Général Leclerc.', street: 'Avenue Général Leclerc'},
  {type: 26, distance: 129, instruction: 'Entrez dans Place Marceau et prenez la 3ème sortie dans Avenue Camille Pelletan.', street: 'Avenue Camille Pelletan'},
  {type: 27, distance: 394, instruction: 'Quittez le rond-point dans Avenue Camille Pelletan.', street: 'Avenue Camille Pelletan'},
  {type: 10, distance: 406, instruction: 'Au feu, tournez à droite dans Boulevard des Dames.', street: 'Boulevard des Dames'},
  {type: 4, distance: 0, instruction: 'Vous êtes arrivé à votre destination.'},
];

const PARIS_BAZANCOURT = [
  {type: 1, distance: 522, instruction: 'Conduisez vers le sud-est sur Rue de Bercy.', street: 'Rue de Bercy'},
  {type: 10, distance: 315, instruction: 'Tournez à droite dans Boulevard de Bercy.', street: 'Boulevard de Bercy'},
  {type: 15, distance: 1472, instruction: 'Tournez à gauche dans Quai de Bercy.', street: 'Quai de Bercy'},
  {type: 17, distance: 7687, instruction: 'Continuez tout droit pour prendre la bretelle A 4.', toward: ['A 4']},
  {type: 24, distance: 32272, instruction: 'Gardez la gauche pour prendre A 4/E 50 vers A 5/Metz - Nancy/Marne-la-Vallée/Champigny - Centre.', toward: ['A 4', 'A 5', 'Metz - Nancy']},
  {type: 24, distance: 91591, instruction: 'Gardez la gauche pour prendre A 4/E 50/Autoroute de l’Est vers Strasbourg/Metz/Nancy/Reims.', street: 'Autoroute de l’Est', toward: ['A 4', 'Strasbourg', 'Metz']},
  {type: 23, distance: 10325, instruction: 'Gardez la droite pour prendre la sortie 22 dans A 344 vers Reims-centre/Tinqueux.', exit: '22', toward: ['Reims-centre', 'Tinqueux']},
  {type: 20, distance: 153, instruction: 'Prenez la sortie N 244 vers Châlons-en-Champagne/Reims-Est/Charleroi.', toward: ['N 244', 'Châlons-en-Champagne', 'Reims-Est']},
  {type: 24, distance: 16374, instruction: 'Gardez la gauche pour prendre la sortie Bretelle D dans N 244 vers Châlons-en-Champagne/Reims-Est/Charleroi.', exit: 'Bretelle D', toward: ['N 244', 'Châlons-en-Champagne', 'Reims-Est']},
  {type: 20, distance: 253, instruction: 'Prenez la sortie 23 vers Les Sohettes.', exit: '23', toward: ['Les Sohettes']},
  {type: 26, distance: 75, instruction: 'Entrez dans le rond-point et prenez la 4ème sortie vers Les Sohettes.', toward: ['Les Sohettes']},
  {type: 27, distance: 222, instruction: 'Quittez le rond-point vers Les Sohettes.', toward: ['Les Sohettes']},
  {type: 26, distance: 57, instruction: 'Entrez dans le rond-point et prenez la 2e sortie vers Bazancourt/Pomacle/Les Sohettes.', toward: ['Bazancourt', 'Pomacle', 'Les Sohettes']},
  {type: 27, distance: 578, instruction: 'Quittez le rond-point vers Bazancourt/Pomacle/Les Sohettes.', toward: ['Bazancourt', 'Pomacle', 'Les Sohettes']},
  {type: 26, distance: 50, instruction: 'Entrez dans le rond-point et prenez la 2e sortie dans D 20a.'},
  {type: 27, distance: 836, instruction: 'Quittez le rond-point dans D 20a.'},
  {type: 26, distance: 82, instruction: 'Entrez dans le rond-point et prenez la 3ème sortie dans D 20a.'},
  {type: 27, distance: 2113, instruction: 'Quittez le rond-point dans D 20a.'},
  {type: 26, distance: 36, instruction: 'Entrez dans le rond-point et prenez la 1er sortie dans D 74.'},
  {type: 27, distance: 1592, instruction: 'Quittez le rond-point dans D 74.'},
  {type: 10, distance: 57, instruction: 'Tournez à droite dans Rue des Marguerites.', street: 'Rue des Marguerites'},
  {type: 15, distance: 182, instruction: 'Tournez à gauche dans Rue des Coquelicots.', street: 'Rue des Coquelicots'},
  {type: 6, distance: 0, instruction: 'Votre destination est sur la gauche.'},
];

const lignes = (l: ReturnType<typeof etapes>) => l.etapes.map((e) => [e.route, e.detail, Math.round(e.metres / 1000)]);

test('une ligne par route : de Lille à Marseille', () => {
  const l = etapes(LILLE_MARSEILLE);
  assert.equal(l.depart, 'Avenue Le Corbusier');
  assert.equal(l.arrivee, 'Boulevard des Dames');
  assert.deepEqual(lignes(l), [
    ['M\u00a0651', '', 5],
    ['A\u00a01', 'Paris, Reims, Lille Lesquin', 37],
    ['A\u00a026', 'Cambrai, Reims', 158],
    ['A\u00a04', '', 35],
    ['A\u00a026', 'St Gibrien, Châlons en Ch.Rive gauche', 97],
    ['E\u00a017', '', 167],
    ['A\u00a031', 'Lyon, Beaune', 118],
    ['A\u00a06', 'Lyon, Villefranche-sur-Saône', 80],
    ['Autoroute du Soleil', 'Marseille, Genève, Grenoble', 189],
    ['A\u00a07', 'Marseille, Orange, Avignon', 116],
  ]);
});

test('sortie et giratoires rejoignent la route qu’ils ouvrent : de Paris à Bazancourt', () => {
  const l = etapes(PARIS_BAZANCOURT);
  assert.deepEqual([l.depart, l.arrivee], ['Rue de Bercy', 'Rue des Coquelicots']);
  assert.deepEqual(lignes(l), [
    ['Quai de Bercy', '', 2],
    ['A\u00a04', 'Metz - Nancy', 132],
    ['A\u00a0344', 'Sortie 22, Reims-centre, Tinqueux', 10],
    ['N\u00a0244', 'Châlons-en-Champagne, Reims-Est', 17],
    ['D\u00a020a', 'Sortie 23, Les Sohettes', 4],
    ['D\u00a074', '', 2],
  ]);
});

test('en ville, chaque rue compte', () => {
  const pas = (type: number, distance: number, street: string) => ({ type, distance, instruction: `Tournez dans ${street}.`, street });
  const l = etapes([pas(1, 300, 'Rue A'), pas(10, 250, 'Rue B'), pas(23, 200, 'Rue B'), pas(15, 900, 'Rue C'), pas(4, 0, '')]);
  assert.deepEqual(l.etapes.map((e) => [e.route, e.metres]), [['Rue A', 300], ['Rue B', 450], ['Rue C', 900]]);
});
