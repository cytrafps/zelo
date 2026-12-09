#!/usr/bin/env node
// Relevés terrain des bornes (#159) : compare ce qu'on a vu sur place au statut officiel du même
// instant, et sort la part de statuts faux avec son intervalle de confiance.
//
//   node scripts/releves.mjs docs/produit/zelo-v2/releves/saisie.csv historique.csv
//
// historique.csv : export de charge_status_history pour les 20 stations (requête dans
// docs/produit/zelo-v2/releves/README.md). Aucune dépendance : Node 20+.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** CSV simple : virgules, guillemets doubles, première ligne = en-têtes. */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

/** Intervalle de Wilson à 95 % pour k succès sur n : reste juste avec peu de relevés. */
export function wilson(k, n, z = 1.96) {
  if (n === 0) return [0, 1];
  const p = k / n, d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}

/**
 * Nombre de points annoncés libres par la station à l'instant t : pour chaque point, le dernier
 * état connu avant t. Un point sans état connu n'est pas compté (on ne sait pas).
 */
export function officialFree(history, station, t) {
  const last = new Map();
  for (const h of history) {
    if (h.station_id !== station) continue;
    const at = Date.parse(h.observed_at);
    if (at > t) continue;
    const prev = last.get(h.id);
    if (!prev || at > prev.at) last.set(h.id, { at, h });
  }
  let free = 0, known = 0;
  for (const { h } of last.values()) {
    known++;
    if (h.state === 'en_service' && h.occupancy === 'libre') free++;
  }
  return { free, known };
}

/**
 * Un relevé est faux quand la promesse au conducteur ne tient pas : la station annonce au moins un
 * point libre et il n'y en a aucun d'utilisable, ou elle n'en annonce aucun alors qu'il y en a un.
 */
export function judge(seen, official) {
  if (official.known === 0) return { verdict: 'inconnu' };
  const saidFree = official.free > 0, isFree = seen.libres > 0;
  if (saidFree === isFree) return { verdict: 'juste' };
  if (saidFree) return { verdict: 'faux', why: seen.bloquees > 0 ? 'bloquée par une voiture' : seen.en_panne > 0 ? 'en panne' : 'occupée' };
  return { verdict: 'faux', why: 'annoncée pleine, en fait libre' };
}

export function analyse(saisie, bornes, history) {
  const byN = new Map(bornes.map((b) => [b.n, b]));
  const out = [];
  for (const s of saisie) {
    const b = byN.get(s.n);
    if (!b) throw new Error(`relevé ${s.date_heure} : borne n° ${s.n} absente de bornes.csv`);
    const t = Date.parse(s.date_heure);
    if (Number.isNaN(t)) throw new Error(`relevé de la borne ${s.n} : date « ${s.date_heure} » illisible`);
    const seen = { libres: +s.libres || 0, bloquees: +s.bloquees || 0, en_panne: +s.en_panne || 0 };
    out.push({ ...s, operateur: b.operateur, ...judge(seen, officialFree(history, b.id_station, t)) });
  }
  return out;
}

export function summary(rows) {
  const judged = rows.filter((r) => r.verdict !== 'inconnu');
  const groups = new Map([['Toutes', judged]]);
  for (const r of judged) groups.set(r.operateur, [...(groups.get(r.operateur) ?? []), r]);
  const lines = ['| Opérateur | Relevés | Faux | Part fausse | IC 95 % |', '|---|---:|---:|---:|---|'];
  for (const [name, g] of groups) {
    const k = g.filter((r) => r.verdict === 'faux').length;
    const [lo, hi] = wilson(k, g.length);
    const pct = (x) => `${Math.round(x * 100)} %`;
    lines.push(`| ${name} | ${g.length} | ${k} | ${g.length ? pct(k / g.length) : '–'} | ${pct(lo)} à ${pct(hi)} |`);
  }
  const why = new Map();
  for (const r of judged) if (r.verdict === 'faux') why.set(r.why, (why.get(r.why) ?? 0) + 1);
  lines.push('', '| Type d’erreur | Nombre |', '|---|---:|', ...[...why].sort((a, b) => b[1] - a[1]).map(([w, n]) => `| ${w} | ${n} |`));
  const unknown = rows.length - judged.length;
  if (unknown) lines.push('', `${unknown} relevé(s) sans statut officiel connu à l’instant du passage, non comptés.`);
  return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [saisiePath, histPath, bornesPath = 'docs/produit/zelo-v2/releves/bornes.csv'] = process.argv.slice(2);
  if (!saisiePath || !histPath) {
    console.error('usage : node scripts/releves.mjs saisie.csv historique.csv [bornes.csv]');
    process.exit(2);
  }
  const read = (p) => parseCsv(readFileSync(p, 'utf8'));
  console.log(summary(analyse(read(saisiePath), read(bornesPath), read(histPath))));
}
