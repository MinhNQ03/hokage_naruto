#!/usr/bin/env node
'use strict';
// J384 — CÂN BẰNG Boss Guild theo công thức TĂNG ĐỀU (atk=mp=A0·g^(k-1), def=mp_def=D0·g^(k-1), máu=H0·gh^(k-1)).
// Đo (engine thật, người chơi thật schema J200_SCHEMA=realcopy_1123, ẩn danh P1..):
//   node work/tools/sim/j384_fit.js --measure --A0 20000 --D0 1100 --g 1.35 --tiers 1,2,3 --seeds 2 --out f.json
//     ⇒ sát thương/trận từng người (máu boss 1e9) + số ninja chết/trận của P1 (từ fightData: hp<=0 hoặc rơi khỏi khung cuối).
//   node work/tools/sim/j384_fit.js --fit f1.json[,f2.json…] [--H0 x --gh y] [--mult 1.5] [--write]
//     ⇒ giải H0/gh (nếu không cho) để ngày guild top bám TOP_TARGET, in bảng bậc | ngày top | thường | ×1,5 | chết.
// Chạy song song: mỗi tiến trình 1 nhóm bậc (--tiers a,b,c) rồi --fit gộp các file. Hạn chế ≤10 tiến trình, timeout 1200.
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..', '..');
const RP = require('./real_players');
const CSB = require(path.join(ROOT, 'server/cs_boss'));
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const GB = require(path.join(ROOT, 'server/guild_boss'));

const FIGHTS = () => Math.max(1, Number(TUNE.get('guild_boss.daily_fights')) || 3);
const ARMOR = (n) => Math.min(Number(TUNE.get('guild_boss.armor_cap')) || 0, (Number(TUNE.get('guild_boss.armor_step')) || 0) * n);
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };

// Số ninja chết: id 1..n có hp<=0 ở khung nào đó, hoặc không còn trong khung cuối (đơn vị bị gỡ khi chết).
function deadOf(fightData, n) {
  let rec; try { rec = JSON.parse(fightData); } catch (e) { return 0; }
  const ks = Object.keys(rec).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  if (!ks.length) return 0;
  const lastP = (rec[ks[ks.length - 1]] || {}).p || {};
  let dead = 0;
  for (let id = 1; id <= n; id += 1) {
    let gone = !lastP[id] || !(Number(lastP[id][2]) > 0);
    if (!gone) for (const k of ks) { const q = rec[k].p && rec[k].p[id]; if (q && Number(q[2]) <= 0) { gone = true; break; } }
    if (gone) dead += 1;
  }
  return dead;
}

async function measure() {
  const A0 = Number(arg('--A0')), D0 = Number(arg('--D0')), g = Number(arg('--g'));
  const tiers = String(arg('--tiers', '1')).split(',').map(Number);
  const seeds = Number(arg('--seeds', 2));
  const over = { atk_base: A0, boss_def: D0, boss_def_step: g - 1 };
  const all = [];   // J384: P1..P10 THEO THỨ HẠNG lực chiến (top = P1..P5, giữa = P6..P10)
  for (let rk = 1; rk <= 10; rk += 1) { const p = await RP.load(rk); all.push({ label: p.label, rank: p.rank, level: p.level, power: p.power, atk: p.team }); }
  const top = all.slice(0, 5), mid = all.slice(5);
  const out = { A0, D0, g, seeds, top: top.map((p) => p.label), mid: mid.map((p) => p.label),
    power: top.concat(mid).map((p) => p.label + ':' + p.power), tiers: {} };
  for (const k of tiers) {
    const row = { dmg: {}, dead: {} };
    for (const pl of top.concat(mid)) {
      let s = 0, dd = 0;
      for (let sd = 1; sd <= seeds; sd += 1) {
        const def = GB.teamFor(k, 1e9, over);
        let r = null;
        for (let tr = 0; tr < 4 && !r; tr += 1) {   // trần 10s/trận: máy tải nặng có thể quá giờ ⇒ thử lại cùng seed
          try { r = await SIM.simulate({ atk: pl.atk, def, seed: 384000 + 1000 * k + 100 * pl.rank + sd }, {}); } catch (e) { if (tr === 3) throw e; }
        }
        s += CSB.damageOf(r.fightData, pl.atk.length);
        dd += deadOf(r.fightData, pl.atk.length);
      }
      row.dmg[pl.label] = Math.round(s / seeds);
      row.dead[pl.label] = +(dd / seeds).toFixed(2);
    }
    row.def = GB.defAt(k, over); row.atk = GB.atkAt(k, over); row.beast = GB.nameOf(k);
    out.tiers[k] = row;
    console.log('bậc ' + k + ' ok');
  }
  fs.writeFileSync(arg('--out'), JSON.stringify(out) + '\n');
  if (SIM.stop) SIM.stop();
}

// J384b — MỘT đường cấp số nhân máu cho MỌI guild. Mục tiêu (người dùng, đo trên realcopy_1123):
//   · guild 1 người (chỉ P10) hạ bậc 1 ≤ 3 ngày;  · guild top (P1..P10) hạ bậc 10 trong 3–6 ngày, bậc 12 ≥ 7 ngày,
//   · ngày top tăng ngặt bậc 1..15;  · sát thương ×1,5 vẫn ≥ 2 ngày ở bậc 10.
function days(dm, labels, hp, mult) {
  const F = FIGHTS(), sum = labels.reduce((x, l) => x + dm[l] * mult, 0);
  return hp / Math.max(1, F * sum * (1 + ARMOR(labels.length)));
}

function fit() {
  const files = String(arg('--fit')).split(',');
  let meta = null; const T = {};
  for (const f of files) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); meta = meta || j; Object.assign(T, j.tiers); }
  const ks = Object.keys(T).map(Number).sort((a, b) => a - b);
  const top5 = meta.top, all = meta.top.concat(meta.mid), solo = all[all.length - 1], mult = Number(arg('--mult', 1.5));
  const H0 = Number(arg('--H0', 6800000));
  let gh = Number(arg('--gh', 0));
  const tgt10 = Number(arg('--day10', 4.5));
  if (!gh) {   // gh sao cho ngày guild top ở bậc 10 = tgt10 (ngày ∝ gh^(k-1))
    let lo = 1.05, hi = 3;
    for (let i = 0; i < 60; i += 1) {
      const m = (lo + hi) / 2;
      if (days(T[10].dmg, all, Math.floor(H0 * Math.pow(m, 9)), 1) > tgt10) hi = m; else lo = m;
    }
    gh = +((lo + hi) / 2).toFixed(3);
  }
  console.log('A0 ' + meta.A0 + ' D0 ' + meta.D0 + ' g ' + meta.g + ' | H0 ' + H0 + ' gh ' + gh);
  console.log('bậc | Vĩ thú | máu | def | atk | ngày P10 một mình | ngày top | top×' + mult + ' | chết P1 | chết top5 | chết P10');
  const rows = []; let prevT = 0, mono = true;
  for (const k of ks) {
    const hp = Math.floor(H0 * Math.pow(gh, k - 1));
    const dS = days(T[k].dmg, [solo], hp, 1), dT = days(T[k].dmg, all, hp, 1), d15 = days(T[k].dmg, all, hp, mult);
    const dead = T[k].dead, dead5 = top5.reduce((x, l) => x + dead[l], 0) / top5.length;
    if (dT <= prevT) mono = false; prevT = dT;
    rows.push({ tier: k, beast: T[k].beast, hp, def: T[k].def, atk: T[k].atk, solo_p10: +dS.toFixed(2), T: +dT.toFixed(2), T15: +d15.toFixed(2),
      dead_p1: dead[top5[0]], dead_top5: +dead5.toFixed(2), dead_p10: dead[solo] });
    console.log([k, T[k].beast, hp, T[k].def, T[k].atk, dS.toFixed(2), dT.toFixed(2), d15.toFixed(2), dead[top5[0]], dead5.toFixed(2), dead[solo]].join(' | '));
  }
  console.log('ngày top tăng ngặt: ' + mono);
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(__dirname, 'j384_result.json'), JSON.stringify({ at: new Date().toISOString().slice(0, 10), schema: process.env.J200_SCHEMA,
      A0: meta.A0, D0: meta.D0, g: meta.g, H0, gh, seeds: meta.seeds, power: meta.power, rows }, null, 1) + '\n');
    console.log('đã ghi j384_result.json');
  }
}

if (process.argv.includes('--fit')) fit();
else measure().then(() => process.exit(0)).catch((e) => { console.error(e && e.stack || e); process.exit(1); });
