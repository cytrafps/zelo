import { DESSINS, type NomIcone } from './dessins';
import type { Consigne, Ton } from './etat';

export const Icone = ({ nom }: { nom: NomIcone }) => (
  <svg className="i" viewBox="0 -960 960 960" aria-hidden="true">
    <path d={DESSINS[nom]} />
  </svg>
);

/** Les panneaux du bandeau sont ceux de la route : tout droit, attention, sens interdit. */
export function Panneau({ nom }: { nom: Consigne['panneau'] }) {
  if (nom === 'droit')
    return (
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="38" fill="#fff" />
        <circle cx="40" cy="40" r="34.5" fill="#1B6EF3" />
        <path d="M40 62V26" stroke="#fff" strokeWidth="9" />
        <path d="M40 13 57 35H23z" fill="#fff" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  if (nom === 'attention')
    return (
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <path d="M40 13 70 66H10z" fill="#fff" stroke="#fff" strokeWidth="16" strokeLinejoin="round" />
        <path d="M40 13 70 66H10z" fill="#fff" stroke="#D9341C" strokeWidth="9" strokeLinejoin="round" />
        <path d="M40 30v17" stroke="#15181D" strokeWidth="7" strokeLinecap="round" />
        <circle cx="40" cy="57.5" r="4.2" fill="#15181D" />
      </svg>
    );
  if (nom === 'attente')
    return (
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="34" fill="none" stroke="#ffffff33" strokeWidth="8" />
        <path className="arc" d="M40 6a34 34 0 0 1 34 34" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="38" fill="#fff" />
      <circle cx="40" cy="40" r="34.5" fill="#D9341C" />
      <rect x="17" y="33" width="46" height="14" rx="2" fill="#fff" />
    </svg>
  );
}

const ICONE_TON = { ok: 'check_circle', manque: 'warning', panne: 'error' } as const;
export const Etat = ({ ton, children }: { ton: Ton | 'cours'; children: string }) => (
  <span className={`e ${ton}`}>
    {ton === 'cours' ? <i className="tourne" /> : <Icone nom={ICONE_TON[ton]} />}
    {children}
  </span>
);
