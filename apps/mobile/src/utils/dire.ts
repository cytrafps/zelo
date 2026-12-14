// Voix du guidage : une consigne à la fois, la musique baissée le temps de la phrase.
import * as Speech from 'expo-speech';

import { baisserSon, rendreSon } from '../../modules/zelo-auto';

/** Numéro de la dernière phrase : seule sa fin rend le son (stop() termine aussi la précédente). */
let derniere = 0;

/** Dit `texte` à la place de ce qui était en cours. */
export function dire(texte: string) {
  const id = ++derniere;
  const fin = () => {
    if (id === derniere) rendreSon();
  };
  baisserSon();
  void Speech.stop();
  Speech.speak(texte, { language: 'fr-FR', onDone: fin, onStopped: fin, onError: fin });
}

/** Coupe la phrase en cours et rend le son aux autres applis. */
export function taire() {
  derniere++;
  rendreSon();
  void Speech.stop();
}
