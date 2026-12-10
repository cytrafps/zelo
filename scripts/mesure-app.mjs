#!/usr/bin/env node
// Mesures de l'app sur le téléphone (#258), sans recopier les sorties à la main.
// Protocole : docs/produit/vision/mesure-app.md. Il faut adb et le téléphone branché en débogage USB.
//
//   node scripts/mesure-app.mjs debut          remet les compteurs à zéro, note l'heure et la batterie
//   (débrancher le téléphone, faire la situation A, B ou C, le rebrancher)
//   node scripts/mesure-app.mjs fin B          relève tout, garde les sorties brutes, ajoute une ligne
//                                              à mesures/resultats.csv et l'affiche
//   --paquet app.zelo                          autre application (ex. com.google.android.apps.maps)
//
// Les sorties brutes vont dans mesures/<date>-<situation>-<paquet>/ (dossier ignoré par Git).

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** « Janky frames: 12 (3.41%) » et les centiles de gfxinfo. */
export function parseGfx(text) {
  const num = (re) => {
    const m = text.match(re);
    return m ? Number(m[1]) : null;
  };
  return {
    frames: num(/Total frames rendered:\s*(\d+)/),
    jankyPct: num(/Janky frames:\s*\d+\s*\(([\d.]+)%\)/),
    p95ms: num(/95th percentile:\s*(\d+)ms/),
    p99ms: num(/99th percentile:\s*(\d+)ms/),
  };
}

/** « level: 87 » de dumpsys battery. */
export function parseBatteryLevel(text) {
  const m = text.match(/^\s*level:\s*(\d+)/m);
  return m ? Number(m[1]) : null;
}

/** « userId=10234 » de dumpsys package. */
export function parseUid(text) {
  const m = text.match(/userId=(\d+)/);
  return m ? Number(m[1]) : null;
}

/**
 * Octets reçus et envoyés par l'uid sur le réseau mobile depuis `since` (secondes Unix), d'après
 * dumpsys netstats detail : une ligne « ident=[{type=MOBILE…}] uid=… tag=0x0 », puis ses seaux
 * « st=… rb=… tb=… ». Les seaux étiquetés (tag ≠ 0x0) sont déjà comptés dans tag=0x0.
 */
export function parseNetstats(text, uid, since = 0) {
  let rx = 0, tx = 0, inUid = false;
  for (const line of text.split('\n')) {
    const head = line.match(/ident=\[(.*)\]\s+uid=(-?\d+)\s+set=\S+\s+tag=(0x[0-9a-f]+)/i);
    if (head) {
      inUid = Number(head[2]) === uid && head[3] === '0x0' && /type=MOBILE/.test(head[1]);
      continue;
    }
    if (!inUid) continue;
    const b = line.match(/st=(\d+)\s+rb=(\d+)\s+rp=\d+\s+tb=(\d+)/);
    if (b && Number(b[1]) >= since - 7200) {
      rx += Number(b[2]);
      tx += Number(b[3]);
    }
  }
  return { rx, tx };
}

/** Une ligne de résultats, prête pour le tableau du protocole. */
export function summarize({ situation, paquet, start, end, levelStart, levelEnd, gfx, net }) {
  const hours = (end - start) / 3_600_000;
  const pctPerHour = levelStart !== null && levelEnd !== null && hours > 0 ? (levelStart - levelEnd) / hours : null;
  return {
    date: new Date(start).toISOString().slice(0, 16),
    situation,
    paquet,
    minutes: Math.round(hours * 60),
    batterie_pct_h: pctPerHour === null ? '' : pctPerHour.toFixed(1),
    donnees_mo: ((net.rx + net.tx) / 1e6).toFixed(1),
    images_ratees_pct: gfx.jankyPct ?? '',
    rendu_p95_ms: gfx.p95ms ?? '',
    rendu_p99_ms: gfx.p99ms ?? '',
    images: gfx.frames ?? '',
  };
}

const adb = (...args) => execFileSync('adb', ['shell', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });

function main() {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--paquet');
  const paquet = i >= 0 ? argv[i + 1] : 'app.zelo';
  const [cmd, situation] = argv.filter((_, k) => k !== i && k !== i + 1);
  mkdirSync('mesures', { recursive: true });
  const state = join('mesures', `.debut-${paquet}.json`);

  if (cmd === 'debut') {
    adb('dumpsys', 'batterystats', '--reset');
    adb('dumpsys', 'gfxinfo', paquet, 'reset');
    const levelStart = parseBatteryLevel(adb('dumpsys', 'battery'));
    writeFileSync(state, JSON.stringify({ start: Date.now(), levelStart }));
    console.log(`Compteurs remis à zéro, batterie à ${levelStart} %. Débranche le téléphone et lance la situation.`);
    return;
  }
  if (cmd !== 'fin' || !/^[ABC]$/.test(situation ?? '')) {
    console.error('usage : node scripts/mesure-app.mjs debut | fin <A|B|C> [--paquet app.zelo]');
    process.exit(2);
  }
  if (!existsSync(state)) {
    console.error('Pas de mesure en cours : lance d’abord « debut ».');
    process.exit(1);
  }
  const { start, levelStart } = JSON.parse(readFileSync(state, 'utf8'));
  const end = Date.now();
  const raw = {
    battery: adb('dumpsys', 'battery'),
    gfxinfo: adb('dumpsys', 'gfxinfo', paquet),
    batterystats: adb('dumpsys', 'batterystats', paquet),
    package: adb('dumpsys', 'package', paquet),
    netstats: adb('dumpsys', 'netstats', 'detail'),
  };
  const dir = join('mesures', `${new Date(start).toISOString().slice(0, 16).replace(':', 'h')}-${situation}-${paquet}`);
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(raw)) writeFileSync(join(dir, `${name}.txt`), text);

  const uid = parseUid(raw.package);
  const row = summarize({
    situation,
    paquet,
    start,
    end,
    levelStart,
    levelEnd: parseBatteryLevel(raw.battery),
    gfx: parseGfx(raw.gfxinfo),
    net: uid === null ? { rx: 0, tx: 0 } : parseNetstats(raw.netstats, uid, start / 1000),
  });
  const csv = join('mesures', 'resultats.csv');
  if (!existsSync(csv)) appendFileSync(csv, Object.keys(row).join(',') + '\n');
  appendFileSync(csv, Object.values(row).join(',') + '\n');
  console.table(row);
  console.log(`Sorties brutes dans ${dir}. Si une valeur est vide, regarde le fichier : le format a pu changer.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
