'use strict';
// J479: "Thoát chiến đấu" Đấu trường chạy nốt Ở NỀN (ArenaRunout, FightScene.js) phải ra Y HỆT chạy đồng bộ
// (BattleManager.runOutBattle) — cùng kết quả + biên bản TỪNG BYTE — kể cả khi giữa các lát cảnh trận đóng
// (destroyInstance / resetActionSpeed / manager mới init() xoá mảng prototype / BattleAI + ActionGenerater bị huỷ).
// Đội THẬT prod (fixtures/t479_real_teams.json). Đối chứng âm: tắt bước cô lập singleton ⇒ phải lệch hoặc ném.
const path = require('path');
const engine = require('../../server/battle/engine_node.js');
const T = require('./fixtures/t479_real_teams.json');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS  ' + m); } else { fail++; console.log('FAIL  ' + m); } };

const ctx = engine.load();
// Khối ArenaRunout + arenaReplayJson lấy NGUYÊN VĂN từ client/src (đúng code sẽ phát).
const FS_SRC = require('fs').readFileSync(path.join(__dirname, '../../client/src/modules/battle/FightScene.js'), 'utf8');
const cut = (start, endRe) => { const i = FS_SRC.indexOf(start); if (i < 0) throw new Error('không thấy ' + start); const m = endRe.exec(FS_SRC.slice(i)); return FS_SRC.slice(i, i + m.index + m[0].length); };
ctx.run(cut('arenaReplayJson = function(bm) {', /\n};\n/));
ctx.run(cut('var ArenaRunout = {', /\n};\n/).replace(/^var ArenaRunout = /, 'ArenaRunout = '));
// Hai phương thức FightLayer mà bước báo của finishArenaFight gọi — NGUYÊN VĂN từ FightScene.js.
const meth = (name) => cut('    ' + name + ': function', /\n    },\n/).replace(/^\s*\w+: /, '').replace(/,\n$/, '');
ctx.set('__layerSrc', '({ arenaReplayData: function(bm){ return arenaReplayJson(bm); }, seed: 0, reportArenaFight: ' + meth('reportArenaFight') + ', sendArenaQuit: ' + meth('sendArenaQuit') + ' })');
ctx.run(`
__sent = []; __diag = [];
cc.director = { getScheduler: function(){ return { scheduleCallbackForTarget: function(){}, unscheduleCallbackForTarget: function(){}, setTimeScale: function(){} }; } };
Netty = { shared: function(){ return { sendPackage: function(c, p){ if (c === "ClientDiag") { __diag.push(p); return; } __sent.push([c, p]); } }; } };
__reset = function(){ ArenaRunout.job = null; BattleManager.destroyInstance(); BattleAI.destroyInstance(); BattleActionGenerater.destroyInstance(); __sent.length = 0; }
__start = function(bm, seed, watch){
  __reset();
  bm.arenaFoeId = 777; bm.arenaSeed = seed; bm.seed = seed;
  var mgr = BattleManager.shared(); mgr.init(); mgr.beginWithModle(bm, true, seed);
  mgr.ai.autoFight(true);
  for (var i = 0; i < watch && mgr.isBattleInRunning; i++) mgr.onProcess();   // phần người chơi đã XEM (update mỗi khung hình)
  return mgr;
}
__hostile = function(){   // cảnh trận đóng / màn khác chạm engine giữa các lát
  BattleManager.destroyInstance(); BattleManager.shared().resetActionSpeed(1);
  BattleAI.destroyInstance(); BattleActionGenerater.destroyInstance();
  var m2 = new BattleManager(); m2.init(); BattleAI.shared(); BattleActionGenerater.instance();
  if (typeof FightDataManager !== 'undefined') FightDataManager.destroyInstance();
}
`);
const run = ctx.run(`(function(mode, bm, seed, watch){
  var mgr = __start(bm, seed, watch);
  if (!mgr.isBattleInRunning) return { early: 1 };
  if (mode === 'sync') { mgr.runOutBattle(); return { result: !!bm.result, json: arenaReplayJson(bm) }; }
  var saveSwap = ArenaRunout._swap;
  if (mode === 'neg') ArenaRunout._swap = function(){};
  var budget = ArenaRunout.BUDGET; ArenaRunout.BUDGET = 1;
  try {
    var layer = eval(__layerSrc); layer.seed = seed;
    // Đúng chuỗi bước FightLayer.finishArenaFight đưa cho ArenaRunout (RUN rồi báo như 2 dòng cuối bản đồng bộ).
    if (!ArenaRunout.start(mgr, [ArenaRunout.RUN, function() {
        layer.reportArenaFight(bm);
        if (!bm.arenaSettled) layer.sendArenaQuit(bm, bm.arenaFoeId);
    }], 'arena')) return { begin: 0 };
    __hostile();
    var ticks = 0;
    if (mode === 'flush') ArenaRunout.flush();
    else while (ArenaRunout.job && ticks < 1e6) { ArenaRunout.tick(); ticks++; __hostile(); }
    var s = __sent[0] || [];
    return { result: s[0] === 'ArenaFightReport' ? s[1][1] === 1 : null, json: s[0] === 'ArenaFightReport' ? s[1][3] : '', cmd: s[0] || '', seed: s[1] && s[1][2], ticks: ticks, n: __sent.length };
  } finally { ArenaRunout._swap = saveSwap; ArenaRunout.BUDGET = budget; }
})`);

const cases = [[715679612, 0], [715679612, 125], [715679612, 900], [1884333689, 60], [42, 300]];
for (const [seed, watch] of cases) {
  const mk = () => engine.buildBm(T.atk, T.def);
  const t0 = Date.now(); const A = run('sync', mk(), seed, watch); const ta = Date.now() - t0;
  if (A.early) { ok(false, `seed ${seed} watch ${watch}: trận xong trước khi thoát — chọn watch nhỏ hơn`); continue; }
  const B = run('bg', mk(), seed, watch);
  const C = run('flush', mk(), seed, watch);
  const tag = `seed ${seed} xem ${watch} bước (chạy nốt đồng bộ ${ta} ms, ${A.json.length} ký tự)`;
  ok(B.cmd === 'ArenaFightReport' && B.n === 1 && B.seed === seed, `${tag}: nền báo đúng 1 ArenaFightReport, đúng seed (${B.ticks} lát 1 ms, chen phá singleton mỗi lát)`);
  ok(B.result === A.result && B.json === A.json, `${tag}: NỀN = ĐỒNG BỘ từng byte (thắng=${A.result})`);
  ok(C.result === A.result && C.json === A.json, `${tag}: flush (trận mới chen vào) = ĐỒNG BỘ từng byte`);
}
// Đối chứng âm: không cô lập singleton ⇒ engine dùng manager/AI mới bị phá ⇒ phải ném hoặc lệch.
{
  const seed = 715679612, watch = 125;
  const A = run('sync', engine.buildBm(T.atk, T.def), seed, watch);
  let N; try { N = run('neg', engine.buildBm(T.atk, T.def), seed, watch); } catch (e) { N = { err: String(e) }; }
  ok(!!N.err || N.cmd !== 'ArenaFightReport' || N.json !== A.json, 'ĐỐI CHỨNG ÂM: bỏ cô lập singleton ⇒ ' + (N.err ? 'ném ' + N.err.slice(0, 60) : (N.cmd !== 'ArenaFightReport' ? 'không báo được (' + N.cmd + ')' : 'biên bản LỆCH')));
}
console.log(`t479: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
