// Tuiles OpenFreeMap (OpenStreetMap, ODbL) des villes de la maquette, réduites à ce que lit map-style.ts.
//     npm i vt-pbf @mapbox/vector-tile@1 pbf@3 dans le dossier de travail, puis node tuiles.mjs <dossier>
import fs from 'node:fs'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const W = process.argv[2], req = createRequire(`${W}/x.js`), { VectorTile } = req('@mapbox/vector-tile'), Pbf = req('pbf'), vtpbf = req('vt-pbf');
const garde = { park: [], landcover: ['class'], water: ['brunnel'], waterway: ['brunnel'], transportation: ['class', 'brunnel'], building: ['render_height', 'render_min_height', 'hide_3d'], transportation_name: ['name', 'class'], place: ['name', 'class'] };
const X = (l, z) => Math.floor((l + 180) / 360 * 2 ** z), Y = (l, z) => Math.floor((1 - Math.log(Math.tan(l * Math.PI / 180) + 1 / Math.cos(l * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
const VILLES = { reims: [4.034, 49.254], lyon: [4.842, 45.757], strasbourg: [7.752, 48.580] }, PORTEE = { 14: [.020, .010], 13: [.066, .036], 12: [.13, .07], 11: [.2, .1] };
const url = JSON.parse(execFileSync('curl', ['-s', 'https://tiles.openfreemap.org/planet'])).tiles[0], out = {}; let tot = 0;
for (const [lon, lat] of Object.values(VILLES)) for (const [zz, [dx, dy]] of Object.entries(PORTEE)) for (let z = +zz, x = X(lon - dx, z); x <= X(lon + dx, z); x++) for (let y = Y(lat + dy, z); y <= Y(lat - dy, z); y++) {
  const vt = new VectorTile(new Pbf(execFileSync('curl', ['-s', '--compressed', url.replace('{z}', z).replace('{x}', x).replace('{y}', y)], { maxBuffer: 1e8 }))), layers = {};
  for (const [nom, att] of Object.entries(garde)) {
    const l = vt.layers[nom]; if (!l || (nom === 'building' && z < 14)) continue; const fs = [];
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i), p = {}; for (const k of att) if (f.properties[k] != null) p[k] = f.properties[k];
      if (p.hide_3d || (nom === 'landcover' && !['grass', 'wood'].includes(p.class)) || (nom === 'transportation' && ['rail', 'transit', 'ferry', 'pier', 'path', 'track', 'service'].includes(p.class)) || (nom === 'transportation' && z < 13 && p.class === 'minor') || (nom === 'transportation_name' && !['motorway', 'trunk', 'primary', 'secondary'].includes(p.class))) continue;
      const g = f.loadGeometry(); if (nom === 'building' && f.bbox && (b => (b[2] - b[0]) * (b[3] - b[1]) < 900)(f.bbox())) continue; fs.push({ id: f.id, type: f.type, properties: p, geometry: g, loadGeometry: () => g });
    }
    if (fs.length) layers[nom] = { version: 2, name: nom, extent: l.extent, length: fs.length, feature: i => fs[i] };
  }
  const r = zlib.gzipSync(Buffer.from(vtpbf({ layers })), { level: 9 }); out[`${z}/${x}/${y}`] = r.toString('base64'); tot += r.length;
}
fs.writeFileSync(`${W}/tuiles-site.json`, JSON.stringify(out)); console.log((tot / 1e6).toFixed(2), 'Mo', Object.keys(out).length, 'tuiles');
