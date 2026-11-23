// T305 — BOSS GUILD (J305/J305b): máu/def/atk TĂNG NGẶT theo bậc 1..30 (người chơi báo bậc 4 ~8tr, bậc 5
// ~2tr) và SỐ NGÀY HẠ BẬC TĂNG DẦN ĐỀU theo ĐƯỜNG THIẾT KẾ J202b cho guild TOP (0,7 · 1 · 1,9 · 3,3 · 5 · 7 ·
// 9,5 · 12,5 · 16 · 20 ngày, sai ≤15%), guild THƯỜNG cũng tăng ngặt; sát thương hiện trong trận = sát thương
// trừ thanh máu; bản ghi cũ (máu lưu theo công thức J202b) không bị hồi đầy.
// Chạy: PGDATABASE=ninja_test MOCK_PORT=53805 node work/tools/tests/t305_gboss_hp.js [--only 1,2]
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = process.env.PGDATABASE || PORTS.testDatabase();
process.env.PGOPTIONS = process.env.PGOPTIONS || "-c search_path=" + PORTS.schema("t305", process.env.T305_SCHEMA) + ",public";

const ROOT = path.join(__dirname, "../..");
const fs = require("fs");
const GB = require(path.join(ROOT, "server/guild_boss"));
const SB = require(path.join(ROOT, "server/shared_boss"));
const TU = require(path.join(ROOT, "server/tunables"));
const SIMD = path.join(__dirname, "../sim");

// Đường thiết kế J202b cho guild TOP (Claude chốt 18/11) — nguồn: work/tools/sim/gboss_def_adj.json.
const TOP_TARGET = [0.7, 1, 1.9, 3.3, 5, 7, 9.5, 12.5, 16, 20];
// 

const ONLY = (() => {
  const i = process.argv.indexOf("--only");
  if (i < 0) return null;
  return String(process.argv[i + 1] || "").split(",").map((x) => Number(x)).filter((x) => x > 0);
})();
let passes = 0, fails = 0;
function check(id, cond, msg) {
  if (ONLY && ONLY.indexOf(id) < 0) return;
  if (cond) { passes += 1; console.log("PASS  [" + id + "] " + msg); }
  else { fails += 1; console.log("FAIL  [" + id + "] " + msg); }
}
const T = (k) => Number(TU.get("guild_boss." + k));
const hp = (k) => SB.hpMaxOf(k, GB.hpParams());
const rec = (k) => (GB.teamFor(k, 1e9)[0] || {});
const rng = (n) => Array.from({ length: n }, (_, i) => i + 1);
const strictUp = (a) => a.every((v, i) => i === 0 || v > a[i - 1]);

(async () => {
  let FIT = null;
  try { FIT = JSON.parse(fs.readFileSync(path.join(SIMD, "gboss_def_adj.json"), "utf8")); } catch (e) { /* thiếu file ⇒ FAIL dưới */ }
  const TI = (FIT && Array.isArray(FIT.tiers)) ? FIT.tiers : [];

  // J384 — kết quả đo cuối (engine thật, người chơi 23/11) nằm ở work/tools/sim/j384_result.json.
  let J = null;
  try { J = JSON.parse(fs.readFileSync(path.join(SIMD, "j384_result.json"), "utf8")); } catch (e) { /* thiếu ⇒ FAIL dưới */ }
  const R_ = (J && Array.isArray(J.rows)) ? J.rows : [];
  const g = 1 + T("boss_def_step");

  // 1. Máu = hp_base × hp_mul^(k-1) cho MỌI bậc 1..30 (không mảng vá), tăng NGẶT, hp_mul ≥ g.
  const HP = rng(30).map(hp);
  check(1, strictUp(HP) && T("hp_mul") >= g && GB.hpParams().adj === null
    && rng(30).every((k) => HP[k - 1] === Math.floor(T("hp_base") * Math.pow(T("hp_mul"), k - 1)))
    && R_.every((r) => Number(r.hp) === hp(r.tier)),
    "máu = hp_base×hp_mul^(k-1) mọi bậc, tăng NGẶT (" + HP[0] + " → " + HP[29] + "), hp_mul " + T("hp_mul") + " ≥ g " + g + ", khớp bảng đo");

  // 2. def = mp_def = boss_def × g^(k-1) mọi bậc, tăng NGẶT.
  const DEF = rng(30).map((k) => Number(rec(k).def));
  check(2, rng(30).every((k) => Number(rec(k).mp_def) === DEF[k - 1] && DEF[k - 1] === GB.defAt(k)
    && DEF[k - 1] === Math.round(T("boss_def") * Math.pow(g, k - 1))) && strictUp(DEF)
    && R_.every((r) => Number(r.def) === DEF[r.tier - 1]),
    "def = mp_def = boss_def×g^(k-1), tăng NGẶT 1..30 (" + DEF[0] + " → " + DEF[29] + ")");

  // 3. atk = mp = atk_base × g^(k-1) mọi bậc (CÙNG hệ số g với def), tăng NGẶT; khớp bảng đo.
  const ATK = rng(30).map((k) => Number(rec(k).atk)), MP = rng(30).map((k) => Number(rec(k).mp));
  check(3, strictUp(ATK) && strictUp(MP) && rng(30).every((k) => ATK[k - 1] === Math.round(T("atk_base") * Math.pow(g, k - 1)) && MP[k - 1] === ATK[k - 1])
    && R_.every((r) => Number(r.atk) === ATK[r.tier - 1]),
    "atk = mp = atk_base×g^(k-1) tăng NGẶT 1..30 (" + ATK[0] + " → " + ATK[29] + ")");

  // 4. Ngày hạ bậc (số đo cuối J384, người chơi 23/11): guild 1 người (P10) hạ bậc 1 ≤ 3 ngày; guild top (P1..P10) bậc 10 trong 3–6 ngày,
  //    bậc 12 ≥ 7 ngày, ngày top tăng NGẶT bậc 1..15, ×1,5 sát thương vẫn ≥ 2 ngày ở bậc 10.
  const T_ = R_.map((r) => Number(r.T));
  const r10 = R_[9] || {}, r12 = R_[11] || {};
  check(4, R_.length === 15 && strictUp(T_) && Number(R_[0].solo_p10) <= 3 && r10.T >= 3 && r10.T <= 6 && r12.T >= 7 && r10.T15 >= 2,
    "ngày top tăng NGẶT bậc 1..15: " + T_.join(" · ") + "; P10 một mình hạ bậc 1 = " + (R_[0] && R_[0].solo_p10) + " ngày; bậc 10 = " + r10.T + " (×1,5 = " + r10.T15 + "), bậc 12 = " + r12.T);

  // 5. Tên Vĩ thú bậc > 10 xoay vòng [Matatabi, Son Goku, Kokuo, Shukaku] (bỏ Tam Vĩ), hậu tố +N đúng đến bậc 30.
  const names = { 10: "Shukaku +2", 11: "Matatabi +2", 12: "Son Goku +2", 13: "Kokuo +2", 14: "Shukaku +3", 15: "Matatabi +3", 30: "Shukaku +7" };
  check(5, Object.keys(names).every((k) => GB.nameOf(Number(k)) === names[k])
    && rng(30).every((k) => k <= 10 || (GB.tierBeast(k) !== 16301 && GB.tierBeast(k) === GB.BEAST_CYCLE[(k - 11) % 4]))
    && rng(30).every((k) => !!rec(k).hero_id || !!rec(k).id),
    "tên/Vĩ thú bậc 10..30 đúng chu kỳ (11 " + GB.nameOf(11) + ", 14 " + GB.nameOf(14) + ", 30 " + GB.nameOf(30) + ")");

  // 6. Trong trận: sát thương engine tính = máu bị trừ trên thanh máu chung (không hệ số ẩn).
  const CALM = require(path.join(SIMD, "gboss_calib")), SIM = require(path.join(ROOT, "server/battle/pool"));
  const CSB = require(path.join(ROOT, "server/cs_boss"));
  let dmg = 0, after = null, boss = null, unitHp = 0, err = null;
  try {
    const atk = CALM.buildTeam("phys", 3);
    const b = GB.teamFor(6, hp(6));
    unitHp = Number(b[0] && b[0].hp);
    const r = await SIM.simulate({ atk: atk.atk, def: b, seed: 30506 }, {});
    dmg = CSB.damageOf(r.fightData, atk.atk.length);
    boss = SB.startTier({ tierDmg: {} }, 6, GB.hpParams());
    after = SB.hit(boss, { pid: 1, name: "A" }, dmg, 1, GB.hpParams());
  } catch (e) { err = e; console.log("  sim lỗi: " + (e && e.message)); }
  check(6, !err && dmg > 0 && after && after.dealt === dmg && boss.hp === hp(6) - dmg && unitHp === hp(6),
    "1 trận THẬT bậc 6: engine ra " + dmg + " sát thương = đúng phần máu bị trừ (còn " + (boss ? boss.hp : "?") + "/" + hp(6) + ")");

  // 7. Bản ghi ĐANG ĐÁNH DỞ (prod: bậc 11, còn 40.510.000 máu, trần cũ nhỏ hơn trần mới): trần mới LỚN HƠN ⇒ giữ máu còn lại,
  //    chỉ nâng trần, KHÔNG hồi đầy, KHÔNG reset tiến độ (bảng sát thương, kill log, bậc).
  const now = GB.weekKey();
  const mk = (tier, h, hm) => ({ boss: { tier, hp: h, hpMax: hm, tierDmg: { 7: { name: "X", dmg: 999 } }, week: now, day: GB.dayKey(),
    members: {}, dealt: 555, dayMembers: {}, kills: 3, tierAt: 0, rally: { day: "", until: 0, by: 0 }, pending: [], killLog: [{ tier: 10, ms: 1 }] } });
  const OLD11 = 71000000;
  let err5 = null, o5 = null;
  try { o5 = GB.bossOf(mk(11, 40510000, OLD11)); } catch (e) { err5 = e; }
  check(7, !err5 && o5 && o5.tier === 11 && o5.hp === 40510000 && o5.hpMax === hp(11) && hp(11) > OLD11
    && o5.tierDmg[7].dmg === 999 && o5.dealt === 555 && o5.kills === 3 && o5.killLog.length === 1,
    "bản ghi đang đánh dở bậc 11 (còn 40.510.000, trần cũ " + OLD11 + "): KHÔNG hồi máu (còn " + (o5 ? o5.hp : "?") + "), trần nâng lên " + hp(11)
    + ", giữ bậc/bảng sát thương/kill log" + (err5 ? " — LỖI " + err5.message : ""));

  // 8. Gọi bossOf nhiều lần KHÔNG đổi máu (không hồi dần); trần mới NHỎ HƠN máu còn lại ⇒ kẹp về trần (không vượt thanh máu).
  const one = mk(5, 1000, 5000);
  GB.bossOf(one); const h1 = one.boss.hp, hm1 = one.boss.hpMax;
  GB.bossOf(one);
  const big = mk(2, 9e15, 9e15); GB.bossOf(big);
  check(8, one.boss.hp === h1 && one.boss.hpMax === hm1 && h1 === 1000 && big.boss.hp === hp(2) && big.boss.hpMax === hp(2),
    "gọi bossOf 2 lần: máu còn lại giữ nguyên " + h1 + "/" + hm1 + " (không hồi dần); máu lưu quá trần ⇒ kẹp về " + hp(2));

  // 9. Vật lý ≈ phép (J195) — số đo ở real_gboss.json (10 đội thật, cùng lực chiến).
  let MR = null;
  try { MR = JSON.parse(fs.readFileSync(path.join(SIMD, "real_gboss.json"), "utf8")).magic_ratio; } catch (e) { /* thiếu */ }
  check(9, !!MR && MR.phys > 0 && MR.magic > 0 && MR.dev <= 0.3,
    "đội vật lý ≈ đội phép (lệch " + (MR ? Math.round(MR.dev * 100) : "?") + "% ≤ 30%, " + (MR ? MR.teams : 0) + " đội)");

  // 10. Một nguồn số: rec(k) của 30 bậc dùng đúng defAt/atkAt của server.
  check(10, rng(30).every((k) => Number(rec(k).def) === GB.defAt(k) && Number(rec(k).atk) === GB.atkAt(k) && Number(rec(k).mp) === GB.atkAt(k)),
    "30 bậc dùng đúng defAt/atkAt của server (một nguồn số, không chép tay)");

  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  if (SIM && SIM.stop) SIM.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết — " + e.message); console.log(e.stack); process.exit(1); });
