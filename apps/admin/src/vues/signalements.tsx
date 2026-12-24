import { useEffect, useMemo, useState } from 'react';

import { type Donnees, communeDe, type Interdiction, type NouvelleInterdiction, rueDe, type Signalement } from '../api';
import { Carte } from '../carte';
import { Icone } from '../dessin';
import { cachable, imageGenre, nomGenre } from '../genres';
import { heure, ms, quand } from '../temps';

const LAT_M = 111_320;
const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lon - b.lon) * LAT_M * Math.cos((a.lat * Math.PI) / 180), (a.lat - b.lat) * LAT_M);

/** Un lieu cherché une fois : ni un signalement ni une interdiction ne bougent. */
const lieux = new Map<string, Promise<string | null>>();
function useLieu(cle: string, chercher: () => Promise<string | null>) {
  const [lieu, setLieu] = useState<{ cle: string; nom: string | null } | null>(null);
  useEffect(() => {
    let vivant = true;
    if (!lieux.has(cle)) {
      const p = chercher();
      lieux.set(cle, p);
      p.catch(() => lieux.delete(cle)); // réseau coupé : nouvel essai au prochain affichage
    }
    lieux.get(cle)!.then(
      (nom) => vivant && setLieu({ cle, nom }),
      () => vivant && setLieu({ cle, nom: null }),
    );
    return () => {
      vivant = false;
    };
    // chercher ne dépend que de cle.
  }, [cle]);
  return lieu?.cle === cle ? (lieu.nom ?? 'Lieu inconnu') : '…';
}

function LigneSignalement({ s, choisi, now, choisir, retirer }: { s: Signalement; choisi: boolean; now: number; choisir: () => void; retirer: () => void }) {
  const rue = useLieu(`s${s.id}`, () => rueDe(s.lat, s.lon));
  return (
    <li>
      <button className="it" aria-pressed={choisi} onClick={choisir}>
        <img src={imageGenre(s.kind)} alt="" />
        <span>
          <b>{nomGenre(s.kind)}</b>
          <span>{rue}</span>
          <span>
            {quand(s.createdAt, now)}, {s.confirmations ? `confirmé ${s.confirmations} fois` : 'pas encore confirmé'}
          </span>
        </span>
      </button>
      {choisi && (
        <div className="sact">
          <button className="bt s rouge" onClick={retirer}>
            Retirer
          </button>
        </div>
      )}
    </li>
  );
}

const rayon = (m: number) => `${(m / 1000).toLocaleString('fr-FR')} km`;

function LigneInterdiction({ z, lever, bloque }: { z: Interdiction; lever: () => void; bloque: boolean }) {
  const ville = useLieu(`z${z.id}`, () => communeDe(z.lat, z.lon));
  return (
    <li className="it">
      <span className="pic">
        <Icone nom="do_not_disturb_on" />
      </span>
      <span>
        <b>Zone interdite</b>
        <span>
          {ville}, {rayon(z.radiusM)}, jusqu’à {heure(z.endsAt)}
        </span>
        <span>Par {z.author}</span>
      </span>
      <button className="bt doux s" onClick={lever} disabled={bloque}>
        Lever
      </button>
    </li>
  );
}

type Projet = { lat: number; lon: number; radiusM: number; heures: number; agglo: boolean | null };

/** La loi arrête le rayon à 2 km en ville, 10 km ailleurs, 12 h au plus (L130-11, ADR 0027). */
const MAX_VILLE = 2000;
const RAYONS = [1000, 2000, 5000, 10_000];
const DUREES = [1, 2, 6, 12];

function Reglage({
  p,
  regler,
  fermer,
  interdire,
  signalements,
  now,
  envoi,
}: {
  p: Projet;
  regler: (p: Projet) => void;
  fermer: () => void;
  interdire: () => void;
  signalements: Signalement[];
  now: number;
  envoi: boolean;
}) {
  // Arrondie comme pour l'IGN : tant qu'elle ne change pas de maille, la commune n'est pas redemandée.
  const cle = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
  const ville = useLieu(cle, () => communeDe(p.lat, p.lon));
  const caches = signalements.filter((s) => cachable(s.kind) && metres(p, s) < p.radiusM);
  const effet =
    caches.length === 0
      ? 'Ne cache aucun signalement en ce moment'
      : caches.length === 1
        ? `Cache 1 signalement : ${nomGenre(caches[0]!.kind).toLowerCase()}`
        : `Cache ${caches.length} signalements`;
  return (
    <div className="zone">
      <div className="haut">
        <h2>Interdire une zone</h2>
        <button className="rond" onClick={fermer} aria-label="Fermer">
          <Icone nom="close" />
        </button>
      </div>
      <p className="gris">Sur ordre de la préfecture seulement. Un appui sur la carte place la zone. Les accidents et les obstacles restent visibles.</p>
      <div className="lieu">
        <Icone nom="do_not_disturb_on" />
        <span>
          <b>{ville}</b>
          <span>{effet}</span>
        </span>
      </div>
      <div>
        <h3>D’après l’ordre, le contrôle est</h3>
        <div className="choix">
          {([true, false] as const).map((v) => (
            <button
              key={String(v)}
              aria-pressed={p.agglo === v}
              onClick={() => regler({ ...p, agglo: v, radiusM: v ? Math.min(p.radiusM, MAX_VILLE) : p.radiusM })}
            >
              {v ? 'En ville' : 'Hors des villes'}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3>Rayon</h3>
        <p className="gris petit">{p.agglo === false ? '10 km au plus hors des villes' : '2 km au plus en ville'}</p>
        <div className="choix">
          {RAYONS.map((r) => (
            <button key={r} aria-pressed={p.radiusM === r} disabled={r > MAX_VILLE && p.agglo !== false} onClick={() => regler({ ...p, radiusM: r })}>
              {rayon(r)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3>Durée</h3>
        <p className="gris petit">2 h au plus pour un contrôle d’alcool ou de drogue</p>
        <div className="choix">
          {DUREES.map((h) => (
            <button key={h} aria-pressed={p.heures === h} onClick={() => regler({ ...p, heures: h })}>
              {h} h
            </button>
          ))}
        </div>
      </div>
      <button className="bt rouge" disabled={p.agglo === null || envoi} onClick={interdire}>
        Interdire jusqu’à {heure(now + p.heures * 3_600_000)}
      </button>
    </div>
  );
}

type Props = {
  d: Donnees;
  now: number;
  nuit: boolean;
  bloque: boolean;
  retires: ReadonlySet<number>;
  retirer: (s: Signalement) => void;
  lever: (z: Interdiction) => void;
  /** Vrai si l'API a accepté l'interdiction. */
  interdire: (z: NouvelleInterdiction) => Promise<boolean>;
};
const MAX_LISTE = 100;
const REIMS = { lat: 49.2583, lon: 4.0317 };

export function VueSignalements({ d, now, nuit, bloque, retires, retirer, lever, interdire }: Props) {
  const [choisi, setChoisi] = useState<number | null>(null);
  const [projet, setProjet] = useState<Projet | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const signalements = useMemo(() => d.signalements.filter((s) => !retires.has(s.id)), [d.signalements, retires]);
  const zones = useMemo(() => d.interdictions.filter((z) => ms(z.endsAt) > now), [d.interdictions, now]);
  const sel = signalements.find((s) => s.id === choisi) ?? null;
  const basculer = (id: number) => setChoisi((c) => (c === id ? null : id));

  useEffect(() => {
    if (!projet) return;
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setProjet(null);
    addEventListener('keydown', echap);
    return () => removeEventListener('keydown', echap);
  }, [projet]);

  const envoyer = async () => {
    if (!projet || projet.agglo === null) return;
    setEnvoi(true);
    if (await interdire({ lat: projet.lat, lon: projet.lon, radiusM: projet.radiusM, minutes: projet.heures * 60, agglo: projet.agglo })) setProjet(null);
    setEnvoi(false);
  };
  return (
    <div className="sig">
      <section className="c">
        {projet ? (
          <Reglage
            p={projet}
            regler={setProjet}
            fermer={() => setProjet(null)}
            interdire={() => void envoyer()}
            signalements={signalements}
            now={now}
            envoi={envoi || bloque}
          />
        ) : (
          <>
            <ul>
              {zones.map((z) => (
                <LigneInterdiction key={z.id} z={z} lever={() => lever(z)} bloque={bloque} />
              ))}
              {signalements.slice(0, MAX_LISTE).map((s) => (
                <LigneSignalement key={s.id} s={s} choisi={s.id === choisi} now={now} choisir={() => basculer(s.id)} retirer={() => retirer(s)} />
              ))}
            </ul>
            {signalements.length === 0 && <p className="gris rien">Aucun signalement en ce moment.</p>}
            {signalements.length > MAX_LISTE && <p className="gris petit rien">Les {signalements.length - MAX_LISTE} plus anciens sont sur la carte.</p>}
            <div className="pied">
              <button
                className="bt doux"
                disabled={bloque}
                onClick={() => {
                  setProjet({ ...(sel ? { lat: sel.lat, lon: sel.lon } : REIMS), radiusM: 2000, heures: 2, agglo: null });
                  setChoisi(null);
                }}
              >
                Interdire une zone
              </button>
            </div>
          </>
        )}
      </section>
      <Carte
        nuit={nuit}
        signalements={signalements}
        choisi={projet ? null : sel}
        zones={zones}
        projet={projet}
        choisir={basculer}
        placer={(lat, lon) => setProjet((p) => p && { ...p, lat, lon })}
      />
    </div>
  );
}
