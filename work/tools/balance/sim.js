#!/usr/bin/env node
'use strict';
// J137 — ĐO CÂN BẰNG bằng CHÍNH ENGINE TRẬN của server (bản sao client trong
// work/server/battle/vendor, cùng engine mà zz_arena.js dùng qua SIM = battle/pool → battle/worker →
// battle/engine_node.js `simulate`). Công cụ này KHÔNG tự viết công thức trận: chỉ dựng ninja bằng
// state.js (newHero + refreshStats), đóng gói bản ghi bằng hero_snapshot.snapshot, rồi chạy đúng chuỗi
// ⚠ 11/11: tướng cận chiến phải di chuyển (vd Rock Lee 10070) có thể kẹt không tới tầm trong sim dù máy thật đánh bình thường — đối chiếu máy thật trước khi tin số của 1 tướng.
// lệnh engine mà engine_node.simulate chạy (BattleManager.init → beginWithModle(record=true, seed) →
// autoFight → runOutBattle).
//
// Ví dụ:
//   node work/tools/balance/sim.js --a 10460:17 --b 10010:17 --n 50
//   node work/tools/balance/sim.js --a 10460:17 --b 10010:11 --n 100 --swap
//   node work/tools/balance/sim.js --a 10460:17 --b 10010:11 --scale "10010:atk=3" --n 40
//
// Tham số:
//   --a / --b  đội (tối đa 5 ninja) "heroId:quality[:level[:s1/s2/s3/s4/s5/s6]]" cách nhau dấu phẩy.
//              Ô kỹ năng ĐÃ MỞ (theo newHero/openSkills) được cấp lv = s_i (chặn ở max_level config `skill`);
//              ô không liệt kê, hoặc ninja không ghi kỹ năng, lấy theo --profile. Ô s_i > 0 mà ô chưa mở
//              ⇒ báo lỗi. Ví dụ: "10460:17:151:12/3/1/1/1/1".
//   --profile max|top|mid  mặc định max (= hành vi cũ). Áp cho ninja KHÔNG ghi level/kỹ năng riêng:
//              max: lv 270, mọi ô = max_level (cũ);
//              top: lv 151, skill_1 = max, các ô khác = 40% max (làm tròn, tối thiểu 1);
//              mid: lv 90,  skill_1 = max, các ô khác = 15% max (tối thiểu 1).
//              Nguồn: 11/11 thẻ arena thật (người chơi top lv 151/92/83): skill_1 phần lớn max, các ô
//              kỹ năng khác lệch rất nhiều — nên hai hồ sơ top/mid dùng tỉ lệ thô, KHÔNG phải đo từng ô.
//   --n        số trận (mặc định 200), mỗi trận một seed khác nhau lấy từ PRNG có seed.
//   --seed     seed gốc của PRNG (mặc định 1) ⇒ cùng seed + cùng tham số cho kết quả y hệt.
//   --scale    "heroId:atk=1.2,hp=1.1;heroId2:cri=0.3" NHÂN chỉ số trên bản sao trước trận (áp cho cả
//              hai đội nếu trùng heroId — dùng khi muốn đo một ninja ở cả hai phía).
//   --scale-a / --scale-b  như --scale nhưng chỉ áp cho ĐỘI A / ĐỘI B (theo đội, kể cả khi --swap).
//   --bonus-a  "atk=0.15,hp=0.1" cộng % chỉ số cho CẢ đội A (giả lập duyên ra trận); --bonus-b tương tự.
//   --swap     đổi bên A/B mỗi trận một lần (khử lợi thế đi trước); winA/winB vẫn tính theo ĐỘI A/B.
//
// In MỘT dòng JSON: {winA, winB, draw, n, avgRounds, avgHpLeftA, avgHpLeftB, ms}
//   avgRounds   = trung bình số khung hành động engine ghi trong biên bản (ReplayData.data);
//   avgHpLeftA/B= trung bình % máu còn lại của đội (0..100).
//   ms          = tổng thời gian chạy (ms). Trung bình mỗi trận = ms / n.
const path = require('path');

const ROOT = path.join(__dirname, '../..');          // work/
const SERVER = path.join(ROOT, 'server');
const S = require(path.join(SERVER, 'state'));
const SNAP = require(path.join(SERVER, 'hero_snapshot'));
const ENG = require(path.join(SERVER, 'battle/engine_node'));

// ---------------------------------------------------------------- PRNG (mulberry32)
function prng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- tham số dòng lệnh
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (k === '--swap') { out.swap = true; continue; }
    if (k === '--trace') { out.trace = true; continue; }
    const m = /^--([a-z-]+)$/.exec(k);
    if (!m) throw new Error('tham số lạ: ' + k);
    const v = argv[i + 1];
    if (v === undefined) throw new Error('thiếu giá trị cho ' + k);
    out[m[1]] = v;
    i += 1;
  }
  return out;
}

// "10460:17,10010:11:270" → [{id, quality, level}]
function parseTeam(spec, label) {
  if (!spec) throw new Error('thiếu --' + label);
  const list = String(spec).split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const p = s.split(':');
    const id = Number(p[0]);
    const quality = Number(p[1] || 1);
    const level = p[2] ? Number(p[2]) : null;   // null = theo --profile
    const skills = p[3] ? p[3].split('/').map(Number) : null;
    if (!(id > 0) || !(quality > 0) || (level !== null && !(level > 0))) throw new Error('đội ' + label + ' sai: ' + s);
    if (skills && (skills.length > 6 || skills.some((v) => !(v >= 1) || !Number.isInteger(v)))) {
      throw new Error('đội ' + label + ' sai kỹ năng (s1/../s6, số nguyên ≥1, tối đa 6): ' + s);
    }
    return { id, quality, level, skills };
  });
  if (!list.length) throw new Error('đội ' + label + ' rỗng');
  if (list.length > 5) throw new Error('đội ' + label + ' quá 5 ninja: ' + list.length);
  return list;
}

// "atk=1.2,hp=1.1" → {atk:1.2, hp:1.1}
function parseStats(spec, label) {
  const out = {};
  for (const part of String(spec).split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = /^([a-z_]+)=(-?[0-9.]+)$/.exec(part);
    if (!m) throw new Error(label + ' sai: ' + part);
    out[m[1]] = Number(m[2]);
  }
  return out;
}

// "10010:atk=3,hp=1.1;10460:def=1.2" → [{id, stats}]
function parseScale(spec) {
  return String(spec).split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const p = s.split(':');
    return { id: Number(p[0]), stats: parseStats(p[1] || '', '--scale') };
  });
}

const STAT_KEYS = ['hp', 'atk', 'def', 'mp', 'mp_def', 'cri', 'mp_cri'];
function applyStats(rec, stats, mode) {
  for (const k of Object.keys(stats)) {
    if (!STAT_KEYS.includes(k)) throw new Error('chỉ số lạ: ' + k + ' (dùng ' + STAT_KEYS.join('/') + ')');
    const cur = Number(rec[k]) || 0;
    rec[k] = mode === 'add' ? cur * (1 + stats[k]) : cur * stats[k];
  }
}

// ---------------------------------------------------------------- dựng ninja
const heroCfg = {};
for (const r of S.CONFIG.hero || []) heroCfg[Number(r.id)] = r;
const skillCfg = {};
for (const r of S.CONFIG.skill || []) skillCfg[Number(r.id)] = r;

// Hồ sơ người chơi (xem header): lv mặc định + tỉ lệ kỹ năng ô không-1 (null = max_level).
const PROFILE = {
  max: { lv: 270, other: null },
  top: { lv: 151, other: 0.4 },
  mid: { lv: 90, other: 0.15 },
};

function buildHero(hid, quality, level, profile, explicit) {
  const P = PROFILE[profile];
  const h = S.newHero(hid, level || P.lv, quality);
  const cfg = heroCfg[hid] || {};
  for (let s = 1; s <= 12; s += 1) {
    const sid = Number(cfg['skill_id_' + s]) || 0;
    const max = sid && skillCfg[sid] ? Number(skillCfg[sid].max_level) || 0 : 0;
    const open = Number(h['skill_' + s + '_lv']) > 0;   // ô đã mở theo phẩm chất (newHero)
    if (explicit && s <= explicit.length && explicit[s - 1]) {
      if (!(max > 0 && open)) throw new Error('hero ' + hid + ': ô kỹ năng ' + s + ' chưa mở/không có kỹ năng (phẩm ' + quality + ')');
      h['skill_' + s + '_lv'] = Math.min(explicit[s - 1], max);
      continue;
    }
    if (!(max > 0 && open)) continue;
    if (P.other === null || s === 1) h['skill_' + s + '_lv'] = max;
    else h['skill_' + s + '_lv'] = Math.max(1, Math.round(max * P.other));
  }
  return S.refreshStats(h);
}

function buildTeam(list, profile) {
  return SNAP.snapshotTeam(list.map((x) => buildHero(x.id, x.quality, x.level, profile, x.skills)), []);
}

// ---------------------------------------------------------------- chạy MỘT trận bằng engine
// Đúng chuỗi lệnh của engine_node.simulate (engine_node.js:195-215). Không thêm luật nào.
const ctx = ENG.load();
function runBattle(recsA, recsB, seed, opts) {
  opts = opts || {};
  const bm = ENG.buildBm(recsA, recsB);
  ctx.set('__bm', bm);
  ctx.set('__seed', seed);
  ctx.set('__trace', opts.trace ? [] : null);
  ctx.set('__fix', opts.fix || '');
  return ctx.run(`(function(){
    var bm = __bm; bm.arenaSeed = __seed; bm.seed = __seed;
    // J138 — chỉ ĐO: bọc hàm engine trong tiến trình này, KHÔNG sửa file engine.
    var T = __trace, FIX = __fix || '';
    var P = BattleActionGenerater.prototype;
    if (!P.__j138) {
      P.__j138 = true;
      P.__j138orig = P.countSkillEffectByAction;
      P.countSkillEffectByAction = function(act, effindex, bm2, tp) {
        var t = act.target, sk = act.skill, cfg = sk.config, a = act.actor;
        if (FIX === 'no-41062' && cfg.id == 41062) return;
        if (FIX === 'no-absorb' && eff === 12) return;
        if (FIX === 'no-stun' && eff === 65) return;
        if (FIX === 'no-push' && eff === 6) return;
        if (FIX === 'no-defbuff' && eff === 8) return;
        if (FIX === 'lee-self' && cfg.id == 20074) act.target = a;
        t = act.target;
        var eff = cfg.getValByKey('var_' + effindex + '_effect');
        if (FIX === 'no-absorb' && eff === 12) return;
        if (FIX === 'no-stun' && eff === 65) return;
        if (FIX === 'no-push' && eff === 6) return;
        if (FIX === 'no-defbuff' && eff === 8) return;
        var b0 = t ? { spd: t.attackSpeed, def: t.physicDef, mdef: t.magicDef, hp: t.getHp(), mhp: t.getMaxHp() } : null;
        var sd = null, sm = null;
        if (FIX === 'def-cap' && t) {
          if (t.physicDef > a.physicDmg * 0.5) { sd = t.physicDef; t.physicDef = a.physicDmg * 0.5; }
          if (t.magicDef > a.magicDmg * 0.5) { sm = t.magicDef; t.magicDef = a.magicDmg * 0.5; }
        }
        var r = this.__j138orig(act, effindex, bm2, tp);
        if (sd !== null) t.physicDef = sd;
        if (sm !== null) t.magicDef = sm;
        if (FIX === 'clamp-spd' && t && t.attackSpeed < 1) t.attackSpeed = 1;
        function side(u) { return bm2.attackGroup.indexOf(u) >= 0 ? 'A' : (bm2.defenceGroup.indexOf(u) >= 0 ? 'B' : '?'); }
        if (T && T.length < 20000) T.push({ as: side(a), ts: t ? side(t) : '?', tp: tp, a: a.hero.config.id, sk: cfg.id, eff: eff, t: t.hero ? t.hero.config.id : -1,
          spd0: b0 && b0.spd, spd1: t.attackSpeed, def0: b0 && b0.def, def1: t.physicDef,
          hp0: b0 && b0.hp, hp1: t.getHp(), mhp0: b0 && b0.mhp, mhp1: t.getMaxHp(), lv: sk.getLevel() });
        return r;
      };
    }
    var mgr = BattleManager.shared();
    mgr.init();
    mgr.beginWithModle(bm, true, __seed);
    mgr.ai.autoFight(true);
    mgr.runOutBattle();
    var d = bm.replaydata && bm.replaydata.data, rounds = 0;
    if (d) for (var k in d) if (k !== 'maxframetime' && k !== 'd' && isFinite(Number(k))) rounds++;
    function left(g){ var cur = 0, mx = 0;
      for (var i = 0; i < g.length; i++) { cur += g[i].getHp(); mx += g[i].getMaxHp(); }
      return mx > 0 ? (cur / mx) * 100 : 0; }
    return { win: !!bm.result, rounds: rounds, hpA: left(bm.attackGroup), hpB: left(bm.defenceGroup), trace: T };
  })()`);
}

// ---------------------------------------------------------------- chương trình chính
function main(argv) {
  const a = parseArgs(argv);
  const teamA = parseTeam(a.a, 'a');
  const teamB = parseTeam(a.b, 'b');
  const n = Number(a.n || 200);
  if (!(n > 0)) throw new Error('--n phải > 0');
  const swap = !!a.swap;
  const seed0 = Number(a.seed || 1) >>> 0;
  const scale = a.scale ? parseScale(a.scale) : [];
  const bonusA = a['bonus-a'] ? parseStats(a['bonus-a'], '--bonus-a') : null;
  const bonusB = a['bonus-b'] ? parseStats(a['bonus-b'], '--bonus-b') : null;

  const profile = a.profile || 'max';
  if (!PROFILE[profile]) throw new Error('--profile phải là max|top|mid');
  const recsA = buildTeam(teamA, profile);
  const recsB = buildTeam(teamB, profile);
  for (const s of scale) for (const r of recsA.concat(recsB)) if (Number(r.hero_id) === s.id) applyStats(r, s.stats, 'mul');
  // --scale-a/--scale-b: nhân riêng cho ĐỘI A/B (gán theo đội, không theo bên khi --swap).
  for (const s of (a['scale-a'] ? parseScale(a['scale-a']) : [])) for (const r of recsA) if (Number(r.hero_id) === s.id) applyStats(r, s.stats, 'mul');
  for (const s of (a['scale-b'] ? parseScale(a['scale-b']) : [])) for (const r of recsB) if (Number(r.hero_id) === s.id) applyStats(r, s.stats, 'mul');
  for (const r of recsA) if (bonusA) applyStats(r, bonusA, 'add');
  for (const r of recsB) if (bonusB) applyStats(r, bonusB, 'add');

  // Engine dùng SCRandom(seed) cho luồng ngẫu nhiên chính (BattleManager.beginWithModle seed != null).
  // Vẫn thay tạm Math.random bằng PRNG có seed trong tiến trình này để kết quả KHÔNG phụ thuộc thời điểm
  // chạy (không sửa file engine).
  const opts = { trace: false, fix: a.fix || '' };
  const rnd = prng(seed0);
  const realRandom = Math.random;
  Math.random = rnd;
  let winA = 0, winB = 0, draw = 0, rounds = 0, hpA = 0, hpB = 0, traceLog = null;
  const t0 = Date.now();
  let ms = 0;
  try {
    for (let i = 0; i < n; i += 1) {
      const seed = 1 + Math.floor(rnd() * 2147483645);
      const flip = swap && i % 2 === 1;
      const o = i === 0 && a.trace ? { trace: true, fix: opts.fix } : opts;
      const r = flip ? runBattle(recsB, recsA, seed, o) : runBattle(recsA, recsB, seed, o);
      if (o.trace && r.trace) traceLog = r.trace;
      const aWon = flip ? !r.win : r.win;
      if (r.win === null || r.win === undefined) draw += 1;
      else if (aWon) winA += 1;
      else winB += 1;
      rounds += r.rounds;
      hpA += flip ? r.hpB : r.hpA;
      hpB += flip ? r.hpA : r.hpB;
    }
  } finally {
    Math.random = realRandom;
    ms = Date.now() - t0;
  }
  return {
    trace: traceLog,
    winA, winB, draw, n,
    avgRounds: Math.round((rounds / n) * 100) / 100,
    avgHpLeftA: Math.round((hpA / n) * 100) / 100,
    avgHpLeftB: Math.round((hpB / n) * 100) / 100,
    ms,
  };
}

if (require.main === module) {
  try {
    const out = main(process.argv.slice(2));
    const tr = out.trace;
    delete out.trace;
    if (tr) for (const e of tr) {
      process.stdout.write('[trace] t=' + e.tp + ' ' + e.as + ':' + e.a + '/' + e.sk + '(lv' + e.lv + ') eff=' + e.eff +
        ' -> ' + e.ts + ':' + e.t + ' spd ' + (e.spd0 === undefined ? '-' : e.spd0) + '=>' + e.spd1 +
        ' def ' + e.def0 + '=>' + e.def1 + ' hp ' + e.hp0 + '=>' + e.hp1 +
        ' mhp ' + e.mhp0 + '=>' + e.mhp1 + '\n');
    }
    process.stdout.write(JSON.stringify(out) + '\n');
  } catch (e) {
    process.stderr.write('sim.js: ' + (e && e.message) + '\n');
    process.exit(1);
  }
}

module.exports = { main, buildTeam, runBattle };
