import 'maplibre-gl/dist/maplibre-gl.css';

import * as maplibregl from 'maplibre-gl';
// Le worker de MapLibre 6 est un module à part : Vite le publie tel quel et on lui donne son adresse.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { Signalement } from './api';
import { carteStyle } from './carte-style';
import { imageGenre, nomGenre } from './genres';

maplibregl.setWorkerUrl(workerUrl);

export type Zone = { lat: number; lon: number; radiusM: number };

const FRANCE: [[number, number], [number, number]] = [
  [-4.6, 42.2],
  [8, 51],
];
const LAT_M = 111_320;
/** Deux repères à moins de 40 px se recouvrent : ils n'en font plus qu'un, avec leur nombre. */
const GROUPE_PX = 40;

function cercle({ lat, lon, radiusM }: Zone) {
  const points = Array.from({ length: 65 }, (_, k) => {
    const a = (k * Math.PI) / 32;
    return [lon + (radiusM * Math.cos(a)) / (LAT_M * Math.cos((lat * Math.PI) / 180)), lat + (radiusM * Math.sin(a)) / LAT_M];
  });
  return { type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [points] } };
}

type Props = {
  nuit: boolean;
  signalements: Signalement[];
  choisi: Signalement | null;
  zones: Zone[];
  /** La zone en cours de réglage : un appui sur la carte la déplace. */
  projet: Zone | null;
  choisir: (id: number) => void;
  placer: (lat: number, lon: number) => void;
};

export function Carte({ nuit, signalements, choisi, zones, projet, choisir, placer }: Props) {
  const boite = useRef<HTMLDivElement>(null);
  const [carte, setCarte] = useState<maplibregl.Map | null>(null);
  /** Change à chaque fin de zoom : les groupes de repères dépendent de l'échelle. */
  const [vue, setVue] = useState(0);
  const [style, setStyle] = useState(0);
  const appui = useEffectEvent((e: maplibregl.MapMouseEvent) => projet && placer(e.lngLat.lat, e.lngLat.lng));

  useEffect(() => {
    const m = new maplibregl.Map({
      container: boite.current!,
      style: carteStyle(nuit),
      bounds: FRANCE,
      fitBoundsOptions: { padding: 24 },
      minZoom: 3.6,
      maxZoom: 17,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.on('zoomend', () => setVue((v) => v + 1));
    m.on('style.load', () => setStyle((v) => v + 1));
    m.on('click', appui);
    const taille = new ResizeObserver(() => m.resize());
    taille.observe(boite.current!);
    setCarte(m);
    return () => {
      taille.disconnect();
      m.remove();
    };
    // nuit : le style de départ seulement, l'effet suivant le change.
  }, []);

  const premier = useRef(true);
  useEffect(() => {
    if (!premier.current) carte?.setStyle(carteStyle(nuit), { diff: false });
    premier.current = carte === null;
  }, [carte, nuit]);

  useEffect(() => {
    const s = carte?.getSource<maplibregl.GeoJSONSource>('zones');
    void s?.setData({ type: 'FeatureCollection', features: [...zones, ...(projet ? [projet] : [])].map(cercle) });
  }, [carte, style, zones, projet]);

  // Caméra : sur le signalement choisi, sur la zone à régler, sinon sur la France.
  const visee = projet ? `z${projet.radiusM}` : choisi ? `s${choisi.id}` : '';
  const avant = useRef('');
  useEffect(() => {
    if (!carte || visee === avant.current) return;
    const fini = avant.current;
    avant.current = visee;
    // Le rayon change : le cercle entier reste dans le cadre.
    if (projet) carte.flyTo({ center: [projet.lon, projet.lat], zoom: 13.4 - Math.log2(projet.radiusM / 1000) });
    else if (choisi) carte.flyTo({ center: [choisi.lon, choisi.lat], zoom: Math.max(carte.getZoom(), 14) });
    else if (fini.startsWith('s')) carte.fitBounds(FRANCE, { padding: 24 }); // après une zone, on reste devant elle
  }, [carte, visee, projet, choisi]);

  const clic = useEffectEvent((l: Signalement[], s: Signalement) => {
    if (projet) return placer(s.lat, s.lon);
    if (l.length === 1 || s.id === choisi?.id || carte!.getZoom() > 15.5) return choisir(s.id);
    const b = new maplibregl.LngLatBounds();
    for (const x of l) b.extend([x.lon, x.lat]);
    carte!.fitBounds(b, { padding: 90, maxZoom: 16 });
  });
  useEffect(() => {
    if (!carte) return;
    const groupes: { x: number; y: number; l: Signalement[] }[] = [];
    for (const s of signalements) {
      const { x, y } = carte.project([s.lon, s.lat]);
      const g = groupes.find((q) => Math.hypot(q.x - x, q.y - y) < GROUPE_PX);
      if (g) g.l.push(s);
      else groupes.push({ x, y, l: [s] });
    }
    const reperes = groupes.map(({ l }) => {
      const s = l.find((x) => x.id === choisi?.id) ?? l[0]!;
      const e = document.createElement('button');
      e.className = `mk ${s.id === choisi?.id ? 'on' : ''}`;
      e.setAttribute('aria-label', l.length > 1 ? `${l.length} signalements` : nomGenre(s.kind));
      const i = new Image();
      i.src = imageGenre(s.kind);
      i.alt = '';
      e.append(i);
      if (l.length > 1) {
        const n = document.createElement('em');
        n.textContent = String(l.length);
        e.append(n);
      }
      e.onclick = (v) => {
        v.stopPropagation();
        clic(l, s);
      };
      return new maplibregl.Marker({ element: e }).setLngLat([s.lon, s.lat]).addTo(carte);
    });
    return () => reperes.forEach((r) => r.remove());
  }, [carte, vue, signalements, choisi]);

  return (
    <div id="cadre">
      <div id="carte" ref={boite} role="region" aria-label="Carte des signalements" />
      <div id="credit">
        <a href="https://openfreemap.org" target="_blank" rel="noopener">
          OpenFreeMap
        </a>{' '}
        <a href="https://www.openmaptiles.org" target="_blank" rel="noopener">
          © OpenMapTiles
        </a>{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
          © OpenStreetMap
        </a>
      </div>
    </div>
  );
}
