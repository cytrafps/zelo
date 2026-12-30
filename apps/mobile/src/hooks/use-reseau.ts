import * as Network from 'expo-network';
import { useEffect, useState } from 'react';

/** Un changement de réseau (Wi-Fi vers 5G) passe par un instant sans rien : il ne compte pas. */
const STABLE_MS = 3000;

/** `horsLigne` : seulement quand le téléphone le dit ; sans réponse, on se croit connecté. */
export function useReseau() {
  const r = Network.useNetworkState();
  const coupe = r.isConnected === false || r.isInternetReachable === false;
  const [horsLigne, setHorsLigne] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setHorsLigne(coupe), coupe ? STABLE_MS : 0);
    return () => clearTimeout(t);
  }, [coupe]);
  return { horsLigne, wifi: !coupe && r.type === Network.NetworkStateType.WIFI, mobile: r.type === Network.NetworkStateType.CELLULAR };
}
