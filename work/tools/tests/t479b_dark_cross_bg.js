'use strict';
// J479: Lôi Đài (3 ván, J303 dừng 2-0/0-2) + Liên server nhiều ván (thắng đủ là dừng) — "Thoát" chạy nốt Ở NỀN
// (ArenaRunout + finishAll/roundSteps mới) phải gửi ArenaFightReport Y HỆT bản finishAll ĐỒNG BỘ CŨ (lấy từ git
// 588ddc42, trước J479) — từng byte, mọi ván — kể cả khi giữa các lát cảnh trận đóng phá singleton, và khi flush.
const path = require('path'), fs = require('fs'), cp = require('child_process');
const engine = require('../../server/battle/engine_node.js');
const T = require('./fixtures/t479_real_teams.json');
const ROOT = path.join(__dirname, '../../..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS  ' + m); } else { fail++; console.log('FAIL  ' + m); } };
const cut = (src, start, endRe) => { const i = src.indexOf(start); if (i < 0) throw new Error('không thấy ' + start); const m = endRe.exec(src.slice(i)); return src.slice(i, i + m.index + m[0].length); };
const OLD = (rel) => cp.execSync('git show 588ddc42:work/client/src/' + rel, { cwd: ROOT, maxBuffer: 64 << 20 }).toString();
const NEW = (rel) => fs.readFileSync(path.join(ROOT, 'work/client/src', rel), 'utf8');

const ctx = engine.load();
const FS = NEW('modules/battle/FightScene.js');
ctx.run(cut(FS, 'arenaReplayJson = function(bm) {', /\n};\n/));
ctx.run(cut(FS, 'var ArenaRunout = {', /\n};\n/).replace(/^var ArenaRunout = /, 'ArenaRunout = '));
ctx.run(cut(OLD('modules/Shadow/ShadowEmbattleView.js'), 'var ShadowArenaLocal = {', /\n};\n/).replace(/^var ShadowArenaLocal = /, 'DarkOld = '));
ctx.run(cut(NEW('modules/Shadow/ShadowEmbattleView.js'), 'var ShadowArenaLocal = {', /\n};\n/).replace(/^var ShadowArenaLocal = /, 'DarkNew = '));
ctx.run(cut(OLD('modules/crossPK/CrossPKEmbattleView.js'), 'var CrossArenaLive = {', /\n};\n/).replace(/^var CrossArenaLive = /, 'CrossOld = '));
ctx.run(cut(NEW('modules/crossPK/CrossPKEmbattleView.js'), 'var CrossArenaLive = {', /\n};\n/).replace(/^var CrossArenaLive = /, 'CrossNew = '));
ctx.run(`
__sent = []; __diag = [];
cc.director = { getScheduler: function(){ return { scheduleCallbackForTarget: function(){}, unscheduleCallbackForTarget: function(){}, setTimeScale: function(){} }; } };
Netty = { shared: function(){ return { sendPackage: function(c, p){ if (c === "ClientDiag") { __diag.push(p); return; } __sent.push([c, p]); } }; } };
__hostile = function(){
  BattleManager.destroyInstance(); BattleManager.shared().resetActionSpeed(1);
  BattleAI.destroyInstance(); BattleActionGenerater.destroyInstance();
  var m2 = new BattleManager(); m2.init(); BattleAI.shared(); BattleActionGenerater.instance();
  if (typeof FightDataManager !== 'undefined') FightDataManager.destroyInstance();
};
`);
const go = ctx.run(`(function(kind, impl, mode, bms, seeds, cur, watch){
  ArenaRunout.job = null; BattleManager.destroyInstance(); BattleAI.destroyInstance(); BattleActionGenerater.destroyInstance(); __sent.length = 0;
  var n = bms.length, m = { foeId: 777, defName: 'x', defLv: 99, seeds: seeds, bms: bms, wins: [], replays: [], rounds: n, needed: Math.floor(n / 2) + 1,
    reported: false, finished: false, serverSettle: true };
  for (var i = 0; i < n; i++) {
    m.wins[i] = 0; m.replays[i] = '';
    var b = bms[i]; b.arenaFoeId = 777; b.arenaSeed = seeds[i]; b.arenaSettled = true; b.isAttackAvatar = true;
    if (kind === 'dark') { b.darkArenaMatch = m; b.darkRound = i; } else { b.crossArenaMatch = m; b.crossRound = i; }
  }
  var O = kind === 'dark' ? DarkOld : CrossOld;
  var layer = { arenaReplayData: function(bm){ return arenaReplayJson(bm); } };
  for (var r = 0; r < cur; r++) { var mg = BattleManager.shared(); mg.beginWithModle(bms[r], true, seeds[r]); mg.runOutBattle(); O.capture(bms[r], layer); }
  var mgr = BattleManager.shared(); if (cur === 0) mgr.init();
  mgr.beginWithModle(bms[cur], true, seeds[cur]); mgr.ai.autoFight(true);
  for (var k = 0; k < watch && mgr.isBattleInRunning; k++) mgr.onProcess();
  var budget = ArenaRunout.BUDGET; ArenaRunout.BUDGET = 1;
  var ret, ticks = 0;
  try {
    ret = impl.finishAll(bms[cur], layer);
    if (mode === 'bg') { __hostile(); while (ArenaRunout.job && ticks < 1e7) { ArenaRunout.tick(); ticks++; __hostile(); } }
    else if (mode === 'flush') { __hostile(); ArenaRunout.flush(); }
  } finally { ArenaRunout.BUDGET = budget; }
  return { sent: JSON.stringify(__sent), n: __sent.length, cmd: (__sent[0] || [])[0], wins: m.wins.join(','), ret: ret, ticks: ticks };
})`);
const mk = (i) => (i % 2 ? engine.buildBm(T.def, T.atk) : engine.buildBm(T.atk, T.def));   // đổi chiều ⇒ có ván thắng lẫn thua
function check(kind, n, seeds, cur, watch) {
  const bmsF = () => Array.from({ length: n }, (_, i) => mk(i));
  const t0 = Date.now();
  const A = go(kind, ctx.run(kind === 'dark' ? 'DarkOld' : 'CrossOld'), 'old', bmsF(), seeds, cur, watch);
  const ta = Date.now() - t0;
  const Nw = ctx.run(kind === 'dark' ? 'DarkNew' : 'CrossNew');
  const B = go(kind, Nw, 'bg', bmsF(), seeds, cur, watch);
  const C = go(kind, Nw, 'flush', bmsF(), seeds, cur, watch);
  const tag = `${kind} ${n} ván, thoát ở ván ${cur + 1} sau ${watch} bước — cũ: ${A.cmd} ván=[${A.wins}] (${ta} ms đồng bộ)`;
  ok(A.n === 1 && A.cmd === 'ArenaFightReport', `${tag}: bản cũ báo 1 ArenaFightReport (chuẩn so)`);
  ok(B.ret === 'bg' && B.sent === A.sent, `${tag}: NỀN (${B.ticks} lát 1 ms + phá singleton mỗi lát) = CŨ từng byte (${A.sent.length} ký tự)`);
  ok(C.sent === A.sent, `${tag}: flush = CŨ từng byte`);
}
check('dark', 3, [715679612, 1884333689, 42], 0, 125);
check('dark', 3, [11, 22, 33], 1, 60);
check('dark', 3, [715679612, 5, 9], 0, 0);
check('cross', 7, [715679612, 1884333689, 42, 7, 8, 9, 10], 0, 90);
check('cross', 3, [101, 202, 303], 1, 30);
console.log(`t479b: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
