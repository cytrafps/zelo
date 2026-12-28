import type { TimedFix } from './geo.ts';
import type { Route } from './route.ts';
import { limiteA } from './vitesse.ts';

// Trajet rejoué pour la soutenance (#362) : la position suit le tracé du guidage, sans GPS, une fois par
// seconde. Réservé aux versions de développement et de test : l'APK de production n'a pas EXPO_PUBLIC_DEMO.

export const CLE_DEMO = 'zelo.demo.trajet';

declare const __DEV__: boolean | undefined;
/** La démo existe-t-elle dans cette version ? Jamais dans le profil EAS « production ». */
export const demoPermise = (typeof __DEV__ !== 'undefined' && __DEV__ === true) || process.env.EXPO_PUBLIC_DEMO === '1';

/** Vitesse sans limitation connue, et vitesse aux manœuvres (km/h). */
const VILLE_KMH = 45;
const MANOEUVRE_KMH = 18;
/** Ralentissement : avant la manœuvre, et le temps d'en sortir (m). */
const AVANT_M = 40;
const APRES_M = 15;

/** Vitesse rejouée (m/s) à `s` mètres du départ : 90 % de la limitation, ralentie aux manœuvres, nulle à l'arrivée. */
export function vitesseDemo(route: Route, cum: readonly number[], s: number): number {
  const longueur = cum[cum.length - 1] ?? 0;
  if (s >= longueur) return 0;
  // Les limitations sont posées sur la distance de Valhalla, le tracé local en diffère un peu.
  const lim = limiteA(route.limits, longueur > 0 ? (s * route.distance) / longueur : 0);
  let kmh = lim ? Math.min(lim * 0.9, 110) : VILLE_KMH;
  for (const st of route.steps) {
    const at = cum[Math.min(st.shape, cum.length - 1)] ?? 0;
    if (at > 0 && s > at - AVANT_M && s < at + APRES_M) kmh = Math.min(kmh, MANOEUVRE_KMH);
  }
  return kmh / 3.6;
}

/** Position à `s` mètres le long du tracé, avec le cap du segment (degrés depuis le nord). */
export function pointA(route: Route, cum: readonly number[], s: number): { lat: number; lon: number; heading: number } {
  const c = route.coordinates;
  if (c.length < 2) return { lat: c[0]?.[1] ?? 0, lon: c[0]?.[0] ?? 0, heading: 0 };
  let i = 1;
  while (i < c.length - 1 && cum[i] < s) i++;
  const a = c[i - 1], b = c[i];
  const seg = cum[i] - cum[i - 1];
  const t = seg > 0 ? Math.min(1, Math.max(0, (s - cum[i - 1]) / seg)) : 0;
  const cos = Math.cos((a[1] * Math.PI) / 180);
  const heading = ((Math.atan2((b[0] - a[0]) * cos, b[1] - a[1]) * 180) / Math.PI + 360) % 360;
  return { lon: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t, heading };
}

/** La position rejouée suivante, `dt` secondes après celle à `s` mètres ; renvoie aussi la nouvelle distance. */
export function suivante(route: Route, cum: readonly number[], s: number, dt: number, at: number): { s: number; fix: TimedFix } {
  const longueur = cum[cum.length - 1] ?? 0;
  const v = vitesseDemo(route, cum, s);
  const s1 = Math.min(longueur, s + v * dt);
  const p = pointA(route, cum, s1);
  return { s: s1, fix: { lat: p.lat, lon: p.lon, heading: v > 0 ? p.heading : null, accuracy: 5, speed: v, at } };
}
