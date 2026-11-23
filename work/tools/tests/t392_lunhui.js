"use strict";
// J392 — Ngoại Đạo Luân Hồi (hiệu ứng 41): mỗi ninja tung TỐI ĐA 1 lần/trận. Trước: Pain 10380 ↔ Hagoromo 11020 (Gudodama+)
// hồi sinh nhau tới hết giờ (prod 23/11 biên bản 11455140). Dựng đúng 2 đội của trận đó, 12 seed.
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "../../..");
const J = require("../sim/j232_balance");
let pass = 0, fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? pass++ : fail++; };
const rt = J.runtime(JSON.parse(fs.readFileSync(path.join(ROOT, "work/server/balance_patch.json"), "utf8")));
const clone = (x) => JSON.parse(JSON.stringify(x));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
rt.ctx.run(`(function(){ var ed = EventDispatcher.shared(); if (ed.__t392) return; ed.__t392 = 1; var o = ed.dispatchEvent;
  ed.dispatchEvent = function(k){ try { if (k === BattleEvent.onCast) { var a = arguments[3]; if (a && a.skill && a.skill.config && a.skill.config.id == 20387)
    (globalThis.__t392 = globalThis.__t392 || []).push(a.actor.id + ':' + a.actor.hero.config.id); } } catch (e) {} return o.apply(this, arguments); }; })()`);
const team = (l) => rt.sim.buildTeam(l.map(([id, q]) => ({ id, quality: q, level: 151 })), "top");
const atk = team([[10380, 12], [10960, 13], [11020, 16]]);
const def = team([[10880, 13], [10960, 17], [10610, 17], [10710, 17], [10230, 17]]);
let worst = 0, timeouts = 0, multi = 0, total = 0, both = 0;
const old = rt.math.random;
for (let i = 0; i < 12; i++) {
  const seed = 1000 + i; rt.math.random = rng(seed); rt.ctx.run("globalThis.__t392 = []");
  rt.sim.runBattle(clone(atk), clone(def), seed);
  const l = rt.ctx.run("globalThis.__t392") || [];
  const per = {}; l.forEach((k) => { per[k] = (per[k] || 0) + 1; });
  total += l.length; worst = Math.max(worst, l.length);
  if (Object.values(per).some((n) => n > 1)) multi++;
  if (Object.keys(per).length === 2) both++;
  if (rt.ctx.run("BattleManager.shared().battleTimeup")) timeouts++;
}
rt.math.random = old;
check(multi === 0, "không ninja nào tung Luân Hồi quá 1 lần/trận (12 trận, " + multi + " trận vi phạm)");
check(worst <= 2, "tối đa 2 lần Luân Hồi mỗi trận (Pain + Hagoromo mỗi người 1) — lớn nhất " + worst);
check(timeouts === 0, "không trận nào kéo tới hết giờ vì hồi sinh lẫn nhau — " + timeouts + " trận hết giờ");
check(total > 0 && both > 0, "Luân Hồi VẪN hoạt động (tổng " + total + " lần, " + both + " trận cả hai cùng tung) — chỉ chặn lặp, không tắt kỹ năng");
console.log("t392_lunhui: " + pass + " PASS, " + fail + " FAIL");
rt.real.close && rt.real.close();
process.exit(fail ? 1 : 0);
