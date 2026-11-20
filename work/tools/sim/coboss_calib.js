#!/usr/bin/env node
'use strict';
// J356 — hiệu chỉnh Huyết Nguyệt (CoBoss) trên ĐỘI THẬT nạp từ work/tools/sim/prod/prod_teams.json
// (dữ liệu người chơi, KHÔNG commit). Dùng đúng engine (battle/pool) + boss coboss.bossTeam.
//
// Cách đo: phase 1 = boss máu RẤT LỚN (1e9) ⇒ đo sát thương CẢ TRẬN của từng đội, thời lượng, số ninja chết;
// phase 2 = đặt máu boss theo lựa chọn rồi đo lại thắng/thua + thời lượng thật.
//
// Dùng:
//   node work/tools/sim/coboss_calib.js --n 3 --out work/tools/sim/coboss_calib_J356.jsonl
//   node ... --set coboss.diff_def_1=1,coboss.diff_hp_2=2.6 --phase 2
//   node ... --d 3 --comps three --n 3
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const S = require(path.join(ROOT, 'server/state'));
const CH = require(path.join(ROOT, 'server/db/characters'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const CB = require(path.join(ROOT, 'server/coboss'));

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 3));
const OUT = opt('out', '');
const PHASE = Number(opt('phase', 1));
const setStr = opt('set', '');
for (const kv of setStr.split(',').filter(Boolean)) {
  const [k, v] = kv.split('=');
  if (!TUNE.DEFS[k]) throw new Error('không có tunable ' + k);
  TUNE.DEFS[k].def = Number(v);
}
TUNE.resetCache();

// ---------- nạp đội THẬT từ prod_teams.json (cùng đường nạp của server: characters.applyData) ----------
const PROD = JSON.parse(fs.readFileSync(path.join(__dirname, 'prod', 'prod_teams.json'), 'utf8'));
const NOW = new Date();
function asObj(d) { return d || {}; }
function buildChars() {
  const byChar = {};
  const heroes = {}, equips = {};
  for (const h of PROD.heroes) { (heroes[h.character_id] = heroes[h.character_id] || []).push({ hero_id: h.hero_id, data: asObj(h.data) }); }
  for (const e of PROD.equips) { (equips[e.character_id] = equips[e.character_id] || []).push({ equip_id: e.equip_id, amount: e.amount }); }
  for (const c of PROD.characters) {
    const st = S.makeState();
    CH.applyData(st, {
      id: c.id, name: c.name, level: c.level, vip_lv: 0, gold: 0, stone: 0, sp: 0,
      created_at: NOW, last_seen_at: NOW, data: asObj(c.data),
    }, heroes[c.id] || [], [], equips[c.id] || []);
    const recs = SNAP.snapshotTeam(Object.values(st.heroes || {}), (st.misc && st.misc.secrets) || [], st);
    const byPower = recs.slice().sort((a, b) => SNAP.heroPower(b) - SNAP.heroPower(a));
    byChar[c.id] = { id: c.id, lv: c.level, byPower };
  }
  return byChar;
}
const C = buildChars();
const ids = Object.keys(C).map(Number);

// ---------- phòng: [{cid, k}] ⇒ đội phẳng + span ----------
const room = (members) => {
  const atk = [], spans = [];
  for (const m of members) {
    const picked = C[m.cid].byPower.slice(0, m.k);
    spans.push({ cid: m.cid, from: atk.length, n: picked.length });
    for (const r of picked) atk.push(Object.assign({}, r));
  }
  return { atk, spans };
};
const COMPS = {
  // mỗi độ khó: các phòng cần đo
  1: {
    solo38: [{ cid: 38, k: 5 }], solo25: [{ cid: 25, k: 5 }],
    solo42: [{ cid: 42, k: 5 }], solo43: [{ cid: 43, k: 5 }],
  },
  2: {
    solo38: [{ cid: 38, k: 5 }],
    two_38_25: [{ cid: 38, k: 3 }, { cid: 25, k: 2 }],
    two_38_42: [{ cid: 38, k: 4 }, { cid: 42, k: 1 }],
  },
  3: {
    solo38: [{ cid: 38, k: 5 }],
    three_38_25_42: [{ cid: 38, k: 2 }, { cid: 25, k: 2 }, { cid: 42, k: 1 }],
    two_38_25: [{ cid: 38, k: 3 }, { cid: 25, k: 2 }],
  },
  4: {
    four_strong: [{ cid: 38, k: 2 }, { cid: 25, k: 1 }, { cid: 38, k: 1 }, { cid: 25, k: 1 }],
    five_strong: [{ cid: 38, k: 1 }, { cid: 25, k: 1 }, { cid: 38, k: 1 }, { cid: 25, k: 1 }, { cid: 38, k: 1 }],
    three_mix: [{ cid: 38, k: 2 }, { cid: 25, k: 2 }, { cid: 42, k: 1 }],
    three_strong: [{ cid: 38, k: 2 }, { cid: 25, k: 2 }, { cid: 25, k: 1 }],
    five_mix: [{ cid: 38, k: 1 }, { cid: 25, k: 1 }, { cid: 38, k: 1 }, { cid: 42, k: 1 }, { cid: 43, k: 1 }],
  },
};
// "mạnh" lặp lại cùng một người chơi (chỉ mô phỏng): nhân bản bằng cách lấy lại cùng bộ ninja.
function membersOf(list) {
  // cid trùng ⇒ nhân bản đội của người đó như một người chơi khác cùng hồ sơ.
  return list.filter((m) => m.k > 0);
}

const parseFd = (fd) => { try { return JSON.parse(fd) || {}; } catch (e) { return {}; } };
const framesOf = (rec) => Object.keys(rec).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
function measure(fd, atk, spans, bossHp) {
  const rec = parseFd(fd);
  const d = rec.d || {};
  const total = spans.map((sp) => {
    let x = 0; for (let i = 0; i < sp.n; i += 1) x += Math.max(0, Number(d[String(sp.from + i + 1)]) || 0);
    return Math.round(x);
  });
  let boss = 0;
  for (let i = atk.length + 1; i <= atk.length + 1; i += 1) boss += Math.max(0, Number(d[String(i)]) || 0);
  const fr = framesOf(rec);
  const last = fr.length ? fr[fr.length - 1] : 0;
  const p = ((rec[String(last)] || {}).p) || {};
  const dead = spans.map((sp) => {
    let n = 0;
    for (let i = 0; i < sp.n; i += 1) { const cell = p[String(sp.from + i + 1)]; if (!cell || Number(cell[2]) <= 0) n += 1; }
    return n;
  });
  const bossHpLeft = Number((p[String(atk.length + 1)] || [0, 0, bossHp])[2]) || 0;
  return { dmg: total, total: total.reduce((a, b) => a + b, 0), boss, dead, secs: +(last / 1000).toFixed(0), bossHpPct: Math.round(1000 * (1 - bossHpLeft / (bossHp || 1))) / 10 };
}

(async () => {
  const only = opt('d', ''); const names = opt('comps', '').split(',').filter(Boolean);
  const rows = [];
  console.log('# ninja: ' + ids.map((i) => i + '(lv' + C[i].lv + ',' + C[i].byPower.length + ')').join(' '));
  for (let d = 1; d <= 4; d += 1) {
    if (only && Number(only) !== d) continue;
    for (const name of Object.keys(COMPS[d])) {
      if (names.length && names.indexOf(name) < 0) continue;
      const ms = membersOf(COMPS[d][name]);
      const { atk, spans } = room(ms);
      if (!atk.length) { console.log('# bỏ ' + d + '/' + name + ' (thiếu ninja)'); continue; }
      let w = 0, secs = 0, dmg = 0, dead = 0, bossHp = 0;
      for (let s = 1; s <= N; s += 1) {
        const def = CB.bossTeam(d, Math.floor(Date.now() / 1000));
        if (!def.length) throw new Error('bossTeam rỗng d=' + d);
        bossHp = Number(def[0].hp) || 1;
        const r = await SIM.simulate({ atk, def, seed: 910000 + d * 1000 + s * 7919 }, {});
        const m = measure(r.fightData, atk, spans, bossHp);
        if (Number(r.result) === 1 || r.result === true) w += 1;
        secs += m.secs; dmg += m.total; dead += m.dead.reduce((a, b) => a + b, 0);
        rows.push({ phase: PHASE, set: setStr, d, comp: name, seed: s, bossHp, win: Number(r.result) === 1 || r.result === true ? 1 : 0, secs: m.secs, totalDmg: m.total, perPlayer: m.dmg, dead: m.dead, bossHpPct: m.bossHpPct });
      }
      console.log(JSON.stringify({ phase: PHASE, set: setStr, d, comp: name, bossHp, win: Math.round(100 * w / N), secs: Math.round(secs / N), totalDmg: Math.round(dmg / N), deadPerPlayer: +(dead / N).toFixed(1) }));
    }
  }
  if (OUT) { fs.writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log('# ghi ' + rows.length + ' dòng → ' + OUT); }
  process.exit(0);
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
