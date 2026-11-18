#!/usr/bin/env node
'use strict';
// J305b — CÂN NGÀY HẠ BẬC BOSS GUILD THEO ĐƯỜNG THIẾT KẾ J202b (guild TOP), KHÔNG so với "trước".
//
// Vì sao đổi mục tiêu: J202b đo lại trên đội hình hiện tại cũng KHÔNG đơn điệu (người chơi đã mạnh lên) ⇒ lấy
// ĐƯỜNG THIẾT KẾ đã chốt cho guild TOP: bậc 1..10 ≈ 0,7 · 1 · 1,9 · 3,3 · 5 · 7 · 9,5 · 12,5 · 16 · 20 ngày
// (sai ≤ 15%/bậc; bậc 1..4 thấp hơn đường cũng chấp nhận nhưng bậc sau > bậc trước ≥ 1,15×). Guild THƯỜNG
// cũng phải TĂNG NGẶT theo bậc.
//
// Ba đòn bẩy, CẢ BA đều TĂNG NGẶT theo bậc (luật "bậc càng cao sát thương, giáp, máu càng mạnh"):
//   · DEF_TIER_ADJ[bậc] (def = mp_def = boss_def × (1+boss_def_step)^(bậc-1) × hệ số) — được < hoặc > 1;
//   · ATK_TIER_ADJ[bậc] — nhân lên atk/mp đã bão hoà của Vĩ thú (được giảm mức tăng nhưng bậc sau vẫn
//     ≥ bậc trước × 1,02);
//   · HP_TIER_ADJ[bậc] ≥ 1 — máu vẫn TĂNG NGẶT theo bậc.
// KHÔNG dùng hệ số ẩn nào khác sát thương hiện trong trận: engine nhận đúng def/atk ở trên.
//
// Cách làm: mỗi bậc quét lưới (def × atk) rồi ĐO sát thương/trận trên ĐỘI HÌNH NGƯỜI CHƠI THẬT (realcopy ẩn
// danh, engine thật). Máu từng bậc chọn ĐÚNG hệ số để ngày top = đường thiết kế; combine chọn dãy thoả mọi
// ràng buộc tăng ngặt (def, atk, máu, ngày top, ngày thường) bằng beam search.
//
// Chạy SONG SONG (mỗi bậc 1 tiến trình):
//   for k in 1 2 3 4 5 6 7 8 9 10; do \
//     MOCK_PORT=53805 PGDATABASE=ninja_test node work/tools/sim/gboss_def_adj.js --tier $k --seeds 2 --out /tmp/j305fit/$k.json & \
//   done; wait
//   MOCK_PORT=53805 PGDATABASE=ninja_test node work/tools/sim/gboss_def_adj.js --combine /tmp/j305fit --write
// In bảng cuối: bậc | def | atk | máu | ngày top | ngày thường.

const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..', '..');
const RG = require('./real_gboss');
const CSB = require(path.join(ROOT, 'server/cs_boss'));
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const SB = require(path.join(ROOT, 'server/shared_boss'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const GB = require(path.join(ROOT, 'server/guild_boss'));

const TIERS = RG.TIERS;
// Đường thiết kế J202b cho guild TOP (Claude chốt 18/11): ngày hạ bậc 1..10.
const TOP_TARGET = [0.7, 1, 1.9, 3.3, 5, 7, 9.5, 12.5, 16, 20];
const HP_MIN_STEP = 1.05;   // máu bậc sau ≥ bậc trước × 1,05 (người chơi phải THẤY máu tăng)
const DEF_MIN_STEP = 1.03;  // def bậc sau ≥ bậc trước × 1,03
const DEV_MAX = 0.15;        // sai số cho phép so với đường thiết kế
const T_GROW = 1.15;         // ngày top bậc sau ≥ bậc trước × 1,15
const ATK_MIN_STEP = 1.02;   // atk bậc sau ≥ bậc trước × 1,02 (luật J305)
const FIGHTS_DAY = () => Math.max(1, Number(TUNE.get('guild_boss.daily_fights')) || 3);
const ARMOR = (n) => Math.min(Number(TUNE.get('guild_boss.armor_cap')) || 0,
  (Number(TUNE.get('guild_boss.armor_step')) || 0) * n);
const hpParams = () => Object.assign({}, GB.hpParams());
const hpBase = (k) => SB.hpMaxOf(k, Object.assign({}, hpParams(), { adj: null }));   // máu CÔNG THỨC (chưa hệ số bậc)
const DEF_BASE = () => Number(TUNE.get('guild_boss.boss_def'));
const DEF_STEP = () => Number(TUNE.get('guild_boss.boss_def_step'));
const defWith = (k, m) => Math.max(0, Math.round(DEF_BASE() * Math.pow(1 + DEF_STEP(), k - 1) * m));
const adjAt = (arr, k) => (Array.isArray(arr) && arr.length ? Number(arr[Math.min(k, arr.length) - 1]) || 1 : 1);
// atk/mp của Vĩ thú SAU khi bão hoà 1,02×/bậc nhưng TRƯỚC hệ số bậc (bỏ ATK_TIER_ADJ đang có trong code).
function envOf(tier) {
  const u = GB.rawUnit(tier), st = GB.statMulOf(tier);   // rawUnit = bản ghi THÔ (chưa hệ số bậc) ⇒ không chia adj
  return { atk: u.rec.atk * st.atk, mp: u.rec.mp * st.mp };
}

function parseArgs(argv) {
  const o = { seeds: 2, tier: 0, out: '', combine: '', write: false, gridM: null, gridA: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--write') o.write = true;
    else if (a === '--seeds') o.seeds = Math.max(1, Number(argv[++i]) || 2);
    else if (a === '--tier') o.tier = Math.max(0, Number(argv[++i]) || 0);
    else if (a === '--out') o.out = String(argv[++i] || '');
    else if (a === '--combine') o.combine = String(argv[++i] || '');
    else if (a === '--gridM') o.gridM = String(argv[++i]).split(',').map(Number).filter((x) => x > 0);
    else if (a === '--gridA') o.gridA = String(argv[++i]).split(',').map(Number).filter((x) => x > 0);
  }
  if (!o.gridM) o.gridM = [0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6, 1.85, 2.1, 2.4];
  if (!o.gridA) o.gridA = [0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.45, 1.7];
  return o;
}

// Đơn vị boss với def/atk/máu TUYỆT ĐỐI (đúng cái engine nhận trong trận).
// atk/mp ứng viên (hệ số a) có ÉP đơn điệu như code: sàn = bậc trước (theo mảng ATK_TIER_ADJ hiện có) × 1,02.
function statsOf(tier, a) {
  const env = envOf(tier);
  let atk = Math.max(1, Math.round(env.atk * a)), mp = Math.max(1, Math.round(env.mp * a));
  if (tier > 1) {
    const prev = GB.statsChain(GB.ATK_TIER_ADJ, tier - 1);
    atk = Math.max(atk, Math.ceil(prev.atk[tier - 2] * ATK_MIN_STEP));
    mp = Math.max(mp, Math.ceil(prev.mp[tier - 2] * ATK_MIN_STEP));
  }
  return { atk, mp };
}
function unitFor(tier, m, a, hpEff) {
  const u = GB.rawUnit(tier);
  const d = defWith(tier, m);
  const rec = Object.assign({}, u.rec, Object.assign({ def: d, mp_def: d }, statsOf(tier, a)));
  const pool = Math.floor(Number(hpEff));
  if (Number.isFinite(pool) && pool > 0) { rec.hp = pool; rec.maxhp = pool; }
  return [rec];
}

async function dmgAt(pl, tier, m, a, seeds) {
  const def = unitFor(tier, m, a, 1e9);
  let s = 0;
  for (let sd = 1; sd <= seeds; sd += 1) {
    const r = await SIM.simulate({ atk: pl.atk, def, seed: 700000 + 1000 * tier + 100 * pl.rank + sd }, {});
    s += CSB.damageOf(r.fightData, pl.atk.length);
  }
  return s / seeds;
}
async function table(players, tier, m, a, seeds) {
  const d = {};
  for (const pl of players) d[pl.label] = await dmgAt(pl, tier, m, a, seeds);
  return d;
}

function groupsOf(top, mid) {
  return { topL: top.map((p) => p.label), midL: mid.map((p) => p.label),
    armN: ARMOR(mid.length + 1), armT: ARMOR(top.length + mid.length) };
}

// Ngày hạ bậc (guild top = 5 top + 5 giữa; thường = 5 giữa + 1 top) khi máu nhân `h` theo bậc.
function dayOf(d, hp, groups, h) {
  const sum = (ls) => ls.reduce((x, l) => x + d[l], 0);
  const F = FIGHTS_DAY();
  return {
    N: (hp * h) / Math.max(1, F * (sum(groups.midL) + d[groups.topL[0]]) * (1 + groups.armN)),
    T: (hp * h) / Math.max(1, F * (sum(groups.topL) + sum(groups.midL)) * (1 + groups.armT)),
  };
}

// Quét 1 bậc: mọi (m, a) → sát thương/trận, ngày top/thường, hệ số máu cần để ngày top = đường thiết kế.
async function fitTier(tier, players, groups, o) {
  const hp = hpBase(tier), target = TOP_TARGET[tier - 1], env = envOf(tier);
  const cands = [];
  for (const m of o.gridM) {
    for (const a of o.gridA) {
      const d = await table(players, tier, m, a, o.seeds);
      const bc = dayOf(d, hp, groups, 1);
      if (!(bc.T > 0) || !(bc.N > 0)) continue;
      let h = target / bc.T;
      const T = bc.T * h, N = bc.N * h;
      const sum = (ls) => ls.reduce((x, l) => x + d[l], 0);
      cands.push({ tier, m, a, h: +h.toFixed(4), def: defWith(tier, m), atk: statsOf(tier, a).atk,
        mp: statsOf(tier, a).mp, hp: Math.round(hp * h), hp_base: hp,
        T: +T.toFixed(3), N: +N.toFixed(3), dev: +(Math.abs(T - target) / target * 100).toFixed(2),
        dT: Math.round(sum(groups.topL) / groups.topL.length), dM: Math.round(sum(groups.midL) / groups.midL.length) });
    }
  }
  return { tier, seeds: o.seeds, target, hp_base: hp, players: players.map((p) => ({ label: p.label, level: p.level, power: p.power })),
    groups: { top: groups.topL, mid: groups.midL }, armor: { normal: groups.armN, top: groups.armT },
    daily_fights: FIGHTS_DAY(), cand: cands };
}

// Chọn dãy hệ số: def / atk / máu / ngày top / ngày thường đều TĂNG NGẶT (beam search trên toàn 10 bậc).
function pickPath(fits) {
  const F = fits.slice().sort((a, b) => a.tier - b.tier);
  let states = [{ cost: 0, rows: [] }];
  for (const f of F) {
    // Ràng buộc chỉ giữa 2 bậc LIỀN NHAU, chi phí cộng dồn ⇒ giữ MỖI ứng viên 1 trạng thái tốt nhất là chính xác (DP).
    const next = [];
    for (const c of f.cand) {
      if (c.dev > DEV_MAX * 100 + 1e-9) continue;                 // sai > 15% đường thiết kế ⇒ loại
      const own = c.dev * 1.0 + 25 * Math.max(0, c.h - 1)
        + 3 * Math.abs(Math.log(c.m)) + 3 * Math.abs(Math.log(c.a));
      let best = null;
      for (const st of states) {
        const prev = st.rows[st.rows.length - 1];
        if (prev) {
          if (!(c.def >= Math.ceil(prev.def * DEF_MIN_STEP))) continue;
          if (!(c.atk >= Math.ceil(prev.atk * ATK_MIN_STEP))) continue;
          if (!(c.mp >= Math.ceil(prev.mp * ATK_MIN_STEP))) continue;
          if (!(c.hp >= Math.ceil(prev.hp * HP_MIN_STEP))) continue;
          if (!(c.T >= prev.T * T_GROW - 1e-9)) continue;
          if (!(c.N > prev.N)) continue;
        }
        if (!best || st.cost < best.cost) best = st;
      }
      if (best) next.push({ cost: best.cost + own, rows: best.rows.concat(c) });
    }
    if (!next.length) throw new Error('gboss_def_adj: không dãy hệ số nào tăng ngặt ở bậc ' + f.tier);
    states = next;
  }
  return states[0].rows.map((r) => Object.assign({}, r, { hp: SB.hpMaxOf(r.tier, Object.assign({}, GB.hpParams(), { adj: Array.from({ length: 10 }, (_, i) => (i + 1 === r.tier ? r.h : 1)) })) }));   // hp theo h ĐÃ làm tròn 4 số (code dùng h làm tròn)
}

function printRows(rows) {
  console.log('bậc | m(def) | atk× | hệ số máu | def | atk | máu | dmg top | dmg giữa | ngày top | ngày thường | lệch');
  for (const r of rows) {
    console.log([r.tier, r.m, r.a, r.h, r.def, r.atk, r.hp, r.dT, r.dM,
      r.T.toFixed(2), r.N.toFixed(2), r.dev.toFixed(1) + '%'].join(' | '));
  }
  console.log('\nDEF_TIER_ADJ = [' + rows.map((r) => r.m).join(', ') + ']');
  console.log('ATK_TIER_ADJ = [' + rows.map((r) => r.a).join(', ') + ']');
  console.log('HP_TIER_ADJ  = [' + rows.map((r) => r.h).join(', ') + ']');
}

function writeOut(rows, meta) {
  const worst = Math.max(...rows.map((r) => r.dev));
  const res = {
    at: new Date().toISOString().slice(0, 10), seeds: meta.seeds, n: (meta.players || []).length,
    target: TOP_TARGET, dev_max_pct: DEV_MAX * 100, t_grow_min: T_GROW, atk_min_step: ATK_MIN_STEP,
    players: meta.players || [], groups: meta.groups || {}, armor: meta.armor || {}, daily_fights: FIGHTS_DAY(),
    def: DEF_BASE(), def_step: DEF_STEP(),
    def_tier_adj: rows.map((r) => r.m), atk_tier_adj: rows.map((r) => r.a), hp_tier_adj: rows.map((r) => r.h),
    worst_pct: +worst.toFixed(1),
    tiers: rows.map((r) => ({ tier: r.tier, m: r.m, a: r.a, h: r.h, def: r.def, atk: r.atk, hp: r.hp, hp_base: r.hp_base,
      target: TOP_TARGET[r.tier - 1], dmg_top: r.dT, dmg_mid: r.dM,
      days_top: +r.T.toFixed(2), days_normal: +r.N.toFixed(2), dev_pct: +r.dev.toFixed(2) })),
  };
  const f = path.join(__dirname, 'gboss_def_adj.json');
  fs.writeFileSync(f, JSON.stringify(res, null, 1) + '\n');
  console.log('đã ghi ' + f);
}

async function main() {
  const o = parseArgs(process.argv.slice(2));

  if (o.combine) {                           // gộp kết quả 10 bậc đã chạy song song
    const fits = TIERS.map((k) => JSON.parse(fs.readFileSync(path.join(o.combine, k + '.json'), 'utf8')));
    const rows = pickPath(fits);
    printRows(rows);
    if (o.write) writeOut(rows, { seeds: fits[0].seeds, players: fits[0].players, groups: fits[0].groups, armor: fits[0].armor });
    return 0;
  }

  const g = await RG.pickGroups({ top: 5, mid: 5 });
  const top = await RG.loadGroup(g.topRows), mid = await RG.loadGroup(g.midRows);
  const players = top.concat(mid);
  const groups = groupsOf(top, mid);
  console.log('nhóm THẬT (ẩn danh): top = ' + top.map((p) => p.label + ' lv' + p.level + ' ' + p.power).join(', '));
  console.log('                     giữa = ' + mid.map((p) => p.label + ' lv' + p.level + ' ' + p.power).join(', '));

  if (o.tier) {                              // 1 tiến trình cho 1 bậc (chạy song song)
    const f = await fitTier(o.tier, players, groups, o);
    const ok = f.cand.filter((c) => c.dev <= DEV_MAX * 100).sort((a, b) => a.dev - b.dev || a.h - b.h);
    console.log('bậc ' + o.tier + ': ' + ok.length + '/' + f.cand.length + ' ứng viên ĐẠT ±' + (DEV_MAX * 100) + '%'
      + ' — ngày top gần nhất: ' + (ok[0] ? ok[0].T + ' (' + ok[0].dev + '%, m ' + ok[0].m + ', atk ' + ok[0].a + ')' : 'KHÔNG CÓ'));
    if (o.out) { fs.writeFileSync(o.out, JSON.stringify(f, null, 1) + '\n'); console.log('đã ghi ' + o.out); }
    if (SIM.stop) SIM.stop();
    return 0;
  }

  const fits = [];
  for (const tier of TIERS) fits.push(await fitTier(tier, players, groups, o));
  const rows = pickPath(fits);
  printRows(rows);
  if (o.write) writeOut(rows, { seeds: o.seeds, players: fits[0].players, groups: fits[0].groups, armor: fits[0].armor });
  if (SIM.stop) SIM.stop();
  return 0;
}

module.exports = { TOP_TARGET, hpBase, defWith, unitFor, dayOf, fitTier, pickPath, groupsOf, envOf };
if (require.main === module) {
  main().then((c) => process.exit(c)).catch((e) => { console.error(e && e.stack || e); process.exit(1); });
}
