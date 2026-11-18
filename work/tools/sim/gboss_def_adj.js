#!/usr/bin/env node
'use strict';
// J305 — GIẢI `DEF_TIER_ADJ` (server/guild_boss.js): bù độ khó bằng PHÒNG THỦ riêng từng bậc thay vì bóp MÁU.
//
// Vì sao: J202b nhân hệ số < 1 vào MÁU bậc 5/8 (Kokuo, Isobu+1 chịu đòn tốt hơn các Vĩ thú khác) ⇒ thanh máu
// người chơi thấy TỤT (bậc 4 10,9tr → bậc 5 3,4tr). Nay máu = công thức đều (tăng ngặt 1..30), atk/mp cũng
// tăng ngặt, còn phần bù nằm ở def: def = mp_def = boss_def × (1+step)^(bậc-1) × DEF_TIER_ADJ[bậc].
//
// Cách làm: đo sát thương/trận trên ĐỘI HÌNH NGƯỜI CHƠI THẬT (realcopy ẩn danh, engine thật) tại nhiều hệ số
// def, rồi chọn hệ số cho mỗi bậc sao cho SỐ NGÀY hạ bậc của guild top (5 top + 5 giữa) và guild thường
// (5 giữa + 1 top) lệch ít nhất so với TRƯỚC (J202b: máu × HP_TIER_ADJ + atk THÔ của Vĩ thú, đo lại trên
// CÙNG đội hình hiện tại) — mục tiêu ≤10%/bậc. Ràng buộc: def TĂNG NGẶT theo bậc.
//
// Chạy (1 tiến trình, tuần tự):
//   MOCK_PORT=53805 PGDATABASE=ninja_test node work/tools/sim/gboss_def_adj.js [--seeds 1] [--grid ...] [--write]
// Chạy SONG SONG (mỗi bậc 1 tiến trình, nhanh ~8×):
//   for k in 1 2 3 4 5 6 7 8 9 10; do node ...js --tier $k --out /tmp/j305fit/$k.json & done; wait
//   node ...js --combine /tmp/j305fit --write
// In bảng: bậc | m chọn | máu mới | def | dmg top/giữa | ngày thường trước→sau | ngày top trước→sau.

const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..', '..');
const RG = require('./real_gboss');
const CSB = require(path.join(ROOT, 'server/cs_boss'));
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const SB = require(path.join(ROOT, 'server/shared_boss'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const GB = require(path.join(ROOT, 'server/guild_boss'));

// Hệ số máu J202b (đã xoá khỏi server): chỉ dùng để dựng lại bảng TRƯỚC khi đo.
const ADJ_202B = [1, 1, 1.05, 1.05, 0.29, 0.88, 0.86, 0.31, 1.13, 0.57];
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'real_gboss_j202b.json'), 'utf8'));   // bảng chốt J202b (14/11)
const TIERS = RG.TIERS;
const FIGHTS_DAY = () => Math.max(1, Number(TUNE.get('guild_boss.daily_fights')) || 3);
const ARMOR = (n) => Math.min(Number(TUNE.get('guild_boss.armor_cap')) || 0,
  (Number(TUNE.get('guild_boss.armor_step')) || 0) * n);
const hpParams = () => ({ base: TUNE.get('guild_boss.hp_base'), mul: TUNE.get('guild_boss.hp_mul'),
  mulAfter: TUNE.get('guild_boss.hp_mul_after9'), capTier: GB.TIERS_NAMED });
const hpOf = (k) => SB.hpMaxOf(k, hpParams());
const hpOld = (k) => SB.hpMaxOf(k, Object.assign(hpParams(), { adj: ADJ_202B }));
const DEF_BASE = () => Number(TUNE.get('guild_boss.boss_def'));
const DEF_STEP = () => Number(TUNE.get('guild_boss.boss_def_step'));
const baseDef = (k) => Math.round(DEF_BASE() * Math.pow(1 + DEF_STEP(), k - 1));
// def của sim phải TRÙNG TỪNG ĐIỂM với GB.defAt (một lần làm tròn, không qua baseDef đã làm tròn).
const defWith = (k, m) => Math.max(0, Math.round(DEF_BASE() * Math.pow(1 + DEF_STEP(), k - 1) * m));

function parseArgs(argv) {
  const o = { seeds: 2, grid: null, write: false, tier: 0, out: '', combine: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--write') o.write = true;
    else if (a === '--seeds') o.seeds = Math.max(1, Number(argv[++i]) || 2);
    else if (a === '--tier') o.tier = Math.max(0, Number(argv[++i]) || 0);
    else if (a === '--out') o.out = String(argv[++i] || '');
    else if (a === '--combine') o.combine = String(argv[++i] || '');
    else if (a === '--grid') o.grid = String(argv[++i]).split(',').map(Number).filter((x) => Number.isFinite(x) && x > 0);
  }
  if (!o.grid) o.grid = [0.15, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.15, 1.35, 1.6, 1.9, 2.3, 2.8, 3.4, 4.2, 5.2, 6.5, 8];
  return o;
}

// Sát thương/trận của 1 người ở bậc `tier`: `mode` = 'after' (đúng đường handler) | 'old' (J202b) × hệ số def m.
async function dmgAt(pl, tier, m, seeds, mode) {
  let def;
  if (mode === 'old') {                       // TRƯỚC J305: def nền (m=1), atk THÔ của Vĩ thú
    const u = GB.rawUnit(tier);
    const d = Math.round(baseDef(tier) * m);
    def = [Object.assign({}, u.rec, { def: d, mp_def: d, hp: 1e9, maxhp: 1e9 })];
  } else {                                    // SAU J305: defAt × m, atk/mp × hệ số bậc
    def = GB.teamFor(tier, 1e9).map((r) => Object.assign({}, r, { def: Math.round(r.def * m), mp_def: Math.round(r.mp_def * m) }));
  }
  let s = 0;
  for (let sd = 1; sd <= seeds; sd += 1) {
    const r = await SIM.simulate({ atk: pl.atk, def, seed: 700000 + 1000 * tier + 100 * pl.rank + sd }, {});
    s += CSB.damageOf(r.fightData, pl.atk.length);
  }
  return s / seeds;
}
async function table(players, tier, m, seeds, mode) {
  const d = {};
  for (const pl of players) d[pl.label] = await dmgAt(pl, tier, m, seeds, mode);
  return d;
}

// Đo 1 bậc: TRƯỚC (J202b trên cùng đội hình) + quét m ⇒ mọi ứng viên kèm ngày/độ lệch.
async function fitTier(tier, players, groups, o) {
  const { topL, midL, armN, armT } = groups;
  const dayOf = (d, hp) => {
    const sum = (ls) => ls.reduce((a, l) => a + d[l], 0);
    return { N: hp / Math.max(1, FIGHTS_DAY() * (sum(midL) + d[topL[0]]) * (1 + armN)),
      T: hp / Math.max(1, FIGHTS_DAY() * (sum(topL) + sum(midL)) * (1 + armT)) };
  };
  const dOld = await table(players, tier, 1, o.seeds, 'old');
  const before = dayOf(dOld, hpOld(tier));
  const cand = [];
  for (const m of o.grid) {
    const def = defWith(tier, m);                        // cùng công thức làm tròn với GB.defAt


    const d = await table(players, tier, m, o.seeds, 'after');
    const N = dayOf(d, hpOf(tier)).N, T = dayOf(d, hpOf(tier)).T;
    const eN = Math.abs(Math.log(N / before.N)), eT = Math.abs(Math.log(T / before.T));
    cand.push({ tier, m, def, hp: hpOf(tier), hp_old: hpOld(tier), N, T, eN, eT, cost: Math.round((Math.max(eN, eT) + 0.15 * Math.min(eN, eT)) * 1e4) / 1e4,
      dT: Math.round(topL.reduce((a, l) => a + d[l], 0) / topL.length),
      dM: Math.round(midL.reduce((a, l) => a + d[l], 0) / midL.length) });
  }
  return { tier, before: { N: before.N, T: before.T }, hp: hpOf(tier), hp_old: hpOld(tier), cand };
}

function groupsOf(top, mid) {
  return { topL: top.map((p) => p.label), midL: mid.map((p) => p.label),
    armN: ARMOR(mid.length + 1), armT: ARMOR(top.length + mid.length) };
}

// Lệch nhỏ nhất CÓ THỂ đạt được trên cả 10 bậc khi def vẫn tăng ngặt (minimax): duyệt nhị phân mọi ngưỡng
// lệch, kiểm tra xem có dãy hệ số nào mà mọi bậc đều ≤ ngưỡng đó không. Dùng để CHỨNG MINH dãy đã chọn là
// tối ưu: bậc nào lệch >10% thì đó là do dữ liệu, không phải do chọn ẩu.
function minWorstPct(fits) {
  const F = fits.slice().sort((a, b) => a.tier - b.tier).map((f) => f.cand);
  const ok = (W) => {
    let reach = [-Infinity];
    for (const arr of F) {
      const next = arr.filter((c) => c.cost <= W).map((c) => c.def).filter((d) => reach.some((p) => d > p));
      if (!next.length) return false;
      reach = next;
    }
    return true;
  };
  const cs = [...new Set(F.flat().map((c) => c.cost))].sort((a, b) => a - b);
  let lo = 0, hi = cs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ok(cs[mid])) hi = mid; else lo = mid + 1;
  }
  return cs[lo] * 100;
}

function pickMonotone(fits) {
  const rows = [];
  let prevDef = 0;
  for (const f of fits.slice().sort((a, b) => a.tier - b.tier)) {
    const ok = f.cand.filter((c) => c.def > prevDef).sort((a, b) => (a.cost - b.cost) || (a.def - b.def));
    if (!ok.length) throw new Error('gboss_def_adj: không hệ số def nào tăng ngặt ở bậc ' + f.tier);
    const best = ok[0];
    prevDef = best.def;
    rows.push({ tier: f.tier, best, cand: ok.slice(0, 5), before: f.before, hp: f.hp, hp_old: f.hp_old });
  }
  return rows;
}

function printRows(rows, worstMin) {
  console.log('bậc | m | máu mới | def | dmg top | dmg giữa | ngày thường trước→sau | ngày top trước→sau | lệch N/T | ghi chú');
  for (const r of rows) {
    const b = r.best;
    const dev = Math.max(b.eN, b.eT) * 100;
    console.log([r.tier, b.m, b.hp, b.def, b.dT, b.dM,
      r.before.N.toFixed(2) + '→' + b.N.toFixed(2), r.before.T.toFixed(2) + '→' + b.T.toFixed(2),
      (b.eN * 100).toFixed(1) + '%/' + (b.eT * 100).toFixed(1) + '%',
      dev <= 10 ? 'ĐẠT' : 'ÉP: máu J202b bóp (hệ số ' + ADJ_202B[r.tier - 1] + ') nên không thể giữ'].join(' | '));
  }
  const worst = Math.max(...rows.map((r) => Math.max(r.best.eN, r.best.eT))) * 100;
  console.log('\nDEF_TIER_ADJ = [' + rows.map((r) => r.best.m).join(', ') + ']');
  console.log('def theo bậc = ' + rows.map((r) => r.best.def).join(' / '));
  console.log('lệch lớn nhất ' + worst.toFixed(1) + '% (bậc ÉP không giữ được, xem ghi chú). Nếu đánh đổi cả bậc '
    + '1..4 (làm bậc thấp dễ hẳn đi) thì lệch lớn nhất chỉ còn ' + worstMin.toFixed(1) + '% — KHÔNG chọn.');
  return worst;
}

function writeOut(rows, o, players, groups, worstMin) {
  const worst = Math.max(...rows.map((r) => Math.max(r.best.eN, r.best.eT))) * 100;
  const res = {
    at: new Date().toISOString().slice(0, 10), seeds: o.seeds, n: players.length,
    players: players.map((p) => ({ label: p.label, level: p.level, power: p.power })),
    groups: { top: groups.topL, mid: groups.midL },
    armor: { normal: groups.armN, top: groups.armT }, daily_fights: FIGHTS_DAY(),
    def: DEF_BASE(), def_step: DEF_STEP(), def_tier_adj: rows.map((r) => r.best.m), hp_adj_202b: ADJ_202B,
    worst_pct: +worst.toFixed(1), worst_min_pct: +worstMin.toFixed(1),
    tiers: rows.map((r) => ({ tier: r.tier, m: r.best.m, def: r.best.def, hp: r.best.hp, hp_old: r.hp_old,
      dmg_top: r.best.dT, dmg_mid: r.best.dM,
      days_normal_before: +r.before.N.toFixed(2), days_normal_after: +r.best.N.toFixed(2),
      days_top_before: +r.before.T.toFixed(2), days_top_after: +r.best.T.toFixed(2),
      dev_pct: +(Math.max(r.best.eN, r.best.eT) * 100).toFixed(1),
      forced: Math.max(r.best.eN, r.best.eT) > 0.1,
      dev_normal_pct: +(r.best.eN * 100).toFixed(1), dev_top_pct: +(r.best.eT * 100).toFixed(1),
      cand: r.cand.map((c) => ({ m: c.m, def: c.def, eN: +(c.eN * 100).toFixed(1), eT: +(c.eT * 100).toFixed(1) })) })),
  };
  const f = path.join(__dirname, 'gboss_def_adj.json');
  fs.writeFileSync(f, JSON.stringify(res, null, 1) + '\n');
  console.log('đã ghi ' + f);
}

async function main() {
  const o = parseArgs(process.argv.slice(2));

  // Chế độ gộp: đọc các file của từng bậc (chạy song song) rồi chọn dãy def tăng ngặt.
  if (o.combine) {
    const fits = TIERS.map((k) => JSON.parse(fs.readFileSync(path.join(o.combine, k + '.json'), 'utf8')));
    for (const f of fits) for (const c of f.cand) c.def = defWith(f.tier, c.m);   // khớp GB.defAt từng điểm
    const rows = pickMonotone(fits);
    const worstMin = minWorstPct(fits);
    printRows(rows, worstMin);
    if (o.write) {
      const any = fits[0];
      writeOut(rows, { seeds: any.seeds, grid: o.grid },
        any.players && any.players.length ? any.players : [], { topL: any.groups.top, midL: any.groups.mid, armN: any.armor.normal, armT: any.armor.top }, worstMin);
    }
    return 0;
  }

  const g = await RG.pickGroups({ top: 5, mid: 5 });
  const top = await RG.loadGroup(g.topRows), mid = await RG.loadGroup(g.midRows);
  const players = top.concat(mid);
  const groups = groupsOf(top, mid);
  console.log('nhóm THẬT (ẩn danh): top = ' + top.map((p) => p.label + ' lv' + p.level + ' ' + p.power).join(', '));
  console.log('                     giữa = ' + mid.map((p) => p.label + ' lv' + p.level + ' ' + p.power).join(', '));

  if (o.tier) {                                // 1 tiến trình cho 1 bậc (để chạy song song 10 bậc)
    const f = await fitTier(o.tier, players, groups, o);
    const r = pickMonotone([f])[0];
    printRows([r]);
    if (o.out) {
      fs.writeFileSync(o.out, JSON.stringify({ tier: o.tier, seeds: o.seeds, players: players.map((p) => ({ label: p.label, level: p.level, power: p.power })),
        groups: { top: groups.topL, mid: groups.midL }, armor: { normal: groups.armN, top: groups.armT },
        before: f.before, hp: f.hp, hp_old: f.hp_old, cand: f.cand }, null, 1) + '\n');
      console.log('đã ghi ' + o.out);
    }
    if (SIM.stop) SIM.stop();
    return 0;
  }

  const rows = [], fits = [];
  let prevDef = 0;
  for (const tier of TIERS) {
    const f = await fitTier(tier, players, groups, o);
    fits.push(f);
    const ok = f.cand.filter((c) => c.def > prevDef).sort((a, b) => (a.cost - b.cost) || (a.def - b.def));
    if (!ok.length) throw new Error('gboss_def_adj: không hệ số def nào tăng ngặt ở bậc ' + tier);
    prevDef = ok[0].def;
    rows.push({ tier, best: ok[0], cand: ok.slice(0, 5), before: f.before, hp: f.hp, hp_old: f.hp_old });
    const b = ok[0];
    console.log('bậc ' + tier + ': m ' + b.m + ' def ' + b.def + ' | ngày thường ' + f.before.N.toFixed(2) + '→' + b.N.toFixed(2)
      + ' (' + (b.eN * 100).toFixed(0) + '%) | ngày top ' + f.before.T.toFixed(2) + '→' + b.T.toFixed(2) + ' (' + (b.eT * 100).toFixed(0) + '%)');
  }
  const worstMin = minWorstPct(fits);
  printRows(rows, worstMin);
  if (o.write) writeOut(rows, o, players, groups, worstMin);
  if (SIM.stop) SIM.stop();
  return 0;
}

module.exports = { hpOld, hpOf, baseDef, ADJ_202B, fitTier, pickMonotone, groupsOf };
if (require.main === module) {
  main().then((c) => process.exit(c)).catch((e) => { console.error(e && e.stack || e); process.exit(1); });
}
