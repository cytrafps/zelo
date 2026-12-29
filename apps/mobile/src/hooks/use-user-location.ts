import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

import type { Allure } from '@/hooks/use-en-roulant';
import { kmhDe } from '@/utils/en-roulant';
import { course, keepFix, type TimedFix } from '@/utils/geo';
import { within } from '@/utils/net';

export type Position = { lat: number; lon: number };

/** Au-delà, le cap mesuré ne dit plus rien de la direction actuelle. */
const HEADING_TTL_MS = 10_000;
/** Dernière position connue acceptée pour partir : récente et à moins de 100 m près. */
const LAST_KNOWN = { maxAge: 60_000, requiredAccuracy: 100 };
/** Sans fix dans ce délai (tunnel, parking souterrain), on abandonne plutôt que figer l'écran. */
const FIX_TIMEOUT_MS = 5_000;

/**
 * Position de l'utilisateur, au premier plan uniquement (pas de suivi en arrière-plan), une fois
 * l'autorisation donnée, mise à jour tous les 20 m : elle sert à centrer la carte, signaler et partir.
 * `watch` à false (pendant le guidage, qui a son propre suivi précis) coupe l'abonnement.
 */
export function useUserLocation(watch = true) {
  const [permission, requestPermission] = Location.useForegroundPermissions();
  const [position, setPosition] = useState<Position | null>(null);
  // Vitesse du dernier point : la recherche passe à la voix en roulant (#373).
  const [allure, setAllure] = useState<Allure | null>(null);
  const lastCourse = useRef<{ heading: number | null; at: number }>({ heading: null, at: 0 });
  const retenue = useRef<TimedFix | null>(null);
  const granted = permission?.granted ?? false;
  // Android 12 et plus, iOS 14 et plus : « position approximative », à 2 km près. Inutilisable pour conduire.
  const approximative = granted && (permission?.android?.accuracy === 'coarse' || permission?.ios?.accuracy === 'reduced');
  // Jamais demandée au lancement (choix de design, accessibilite-vie-privee.md) : seulement sur un
  // geste qui en a besoin, « Partir » ou « ma position », par `locate`. La raison est alors évidente.

  useEffect(() => {
    if (!granted || !watch) return;
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    // High : le GPS. Balanced se contente du Wi-Fi et des antennes, à une centaine de mètres près et sans vitesse.
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 20 }, (l) => {
      const next: TimedFix = { lat: l.coords.latitude, lon: l.coords.longitude, accuracy: l.coords.accuracy, at: l.timestamp };
      if (keepFix(retenue.current, next) !== next) return;
      retenue.current = next;
      lastCourse.current = { heading: course(l.coords), at: l.timestamp };
      setPosition({ lat: l.coords.latitude, lon: l.coords.longitude });
      setAllure({ kmh: kmhDe(l.coords.speed), at: Date.now() });
    })
      .then((s) => (cancelled ? s.remove() : (sub = s)))
      .catch(() => {
        // Services de localisation coupés : la carte reste utilisable, `locate` redemandera.
      });
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [granted, watch]);

  /** Position actuelle, en demandant l'autorisation si besoin ; null si refusée ou introuvable. */
  const locate = async (): Promise<Position | null> => {
    // Position approximative : Android propose alors de passer à la position exacte.
    if ((!granted || approximative) && !(await requestPermission()).granted) return null;
    if (position) return position;
    try {
      const l =
        (await Location.getLastKnownPositionAsync(LAST_KNOWN)) ??
        (await within(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), FIX_TIMEOUT_MS));
      return { lat: l.coords.latitude, lon: l.coords.longitude };
    } catch {
      return null;
    }
  };

  /** Demande la position exacte ; déjà refusée, seuls les réglages du téléphone peuvent la rendre. */
  const preciser = async () => {
    const p = await requestPermission();
    if (p.android?.accuracy === 'coarse' || p.ios?.accuracy === 'reduced') await Linking.openSettings();
  };

  /** Cap de déplacement si l'on roule en ce moment, sinon null (voir `course`). */
  const heading = () => (Date.now() - lastCourse.current.at < HEADING_TTL_MS ? lastCourse.current.heading : null);

  return { granted, approximative, position, allure, locate, preciser, heading };
}
