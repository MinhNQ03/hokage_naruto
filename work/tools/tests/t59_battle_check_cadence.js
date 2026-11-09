'use strict';
// T59: checkBattleModel (dựng lại chuỗi mọi unit, O(unit×skill×keys)) chỉ được gọi theo nhịp _checkcd (2 s) trong
// BattleManager.update, KHÔNG mỗi khung. Tĩnh: đọc bản vendor (engine chạy bản này). Động: chạy engine Node với
// vòng update(dt) thật, đếm getDataStringEx, và giả lập sửa orgMode giữa trận ⇒ trận phải dừng trong ≤ 2 s.
// Đối chứng âm: BATTLE_VENDOR_DIR=<bản HEAD cũ> ⇒ kiểm đếm và kiểm nhịp PHẢI đỏ.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const engine = require('../../server/battle/engine_node.js');
const CASES = require('./t45_cases').allCases();
const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

const VBM = path.join(engine.VENDOR, 'src/modules/battle/BattleManager.js');
const CBM = path.join(engine.CLIENT, 'src/modules/battle/BattleManager.js');
ok(md5(VBM) === md5(CBM), 'vendor BattleManager trùng client (đang nạp: ' + VBM.slice(0, 60) + '…)');

// ---- Tĩnh: lời gọi checkBattleModel trong update() phải nằm trong khối nhịp _checkcd, đúng 1 chỗ
const src = fs.readFileSync(VBM, 'utf8');
const u0 = src.indexOf('update: function(dt)'), u1 = src.indexOf('// 是否是检测流程', u0);
const upd = src.slice(u0, u1);
const callN = upd.split('checkBattleModel(').length - 1;
const cadAt = upd.indexOf('this._checkTime > this._checkcd'), callAt = upd.indexOf('checkBattleModel(');
ok(callN === 1, 'update() gọi checkBattleModel đúng 1 chỗ (có ' + callN + ')');
ok(cadAt > 0 && callAt > cadAt, 'lời gọi nằm SAU điều kiện nhịp this._checkTime > this._checkcd');

// ---- Động: vòng update(dt) thật, đồng hồ giả = t (s), dt = 1/60
const DRIVER = `(function(tamperAt, maxSec){
  var t = 0, cnt = 0, tampered = -1, endedAt = -1, frames = 0;
  var o = getDataStringEx;
  getDataStringEx = function(){ cnt++; return o.apply(this, arguments); };
  try {
    var m = BattleManager.shared(); m.init();
    collectBattleModel(__bm); // như client: lưu chuỗi kiểm lúc bắt đầu trận
    m.beginWithModle(__bm, false, __seed); m.ai.autoFight(true);
    Cache.getServerTime = function(){ return t * 1000; };
    var dt = 1 / 60;
    while (t < maxSec) {
      if (tamperAt >= 0 && tampered < 0 && t >= tamperAt) { m.orgMode.checkStr = m.orgMode.checkStr + '#'; tampered = t; }
      t += dt; frames++;
      m.update(dt);
      if (!m._isRunning) { endedAt = t; break; }
    }
  } finally { getDataStringEx = o; }
  return JSON.stringify({ cnt: cnt, frames: frames, simSec: t, tampered: tampered, endedAt: endedAt });
})`;
function run(tamperAt, maxSec) {
  const ctx = engine.load();
  ctx.set('__bm', engine.buildBm(CASES[4].atk, CASES[4].def)); ctx.set('__seed', CASES[4].seed);
  return JSON.parse(ctx.run(DRIVER)(tamperAt, maxSec));
}

const A = run(-1, 400);
const half = Math.floor(A.simSec / 2);
console.log('  trận bình thường: ' + A.frames + ' khung, ' + A.simSec.toFixed(1) + ' s, getDataStringEx=' + A.cnt + ', endedAt=' + A.endedAt.toFixed(2));
ok(A.endedAt > 0, 'trận bình thường tự kết thúc');
ok(A.cnt >= 1 && A.cnt <= half + 2, 'getDataStringEx ≈ thời_gian/2 s (' + A.cnt + ' lần ≤ ' + (half + 2) + ', không phải mỗi khung ' + A.frames + ')');

const B = run(10, 400);
const lag = B.endedAt - B.tampered;
console.log('  sửa orgMode tại ' + B.tampered.toFixed(2) + ' s: dừng tại ' + B.endedAt.toFixed(2) + ' s (trễ ' + lag.toFixed(2) + ' s)');
ok(B.endedAt > 0 && lag >= 0 && lag <= 2.1, 'sửa orgMode giữa trận ⇒ battleEnd trong ≤ 2 s');

console.log(fail ? 'TỔNG: ' + fail + ' FAIL' : 'TỔNG: tất cả PASS');
process.exit(fail ? 1 : 0);
