"use strict";
// J395 — sửa engine học từ Shinobi test ("[home] VÁ"): (A3) thức tỉnh không làm mất cơ chế đặc biệt — Raikage III
// Ippon Nukite+ 30501 -> Hắc Lôi 30505, Sasuke Chidori+ 30031 -> Chidori 2+ 30035, Deidara Tự Nổ+ 30311 -> Tự Nổ 2+ 30315
// (ngưỡng/hệ số GỐC 20% / +50%); (A2) ninja được Luân Hồi hồi sinh LUÔN đặt lại powerSended; (A4, client) quét hình đã chết
// còn đứng + không ăn mừng. A1 (23/11 người dùng duyệt, giống Hồi Ức/Shinobi test): sát thương kèm không giết vẫn trừ máu.
// Đo hành vi bằng engine server thật (vendor), 12 trận mỗi tướng, đội bậc 17 (đã mở chiêu "+").
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "../../..");
const J = require("../sim/j232_balance");
let pass = 0, fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? pass++ : fail++; };
const rt = J.runtime(JSON.parse(fs.readFileSync(path.join(ROOT, "work/server/balance_patch.json"), "utf8")));
const clone = (x) => JSON.parse(JSON.stringify(x));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
rt.ctx.run(`(function(){ var ed = EventDispatcher.shared(); if (ed.__t395) return; ed.__t395 = 1; var o = ed.dispatchEvent;
  ed.dispatchEvent = function(k){ try { var a = arguments[3], id = a && a.skill && a.skill.config && a.skill.config.id;
    if (id && (k === BattleEvent.onCast || k === BattleEvent.onHurt)) { var m = globalThis.__t395 || (globalThis.__t395 = {});
      var key = (k === BattleEvent.onCast ? 'c' : 'h') + id; m[key] = (m[key] || 0) + 1; } } catch (e) {} return o.apply(this, arguments); }; })()`);
const team = (ids) => rt.sim.buildTeam(ids.map((id) => ({ id, quality: 17, level: 151 })), "top");
const FOE = team([10010, 10020, 10810, 10880, 10040]);
function run(ids) {
  const old = rt.math.random; rt.ctx.run("globalThis.__t395 = {}");
  for (let i = 0; i < 12; i++) { const seed = 3950 + i; rt.math.random = rng(seed); rt.sim.runBattle(clone(team(ids)), clone(FOE), seed); }
  rt.math.random = old; return rt.ctx.run("globalThis.__t395") || {};
}
const rk = run([10500, 10020, 10810, 10880, 10040]);
check((rk.c30501 || 0) > 0 && (rk.c20501 || 0) === 0, "Raikage bậc 17 dùng Ippon Nukite+ 30501 (thay 20501) — " + (rk.c30501 || 0) + " lần");
check((rk.c30505 || 0) > 0, "A3 Raikage thức tỉnh RA được Hắc Lôi 30505 (trước sửa: 0) — " + (rk.c30505 || 0) + " lần");
const sa = run([10030, 10020, 10810, 10880, 10040]);
check((sa.c30031 || 0) > 0 && (sa.h30035 || 0) > 0, "A3 Sasuke Chidori+ 30031 kích Chidori 2+ 30035 (trước sửa: 0) — 30031×" + (sa.c30031 || 0) + ", trúng 30035×" + (sa.h30035 || 0));
const de = run([10310, 10020, 10810, 10880, 10040]);
check((de.c30315 || 0) > 0 && (de.c20315 || 0) === 0, "A3 Deidara Tự Nổ+ 30311 -> Tự Nổ 2+ 30315 khi máu ≤ 20% (trước sửa: 0) — " + (de.c30315 || 0) + " lần");
// Không đụng tướng khác: đội không có 3 tướng trên ⇒ không có chiêu 30505/30035/30315 nào
const ctl = run([10010, 10020, 10810, 10880, 10040]);
check(!ctl.c30505 && !ctl.h30035 && !ctl.c30315, "đội không có Raikage/Sasuke/Deidara: không chiêu J395 nào nổ");
// Ngưỡng gốc giữ nguyên (không chép tăng 20%→30%, +50%→+100% của Shinobi test)
const BAG = fs.readFileSync(path.join(ROOT, "work/server/battle/vendor/src/modules/battle/BattleActionGenerater.js"), "utf8");
check(/hpper <= \.2\)/.test(BAG) && /1\.5 \* ske\.magicDmg/.test(BAG), "Deidara giữ ngưỡng GỐC 20% máu và +50% (không chép cân bằng của bản khác)");
// A2
const BU = fs.readFileSync(path.join(ROOT, "work/server/battle/vendor/src/modules/battle/BattleUnit.js"), "utf8");
check(/revunit\.alreadyDead = false;\s*\n(\s*\/\/[^\n]*\n)*\s*revunit\.powerSended = false;/.test(BU) && !/if \(revunit\.hasRevie\(\)\) \{\s*revunit\.powerSended = false;/.test(BU),
  "A2 hồi sinh Luân Hồi LUÔN đặt lại powerSended (không còn chỉ khi có hồi sinh riêng)");
check(/J395 \(A1, giống Hồi Ức/.test(BU) && /else\s*\{\s*(\/\/[^\n]*\n\s*)+unit\.killHp\(unit\.willKillHp\);\s*\}\s*if \(unit\.hero\.config\.id == 16301\)/.test(BU), "A1: sát thương kèm KHÔNG giết vẫn trừ máu (nhánh else trước Tam Vĩ 16301)");
// vendor = client
for (const f of ["BattleUnit.js", "BattleAI.js", "BattleActionGenerater.js", "FightDataManager.js", "FightScene.js"]) {
  const a = fs.readFileSync(path.join(ROOT, "work/client/src/modules/battle", f)), b = fs.readFileSync(path.join(ROOT, "work/server/battle/vendor/src/modules/battle", f));
  check(a.equals(b), "vendor giống client từng byte: " + f);
}
// A4 (client)
const C = (f) => fs.readFileSync(path.join(ROOT, "work/client/src/modules/battle", f), "utf8");
const FDM = C("FightDataManager.js");
check(/sweepDead: function\(force\)/.test(FDM) && /onHurtHandler: function\(key, timepoint, unit, action\) \{\s*this\.sweepDead\(false\);/.test(FDM),
  "A4 quét hình đã chết chạy TRƯỚC các nhánh thoát sớm của onHurtHandler");
check(/c\.actionState == KACTIONSTATE_KNOCKEDOUT\) continue;\s*if \(c\.data\.getHp\(\) > 0\) continue;/.test(FDM), "A4 chỉ xét máu ≤ 0 và hình chưa ngã (Konan/Danzo máu 8 không bị chạm)");
check(/playWinAction: function\(\) \{\s*FightDataManager\.instance\(\)\.sweepDead\(true\);/.test(C("FightScene.js")) &&
  /playWinAction: function\(\) \{\s*FightDataManager\.instance\(\)\.sweepDead\(true\);/.test(C("ReplayScene.js")), "A4 hết trận (đánh + xem lại) quét trước khi ăn mừng");
check(/win: function\(\) \{\s*\/\/ J395 \(A4\)[^\n]*\n\s*if \(this\.data && typeof this\.data\.getHp == "function" && this\.data\.getHp\(\) <= 0\)/.test(C("BaseCharacter.js")), "A4 nhân vật máu ≤ 0 không ăn mừng");
console.log("t395_engine_fixes: " + pass + " PASS, " + fail + " FAIL");
rt.real.close && rt.real.close();
process.exit(fail ? 1 : 0);
