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

// ---------- phòng: [{cid, k, from}] ⇒ đội phẳng + span ----------
// J356b: MỖI NGƯỜI mang 1 NINJA MẠNH NHẤT (quota 1 ô/người, kiểu Raid) ⇒ k = 1; `from` = chỉ số ninja trong
// danh sách xếp theo lực chiến của tài khoản đó (from > 0 = "người" mô phỏng bằng ninja mạnh KẾ TIẾP, không trùng).
const room = (members) => {
  const atk = [], spans = [], seen = {};
  for (const m of members) {
    const from = Math.max(0, Math.floor(m.from || 0));
    const k = Math.max(1, Math.floor(m.k === undefined ? 1 : m.k));
    const picked = C[m.cid].byPower.slice(from, from + k);
    for (const r of picked) {
      const hid = r.hero_id !== undefined ? r.hero_id : (r.id !== undefined ? r.id : JSON.stringify(r));
      if (seen[hid]) throw new Error('ninja trùng trong phòng: #' + hid);
      seen[hid] = 1;
    }
    spans.push({ cid: m.cid, from: atk.length, n: picked.length });
    for (const r of picked) atk.push(Object.assign({}, r));
  }
  return { atk, spans };
};
// Người mạnh #1..#5: ninja MẠNH NHẤT của 38, của 25, rồi ninja mạnh KẾ TIẾP của 38/25 (mỗi người 1 ninja, không trùng).
const STRONG = [
  { cid: 38, from: 0 }, { cid: 25, from: 0 }, { cid: 38, from: 1 }, { cid: 25, from: 1 }, { cid: 38, from: 2 },
];
const W42 = { cid: 42, from: 0 }, W43 = { cid: 43, from: 0 };
const top = (n) => STRONG.slice(0, n);
const COMPS = {
  // Mục tiêu J356b: thêm người LUÔN mạnh hơn (d1 cần 2, d2 cần 3, d3 cần 4, d4 cần 5 người mạnh).
  1: {
    two_strong: top(2),
    one_strong_one_lv40: [STRONG[0], W42],
    one_best_one_lv40: [STRONG[1], W42],
    five_mixed: top(3).concat([W42, W43]),
    five_strong: top(5),
  },
  2: {
    two_strong: top(2),
    three_strong: top(3),
    five_mixed: top(3).concat([W42, W43]),
    five_strong: top(5),
  },
  3: {
    three_strong: top(3),
    four_strong: top(4),
    five_mixed: top(3).concat([W42, W43]),
    five_strong: top(5),
  },
  4: {
    four_strong: top(4),
    five_strong: top(5),
  },
};

// Lọc bỏ "người" không có ninja (k = 0); cid trùng nghĩa là mô phỏng người chơi khác dùng ninja khác của hồ sơ đó.
function membersOf(list) {
  return list.filter((m) => (m.k === undefined ? 1 : m.k) > 0);
}

const parseFd = (fd) => { try { return JSON.parse(fd) || {}; } catch (e) { return {}; } };
const framesOf = (rec) => Object.keys(rec).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
function measure(fd, atk, spans, bossHp) {
  const rec = parseFd(fd);
  const d = rec.d || {};
  const dKeys = Object.keys(d);
  const total = spans.map((sp) => {
    let x = 0; for (let i = 0; i < sp.n; i += 1) x += Math.max(0, Number(d[String(sp.from + i + 1)]) || 0);
    return Math.round(x);
  });
  let boss = 0;
  for (let i = atk.length + 1; i <= atk.length + 1; i += 1) boss += Math.max(0, Number(d[String(i)]) || 0);
  const fr = framesOf(rec);
  const last = fr.length ? fr[fr.length - 1] : 0;
  const p = ((rec[String(last)] || {}).p) || {};
  // J356b — đếm ĐÚNG số ninja phe ta chết: hp ở FRAME CUỐI của TỪNG unit (id 1..atk.length), KHÔNG đếm theo "người".
  const hpLast = [];
  for (let i = 0; i < atk.length; i += 1) { const c = p[String(i + 1)]; hpLast.push(c ? (Number(c[2]) || 0) : 0); }
  const dead = spans.map((sp) => {
    let n = 0;
    for (let i = 0; i < sp.n; i += 1) if ((hpLast[sp.from + i] || 0) <= 0) n += 1;
    return n;
  });
  const bossHpLeft = Number((p[String(atk.length + 1)] || [0, 0, bossHp])[2]) || 0;
  // Máu boss THẬT mà engine dựng (frame đầu) — tunable chỉ là đầu vào, engine có thể tính lại từ snapshot.
  const f0 = ((rec[String(fr.length ? fr[0] : 0)] || {}).p) || {};
  const bossHp0 = Math.max(0, Number((f0[String(atk.length + 1)] || [0, 0, 0])[2]) || 0);
  return { dmg: total, total: total.reduce((a, b) => a + b, 0), boss, bossHp0, dead, dKeys, secs: +(last / 1000).toFixed(0), bossHpPct: Math.round(1000 * (1 - bossHpLeft / (bossHp0 || bossHp || 1))) / 10 };
}

(async () => {
  const only = opt('d', ''); const names = opt('comps', '').split(',').filter(Boolean);
  const rows = [];
  console.log('# ninja: ' + ids.map((i) => i + '(lv' + C[i].lv + ',' + C[i].byPower.length + ')').join(' '));
  console.log('# strong: ' + STRONG.map((m) => { const r = C[m.cid].byPower[m.from]; return m.cid + '[' + m.from + ']=h' + (r ? (r.hero_id !== undefined ? r.hero_id : r.id) : 'NA') + '/p' + (r ? Math.round(SNAP.heroPower(r)) : 0); }).join(' ') + ' | lv40: ' + [W42, W43].map((m) => m.cid + '=h' + (C[m.cid].byPower[0] ? (C[m.cid].byPower[0].hero_id !== undefined ? C[m.cid].byPower[0].hero_id : C[m.cid].byPower[0].id) : 'NA')).join(' '));
  // J356d — chỉ số hai bên: boss (sau diff_atk/diff_def) và ninja mạnh nhất, để thấy vì sao 1 đòn boss bé.
  if (opt('dump', '')) {
    const stat = (r, tag) => console.log('# ' + tag + ' h' + (r.hero_id !== undefined ? r.hero_id : r.id) + ' hp=' + Math.round(r.maxhp || r.hp || 0) +
      ' atk=' + Math.round(r.atk || 0) + ' mp=' + Math.round(r.mp || 0) + ' def=' + Math.round(r.def || 0) + ' mp_def=' + Math.round(r.mp_def || 0));
    for (let d = 1; d <= 4; d += 1) { const bt = CB.bossTeam(d, Math.floor(Date.now() / 1000)); if (bt.length) stat(bt[0], 'boss d' + d); }
    for (const m of STRONG) { const r = C[m.cid].byPower[m.from]; if (r) stat(r, 'ninja ' + m.cid + '[' + m.from + ']'); }
    for (const m of [W42, W43]) { const r = C[m.cid].byPower[m.from]; if (r) stat(r, 'ninja ' + m.cid + '[0]'); }
    process.exit(0);
  }
  for (let d = 1; d <= 4; d += 1) {
    if (only && Number(only) !== d) continue;
    for (const name of Object.keys(COMPS[d])) {
      if (names.length && names.indexOf(name) < 0) continue;
      const ms = membersOf(COMPS[d][name]);
      const { atk, spans } = room(ms);
      if (!atk.length) { console.log('# bỏ ' + d + '/' + name + ' (thiếu ninja)'); continue; }
      let w = 0, secs = 0, dmg = 0, dead = 0, bossHp = 0, hp0 = 0, bdmg = 0;
      for (let s = 1; s <= N; s += 1) {
        const def = CB.bossTeam(d, Math.floor(Date.now() / 1000));
        if (!def.length) throw new Error('bossTeam rỗng d=' + d);
        bossHp = Number(def[0].hp) || 1;
        const r = await SIM.simulate({ atk, def, seed: 910000 + d * 1000 + s * 7919 }, {});
        const m = measure(r.fightData, atk, spans, bossHp);
        if (Number(r.result) === 1 || r.result === true) w += 1;
        secs += m.secs; dmg += m.total; dead += m.dead.reduce((a, b) => a + b, 0); hp0 += m.bossHp0; bdmg += m.boss;
        rows.push({ phase: PHASE, set: setStr, d, comp: name, seed: s, bossHp, win: Number(r.result) === 1 || r.result === true ? 1 : 0, secs: m.secs, totalDmg: m.total, perPlayer: m.dmg, dead: m.dead, bossHpPct: m.bossHpPct, bossDmg: m.boss, dKeys: m.dKeys });
      }
      // J356d — SÁT THƯƠNG BOSS GÂY RA (fightData.d của unit boss) + sát thương/giây, để đo "boss có đánh đau không".
      const avgSecs = Math.round(secs / N) || 1;
      console.log(JSON.stringify({ phase: PHASE, set: setStr, d, comp: name, people: spans.length, ninja: atk.length, bossHp, win: Math.round(100 * w / N), secs: avgSecs, totalDmg: Math.round(dmg / N), deadTotal: +(dead / N).toFixed(1), bossHp0: Math.round(hp0 / N), bossDmg: Math.round(bdmg / N), bossDps: Math.round(bdmg / N / avgSecs) }));
    }
  }
  if (OUT) { fs.writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log('# ghi ' + rows.length + ' dòng → ' + OUT); }
  process.exit(0);
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
