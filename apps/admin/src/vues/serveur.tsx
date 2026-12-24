import type { ReactNode } from 'react';

import type { Donnees, Usage } from '../api';
import { giga, version } from '../etat';
import { nombre } from '../sources';
import { quand } from '../temps';

const DEPOT = 'https://github.com/cytrafps/zelo';

function Jauge({ nom, reste, unite, plein, detail }: { nom: string; reste: string; unite: string; plein: number; detail: string }) {
  return (
    <section className="c jauge">
      <h2>{nom}</h2>
      <strong>
        {reste}
        <small>{unite}</small>
      </strong>
      <div className={`barre ${plein > 0.9 ? 'haut-niveau' : ''}`}>
        <i style={{ width: `${Math.min(100, plein * 100)}%` }} />
      </div>
      <p className="gris petit">{detail}</p>
    </section>
  );
}

function Memoire({ nom, u, unite }: { nom: string; u: Usage | null; unite: string }) {
  if (!u) return <Jauge nom={nom} reste="–" unite="" plein={0} detail="Illisible sur ce serveur" />;
  return <Jauge nom={nom} reste={giga(u.free)} unite={unite} plein={1 - u.free / u.total} detail={`${giga(u.total - u.free)} utilisés sur ${giga(u.total)}`} />;
}

const Ligne = ({ nom, children }: { nom: string; children: ReactNode }) => (
  <div>
    <dt>{nom}</dt>
    <dd>{children}</dd>
  </div>
);

export function VueServeur({ d, now, sortir }: { d: Donnees; now: number; sortir: () => void }) {
  const { serveur: s, session } = d;
  const v = version(s.version);
  const { calls, perDay } = s.weather;
  return (
    <>
      <div className="g3">
        <Memoire nom="Disque" u={s.disk} unite="libres" />
        <Memoire nom="Mémoire" u={s.memory} unite="libres" />
        <Jauge
          nom="Météo gratuite"
          reste={nombre(Math.max(0, perDay - calls))}
          unite="appels restants"
          plein={perDay ? calls / perDay : 0}
          detail={`${nombre(calls)} aujourd’hui sur ${nombre(perDay)}`}
        />
      </div>
      <div className="g3">
        <section className="c">
          <h2>En ligne</h2>
          <dl className="info">
            <Ligne nom="Version">
              {/^[0-9a-f]{7,40}$/.test(v) ? (
                <a href={`${DEPOT}/commit/${v}`} target="_blank" rel="noopener">
                  {v}
                </a>
              ) : (
                v
              )}
            </Ligne>
            <Ligne nom="Démarrée">{quand(s.startedAt, now)}</Ligne>
            <Ligne nom="Carte des routes">{s.mapAt ? quand(s.mapAt, now) : 'Illisible'}</Ligne>
          </dl>
        </section>
        <section className="c">
          <h2>Sauvegarde</h2>
          <dl className="info">
            <Ligne nom="Dernière">{s.backupAt ? quand(s.backupAt, now) : 'Aucune notée'}</Ligne>
            <Ligne nom="Rythme">Chaque nuit à 3 h</Ligne>
            <Ligne nom="Gardées">14 jours</Ligne>
          </dl>
        </section>
        <section className="c">
          <h2>Accès</h2>
          <dl className="info">
            {session.team.map((m) => (
              <Ligne key={m.name} nom={m.name}>
                {m.name === session.name ? 'Connecté' : m.seenAt ? quand(m.seenAt, now) : 'Jamais venu'}
              </Ligne>
            ))}
            <Ligne nom="Connexion">Compte GitHub</Ligne>
          </dl>
          <button className="bt doux s large" onClick={sortir}>
            Se déconnecter
          </button>
        </section>
      </div>
    </>
  );
}
