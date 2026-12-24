import { type ReactNode, useEffect, useRef } from 'react';

import type { Source } from './api';
import { Icone } from './dessin';
import { ficheDe, rythme, volume } from './sources';
import { cleJour, duree, heure, jourCourt, ms } from './temps';
import { EtatSource } from './vues/donnees';

/** Le panneau de droite. <dialog> s'occupe du clavier : focus gardé dedans, Échap, retour au bouton d'avant. */
export function Panneau({ titre, tete, fermer, children }: { titre: string; tete?: ReactNode; fermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog id="fiche" ref={ref} aria-label={titre} onClose={fermer} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="haut">
        {tete}
        <h2>{titre}</h2>
        <button className="rond" onClick={() => ref.current!.close()} aria-label="Fermer">
          <Icone nom="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function FicheSource({
  s,
  now,
  occupee,
  bloque,
  relancer,
  fermer,
}: {
  s: Source;
  now: number;
  occupee: boolean;
  bloque: boolean;
  relancer: () => void;
  fermer: () => void;
}) {
  const f = ficheDe(s.source);
  const erreur = s.runs.find((r) => r.endedAt !== null || r.error)?.error;
  return (
    <Panneau
      titre={f.nom}
      fermer={fermer}
      tete={
        <span className="pic">
          <Icone nom={f.icone} />
        </span>
      }
    >
      <EtatSource s={s} occupee={occupee} />
      {erreur && (
        <div>
          <p>Le dernier passage a échoué.{s.okAt !== null && ' Les données d’avant restent affichées.'}</p>
          <div className="tech">{erreur}</div>
        </div>
      )}
      <dl className="info">
        {(s.okAt === null || volume(s)) && (
          <div>
            <dt>{f.tache ? 'Dernier résultat' : 'Dans Zelo'}</dt>
            <dd>{s.okAt === null ? 'Aucun' : volume(s)}</dd>
          </div>
        )}
        <div>
          <dt>Rythme</dt>
          <dd>{rythme(s)}</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{f.origine}</dd>
        </div>
      </dl>
      <div>
        <h3>Derniers passages</h3>
        <ul className="journal">
          {s.runs.map((r, i) => (
            <li key={r.startedAt + i} className={r.error ? 'pb' : ''}>
              <time dateTime={r.startedAt}>{cleJour(r.startedAt) === cleJour(now) ? heure(r.startedAt) : jourCourt(r.startedAt)}</time>
              <span>
                <b>{r.error ? 'Échec' : r.endedAt ? 'Réussi' : 'En cours'}</b>
                {r.endedAt && !r.error && <span className="gris">En {duree(ms(r.endedAt) - ms(r.startedAt))}</span>}
              </span>
            </li>
          ))}
          {s.runs.length === 0 && <li className="gris seul">Aucun passage noté.</li>}
        </ul>
      </div>
      {f.ailleurs ? (
        <p className="gris petit">{f.ailleurs}</p>
      ) : (
        <button className="bt" disabled={bloque || occupee} onClick={relancer}>
          Relancer
        </button>
      )}
    </Panneau>
  );
}

/** En panne, Grafana et Argo CD le sont aussi : ils tournent sur le même serveur. On dit donc où regarder, dans l'ordre. */
export function Aide({ fermer }: { fermer: () => void }) {
  const etapes = [
    ['Internet à la maison', 'La box répond-elle ? Un autre appareil a-t-il du réseau ?'],
    ['Proxmox', 'La machine zelo-k3s est-elle allumée ? Sinon, la démarrer.'],
    ['Le tunnel', 'Est-il vert dans Cloudflare ? S’il est rouge, le serveur est coupé d’Internet.'],
  ];
  return (
    <Panneau titre="Que vérifier" fermer={fermer}>
      <p className="gris">Dans cet ordre, du plus fréquent au plus rare.</p>
      <ol className="etapes">
        {etapes.map(([a, b]) => (
          <li key={a}>
            <span>
              <b>{a}</b>
              <span className="gris">{b}</span>
            </span>
          </li>
        ))}
      </ol>
      <a className="bt" href="https://one.dash.cloudflare.com" target="_blank" rel="noopener">
        Ouvrir Cloudflare
      </a>
    </Panneau>
  );
}
