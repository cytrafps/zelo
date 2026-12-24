import { useCallback, useEffect, useRef, useState } from 'react';

import { Dehors, type Donnees, type Periode, Refus, type Source, toutLire } from './api';
import { ms } from './temps';

const CALME = 30_000;
const VITE = 3_000; // une source est en train de se charger, ou le dernier appel a échoué
/** Une relance que personne ne prend (meneuse changée, base arrêtée) ne reste pas « en cours » sans fin. */
const OUBLI = 10 * 60_000;

export type Zelo = {
  phase: 'attente' | 'dehors' | 'dedans';
  d: Donnees | null;
  /** Deux appels de suite sans réponse : une seule coupure d'une seconde n'est pas une panne. */
  panne: boolean;
  /** Le serveur ne répond pas du tout ; sinon, il répond par des erreurs. */
  muet: boolean;
  /** Dernière lecture réussie, à l'heure de cet appareil. */
  luA: number | null;
  /** Écart avec l'horloge du serveur : une horloge d'ordinateur fausse ne fausse pas les « il y a ». */
  ecart: number;
};

export function useZelo(periode: Periode) {
  const [z, setZ] = useState<Zelo>({ phase: 'attente', d: null, panne: false, muet: false, luA: null, ecart: 0 });
  /** Sources relancées d'ici : leur dernier passage connu, et l'heure de la demande. */
  const demandes = useRef(new Map<string, { avant?: string; a: number }>());
  const [occupees, setOccupees] = useState<ReadonlySet<string>>(new Set());
  const lire = useRef<() => void>(() => {});

  useEffect(() => {
    let vivant = true;
    let encours = false;
    let minuteur = 0;
    let echecs = 0;
    const tour = async () => {
      clearTimeout(minuteur);
      if (encours || document.hidden) return;
      encours = true;
      let prochain = CALME;
      try {
        const d = await toutLire(periode);
        if (!vivant) return;
        echecs = 0;
        const recu = Date.now();
        setZ({ phase: 'dedans', d, panne: false, muet: false, luA: recu, ecart: ms(d.activite.to) - recu });
        for (const [source, x] of demandes.current) {
          if (
            !attend(
              d.sources.find((s) => s.source === source),
              x,
            )
          )
            demandes.current.delete(source);
        }
        setOccupees(new Set(demandes.current.keys()));
        if (demandes.current.size > 0 || d.sources.some((s) => s.state === 'en_cours')) prochain = VITE;
      } catch (e) {
        if (!vivant) return;
        if (e instanceof Dehors) {
          setZ((s) => ({ ...s, phase: 'dehors', d: null, panne: false, luA: null }));
          return;
        }
        echecs++;
        prochain = VITE;
        if (echecs > 1) setZ((s) => ({ ...s, phase: 'dedans', panne: true, muet: !(e instanceof Refus) }));
      } finally {
        encours = false;
        if (vivant) minuteur = window.setTimeout(tour, prochain);
      }
    };
    lire.current = () => void tour();
    const reveil = () => void tour();
    void tour();
    document.addEventListener('visibilitychange', reveil);
    window.addEventListener('online', reveil);
    return () => {
      vivant = false;
      clearTimeout(minuteur);
      document.removeEventListener('visibilitychange', reveil);
      window.removeEventListener('online', reveil);
    };
  }, [periode]);

  const demander = useCallback((s: Source) => {
    demandes.current.set(s.source, { avant: s.runs[0]?.startedAt, a: Date.now() });
    setOccupees(new Set(demandes.current.keys()));
    lire.current();
  }, []);
  return { z, occupees, demander, relire: useCallback(() => lire.current(), []) };
}

/** La demande attend encore : aucun passage plus récent n'est terminé. */
function attend(s: Source | undefined, x: { avant?: string; a: number }) {
  const dernier = s?.runs[0];
  if (!s || Date.now() - x.a > OUBLI) return false;
  return !dernier || dernier.startedAt === x.avant || dernier.endedAt === null;
}

/** L'heure, relue régulièrement (« Il y a 4 min »). */
export function useMaintenant(ecart: number, pas = 10_000) {
  const [t, setT] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), pas);
    return () => clearInterval(id);
  }, [pas]);
  return t + ecart;
}
