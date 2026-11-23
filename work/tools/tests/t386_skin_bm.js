"use strict";
// J386: skin đang mặc (Hero.skinWear, server gắn qua rec.skin) đi theo chuỗi bm (khối đuôi 386386) để client phát lại
// trận hiện đúng mô hình skin. Không skin ⇒ chuỗi như cũ; có cả cờ Boss Guild (384384) ⇒ đọc đúng cả hai khối.
const path = require("path");
const ROOT = path.join(__dirname, "../..");
const ENG = require(path.join(ROOT, "server/battle/engine_node.js"));
const CSB = require(path.join(ROOT, "server/cs_boss"));
const GB = require(path.join(ROOT, "server/guild_boss"));
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };
const clone = (t) => JSON.parse(JSON.stringify(t));
(async () => {
  const C = require(path.join(__dirname, "../sim/gboss_calib"));
  const base = C.buildTeam("phys", 3).atk;
  const ctx = ENG.load({});
  const read = (str) => JSON.parse(ctx.run("(function(s){var bm=BattleModle.getModleFromString(s.split(','));var f=function(u){return [u.hero.skinWear|0,u.hero.ccGuard|0]};return JSON.stringify({a:bm.attackGroup.map(f),d:bm.defenceGroup.map(f)})})")(str));
  const has = (bm, tag) => { const a = String(bm).split(","), sig = [(tag >> 24) & 255, (tag >> 16) & 255, (tag >> 8) & 255, tag & 255].map(String).join(); for (let i = 0; i + 4 <= a.length; i++) if (a.slice(i, i + 4).join() === sig) return i; return -1; };
  // 1. PvP không skin ⇒ không có khối 386386
  const a0 = clone(base), d0 = clone(base);
  const r0 = ENG.simulate({ atk: a0, def: d0, seed: 386001 });
  const bm0 = JSON.parse(r0.fightData).bm;
  check(has(bm0, 386386) < 0, "không ai mặc skin ⇒ bm KHÔNG có khối 386386 (chuỗi như cũ)");
  // 2. đội công ô 0 mặc skin 1
  const a1 = clone(base); a1[0].skin = 1; const d1 = clone(base); d1[2].skin = 2;
  const r1 = ENG.simulate({ atk: a1, def: d1, seed: 386001 });
  const bm1 = JSON.parse(r1.fightData).bm, g1 = read(bm1);
  check(has(bm1, 386386) > 0, "có skin ⇒ bm có khối 386386");
  check(g1.a[0][0] === 1 && g1.a.slice(1).every((x) => x[0] === 0) && g1.d[2][0] === 2 && g1.d.filter((x, i) => i !== 2).every((x) => x[0] === 0),
    "đọc lại đúng skin từng đơn vị: công " + JSON.stringify(g1.a.map((x) => x[0])) + " thủ " + JSON.stringify(g1.d.map((x) => x[0])));
  check(CSB.damageOf(r1.fightData, a1.length) === CSB.damageOf(r0.fightData, a0.length) && JSON.parse(r1.fightData).result === JSON.parse(r0.fightData).result,
    "skin chỉ là hình: cùng seed ⇒ sát thương + kết quả trận Y HỆT không skin");
  // 3. đối chứng: cắt khối skin ⇒ mất skin
  const cut = String(bm1).split(",").slice(0, has(bm1, 386386)).join(",");
  check(read(cut).a[0][0] === 0, "ĐỐI CHỨNG: bỏ khối 386386 ⇒ skin mất (test bắt được lỗi)");
  // 4. Boss Guild (cờ 384384) + skin ⇒ đọc đúng cả hai khối
  const a2 = clone(base); a2[1].skin = 1;
  const def = GB.teamFor(5, 1e9);
  const r2 = ENG.simulate({ atk: a2, def, seed: 386002 });
  const bm2 = JSON.parse(r2.fightData).bm, g2 = read(bm2);
  check(has(bm2, 384384) > 0 && has(bm2, 386386) > has(bm2, 384384), "Boss Guild + skin ⇒ có cả khối 384384 rồi 386386");
  check(g2.a[1][0] === 1 && g2.d[0][1] === 1, "đọc đúng cả hai: skin công ô1=" + g2.a[1][0] + ", cờ boss=" + g2.d[0][1]);
  // 5. rác đuôi không ném lỗi
  let ok = true; try { read(bm0 + ",9,9,9,9,9"); read(String(bm1) + ",1"); } catch (e) { ok = false; }
  check(ok, "chuỗi + rác đuôi không ném lỗi");
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  " + e.message); console.log(e.stack); process.exit(1); });
