#!/usr/bin/env node
'use strict';
// J394 — đo Huyết Nguyệt mức 6/7/8 trên đội THẬT prod (prod/prod_teams.json, không commit).
//   node j394_cob.js --d 6,7,8 --n 8 --set coboss.diff_hp_6=120,...
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const TUNE = require(path.join(ROOT, 'server/tunables'));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
for (const kv of opt('set', '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); if (!TUNE.DEFS[k]) throw new Error(k); TUNE.DEFS[k].def = Number(v); }
TUNE.resetCache();
const RC = process.env.J200_SCHEMA ? require('./real_players') : null;   // J200_SCHEMA=realcopy_1123 ⇒ đội chép prod 23/11
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const S = require(path.join(ROOT, 'server/state'));
const CH = require(path.join(ROOT, 'server/db/characters'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const CB = require(path.join(ROOT, 'server/coboss'));
const best = {};
async function loadTeams() {
  if (RC) {
    const all = await RC.list();
    const want = new Set([38, 32, 21, 25, 27].concat(all.slice(0, 5).map((x) => x.id)));
    for (const id of want) {
      const L = await RC.load(id, { byId: true }).catch(() => null);
      if (!L || !L.state) continue;
      const st = L.state;
      best[id] = SNAP.snapshotTeam(Object.values(st.heroes || {}), (st.misc && st.misc.secrets) || [], st).sort((x, y) => SNAP.heroPower(y) - SNAP.heroPower(x));
    }
    return;
  }
  const PROD = JSON.parse(fs.readFileSync(path.join(__dirname, 'prod', 'prod_teams.json'), 'utf8'));
  const NOW = new Date(), H = {}, EQ = {};
  for (const h of PROD.heroes) (H[h.character_id] = H[h.character_id] || []).push({ hero_id: h.hero_id, data: h.data || {} });
  for (const e of PROD.equips) (EQ[e.character_id] = EQ[e.character_id] || []).push({ equip_id: e.equip_id, amount: e.amount });
  for (const c of PROD.characters) {
    const st = S.makeState();
    CH.applyData(st, { id: c.id, name: c.name, level: c.level, vip_lv: 0, gold: 0, stone: 0, sp: 0, created_at: NOW, last_seen_at: NOW, data: c.data || {} }, H[c.id] || [], [], EQ[c.id] || []);
    best[c.id] = SNAP.snapshotTeam(Object.values(st.heroes || {}), (st.misc && st.misc.secrets) || [], st).sort((x, y) => SNAP.heroPower(y) - SNAP.heroPower(x));
  }
}
// Phòng thật mức 6 trên prod 23/11 (log [coboss] tran): 38, 32, 21, 25, 27 — mỗi người 1 ninja mạnh nhất.
let ROOMS; const mkRooms = () => (ROOMS = { real: [38, 32, 21, 25, 27], top5: Object.keys(best).sort((a, b) => SNAP.heroPower(best[b][0] || {}) - SNAP.heroPower(best[a][0] || {})).slice(0, 5).map(Number) });
const N = Number(opt('n', 6));
(async () => {
  await loadTeams(); mkRooms();
  for (const d of opt('d', '6,7,8').split(',').map(Number)) for (const [rn, cids] of Object.entries(ROOMS)) {
    const atk = cids.filter((c) => best[c] && best[c][0]).map((c) => Object.assign({}, best[c][0]));
    let win = 0, ms = 0, dmg = 0, dead = 0;
    for (let s = 1; s <= N; s += 1) {
      const def = CB.bossTeam(d, Math.floor(Date.now() / 1000));
      const hp = def.reduce((a, r) => a + r.hp, 0);
      const o = await SIM.simulate({ atk, def, seed: 1000 + s }, {});
      const rec = JSON.parse(o.fightData || '{}'), dd = rec.d || {};
      const fr = Object.keys(rec).filter((k) => /^\d+$/.test(k)).map(Number);
      win += o.result ? 1 : 0; ms += fr.length ? Math.max(...fr) : 0;
      let x = 0; for (let i = 1; i <= atk.length; i += 1) x += Number(dd[i]) || 0;
      dmg += Math.min(1, x / hp);
    }
    console.log('d' + d, rn, 'cids', cids.join(','), 'thang', win + '/' + N, 'tb', Math.round(ms / N / 100) / 10 + 's', 'pha', Math.round(dmg / N * 100) + '%');
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
