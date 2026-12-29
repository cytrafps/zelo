import { useState } from 'react';

import { readStored, useStored } from '@/hooks/use-stored';
import { taire } from '@/utils/dire';
import { basculer, choisir, CLE_VOIX, CLE_VOIX_ANCIENNE, voixInitiale, type Niveau, type Voix } from '@/utils/voix';

/** Niveau de la voix, partagé entre le guidage et les réglages. « Coupée » arrête aussi la phrase en cours. */
export function useVoix() {
  const [initiale] = useState(() => voixInitiale(readStored(CLE_VOIX_ANCIENNE, true)));
  const [voix, setVoix] = useStored<Voix>(CLE_VOIX, initiale);
  const regler = (v: Voix) => {
    if (v.niveau === 'coupee') taire();
    setVoix(v);
  };
  return { niveau: voix.niveau, choisir: (n: Niveau) => regler(choisir(voix, n)), basculer: () => regler(basculer(voix)) };
}
