import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react';

import type { Donnees } from './api';
import { Bulle } from './bulle';
import { serie } from './etat';
import { nombre } from './sources';
import { heure, heurePile, jourCourt, jourLong, jourSemaine, nomJour } from './temps';

const H = 210;
const D = 8;
const BAS = 26;

/** Trajets par heure ou par jour, comparés à la même période d'avant. */
export function Graphe({ d }: { d: Donnees }) {
  const { activite: act, periode } = d;
  const boite = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [i, setI] = useState<number | null>(null);
  useLayoutEffect(() => {
    const r = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    r.observe(boite.current!);
    return () => r.disconnect();
  }, []);

  const { a, avant, noms, max } = serie(act, periode);
  const n = a.length;
  const G = 16 + 8 * nombre(max).length;
  const x = (k: number) => G + ((W - G - D) * k) / (n - 1);
  const y = (v: number) => 8 + (H - BAS - 8) * (1 - v / max);
  const trace = (l: (number | null)[]) =>
    l.map((v, k) => (v === null ? '' : `${k > 0 && l[k - 1] != null ? 'L' : 'M'}${x(k).toFixed(1)},${y(v).toFixed(1)}`)).join('');
  const fin = a.findLastIndex((v) => v !== null);
  const jour = act.step === 'day';
  const at = (k: number) => act.trips[k]!.at;
  const titre = (k: number) =>
    (jour ? jourLong(at(k)) : `De ${heure(at(k))} à ${heure(new Date(at(k)).getTime() + 3_600_000)}`) + (k === fin ? ', en cours' : '');
  const rep = (k: number) => (jour ? (k === n - 1 ? 'Auj.' : periode === 7 ? jourSemaine(at(k)) : jourCourt(at(k))) : heurePile(at(k)));
  const reperes = !jour ? [0, 6, 12, 18, n - 1] : periode === 7 ? [0, 1, 2, 3, 4, 5, 6] : W < 420 ? [0, 14, 29] : [0, 7, 14, 21, 29];
  const legende = periode === 1 && n > 0 ? [noms[0], `${nomJour(at(0)).replace(/^./, (c) => c.toUpperCase())} dernier`] : noms;
  const compare = avant.some((v) => v !== null);
  // Le jour ou l'heure en cours n'est pas fini : son segment est en pointillé, sinon la courbe semble plonger.
  const plein = fin > 0 ? a.map((v, k) => (k === fin ? null : v)) : a;

  const montre = (e: PointerEvent) => {
    const r = boite.current!.getBoundingClientRect();
    setI(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - G) / (W - G - D)) * (n - 1)))));
  };
  const point = (k: number, v: number, couleur: string, r: number) => (
    <circle cx={x(k)} cy={y(v)} r={r} fill={couleur} stroke="var(--surface)" strokeWidth={2} />
  );
  const r = i === null ? null : boite.current!.getBoundingClientRect();
  return (
    <section className="c">
      <div className="th">
        <h2>Trajets calculés</h2>
        <div className="leg">
          <span style={{ '--k': 'var(--bleu)' }}>{legende[0]}</span>
          {compare && <span style={{ '--k': 'var(--avant)' }}>{legende[1]}</span>}
        </div>
      </div>
      <p className="gris petit">Par {jour ? 'jour' : 'heure'}</p>
      <div
        id="trafic"
        ref={boite}
        tabIndex={0}
        role="img"
        aria-label={`Trajets calculés par ${jour ? 'jour' : 'heure'}. ${a
          .map((v, k) => (v === null ? '' : `${titre(k)} : ${v}`))
          .filter(Boolean)
          .join(' ; ')}`}
        onPointerMove={montre}
        onPointerLeave={() => setI(null)}
        onBlur={() => setI(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          setI((k) => Math.max(0, Math.min(n - 1, (k ?? fin) + (e.key === 'ArrowRight' ? 1 : -1))));
        }}
      >
        {W > 0 && n > 1 && (
          <svg aria-hidden="true">
            {[0, max / 2, max].map((v) => (
              <g key={v}>
                <path d={`M${G} ${y(v)}H${W - D}`} stroke="var(--sep)" />
                <text x={G - 10} y={y(v) + 4} textAnchor="end">
                  {nombre(v)}
                </text>
              </g>
            ))}
            {reperes.map((k) => (
              <text key={k} x={x(k)} y={H - 4} textAnchor={k === n - 1 ? 'end' : k ? 'middle' : 'start'}>
                {rep(k)}
              </text>
            ))}
            <path className="t" d={trace(avant)} stroke="var(--avant)" strokeWidth={2} />
            <path className="t" d={trace(plein)} stroke="var(--bleu)" strokeWidth={2.5} />
            {plein !== a && a[fin - 1] != null && (
              <path className="t" d={`M${x(fin - 1)} ${y(a[fin - 1]!)}L${x(fin)} ${y(a[fin]!)}`} stroke="var(--bleu)" strokeWidth={2.5} strokeDasharray="1 6" />
            )}
            {i === null && fin >= 0 && point(fin, a[fin]!, 'var(--bleu)', 5)}
            {i !== null && (
              <>
                <path d={`M${x(i)} 8V${H - BAS}`} stroke="var(--t2)" strokeOpacity={0.5} />
                {avant[i] != null && point(i, avant[i]!, 'var(--avant)', 4.5)}
                {a[i] != null && point(i, a[i]!, 'var(--bleu)', 5)}
              </>
            )}
          </svg>
        )}
      </div>
      {i !== null && r && (
        <Bulle
          x={r.left + x(i)}
          y={r.top + 4}
          contenu={
            <>
              <span>{titre(i)}</span>
              {a[i] != null && (
                <div style={{ '--k': 'var(--bleu)' }}>
                  <b>{nombre(a[i]!)}</b> {a[i] === 1 ? 'trajet' : 'trajets'}
                </div>
              )}
              {avant[i] != null && (
                <div style={{ '--k': 'var(--avant)' }}>
                  <b>{nombre(avant[i]!)}</b> {legende[1]!.toLowerCase()}
                </div>
              )}
              {a[i] == null && avant[i] == null && <div>Aucune mesure</div>}
            </>
          }
        />
      )}
    </section>
  );
}
