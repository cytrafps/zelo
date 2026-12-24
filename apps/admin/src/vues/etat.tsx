import { Fragment, useState } from 'react';

import type { Activite, Donnees, Incident, Periode } from '../api';
import { Bulle, type Repere } from '../bulle';
import { Etat, Panneau } from '../dessin';
import { type Consigne, type Coupure, type Geste, dire, jours, journal, services } from '../etat';
import { Graphe } from '../graphe';
import { cleJour, heure, heurePile, jourCourt, jourLong, jourSemaine, ms } from '../temps';

const JOUR = 86_400_000;
type Montre = (r: Repere | null) => void;

/** Une bulle au survol, au clavier et au doigt, sur un bouton qui dit la même chose à voix haute. */
const survol = (texte: string, montre: Montre) => {
  const ouvre = (e: { currentTarget: HTMLElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    montre({ x: r.left + r.width / 2, y: r.top + 8, contenu: texte });
  };
  return { 'aria-label': texte, onPointerEnter: ouvre, onFocus: ouvre, onPointerLeave: () => montre(null), onBlur: () => montre(null) };
};

/** Les 24 dernières heures d'un service : chaque incident à sa place. */
function Piste({ incidents, a, sauvegarde, montre }: { incidents: Incident[]; a: Activite; sauvegarde: string | null; montre: Montre }) {
  const fin = ms(a.to);
  const pos = (t: number) => Math.max(0, 100 - ((fin - t) / JOUR) * 100);
  const debut = a.since === null ? 100 : pos(ms(a.since));
  return (
    <div className="piste">
      <i style={{ left: `${debut}%` }} />
      {incidents.map((i) => (
        <button
          key={i.from + i.source}
          className={i.service === 'serveur' ? 'panne' : ''}
          style={{ left: `${pos(ms(i.from))}%`, width: `calc(${pos(ms(i.to)) - pos(ms(i.from))}% + 4px)` }}
          {...survol(dire(i, a), montre)}
        />
      ))}
      {sauvegarde && fin - ms(sauvegarde) < JOUR && (
        <button className="fait" style={{ left: `${pos(ms(sauvegarde))}%` }} {...survol(`Base de données sauvegardée à ${heure(sauvegarde)}`, montre)} />
      )}
    </div>
  );
}

function Jours({ incidents, a, montre }: { incidents: Incident[]; a: Activite; montre: Montre }) {
  return (
    <div className="jours" style={{ '--n': a.trips.length }}>
      {jours(incidents, a).map((j) =>
        j.texte ? <button key={j.cle} className={j.etat} {...survol(j.texte, montre)} /> : <i key={j.cle} className={j.etat} />,
      )}
    </div>
  );
}

function Axe({ d }: { d: Donnees }) {
  const { activite: a, periode } = d;
  if (periode > 1) {
    const n = a.trips.length;
    const reps = periode === 7 ? a.trips.map((_, k) => k) : [0, 7, 14, 21, n - 1];
    return (
      <div className="axe mil">
        <div>
          {reps.map((k) => (
            <span key={k} style={{ left: `${((k + 0.5) / n) * 100}%` }}>
              {k === n - 1 ? 'Auj.' : periode === 7 ? jourSemaine(a.trips[k]!.at) : jourCourt(a.trips[k]!.at)}
            </span>
          ))}
        </div>
      </div>
    );
  }
  const fin = ms(a.to);
  // Une heure pleine toutes les 6 h, sauf sous les libellés des deux bords.
  const pleine = Math.floor(fin / 3_600_000) * 3_600_000;
  const heures = Array.from({ length: 24 }, (_, k) => pleine - k * 3_600_000).filter(
    (t) => Number(/\d+/.exec(heure(t))![0]) % 6 === 0 && fin - t > 6 * 3_600_000 && fin - t < 21 * 3_600_000,
  );
  return (
    <div className="axe">
      <div>
        <span style={{ left: 0 }}>{heurePile(fin - JOUR)}</span>
        {heures.reverse().map((t) => (
          <span key={t} style={{ left: `${100 - ((fin - t) / JOUR) * 100}%` }}>
            {heurePile(t)}
          </span>
        ))}
        <span style={{ left: '100%' }}>Maintenant</span>
      </div>
    </div>
  );
}

export function Bandeau({ consigne, puis, agir }: { consigne: Consigne; puis: [string, [string, Geste] | null] | null; agir: (g: Geste) => void }) {
  return (
    <>
      <div id="bandeau" aria-live="polite" key={consigne.titre}>
        <div className="p">
          <Panneau nom={consigne.panneau} />
        </div>
        <div className="tx">
          <h1>{consigne.titre}</h1>
          <p>{consigne.texte}</p>
        </div>
        {consigne.bouton && (
          <button className="bt blanc" onClick={() => agir(consigne.bouton![1])}>
            {consigne.bouton[0]}
          </button>
        )}
      </div>
      {puis && (
        <div className="puis">
          <span>
            <i>Puis</i>&ensp;{puis[0]}
          </span>
          {puis[1] && <button onClick={() => agir(puis[1]![1])}>{puis[1][0]}</button>}
        </div>
      )}
    </>
  );
}

const PERIODES: [Periode, string][] = [
  [1, '24 heures'],
  [7, '7 jours'],
  [30, '30 jours'],
];
const MAX_JOURNAL = 30;

export function VueEtat({
  d,
  periode,
  coupure,
  choisir,
  frais,
}: {
  d: Donnees;
  periode: Periode;
  coupure: Coupure;
  choisir: (p: Periode) => void;
  frais: React.ReactNode;
}) {
  const [bulle, montre] = useState<Repere | null>(null);
  const { activite: a } = d;
  const faits = journal(d).slice(0, MAX_JOURNAL);
  // Le suivi ne couvre pas encore toute la période : on le dit, plutôt que de laisser croire que tout allait bien.
  const partiel = a.since === null || ms(a.since) > ms(a.from);
  return (
    <>
      <div className="periode">
        <div className="seg" role="group" aria-label="Période">
          {PERIODES.map(([p, t]) => (
            <button key={p} aria-pressed={periode === p} onClick={() => choisir(p)}>
              {t}
            </button>
          ))}
        </div>
        {frais}
      </div>
      <div className="g">
        <div>
          <section className="c">
            <h2>Services</h2>
            <div className="jour">
              {services(d, coupure).map((l) => (
                <div className="sv" key={l.service}>
                  <b>
                    {l.nom}
                    {l.sous && <small>{l.sous}</small>}
                  </b>
                  {d.periode === 1 ? (
                    <Piste incidents={l.incidents} a={a} sauvegarde={l.service === 'sauvegarde' ? d.serveur.backupAt : null} montre={montre} />
                  ) : (
                    <Jours incidents={l.incidents} a={a} montre={montre} />
                  )}
                  {d.periode === 1 || coupure ? <Etat ton={l.ton}>{l.mot}</Etat> : <span className="e">{l.mot}</span>}
                </div>
              ))}
            </div>
            <Axe d={d} />
            {partiel && (
              <p className="gris petit note">
                {a.since === null ? 'Aucune mesure pour le moment' : `Suivi depuis le ${jourCourt(a.since)} à ${heure(a.since)}`}
              </p>
            )}
          </section>
          <Graphe d={d} />
        </div>
        <section className="c">
          <h2>Journal</h2>
          <ul className="journal">
            {faits.map((f, i) => (
              <Fragment key={f.cle}>
                {d.periode === 1 && i > 0 && cleJour(f.at) !== cleJour(faits[i - 1]!.at) && <li className="veille">{jourLong(f.at)}</li>}
                <li className={f.souci ? 'pb' : ''}>
                  <time dateTime={new Date(f.at).toISOString()}>{d.periode === 1 ? heure(f.at) : jourCourt(f.at)}</time>
                  <span>
                    <b>{f.titre}</b>
                    {f.detail && <span className="gris">{f.detail}</span>}
                  </span>
                </li>
              </Fragment>
            ))}
          </ul>
          {faits.length === 0 && <p className="gris">Rien sur cette période.</p>}
        </section>
      </div>
      {bulle && <Bulle {...bulle} />}
    </>
  );
}
