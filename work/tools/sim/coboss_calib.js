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
const CHILD = !!process.env.CALIB_CHILD;   // J356f: tiến trình con, chạy ĐÚNG 1 ô (qua --d/--comps)
const CELLSET = CHILD && process.env.CALIB_CELLS ? process.env.CALIB_CELLS.split(',').reduce((m, k) => { m[k] = 1; return m; }, {}) : null;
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
function measure(fd, atk, spans, bossHp, defN) {
  const rec = parseFd(fd);
  const d = rec.d || {};
  const dKeys = Object.keys(d);
  const nDef = Math.max(1, Math.floor(Number(defN) || 1));
  const total = spans.map((sp) => {
    let x = 0; for (let i = 0; i < sp.n; i += 1) x += Math.max(0, Number(d[String(sp.from + i + 1)]) || 0);
    return Math.round(x);
  });
  let boss = 0;
  for (let i = atk.length + 1; i <= atk.length + nDef; i += 1) boss += Math.max(0, Number(d[String(i)]) || 0);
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
  const hpLastBoss = [];
  for (let i = 0; i < nDef; i += 1) { const c = p[String(atk.length + i + 1)]; hpLastBoss.push(c ? (Number(c[2]) || 0) : 0); }
  const f0 = ((rec[String(fr.length ? fr[0] : 0)] || {}).p) || {};
  const bossHp0 = hpLastBoss.reduce((a, c, i) => { const c0 = f0[String(atk.length + i + 1)]; return a + Math.max(0, Number((c0 || [0, 0, 0])[2]) || 0); }, 0);
  const bossHpLeft = hpLastBoss.reduce((a, c) => a + c, 0);
  return { dmg: total, total: total.reduce((a, b) => a + b, 0), boss, bossHp0, dead, dKeys, secs: +(last / 1000).toFixed(0), bossHpPct: Math.round(1000 * (1 - bossHpLeft / (bossHp0 || bossHp || 1))) / 10 };
}

// ---------- J356e: ĐO KHỐNG CHẾ (--cc) ----------
// Chạy engine TRONG tiến trình (engine_node.load) để gắn máy dò vào ctx: đếm số lần boss RA CHIÊU (BattleEvent.onCast)
// và các khoảng buff khống chế gắn lên đơn vị boss (addBattleAction; buffStatus ∈ nhóm hasDebuffEx BattleUnit.js),
// kèm actor gây ra ⇒ biết ninja nào khoá boss và bao nhiêu % thời gian trận.
const CC_PROBE = `(function(){
  if (BattleUnit.prototype.__ccProbed) { __probe = { cc: [], cast: [], lock: [], acts: 0, t0: 0, t1: 0 }; return; }
  BattleUnit.prototype.__ccProbed = true;
  var CC = {}; CC[SKILLEFFECT_STUN]=1; CC[SKILLEFFECT_STUN_EXT]=1; CC[SKILLEFFECT_SILENT]=1; CC[SKILLEFFECT_STOP]=1;
  CC[SKILLEFFECT_FROG]=1; CC[SKILLEFFECT_SLEEP]=1; CC[SKILLEFFECT_CHARM]=1; CC[SKILLEFFECT_DISSAPEAR]=1;
  CC[SKILLEFFECT_SHUILAO]=1; CC[SKILLEFFECT_BUFFLIMIT]=1;
  __probe = { cc: [], cast: [], lock: [], acts: 0, t0: 1e15, t1: 0 };
  function __hid(u){ try { return (u && u.hero && u.hero.config && u.hero.config.id) || 0; } catch (e) { return 0; } }
  function __isBoss(u){ return !!u && __bossHeroIds.indexOf(__hid(u)) >= 0; }
  function __now(){ var m = BattleManager.shared(); var t = 0; try { t = m.battleTime() || 0; } catch (e) {} if (!t) t = (m._runningout || 0) * (_battle_runningout_split || 16); return t; }
  var U = BattleUnit.prototype, oa = U.addBattleAction;
  U.addBattleAction = function(a){
    if (__isBoss(this)) {
      var t = __now();
      if (t < __probe.t0) __probe.t0 = t;
      if (t > __probe.t1) __probe.t1 = t;
      if (a && __isBoss(a.actor)) __probe.acts += 1;
      // canUnitAction() (BattleUnit.js:4978) từ chối hành động khi stiffpoint (cứng do bị đánh) hoặc
      // pushstiffpoint (bị đẩy lùi) >= thời điểm hiện tại ⇒ 2 mốc này chính là "bị khoá".
      var st = Number(this.stiffpoint) || 0, ps = Number(this.pushstiffpoint) || 0;
      var until = st > ps ? st : ps;
      if (until > t) __probe.lock.push({ t: t, u: until, by: __isBoss(a && a.actor) ? 0 : __hid(a && a.actor), k: ps >= st ? 1 : 0 });
      var sk = a && a.skill;
      if (sk && sk.effects) {
        var passive = false;
        try { passive = sk.config.getValByKey("type") == SKILLTYPE_PASSIVE; } catch (e) {}
        if (!passive) for (var i = 0; i < sk.effects.length; i++) {
          var e = sk.effects[i];
          if (!e.isactive || !CC[e.buffStatus]) continue;
          __probe.cc.push({ u: this.id, by: __hid(a.actor), st: e.buffStatus, t0: e.startCountPoint, t1: e.removePoint });
        }
      }
    }
    return oa.apply(this, arguments);
  };
  var d = EventDispatcher.shared();
  if (!d.__ccProbed) {
    d.__ccProbed = true;
    var od = d.dispatchEvent;
    d.dispatchEvent = function(ev, tp) {
      if (ev === BattleEvent.onCast && __isBoss(arguments[2])) __probe.cast.push(tp | 0);
      return od.apply(this, arguments);
    };
  }
})()`;
let EN = null;
function ccRun(atk, def, seed) {
  if (!EN) EN = require(path.join(ROOT, 'server/battle/engine_node'));
  const ctx = EN.load({});
  if (ctx.run('typeof arenaReplayJson') !== 'function') {
    const t = fs.readFileSync(path.join(ROOT, 'client/src/modules/battle/FightScene.js'), 'utf8');
    const i = t.indexOf('arenaReplayJson = function');
    const j = t.indexOf('\n};', i);
    ctx.run(t.slice(i, j + 3));
  }
  ctx.run(CC_PROBE);
  const bm = EN.buildBm(atk, def);
  ctx.set('__bm', bm); ctx.set('__seed', seed); ctx.set('__nAtk', atk.length);
  ctx.set('__bossHeroIds', def.map((r) => Number(r.hero_id !== undefined ? r.hero_id : r.id)));
  if (opt('p', '')) console.error('# cc: bắt đầu đánh d=' + def.length + ' defs, bossHero=' + JSON.stringify(def.map((r) => Number(r.hero_id !== undefined ? r.hero_id : r.id))) + ' ids=' + JSON.stringify(def.map((r) => r.id)));
  const out = ctx.run(`(function(){ var bm = __bm; bm.arenaFoeId = 1; bm.arenaSeed = __seed; bm.seed = __seed;
    var mgr = BattleManager.shared(); mgr.init(); mgr.beginWithModle(bm, true, __seed); mgr.ai.autoFight(true); mgr.runOutBattle();
    return { json: arenaReplayJson(bm), ms: _timemax_ }; })()`);
  if (opt('p', '')) console.error('# cc: đánh xong ms=' + out.ms);
  const p = ctx.run('__probe') || { cc: [], cast: [] };
  const replay = out.json ? JSON.parse(out.json) : {};
  replay.winsize = [1136, 640];
  // Gộp khoảng khống chế (cắt về [0, ms]) theo TỪNG đơn vị boss + tổng thời gian theo ninja gây ra.
  // `_timemax_` cuối trận là sentinel 999999999999 ⇒ mốc thời gian THẬT lấy từ frame cuối của replay.
  const fr = Object.keys(replay).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  const ms = Math.max(1, fr.length ? fr[fr.length - 1] : 1);
  const STEP = 100, NL = Math.ceil(ms / STEP) + 1;
  const cover = {}, lockCover = new Uint8Array(NL);
  const byNinja = {}, lockBy = {}; const kind = [0, 0]; let lockCount = 0;
  const mark = (arr, t0, t1) => { for (let k = Math.floor(t0 / STEP); k <= Math.min(NL - 1, Math.ceil(t1 / STEP)); k += 1) arr[k] = 1; };
  for (let i = 0; i < def.length; i += 1) cover[atk.length + i + 1] = new Uint8Array(NL);
  for (const c of (p.cc || [])) {
    const t0 = Math.max(0, Math.min(ms, Number(c.t0) || 0));
    const t1 = Math.max(t0, Math.min(ms, Number(c.t1) || 0));
    mark(cover[c.u] || (cover[c.u] = new Uint8Array(NL)), t0, t1);
    byNinja[c.by] = (byNinja[c.by] || 0) + (t1 - t0);
  }
  for (const c of (p.lock || [])) {
    const t0 = Math.max(0, Math.min(ms, Number(c.t) || 0));
    const t1 = Math.max(t0, Math.min(ms, Number(c.u) || 0));
    if (t1 <= t0) continue;
    lockCount += 1; mark(lockCover, t0, t1);
    lockBy[c.by] = (lockBy[c.by] || 0) + (t1 - t0);
    kind[c.k] += (t1 - t0);
  }
  const pct = (arr) => { let n = 0; for (let k = 0; k < NL; k += 1) n += arr[k]; return Math.round(100 * n / NL); };
  const cov = [];
  for (let i = 0; i < def.length; i += 1) cov.push(pct(cover[atk.length + i + 1]));
  const castBy = {};
  for (const c of (p.cast || [])) { castBy[c] = (castBy[c] || 0) + 1; }
  if (opt('p', '')) console.error('# cc: ms=' + ms + ' clock=' + (p.t1 || 0) + ' cc=' + (p.cc || []).length + ' lock=' + lockCount + '/' + pct(lockCover) + '% stiff=' + kind[0] + 'ms push=' + kind[1] + 'ms cast=' + (p.cast || []).length + ' acts=' + (p.acts || 0));
  return { result: Number(replay.result) === 1 || replay.result === true, fightData: JSON.stringify(replay), ccPct: cov, ccByNinja: byNinja, bossCasts: (p.cast || []).length, bossActs: p.acts || 0, lockPct: pct(lockCover), lockCount, lockBy, lockKinds: kind, ms };
}

const secs1 = (o, n) => Object.keys(o).reduce((r, k) => { r[k] = Math.round(o[k] / n / 100) / 10; return r; }, {});
(async () => {
  const only = opt('d', ''); const names = opt('comps', '').split(',').filter(Boolean);
  const CC = !!opt('cc', '');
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
  // ---------- J356f: TĂNG TỐC — các ô (độ khó × đội × seed) chạy SONG SONG bằng child_process.fork ----------
  // Số worker = CALIB_JOBS (mặc định nproc-1), mỗi worker nhận một PHẦN ô qua env CALIB_CELLS, tự chạy đúng
  // các ô đó trong tiến trình của mình (nạp prod_teams + engine 1 lần). Cùng seed ⇒ số Y HỆT bản tuần tự;
  // cha gộp lại theo ĐÚNG thứ tự ô của bản cũ rồi in + ghi --out.
  if (!CHILD) {
    const cells = [];
    for (let d = 1; d <= 4; d += 1) { if (only && Number(only) !== d) continue; for (const name of Object.keys(COMPS[d])) { if (names.length && names.indexOf(name) < 0) continue; cells.push([d, name]); } }
    const JOBS = Math.max(1, Number(process.env.CALIB_JOBS) || (require('os').cpus().length - 1));
    if (JOBS > 1 && cells.length > 1) {
      const t0 = Date.now();
      const pass = ['--n', String(N), '--phase', String(PHASE), '--set', setStr];
      if (CC) pass.push('--cc', '1');
      const per = Math.ceil(cells.length / Math.min(JOBS, cells.length));
      const groups = [];
      for (let i = 0; i < cells.length; i += per) groups.push(cells.slice(i, i + per));
      const got = await Promise.all(groups.map((g) => new Promise((resolve) => {
        const cp = require('child_process').fork(__filename, pass, { env: Object.assign({}, process.env, { CALIB_CHILD: '1', CALIB_CELLS: g.map(([d, n]) => d + ':' + n).join(',') }), silent: true });
        let buf = '', err = '';
        cp.stdout.on('data', (b) => { buf += b; });
        cp.stderr.on('data', (b) => { err += b; });
        cp.on('close', (code) => {
          const lines = buf.split('\n').filter((l) => l.indexOf('#CELL ') === 0).map((l) => JSON.parse(l.slice(6)));
          if (lines.length !== g.length) { console.error('# fork LỖI (' + lines.length + '/' + g.length + ' ô) rc=' + code + ' ' + err.split('\n').slice(-3).join(' ')); }
          resolve({ lines, rows: buf.split('\n').filter((l) => l.indexOf('#ROW ') === 0).map((l) => l.slice(5)) });
        });
      })));
      const byKey = {}, rowByKey = {};
      for (const g of got) {
        for (const l of g.lines) byKey[l.d + ':' + l.comp] = l;
        for (const r of g.rows) { const o = JSON.parse(r); (rowByKey[o.d + ':' + o.comp] = rowByKey[o.d + ':' + o.comp] || []).push(r); }
      }
      const all = [];
      for (const [d, name] of cells) { const l = byKey[d + ':' + name]; if (!l) continue; console.log(JSON.stringify(l)); all.push(...(rowByKey[d + ':' + name] || [])); }
      if (OUT) { fs.writeFileSync(OUT, all.join('\n') + (all.length ? '\n' : '')); console.log('# ghi ' + all.length + ' dòng → ' + OUT); }
      console.error('# calib song song: ' + cells.length + ' ô · ' + groups.length + ' worker (CALIB_JOBS=' + JOBS + ') · ' + Math.round((Date.now() - t0) / 1000) + ' s');
      process.exit(0);
    }
  }
  for (let d = 1; d <= 4; d += 1) {
    if (only && Number(only) !== d) continue;
    for (const name of Object.keys(COMPS[d])) {
      if (names.length && names.indexOf(name) < 0) continue;
      if (CELLSET && !CELLSET[d + ':' + name]) continue;
      const ms = membersOf(COMPS[d][name]);
      const { atk, spans } = room(ms);
      if (!atk.length) { console.log('# bỏ ' + d + '/' + name + ' (thiếu ninja)'); continue; }
      let w = 0, secs = 0, dmg = 0, dead = 0, bossHp = 0, hp0 = 0, bdmg = 0;
      let casts = 0, ccPct = [], acts = 0, lockPct = 0, lockN = 0;
      const ccByNinja = {}, lockBy = {};
      for (let s = 1; s <= N; s += 1) {
        const def = CB.bossTeam(d, Math.floor(Date.now() / 1000));
        if (!def.length) throw new Error('bossTeam rỗng d=' + d);
        bossHp = def.reduce((a, r) => a + (Number(r.hp) || 0), 0) || 1;
        const r = CC ? ccRun(atk, def, 910000 + d * 1000 + s * 7919) : await SIM.simulate({ atk, def, seed: 910000 + d * 1000 + s * 7919 }, {});
        const m = measure(r.fightData, atk, spans, bossHp, def.length);
        if (Number(r.result) === 1 || r.result === true) w += 1;
        secs += m.secs; dmg += m.total; dead += m.dead.reduce((a, b) => a + b, 0); hp0 += m.bossHp0; bdmg += m.boss;
        if (CC) {
          casts += r.bossCasts; acts += r.bossActs; lockPct += r.lockPct; lockN += r.lockCount;
          if (opt('p', '')) console.error('# cc: ccPct=' + JSON.stringify(r.ccPct) + ' lockPct=' + r.lockPct + ' lockN=' + r.lockCount + ' kinds=' + JSON.stringify(r.lockKinds) + ' byNinja=' + JSON.stringify(r.ccByNinja) + ' lockBy=' + JSON.stringify(r.lockBy));
          if (!ccPct.length) ccPct = r.ccPct.slice();
          else ccPct = ccPct.map((v, i) => v + (r.ccPct[i] || 0));
          for (const k of Object.keys(r.ccByNinja)) ccByNinja[k] = (ccByNinja[k] || 0) + r.ccByNinja[k];
          for (const k of Object.keys(r.lockBy)) lockBy[k] = (lockBy[k] || 0) + r.lockBy[k];
        }
        rows.push({ phase: PHASE, set: setStr, d, comp: name, seed: s, bossHp, win: Number(r.result) === 1 || r.result === true ? 1 : 0, secs: m.secs, totalDmg: m.total, perPlayer: m.dmg, dead: m.dead, bossHpPct: m.bossHpPct, bossDmg: m.boss, dKeys: m.dKeys, defN: def.length, bossCasts: CC ? r.bossCasts : undefined, bossActs: CC ? r.bossActs : undefined, ccPct: CC ? r.ccPct : undefined, ccByNinja: CC ? r.ccByNinja : undefined, lockPct: CC ? r.lockPct : undefined, lockCount: CC ? r.lockCount : undefined, lockBy: CC ? r.lockBy : undefined });
      }
      // J356d — SÁT THƯƠNG BOSS GÂY RA (fightData.d của unit boss) + sát thương/giây, để đo "boss có đánh đau không".
      const avgSecs = Math.round(secs / N) || 1;
      console.log((CHILD ? '#CELL ' : '') + JSON.stringify({ phase: PHASE, set: setStr, d, comp: name, people: spans.length, ninja: atk.length, bossHp, win: Math.round(100 * w / N), secs: avgSecs, totalDmg: Math.round(dmg / N), deadTotal: +(dead / N).toFixed(1), bossHp0: Math.round(hp0 / N), bossDmg: Math.round(bdmg / N), bossDps: Math.round(bdmg / N / avgSecs), ...(CC ? { bossCasts: +(casts / N).toFixed(1), bossActs: +(acts / N).toFixed(1), ccPct: ccPct.map((v) => Math.round(v / N)), ccByNinja: secs1(ccByNinja, N), lockPct: Math.round(lockPct / N), lockCount: Math.round(lockN / N), lockBy: secs1(lockBy, N) } : {}) }));
    }
  }
  if (CHILD) { for (const r of rows) console.log('#ROW ' + JSON.stringify(r)); }
  else if (OUT) { fs.writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log('# ghi ' + rows.length + ' dòng → ' + OUT); }
  process.exit(0);
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
