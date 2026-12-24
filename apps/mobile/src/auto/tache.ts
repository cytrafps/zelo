import { AppRegistry } from 'react-native';

import { getRoutes } from '@/api/zelo';
import { styleVoiture } from '@/auto/style';
import { dire, taire } from '@/utils/dire';
import { avancer, suivre } from '@/utils/moteur';

import { onVoitureArret, onVoiturePosition, poserMessage, poserStyles, poserTrace, poserVue } from '../../modules/zelo-auto';

/** Prototype (#392) : une seule destination, une gare. */
const DESTINATION = { lat: 49.3666, lon: 4.1463 };
const RECALCUL_MS = 15_000;

/**
 * Le guidage de l'écran de la voiture, sans écran du téléphone : `Guidage.kt` lance cette tâche, au besoin
 * dans une app fermée, lui donne les positions et affiche la vue qu'elle rend.
 */
async function guider(depart: { lat: number; lon: number }) {
  const arrete = new Promise<void>((fin) => {
    const abonnement = onVoitureArret(() => {
      abonnement?.remove();
      fin();
    });
  });
  poserStyles(JSON.stringify(styleVoiture(false)), JSON.stringify(styleVoiture(true)));
  const calculer = async (from: { lat: number; lon: number }, heading?: number | null) => {
    const [route] = await getRoutes(from, DESTINATION, 'car', { heading });
    poserTrace(route.coordinates.flat());
    return suivre(route);
  };
  let suivi = await calculer(depart);
  let recalcul = false;
  let dernier = 0;

  const positions = onVoiturePosition((fix) => {
    const r = avancer(suivi, fix, Date.now());
    suivi = r.suivi;
    poserVue({ ...r.vue, arrive: r.arrive, at: fix.at });
    if (recalcul) return;
    if (r.dire) dire(r.dire);
    if (r.recalculer && Date.now() - dernier > RECALCUL_MS) {
      recalcul = true;
      dernier = Date.now();
      calculer(fix, fix.heading)
        .then((s) => (suivi = s), () => undefined)
        .finally(() => (recalcul = false));
    }
  });
  await arrete;
  positions?.remove();
  taire();
}

AppRegistry.registerHeadlessTask('ZeloAuto', () => (depart) =>
  guider(depart).catch((e: unknown) => poserMessage(e instanceof Error ? e.message : 'Trajet indisponible')),
);
