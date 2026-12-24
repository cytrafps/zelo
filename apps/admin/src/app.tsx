import { lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import logo from '../../web/src/assets/icons/zelo-symbole.svg';
import * as api from './api';
import { Icone } from './dessin';
import type { NomIcone } from './dessins';
import { Entree, type Retour } from './entree';
import { consignePanne, consignes, type Geste, type Vue } from './etat';
import { Aide, FicheSource } from './fiche';
import { heure } from './temps';
import { useMaintenant, useZelo, type Zelo } from './use-zelo';
import { VueDonnees } from './vues/donnees';
import { Bandeau, VueEtat } from './vues/etat';
import { VueServeur } from './vues/serveur';

// La carte pèse à elle seule trois fois le reste : chargée à l'ouverture de l'écran.
const VueSignalements = lazy(() => import('./vues/signalements').then((m) => ({ default: m.VueSignalements })));

const VUES: [Vue, string, NomIcone][] = [
  ['etat', 'État', 'speed'],
  ['donnees', 'Données', 'database'],
  ['signalements', 'Signalements', 'warning'],
  ['serveur', 'Serveur', 'dns'],
];
/** Le temps d'annuler un retrait, avant que l'API ne le fasse : un signalement retiré ne se remet pas. */
const ANNULER_MS = 7000;

// Ce que dit l'API en ramenant de GitHub, lu une fois puis effacé de l'adresse.
const lu = new URLSearchParams(location.search).get('connexion');
const RETOUR: Retour = lu === 'refus' || lu === 'echec' ? lu : null;
if (location.search) history.replaceState(null, '', location.pathname + location.hash);

const ecouteHash = (f: () => void) => {
  addEventListener('hashchange', f);
  return () => removeEventListener('hashchange', f);
};
function useVue(): Vue {
  const h = useSyncExternalStore(ecouteHash, () => location.hash.slice(1));
  return VUES.find(([v]) => v === h)?.[0] ?? 'etat';
}

function useNuit() {
  const [nuit, setNuit] = useState(() => {
    try {
      const choix = localStorage.getItem('nuit');
      if (choix) return choix === 'oui';
    } catch {
      // stockage refusé : le réglage de l'appareil suffit
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => void document.documentElement.classList.toggle('nuit', nuit), [nuit]);
  const changer = () => {
    setNuit(!nuit);
    try {
      localStorage.setItem('nuit', nuit ? 'non' : 'oui');
    } catch {
      // idem
    }
  };
  return [nuit, changer] as const;
}

type Mot = { texte: string; annuler?: () => void };
function useMot() {
  const [mot, setMot] = useState<Mot | null>(null);
  const minuteur = useRef(0);
  const dire = useCallback((texte: string, annuler?: () => void) => {
    clearTimeout(minuteur.current);
    setMot({ texte, annuler });
    minuteur.current = window.setTimeout(() => setMot(null), annuler ? ANNULER_MS : 4000);
  }, []);
  return [mot, dire, () => setMot(null)] as const;
}

function Frais({ z }: { z: Zelo }) {
  const now = useMaintenant(0, 1000);
  if (z.luA === null) return null;
  if (z.panne) return <span className="frais">Dernières nouvelles à {heure(z.luA)}</span>;
  const age = Math.floor((now - z.luA) / 1000);
  return <span className="frais">Mis à jour {age < 3 ? 'à l’instant' : `il y a ${age} s`}</span>;
}

export function App() {
  const [periode, setPeriode] = useState<api.Periode>(1);
  const { z, occupees, demander, relire } = useZelo(periode);
  const vue = useVue();
  const [nuit, changerNuit] = useNuit();
  const [mot, dire, taire] = useMot();
  const [fiche, setFiche] = useState<string | null>(null);
  const [aide, setAide] = useState(false);
  const [retires, setRetires] = useState<ReadonlySet<number>>(new Set());
  const enAttente = useRef(new Map<number, number>());
  const now = useMaintenant(z.ecart);
  const { d, panne } = z;

  useEffect(() => {
    scrollTo(0, 0); // rend une promesse dans les Chrome récents : pas à renvoyer à React
  }, [vue]);
  useEffect(() => {
    // L'onglet se ferme pendant le délai d'annulation : le retrait demandé part tout de suite.
    const file = enAttente.current;
    const partir = () => {
      for (const [id, minuteur] of file) {
        clearTimeout(minuteur);
        void api.retirer(id);
      }
      file.clear();
    };
    addEventListener('pagehide', partir);
    return () => removeEventListener('pagehide', partir);
  }, []);

  if (z.phase === 'attente') return <div className="patience" aria-label="Chargement" role="status" />;
  if (z.phase === 'dehors') return <Entree retour={RETOUR} />;

  const rate = (e: unknown) => {
    dire(e instanceof api.Refus ? e.message || `Action refusée (code ${e.code})` : 'Aucune réponse du serveur');
    relire();
  };
  const relancer = (s: api.Source) => void api.relancer(s.source).then(() => demander(s), rate);
  const agir = (g: Geste) => {
    if (g.type === 'aide') setAide(true);
    else if (g.type === 'vue') location.hash = g.vue;
    else if (g.type === 'source') setFiche(g.source);
    else {
      const s = d?.sources.find((x) => x.source === g.source);
      if (s) relancer(s);
    }
  };
  const remettre = (id: number) =>
    setRetires((r) => {
      const n = new Set(r);
      n.delete(id);
      return n;
    });
  const retirer = ({ id }: api.Signalement) => {
    setRetires((r) => new Set(r).add(id));
    const minuteur = window.setTimeout(() => {
      enAttente.current.delete(id);
      api.retirer(id).then(relire, (e: unknown) => {
        if (e instanceof api.Refus && e.code === 404) return relire(); // expiré entre-temps
        remettre(id);
        rate(e);
      });
    }, ANNULER_MS);
    enAttente.current.set(id, minuteur);
    dire('Signalement retiré', () => {
      clearTimeout(minuteur);
      enAttente.current.delete(id);
      remettre(id);
    });
  };
  const lever = (i: api.Interdiction) =>
    void api.lever(i.id).then(() => {
      dire('Interdiction levée');
      relire();
    }, rate);
  const interdire = async (n: api.NouvelleInterdiction) => {
    try {
      await api.interdire(n);
    } catch (e) {
      rate(e);
      return false;
    }
    dire('Zone interdite');
    relire();
    return true;
  };
  const sortir = () => void api.seDeconnecter().then(relire, rate);

  const horsLigne = !navigator.onLine;
  const { bandeau, puis } = panne || !d ? { bandeau: consignePanne(z.luA, Date.now(), z.muet, horsLigne), puis: null } : consignes(d, now, occupees);
  const aFaire = d && !panne ? d.sources.filter((s) => (s.state === 'manquante' || s.state === 'en_retard') && !occupees.has(s.source)).length : 0;
  const source = fiche && d?.sources.find((s) => s.source === fiche);
  const titre = VUES.find(([v]) => v === vue)![1];
  const contenu: Record<Vue, () => ReactNode> = {
    etat: () =>
      d && <VueEtat d={d} periode={periode} coupure={!panne ? null : horsLigne ? 'hors_ligne' : 'panne'} choisir={setPeriode} frais={<Frais z={z} />} />,
    donnees: () => d && <VueDonnees d={d} now={now} bloque={panne} occupees={occupees} ouvrir={setFiche} relancer={relancer} />,
    signalements: () =>
      d && <VueSignalements d={d} now={now} nuit={nuit} bloque={panne} retires={retires} retirer={retirer} lever={lever} interdire={interdire} />,
    serveur: () => d && <VueServeur d={d} now={now} sortir={sortir} />,
  };
  return (
    <>
      <nav aria-label="Sections">
        <div className="marque">
          <img src={logo} alt="" />
          Zelo Admin
        </div>
        {VUES.map(([v, nom, icone]) => (
          <a key={v} className="n" href={`#${v}`} aria-current={vue === v ? 'page' : undefined}>
            <Icone nom={icone} />
            <span>{nom}</span>
            {v === 'donnees' && aFaire > 0 && <em aria-label={`${aFaire} à régler`}>{aFaire}</em>}
          </a>
        ))}
        <div className="bas">
          <button onClick={changerNuit}>
            <Icone nom={nuit ? 'light_mode' : 'dark_mode'} />
            {nuit ? 'Jour' : 'Nuit'}
          </button>
          <a href="https://github.com/cytrafps/zelo" target="_blank" rel="noopener">
            <Icone nom="open_in_new" />
            GitHub
          </a>
          <button onClick={sortir}>
            <Icone nom="logout" />
            Se déconnecter
          </button>
        </div>
      </nav>
      <main key={vue}>
        {vue === 'etat' ? (
          <Bandeau consigne={bandeau} puis={puis} agir={agir} />
        ) : (
          <>
            <div className="titre">
              <h1>{titre}</h1>
              <Frais z={z} />
            </div>
            {(panne || !d) && (
              <section className="c alerte">
                <p>
                  <b>{bandeau.titre}.</b> {z.luA === null ? 'Rien n’a encore pu être lu.' : `Ces chiffres datent de ${heure(z.luA)}.`}
                </p>
                <button className="bt s doux" onClick={() => (bandeau.bouton ? agir(bandeau.bouton[1]) : relire())}>
                  {bandeau.bouton?.[0] ?? 'Réessayer'}
                </button>
              </section>
            )}
          </>
        )}
        <Suspense fallback={<div className="patience" />}>{contenu[vue]()}</Suspense>
      </main>
      {source && (
        <FicheSource
          s={source}
          now={now}
          occupee={occupees.has(source.source) || source.state === 'en_cours'}
          bloque={panne}
          relancer={() => relancer(source)}
          fermer={() => setFiche(null)}
        />
      )}
      {aide && <Aide fermer={() => setAide(false)} />}
      <div id="dit" role="status" className={mot ? 'la' : ''}>
        <span>{mot?.texte}</span>
        {mot?.annuler && (
          <button
            onClick={() => {
              mot.annuler?.();
              taire();
            }}
          >
            Annuler
          </button>
        )}
      </div>
    </>
  );
}
