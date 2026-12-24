import { useEffect, useState } from 'react';

import logo from '../../web/src/assets/icons/zelo-symbole.svg';
import { connexion } from './api';
import { Panneau } from './dessin';

export type Retour = 'refus' | 'echec' | null;

/** Le tableau de bord n'existe pas pour qui n'est pas de l'équipe. */
export function Entree({ retour }: { retour: Retour }) {
  const [part, setPart] = useState(false);
  useEffect(() => {
    // Retour en arrière depuis GitHub : la page revient telle quelle, bouton bloqué compris.
    const revient = () => setPart(false);
    addEventListener('pageshow', revient);
    return () => removeEventListener('pageshow', revient);
  }, []);
  const [titre, texte, bouton] = {
    refus: ['Accès refusé', 'Ce compte ne fait pas partie de l’équipe.', 'Changer de compte'],
    echec: ['Connexion interrompue', 'GitHub n’a pas confirmé le compte.', 'Réessayer'],
    '': ['Zelo Admin', 'Réservé à l’équipe.', 'Continuer avec GitHub'],
  }[retour ?? ''] as [string, string, string];
  return (
    <div id="entree">
      <div className="carte-e" role="main">
        <div className="p">{retour ? <Panneau nom={retour === 'refus' ? 'interdit' : 'attention'} /> : <img src={logo} alt="" />}</div>
        <h1>{titre}</h1>
        <p>{texte}</p>
        <button
          className="bt blanc"
          disabled={part}
          onClick={() => {
            setPart(true);
            location.href = connexion(retour === 'refus');
          }}
        >
          {part ? (
            <>
              <i className="tourne" />
              Connexion
            </>
          ) : (
            bouton
          )}
        </button>
      </div>
    </div>
  );
}
