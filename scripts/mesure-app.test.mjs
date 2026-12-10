import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBatteryLevel, parseGfx, parseNetstats, parseUid, summarize } from './mesure-app.mjs';

// Extraits au format des sorties d'Android 14 à 16 (dumpsys gfxinfo, battery, package, netstats).
const GFX = `Stats since: 1234ns
Total frames rendered: 4210
Janky frames: 143 (3.40%)
Janky frames (legacy): 260 (6.18%)
50th percentile: 7ms
90th percentile: 12ms
95th percentile: 17ms
99th percentile: 42ms`;

const NET = `Dev stats:
UID stats:
  ident=[{type=MOBILE, ratType=COMBINED, subscriberId=208..., metered=true, defaultNetwork=true}] uid=10234 set=DEFAULT tag=0x0
    NetworkStatsHistory: bucketDuration=7200
      st=1765000000 rb=1000000 rp=900 tb=200000 tp=400 op=0
      st=1765007200 rb=500000 rp=400 tb=100000 tp=200 op=0
  ident=[{type=MOBILE, ratType=COMBINED, metered=true}] uid=10234 set=DEFAULT tag=0xffffff00
    NetworkStatsHistory: bucketDuration=7200
      st=1765007200 rb=99999 rp=1 tb=99999 tp=1 op=0
  ident=[{type=WIFI, metered=false}] uid=10234 set=DEFAULT tag=0x0
    NetworkStatsHistory: bucketDuration=7200
      st=1765007200 rb=7777777 rp=1 tb=1 tp=1 op=0
  ident=[{type=MOBILE, metered=true}] uid=10999 set=DEFAULT tag=0x0
    NetworkStatsHistory: bucketDuration=7200
      st=1765007200 rb=5555555 rp=1 tb=1 tp=1 op=0`;

test('gfxinfo : images ratées et centiles', () => {
  assert.deepEqual(parseGfx(GFX), { frames: 4210, jankyPct: 3.4, p95ms: 17, p99ms: 42 });
  assert.deepEqual(parseGfx('rien'), { frames: null, jankyPct: null, p95ms: null, p99ms: null });
});

test('batterie et uid', () => {
  assert.equal(parseBatteryLevel('Current Battery Service state:\n  AC powered: false\n  level: 87\n  scale: 100'), 87);
  assert.equal(parseUid('Packages:\n  Package [app.zelo] (abc):\n    userId=10234'), 10234);
});

test('netstats : réseau mobile, tag 0x0, bon uid, seaux depuis le début', () => {
  assert.deepEqual(parseNetstats(NET, 10234), { rx: 1_500_000, tx: 300_000 });
  // Un seau de 2 h qui commence avant la mesure compte (on ne peut pas le couper), un plus ancien non.
  assert.deepEqual(parseNetstats(NET, 10234, 1765007200 + 3600), { rx: 500_000, tx: 100_000 });
});

test('summarize : % de batterie par heure et Mo', () => {
  const row = summarize({
    situation: 'B', paquet: 'app.zelo', start: Date.UTC(2026, 11, 12, 9), end: Date.UTC(2026, 11, 12, 9, 30),
    levelStart: 90, levelEnd: 86, gfx: parseGfx(GFX), net: { rx: 1_500_000, tx: 300_000 },
  });
  assert.equal(row.minutes, 30);
  assert.equal(row.batterie_pct_h, '8.0');
  assert.equal(row.donnees_mo, '1.8');
  assert.equal(row.rendu_p95_ms, 17);
});
