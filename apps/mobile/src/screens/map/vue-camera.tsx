import { useEffect, useEffectEvent } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { readStored, useStored } from '@/hooks/use-stored';

import { arreter, demanderPermission, demarrer, guider, onErreur, visionDisponible, VueRoute3D } from '../../../modules/zelo-vision';

/** Le mode caméra du guidage existe-t-il sur ce téléphone ? Android et module de vision présent. */
export const cameraGuidage = Platform.OS === 'android' && visionDisponible && VueRoute3D !== null;

export const CLE_CAMERA = 'zelo.guidage.camera';
const CLE_REGLEE = 'zelo.camera.reglee';
/** Temps laissé à l'auto-réglage des lignes, en ligne droite, au tout premier passage. */
const REGLAGE_MS = 10_000;

/**
 * Fond du guidage en mode caméra (maquette guidage-camera.html, #129) : la vue 3D native de la vision, qui
 * redessine les véhicules, les deux-roues, les piétons et les lignes de la voie. La vidéo n'est jamais montrée
 * (R412-6-2) et aucune image ne sort du module. Le trajet et le virage viennent de `guider()`, appelé par le
 * guidage. À placer avant les boutons de la carte : la surface native passerait sinon devant eux.
 */
export function VueCamera({ onReglage, onIndisponible }: { onReglage: (enCours: boolean) => void; onIndisponible: (message: string) => void }) {
  const [, setReglee] = useStored(CLE_REGLEE, false);
  const reglage = useEffectEvent(onReglage);
  const indisponible = useEffectEvent(onIndisponible);

  useEffect(() => {
    let fini = false;
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    const echec = (m: string) => !fini && indisponible(m);
    const abonnement = onErreur(() => echec('Caméra indisponible. Retour à la carte.'));
    (async () => {
      if (!(await demanderPermission())) return echec('Caméra refusée. Retour à la carte.');
      await demarrer({ cadence: 15 });
      if (fini || readStored(CLE_REGLEE, false)) return;
      reglage(true);
      minuteur = setTimeout(() => {
        reglage(false);
        setReglee(true);
      }, REGLAGE_MS);
    })().catch(() => echec('Caméra indisponible. Retour à la carte.'));
    return () => {
      fini = true;
      clearTimeout(minuteur);
      abonnement?.remove();
      guider(null);
      arreter();
      reglage(false);
    };
  }, [setReglee]);

  return VueRoute3D ? <VueRoute3D style={StyleSheet.absoluteFill} /> : null;
}
