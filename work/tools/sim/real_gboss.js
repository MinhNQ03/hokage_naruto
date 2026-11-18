#!/usr/bin/env node
'use strict';
// J202 — ĐO CÂN BẰNG Boss Guild bằng ĐỘI HÌNH NGƯỜI CHƠI THẬT.
//
// Vì sao: J195/J196 hiệu chỉnh máu/def Boss Guild trên đội GIẢ (`gboss_calib.js`: Kage 63k, Kage+1 452k…).
// Server thật chỉ có 26 nhân vật: top 5 cấp 52–54 lực chiến 78k–151k, nhóm giữa 13k–25k, còn lại người mới.
// Script này nạp từng nhân vật THẬT (schema `realcopy`, đã ẩn danh — xem `real_players.js`) bằng ĐÚNG
// đường nạp của server rồi cho đội 5 ninja MẠNH NHẤT THẬT đánh boss bậc 1..10 bằng engine thật.
//
// ★ RIÊNG TƯ: chỉ SELECT chỉ số game; in ra đúng nhãn P1..Pn (theo thứ hạng lực chiến), không tên thật,
//   không nội dung `data`, không ghi gì vào schema realcopy (pool của real_players chỉ đọc).
//
// ★ ĐƯỜNG THẬT: đội boss = `server/guild_boss.js teamFor(tier, hpPool)` (Vĩ thú của bậc, def = mp_def =
//   `guild_boss.boss_def`×(1+step)^(bậc−1), MÁU ĐƠN VỊ = máu CHUNG của bậc) — đúng thứ handler
//   GuildBossFight dựng. Sát thương = `cs_boss.damageOf` (đúng `applyFight` dùng).
//
// Mô hình guild (theo dữ liệu thật, không chế số):
//   · "guild thường" = 5 người nhóm GIỮA + 1 người TOP;
//   · "guild top"    = 5 người TOP + 5 người GIỮA;
//   · mỗi người 3 trận/ngày (`guild_boss.daily_fights`), phá giáp cộng dồn theo SỐ NGƯỜI KHÁC NHAU
//     (`armor_step`/`armor_cap` thật) ⇒ ngày = máu bậc ÷ (3 × Σ sát thương/trận × (1 + phá giáp)).
//
// Chạy:  node work/tools/sim/real_gboss.js [--seeds 3] [--write] [--top 5] [--mid 5]
// Kết quả: bảng bậc | máu | def | sát thương/trận (top/giữa, mạnh nhất) | ngày guild thường/top,
//          dòng PASS/FAIL cho từng mục tiêu, và (--write) `real_gboss.json` cho test t183 đọc.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');                 // work/
// ★ NẠP `real_players` TRƯỚC mọi module server: nó đặt PGDATABASE/PGOPTIONS (search_path realcopy) trước
// khi pool được tạo — nạp sau thì pool trỏ nhầm schema và "không có nhân vật nào".
const RP = require('./real_players');
const S = require(path.join(ROOT, 'server/state'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const CSB = require(path.join(ROOT, 'server/cs_boss'));
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const SB = require(path.join(ROOT, 'server/shared_boss'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const GB = require(path.join(ROOT, 'server/guild_boss'));

const OUT_JSON = path.join(__dirname, 'real_gboss.json');
const TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// Nhóm "giữa" theo dữ liệu thật 14/11: cấp 44–52, lực chiến 12,7k–45k (dải 10k..50k, cấp ≥ 40).
const MID_MIN_POWER = 10000;
const MID_MAX_POWER = 50000;
const MID_MIN_LEVEL = 40;

const hpParams = () => ({ base: TUNE.get('guild_boss.hp_base'), mul: TUNE.get('guild_boss.hp_mul'),
  mulAfter: TUNE.get('guild_boss.hp_mul_after9'), capTier: GB.TIERS_NAMED });   // J305: bỏ adj (máu tăng ngặt)
const hpOf = (tier, p) => SB.hpMaxOf(tier, p || hpParams());
const armorOf = (n) => Math.min(Number(TUNE.get('guild_boss.armor_cap')) || 0,
  (Number(TUNE.get('guild_boss.armor_step')) || 0) * n);
const FIGHTS_DAY = () => Math.max(1, Number(TUNE.get('guild_boss.daily_fights')) || 3);

// ---- Nhóm người chơi THẬT (nhãn P1..Pn, không tên) -----------------------------------------
async function pickGroups(o) {
  const all = await RP.list();
  const topRows = all.slice(0, o.top);
  const midRows = all.filter((p) => p.rank > o.top && p.level >= MID_MIN_LEVEL &&
    p.power_top5 >= MID_MIN_POWER && p.power_top5 <= MID_MAX_POWER).slice(0, o.mid);
  if (!topRows.length || !midRows.length) throw new Error('real_gboss: thiếu nhóm top/giữa trong realcopy');
  return { topRows, midRows };
}

async function loadGroup(rows) {
  const out = [];
  for (const r of rows) {
    const p = await RP.load(r.rank);
    out.push({ label: p.label, rank: p.rank, level: p.level, power: p.power, atk: p.team, recs: p.recs || [] });
  }
  return out;
}

// ---- Đo: mỗi (người, bậc) = trung bình `seeds` trận ----------------------------------------
async function measure(players, seeds, poolOf) {
  const out = {};
  for (const tier of TIERS) out[tier] = {};
  for (const pl of players) {
    for (const tier of TIERS) {
      const def = GB.teamFor(tier, poolOf(tier));               // ĐÚNG đường handler dựng boss
      if (!def.length) throw new Error('real_gboss: teamFor rỗng bậc ' + tier);
      const each = [];
      for (let s = 1; s <= seeds; s += 1) {
        const r = await SIM.simulate({ atk: pl.atk, def, seed: 700000 + 1000 * tier + 100 * pl.rank + s }, {});
        each.push(CSB.damageOf(r.fightData, pl.atk.length));
      }
      out[tier][pl.label] = { dmg: Math.round(each.reduce((a, b) => a + b, 0) / each.length), each, power: pl.power };
    }
  }
  return out;
}

const avgOf = (m, labels) => Math.round(labels.reduce((a, l) => a + (m[l] ? m[l].dmg : 0), 0) / Math.max(1, labels.length));
const maxOf = (m, labels) => labels.reduce((a, l) => Math.max(a, m[l] ? m[l].dmg : 0), 0);

// ---- Giải: chọn hp_base / hp_mul / hp_mul_after9 -------------------------------------------
// Ràng buộc (đề J202, đo trên dữ liệu thật): guild thường hạ bậc 1 trong 1–2 ngày, bậc 2 ~2–3 ngày;
// guild top hạ bậc 3–4 trong tuần; bậc 6+ guild top ≥ 1 tuần/bậc; không bậc nào 1 trận hạ được
// (sát thương 1 trận mạnh nhất < 25% máu bậc 1).
// Sát thương 1 NGÀY của guild = 3 lượt × Σ sát thương/trận của từng thành viên × (1 + phá giáp).
const dailyOf = (dmgs, arm) => FIGHTS_DAY() * dmgs.reduce((a, x) => a + x, 0) * (1 + arm);
const pick = (m, labels) => labels.map((l) => (m[l] ? m[l].dmg : 0));
function solve(meas, groups) {
  const top = groups.top.map((p) => p.label), mid = groups.mid.map((p) => p.label);
  const dTop = {}, dMid = {}, dMax = {}, hp = {};
  for (const tier of TIERS) {
    dTop[tier] = avgOf(meas[tier], top);
    dMid[tier] = avgOf(meas[tier], mid);
    dMax[tier] = maxOf(meas[tier], top.concat(mid));
  }
  const armN = armorOf(mid.length + 1), armT = armorOf(top.length + mid.length);
  const dayN = (tier) => dailyOf(pick(meas[tier], mid).concat([pick(meas[tier], [top[0]])[0]]), armN);  // 5 giữa + 1 top
  const dayT = (tier) => dailyOf(pick(meas[tier], top).concat(pick(meas[tier], mid)), armT);             // 5 top + 5 giữa
  // hp_base: guild thường hạ bậc 1 trong ~1,5 ngày (giữa khoảng 1–2 ngày).
  // Làm tròn 2 chữ số có nghĩa (vd 6.500.000) để mọi lần chạy ra CÙNG một hp_base.
  const snap = (v) => { const e = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1)); return Math.round(v / e) * e; };
  const base = snap(dayN(1) * 1.5);
  const hpWith = (mul, mulAfter) => {
    const h = {};
    for (const tier of TIERS) h[tier] = SB.hpMaxOf(tier, { base, mul, mulAfter, capTier: GB.TIERS_NAMED });  // chốt mul theo công thức gốc (J305: không còn hệ số máu riêng bậc)
    return h;
  };
  const daysWith = (h) => {
    const dn = {}, dt = {};
    for (const tier of TIERS) { dn[tier] = h[tier] / Math.max(1, dayN(tier)); dt[tier] = h[tier] / Math.max(1, dayT(tier)); }
    return { dn, dt };
  };
  const score = (mul, mulAfter) => {
    const h = hpWith(mul, mulAfter), d = daysWith(h);
    let cost = 0;
    const push = (v, lo, hi, target) => {
      if (v < lo) cost += 1000 * (lo - v) + 100;
      else if (v > hi) cost += 1000 * (v - hi) + 100;
      else cost += Math.abs(v - target);
    };
    push(d.dn[1], 1, 2, 1.5);
    push(d.dn[2], 2, 3, 2.8);
    push(d.dt[3], 2, 7, 4);
    push(d.dt[4], 3, 7, 6);
    // Bậc 6+ phải còn TĂNG theo bậc (không phẳng) và mỗi bậc ≥ 1 tuần; mục tiêu ngày tăng dần.
    const TG = { 6: 9, 7: 11, 8: 14, 9: 17, 10: 21 };
    for (let k = 6; k <= 10; k += 1) push(d.dt[k], 7, 45, TG[k]);
    if (dMax[1] >= 0.25 * h[1]) cost += 5000;                   // không bậc nào 1 trận hạ được
    return { cost, mul, mulAfter, h, d };
  };
  let best = null;
  for (let mul = 1.05; mul <= 3.0001; mul += 0.05) {   // bước 0,05 = bước tunable guild_boss.hp_mul
    for (let ma = 1.05; ma <= 3.0001; ma += 0.05) {
      const r = score(Math.round(mul * 100) / 100, Math.round(ma * 100) / 100);
      if (!best || r.cost < best.cost) best = r;
    }
  }
  return { base, mul: best.mul, mulAfter: best.mulAfter, hp: best.h, dn: best.d.dn, dt: best.d.dt,
    dTop, dMid, dMax, dayN, dayT, armN, armT };
}

// ---- CLI ------------------------------------------------------------------------------------
function parseArgs(argv) {
  const o = { seeds: 3, top: 5, mid: 5, write: false, fixed: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--write') o.write = true;
    else if (a === '--fixed') o.fixed = true;
    else if (a === '--seeds') o.seeds = Math.max(1, Number(argv[++i]) || 3);
    else if (a === '--top') o.top = Math.max(1, Number(argv[++i]) || 5);
    else if (a === '--mid') o.mid = Math.max(1, Number(argv[++i]) || 5);
  }
  return o;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const g = await pickGroups(o);
  const topP = await loadGroup(g.topRows), midP = await loadGroup(g.midRows);
  const players = topP.concat(midP);
  console.log('nhóm THẬT (ẩn danh): top = ' + topP.map((p) => p.label + ' lv' + p.level + ' ' + p.power).join(', '));
  console.log('                     giữa = ' + midP.map((p) => p.label + ' lv' + p.level + ' ' + p.power).join(', '));

  // Lượt 1: đo TIỀM NĂNG (máu đơn vị rất lớn, trận không kết thúc sớm) cho cả 10 người × 10 bậc.
  const meas = await measure(players, o.seeds, () => 1e9);
  const got = solve(meas, { top: topP, mid: midP });

  // Lượt 2: đo ĐÚNG đường thật (máu đơn vị = máu CHUNG của bậc) với bộ số vừa chốt.
  // J305: `--fixed` = dùng ĐÚNG hp_base/hp_mul/hp_mul_after9 trong tunables (không giải lại) — dùng khi đo
  // "sau" để so cùng một bộ số với bảng J202b (real_gboss_j202b.json).
  const tuned = o.fixed
    ? { base: TUNE.get('guild_boss.hp_base'), mul: TUNE.get('guild_boss.hp_mul'), mulAfter: TUNE.get('guild_boss.hp_mul_after9'), capTier: GB.TIERS_NAMED }
    : { base: got.base, mul: got.mul, mulAfter: got.mulAfter, capTier: GB.TIERS_NAMED };
  const meas2 = await measure(players, o.seeds, (tier) => hpOf(tier, tuned));

  const dTop = {}, dMid = {}, dMax = {};
  const topL = topP.map((p) => p.label), midL = midP.map((p) => p.label);
  for (const tier of TIERS) {
    dTop[tier] = avgOf(meas2[tier], topL);
    dMid[tier] = avgOf(meas2[tier], midL);
    dMax[tier] = maxOf(meas2[tier], topL.concat(midL));
  }
  const armN = armorOf(midP.length + 1), armT = armorOf(topP.length + midP.length);
  const dayN = (tier) => dailyOf(pick(meas2[tier], midL).concat([pick(meas2[tier], [topL[0]])[0]]), armN);
  const dayT = (tier) => dailyOf(pick(meas2[tier], topL).concat(pick(meas2[tier], midL)), armT);
  const hp = {}, def = {};
  for (const tier of TIERS) { hp[tier] = hpOf(tier, tuned); def[tier] = GB.teamFor(tier, hp[tier])[0].def; }
  const dn = {}, dt = {};
  for (const tier of TIERS) { dn[tier] = hp[tier] / Math.max(1, dayN(tier)); dt[tier] = hp[tier] / Math.max(1, dayT(tier)); }

  console.log('\nCHỐT: hp_base ' + got.base + ' · hp_mul ' + got.mul + ' · hp_mul_after9 ' + got.mulAfter +
    ' · def ' + TUNE.get('guild_boss.boss_def') + ' step ' + TUNE.get('guild_boss.boss_def_step') +
    ' · phá giáp ' + (armN * 100).toFixed(0) + '% (thường, ' + (midP.length + 1) + ' người) / ' +
    (armT * 100).toFixed(0) + '% (top, ' + (topP.length + midP.length) + ' người)');
  console.log('\nbậc | máu | def | sát thương/trận top | giữa | mạnh nhất | ngày thường | ngày top');
  for (const tier of TIERS) {
    console.log(tier + ' | ' + hp[tier] + ' | ' + def[tier] + ' | ' + dTop[tier] + ' | ' + dMid[tier] + ' | ' +
      dMax[tier] + ' | ' + dn[tier].toFixed(1) + ' | ' + dt[tier].toFixed(1));
  }

  // ---- Kiểm mục tiêu (in PASS/FAIL) -------------------------------------------------------
  let fails = 0;
  const check = (ok, msg) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + msg); if (!ok) fails += 1; };
  console.log('');
  check(dn[1] >= 1 && dn[1] <= 2, 'guild thường hạ bậc 1 trong 1–2 ngày (' + dn[1].toFixed(1) + ' ngày)');
  check(dn[2] >= 2 && dn[2] <= 3, 'guild thường hạ bậc 2 trong 2–3 ngày (' + dn[2].toFixed(1) + ' ngày)');
  check(dt[3] <= 7 && dt[4] <= 7, 'guild top hạ bậc 3–4 trong tuần (' + dt[3].toFixed(1) + ' / ' + dt[4].toFixed(1) + ' ngày)');
  const slow = TIERS.filter((k) => k >= 6).filter((k) => dt[k] < 7);
  check(slow.length === 0, 'bậc 6+ guild top ≥ 1 tuần/bậc (' + TIERS.filter((k) => k >= 6).map((k) => k + ':' + dt[k].toFixed(1)).join(' ') + ')');
  check(dMax[1] < 0.25 * hp[1], 'trận mạnh nhất ' + dMax[1] + ' < 25% máu bậc 1 (' + Math.round(0.25 * hp[1]) + ')');
  check(TIERS.every((k) => hp[k] > 0 && Number.isFinite(dn[k]) && Number.isFinite(dt[k])), 'không bậc nào bất tử (máu + ngày hữu hạn)');

  // Cân bằng VẬT LÝ / PHÉP Ở CÙNG LỰC CHIẾN — đo trên ĐỘI NINJA THẬT, không chế đội:
  //   mỗi người chơi thật dựng 2 đội 5 từ CHÍNH roster của mình — "đội vật lý" = 5 ninja mạnh nhất
  //   nghiêng công vật lý (atk ≥ mp), "đội phép" = 5 ninja mạnh nhất nghiêng công phép — rồi so
  //   SÁT THƯƠNG / LỰC CHIẾN của 2 đội ở bậc 1 và bậc 3 (cùng boss, cùng cách chơi). Lệch ≤30% ⇒ đạt.
  const pwOf = (h) => SNAP.heroPower(h);
  const physR = [], magicR = [];
  for (const pl of players) {
    const recs = pl.recs || [];
    const pk = (list) => list.slice(0, 5);
    const A = pk(recs.filter((h) => Number(h.atk || 0) >= Number(h.mp || 0)).sort((a, b) => pwOf(b) - pwOf(a)));
    const M = pk(recs.filter((h) => Number(h.mp || 0) > Number(h.atk || 0)).sort((a, b) => pwOf(b) - pwOf(a)));
    if (A.length < 5 || M.length < 5) continue;
    for (const team of [{ t: A, box: physR }, { t: M, box: magicR }]) {
      const power = team.t.reduce((a, h) => a + pwOf(h), 0);
      let dmg = 0;
      for (const tier of [1, 3]) {
        const def = GB.teamFor(tier, hp[tier]);
        for (let sd = 1; sd <= 3; sd += 1) {
          const r = await SIM.simulate({ atk: team.t, def, seed: 730000 + 1000 * tier + 7 * pl.rank + sd }, {});
          dmg += CSB.damageOf(r.fightData, team.t.length);
        }
      }
      team.box.push({ label: pl.label, power, r: dmg / 6 / Math.max(1, power) });   // sát thương/trận ÷ lực chiến (2 bậc × 3 seed)
    }
  }
  const mean = (arr) => (arr.length ? arr.reduce((x, y) => x + y.r, 0) / arr.length : 0);
  const rp = mean(physR), rm = mean(magicR);
  const dev = rp && rm ? Math.max(rp, rm) / Math.min(rp, rm) - 1 : 1;
  check(physR.length > 0 && magicR.length > 0 && dev <= 0.3,
    'vật lý/phép lệch ≤30% ở cùng lực chiến (' + physR.length + ' đội vật lý ' + rp.toFixed(4) + ' / ' +
    magicR.length + ' đội phép ' + rm.toFixed(4) + ' sát thương-lực chiến → lệch ' + (dev * 100).toFixed(0) + '%)');

  if (o.write) {
    const out = {
      at: new Date().toISOString().slice(0, 10), seeds: o.seeds, n: players.length,
      players: players.map((p) => ({ label: p.label, level: p.level, power: p.power })),
      groups: { top: topL, mid: midL },
      def: Number(TUNE.get('guild_boss.boss_def')), def_step: Number(TUNE.get('guild_boss.boss_def_step')),
      armor: { normal: armN, top: armT }, daily_fights: FIGHTS_DAY(),
      hp: { base: got.base, mul: got.mul, mul_after9: got.mulAfter },
      tiers: TIERS.map((k) => ({ tier: k, hp: hp[k], def: def[k], dmg_top: dTop[k], dmg_mid: dMid[k], dmg_max: dMax[k],
        days_normal: +dn[k].toFixed(2), days_top: +dt[k].toFixed(2) })),
      magic_ratio: { phys: +rp.toFixed(4), magic: +rm.toFixed(4), dev: +dev.toFixed(3), teams: physR.length },
      fails,
    };
    fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 1) + '\n');
    console.log('\nđã ghi ' + OUT_JSON);
  }
  return fails;
}

module.exports = { measure, solve, hpOf, armorOf, pickGroups, loadGroup, OUT_JSON, TIERS };

if (require.main === module) {
  main().then((fails) => (SIM.stop ? SIM.stop() : null)).then((f) => process.exit(f ? 1 : 0))
    .catch((e) => { console.error(e && e.stack || e); process.exit(1); });
}
