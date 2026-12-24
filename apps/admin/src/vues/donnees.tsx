import type { Donnees, Source } from '../api';
import { Etat, Icone } from '../dessin';
import { dateDe, ficheDe, ranger, rythme, volume } from '../sources';
import { quand } from '../temps';

export function EtatSource({ s, occupee }: { s: Source; occupee: boolean }) {
  if (occupee || s.state === 'en_cours') return <Etat ton="cours">En cours</Etat>;
  if (s.state === 'manquante') return <Etat ton="manque">Manque</Etat>;
  if (s.state === 'en_retard') return <Etat ton="manque">En retard</Etat>;
  return <Etat ton="ok">À jour</Etat>;
}

type Props = {
  d: Donnees;
  now: number;
  bloque: boolean;
  occupees: ReadonlySet<string>;
  ouvrir: (source: string) => void;
  relancer: (s: Source) => void;
};

function Table({ d, l, now, bloque, occupees, ouvrir, relancer }: Props & { l: Source[] }) {
  return (
    <section className="c tab">
      {l.map((s) => {
        const f = ficheDe(s.source);
        const date = dateDe(s, d);
        const occupee = occupees.has(s.source) || s.state === 'en_cours';
        const souci = s.state === 'manquante' || s.state === 'en_retard';
        return (
          <div className="l" key={s.source}>
            <span className="pic">
              <Icone nom={f.icone} />
            </span>
            <button className="nom" onClick={() => ouvrir(s.source)}>
              {f.nom}
            </button>
            <span className="nb">{s.okAt === null ? <span className="gris">Aucun</span> : volume(s)}</span>
            <span className="quand">
              {date === null ? 'Jamais' : quand(date, now)}
              <span className="gris petit rythme">{rythme(s)}</span>
            </span>
            <EtatSource s={s} occupee={occupee} />
            {!f.ailleurs && (
              <button className={`bt s ${souci ? '' : 'doux'}`} aria-label={`Relancer, ${f.nom}`} disabled={bloque || occupee} onClick={() => relancer(s)}>
                Relancer
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function VueDonnees(p: Props) {
  const l = ranger(p.d.sources);
  const taches = l.filter((s) => ficheDe(s.source).tache);
  return (
    <>
      <Table l={l.filter((s) => !ficheDe(s.source).tache)} {...p} />
      {taches.length > 0 && (
        <>
          <h2 className="partie">Tâches de fond</h2>
          <Table l={taches} {...p} />
        </>
      )}
    </>
  );
}
