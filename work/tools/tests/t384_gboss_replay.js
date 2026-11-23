"use strict";
// J384 — Boss Guild: client dựng model từ CHUỖI bm (GuildBossEmbattleView.js:243 getModleFromString) rồi phát lại KHUNG ĐÃ GHI
// (replay.data = recording, :245) — KHÔNG mô phỏng lại (dựng lại từ bm cho đơn vị hp=0 vì setHp chạy trước setMaxHp, kể cả chuỗi cũ không cờ).
// Cờ cc_guard/energy_guard vẫn được ghi vào bm (khối đuôi 384384, BattleModle.getDataString) để model dựng lại ĐỒNG NHẤT với server.
// Kiểm: (1) bm của trận Boss Guild bậc 5/10 có khối đuôi; (2) getModleFromString đọc lại ĐÚNG cờ (đơn vị thủ 0 = boss; đội công không cờ);
// (3) ĐỐI CHỨNG cắt khối đuôi ⇒ cờ mất (0/0); (4) chuỗi cũ + rác đuôi không ném lỗi; (5) trận không cờ (teamFor bỏ cờ) ⇒ bm KHÔNG có đuôi.
// Chạy: J200_SCHEMA=realcopy_1123 PGDATABASE=ninja_test MOCK_PORT=53805 node work/tools/tests/t384_gboss_replay.js
const path = require("path");
const crypto = require("crypto");
const ROOT = path.join(__dirname, "../..");
const ENG = require(path.join(ROOT, "server/battle/engine_node.js"));
const CSB = require(path.join(ROOT, "server/cs_boss"));
const GB = require(path.join(ROOT, "server/guild_boss"));
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 16);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };
const dmgOf = (r, n) => CSB.damageOf(r.fightData, n);
const TAIL = (nFlag) => 4 + 1 + 4 * nFlag;   // int dấu + byte N + N × 4 byte

(async () => {
  let team = null, label = "";
  try { const RP = require(path.join(__dirname, "../sim/real_players")); const p = await RP.load(1); team = p.team; label = "P1 " + (process.env.J200_SCHEMA || ""); } catch (e) { /* thiếu DB ⇒ đội dự phòng */ }
  if (!team) { const C = require(path.join(__dirname, "../sim/gboss_calib")); team = C.buildTeam("phys", 3).atk; label = "đội dự phòng gboss_calib"; console.log("  (không có realcopy_1123: dùng " + label + ")"); }
  for (const tier of [5, 10]) {
    const def = GB.teamFor(tier, 1e9);
    check(def[0].cc_guard === 1 && def[0].energy_guard === 1, "[bậc " + tier + "] teamFor đặt cc_guard=1, energy_guard=1");
    const seed = 384000 + tier;
    const S = ENG.simulate({ atk: team, def, seed });
    const rec = JSON.parse(S.fightData), bmArr = String(rec.bm).split(",");
    // chuỗi bm có khối đuôi: 4 byte dấu 384384 = 0,5,*,* ... (384384 = 0x0005 DE00? tính trực tiếp)
    const sig = [(384384 >> 24) & 255, (384384 >> 16) & 255, (384384 >> 8) & 255, 384384 & 255].map(String);
    const tailAt = bmArr.length - TAIL(1);
    check(bmArr.slice(tailAt, tailAt + 4).join() === sig.join() && bmArr[tailAt + 4] === "1" && bmArr[tailAt + 5] === "1" && bmArr[tailAt + 6] === "0",
      "[bậc " + tier + "] bm có khối đuôi cờ (1 mục: thủ, đơn vị 0, cc=1, energy=1)");
    const ctx = ENG.load({});
    const read = (str) => JSON.parse(ctx.run("(function(s){var bm=BattleModle.getModleFromString(s.split(','));return JSON.stringify({a:bm.attackGroup.map(function(u){return [u.hero.ccGuard|0,u.hero.energyGuard|0]}),d:bm.defenceGroup.map(function(u){return [u.hero.ccGuard|0,u.hero.energyGuard|0]})})})")(str));
    const full = read(rec.bm);
    check(JSON.stringify(full.d) === "[[1,1]]" && full.a.every((x) => x[0] === 0 && x[1] === 0),
      "[bậc " + tier + "] getModleFromString đọc lại ĐÚNG cờ: boss " + JSON.stringify(full.d) + ", đội công " + JSON.stringify(full.a));
    const cut = bmArr.slice(0, tailAt).join(",");
    const lost = read(cut);
    check(JSON.stringify(lost.d) === "[[0,0]]",
      "[bậc " + tier + "] ĐỐI CHỨNG: bỏ khối đuôi ⇒ cờ MẤT " + JSON.stringify(lost.d) + " (test bắt được lỗi)");
    let okJunk = true; try { read(cut + ",7,7"); read(cut + ",1"); } catch (e) { okJunk = false; }
    check(okJunk, "[bậc " + tier + "] chuỗi cũ + rác đuôi không ném lỗi");
    const def0 = GB.teamFor(tier, 1e9); delete def0[0].cc_guard; delete def0[0].energy_guard;
    const N = ENG.simulate({ atk: team, def: def0, seed });
    check(String(JSON.parse(N.fightData).bm).split(",").length === bmArr.length - TAIL(1) && JSON.stringify(read(JSON.parse(N.fightData).bm).d) === "[[0,0]]",
      "[bậc " + tier + "] không cờ ⇒ bm KHÔNG có khối đuôi (ngắn hơn " + TAIL(1) + " phần tử, y chuỗi cũ)");
  }
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết — " + e.message); console.log(e.stack); process.exit(1); });
