#!/usr/bin/env node
'use strict';
// J402 — Huyết Nguyệt mức 7/8: đo trên PHÒNG THẬT prod trưa 24/11 (log [coboss] tran: đúng người + đúng ninja đã ra trận).
// Dữ liệu: tools/sim/prod/prod_teams_1124.json (chép CHỈ ĐỌC từ prod 24/11, không commit).
//   node j402_cob.js --d 7,8 --n 12 [--set coboss.diff_hp_8=400,...] [--rooms real,npc]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const TUNE = require(path.join(ROOT, 'server/tunables'));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
for (const kv of opt('set', '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); if (!TUNE.DEFS[k]) throw new Error(k); TUNE.DEFS[k].def = Number(v); if (Number(v) > TUNE.DEFS[k].max) TUNE.DEFS[k].max = Number(v); }
TUNE.resetCache();
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const S = require(path.join(ROOT, 'server/state'));
const CH = require(path.join(ROOT, 'server/db/characters'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const CB = require(path.join(ROOT, 'server/coboss'));
const FILE = path.join(__dirname, 'prod', opt('file', 'prod_teams_1124.json'));
const P = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const snaps = {};
(function load() {
  const NOW = new Date(), H = {}, EQ = {}, IT = {};
  for (const i of (P.items || [])) (IT[i.character_id] = IT[i.character_id] || []).push({ item_id: i.item_id, amount: i.amount });
  for (const h of P.heroes) (H[h.character_id] = H[h.character_id] || []).push({ hero_id: h.hero_id, data: h.data || {} });
  for (const e of P.equips) (EQ[e.character_id] = EQ[e.character_id] || []).push({ equip_id: e.equip_id, amount: e.amount });
  for (const c of P.characters) {
    const st = S.makeState();
    CH.applyData(st, { id: c.id, name: c.name, level: c.level, vip_lv: c.vip_lv || 0, gold: 0, stone: 0, sp: 0, created_at: NOW, last_seen_at: NOW, data: c.data || {} }, H[c.id] || [], IT[c.id] || [], EQ[c.id] || []);
    snaps[c.id] = st;
  }
})();
// như coboss.js:856-860: snapshotTeam CHỈ với ninja đã chọn (bí thuật/duyên tính theo danh sách ra trận)
// --src arena: bản ghi ninja lấy từ THẺ ĐỘI THỦ Đấu trường prod (server_state 'arena', ghi mỗi lần state đổi ⇒ mới hơn bảng DB)
const AR = opt('src', '') === 'arena' ? (JSON.parse(fs.readFileSync(path.join(__dirname, 'prod', 'prod_arena_1124.json'), 'utf8')).cards || {}) : null;
const pick = (cid, hid) => {
  if (AR) { const c = AR[String(cid)]; const r = c && (c.def_recs || []).find((x) => Number(x.hero_id) === hid); if (r) return Object.assign({}, r); console.log('thẻ thiếu', cid, hid); } const st = snaps[cid]; if (!st) return null; const hs = st.heroes || {}; const h = Object.values(hs).find((x) => Number(x.hero_id || x.id) === hid); if (!h) { console.log('THIẾU', cid, hid); return null; } // như PERSIST.editOther/saveMyCard: snapshot đọc state TOÀN CỤC (chiến thuật/học thuật…) ⇒ phải đổi sang người chơi đó
  const prev = S.getState(), pp = global.__player, ps = global.__server_id;
  try { S.setState(st); global.__player = st.attr; global.__server_id = st.server_id || 1; return SNAP.snapshotTeam([h], (st.misc && st.misc.secrets) || [], st)[0]; }
  finally { S.setState(prev); global.__player = pp; global.__server_id = ps; } };
// phòng trưa 24/11 sv1 (log prod): real = 38,21,32,25,19 · npc = có "DG NPC" (16, ninja mới) thay 19
const ROOMS = {
  real: [[38, 11020], [21, 10880], [32, 10890], [25, 10960], [19, 10970]],
  npc: [[38, 11020], [21, 10880], [16, 11060], [25, 10960], [32, 10890]],
  d7: [[38, 11020], [21, 10880], [17, 10020], [32, 10830], [19, 10960]],
};
const N = Number(opt('n', 10));
(async () => {
  // --replay playAt:diff:cid-hid,cid-hid,... ⇒ chạy lại ĐÚNG trận prod (seed = t*7919 % 2^31, t = playAt - play_delay 3)
  if (opt('replay', '')) {
    for (const one of opt('replay').split(';')) {
      const [pa, dd, team] = one.split(':'); const t = Number(pa) - 3;
      const atk = team.split(',').map((x) => x.split('-').map(Number)).map(([c, h]) => pick(c, h));
      const def = CB.bossTeam(Number(dd), t);
      const o = await SIM.simulate({ atk, def, seed: (t * 7919) % 2147483647 }, {});
      const rec = JSON.parse(o.fightData || '{}'), dx = rec.d || {};
      const fr = Object.keys(rec).filter((k) => /^\d+$/.test(k)).map(Number);
      console.log('replay', pa, 'win', !!o.result, 'ms', fr.length ? Math.max(...fr) : 0, 'dmg', atk.map((_, i) => Math.round((Number(dx[i + 1]) || 0) / 1e3) / 1e3).join(' '));
    }
    process.exit(0);
  }
  const want = opt('rooms', 'real,npc').split(',');
  for (const d of opt('d', '7,8').split(',').map(Number)) for (const rn of want) {
    const atk = ROOMS[rn].map(([c, h]) => pick(c, h)).filter(Boolean);
    // --boost k: nhân chỉ số người chơi để KHỚP prod (dữ liệu DB/thẻ yếu hơn state sống: prod mức 8 thắng 15/16 ~63 s)
    const BO = Number(opt('boost', 1));
    if (BO !== 1) for (const r of atk) for (const f of ['hp', 'atk', 'def', 'mp', 'mp_def']) if (Number(r[f])) r[f] = Math.round(Number(r[f]) * BO);
    // như coboss.js:863-868: ninja tuần (+week_bonus_pct) cộng thẳng chỉ số
    const wk = CB.weekInfo(Math.floor(Date.now() / 1000)), kb = 1 + Math.max(0, TUNE.get ? TUNE.get('coboss.week_bonus_pct') : 20) / 100;
    for (const r of atk) if (wk.heroes.indexOf(Number(r.hero_id || r.id)) >= 0) for (const f of ['hp', 'atk', 'def', 'mp', 'mp_def']) if (Number(r[f])) r[f] = Math.round(Number(r[f]) * kb);
    if (!globalThis._wkShown) { globalThis._wkShown = 1; console.log('ninja tuần', wk.heroes.join(','), 'buff', kb); }
    let win = 0, ms = 0, pct = 0; const per = atk.map(() => 0); let hp0 = 0;
    for (let s = 1; s <= N; s += 1) {
      const def = CB.bossTeam(d, Math.floor(Date.now() / 1000));
      const hp = def.reduce((a, r) => a + r.hp, 0); hp0 = hp;
      const o = await SIM.simulate({ atk, def, seed: 7000 + s }, {});
      const rec = JSON.parse(o.fightData || '{}'), dd = rec.d || {};
      const fr = Object.keys(rec).filter((k) => /^\d+$/.test(k)).map(Number);
      win += o.result ? 1 : 0; ms += fr.length ? Math.max(...fr) : 0;
      let x = 0; for (let i = 1; i <= atk.length; i += 1) { const v = Number(dd[i]) || 0; x += v; per[i - 1] += v; }
      pct += Math.min(1, x / hp);
    }
    console.log('d' + d, rn.padEnd(4), 'thắng', (win + '/' + N).padEnd(6), 'tb', (Math.round(ms / N / 100) / 10 + 's').padEnd(6), 'phá', Math.round(pct / N * 100) + '%', 'máu boss', (hp0 / 1e6).toFixed(1) + 'tr', '| mỗi người (tr):', per.map((v) => (v / N / 1e6).toFixed(1)).join(' '));
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
