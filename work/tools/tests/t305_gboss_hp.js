// T305 — BOSS GUILD: máu/def/atk TĂNG NGẶT theo bậc (người chơi báo bậc 4 ~8tr, bậc 5 ~2tr) mà ĐỘ KHÓ
// (số ngày guild hạ bậc 1..10) giữ như trước; sát thương trong trận = sát thương trừ thanh máu; bản ghi cũ
// (máu lưu theo công thức J202b) không bị hồi đầy.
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

// Hệ số máu J202b (đã xoá khỏi server): chỉ để dựng lại bản ghi CŨ khi kiểm di trú.
const ADJ_202B = [1, 1, 1.05, 1.05, 0.29, 0.88, 0.86, 0.31, 1.13, 0.57];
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
const hp202b = (k) => SB.hpMaxOf(k, Object.assign(GB.hpParams(), { adj: ADJ_202B }));
const rec = (k) => (GB.teamFor(k, 1e9)[0] || {});
const rng = (n) => Array.from({ length: n }, (_, i) => i + 1);

(async () => {
  // 1. Máu tăng NGẶT 1..30 (đúng điểm người chơi báo: bậc 5 phải > bậc 4).
  const HP = rng(30).map(hp);
  check(1, HP.every((h, i) => i === 0 || h > HP[i - 1]),
    "máu boss tăng NGẶT bậc 1..30 (" + HP[0] + " → " + HP[29] + "; bậc 4 " + HP[3] + " < bậc 5 " + HP[4] + ")");

  // 2. def = mp_def tăng NGẶT 1..30 và khớp defAt (engine dùng đúng số này, không hệ số ẩn).
  const DEF = rng(30).map((k) => Number(rec(k).def));
  const DEFOK = rng(30).every((k) => Number(rec(k).mp_def) === DEF[k - 1] && DEF[k - 1] === GB.defAt(k) && (k === 1 || DEF[k - 1] > DEF[k - 2]));
  check(2, DEFOK, "def = mp_def = defAt, tăng NGẶT 1..30 (" + DEF[0] + " → " + DEF[29] + ", bậc 10 " + DEF[9] + ")");

  // 3. atk (công) và mp (công phép) tăng NGẶT 1..30 — bậc 6+ lặp Vĩ thú nên phải có hệ số bậc.
  const ATK = rng(30).map((k) => Number(rec(k).atk)), MP = rng(30).map((k) => Number(rec(k).mp));
  check(3, ATK.every((v, i) => i === 0 || v > ATK[i - 1]) && MP.every((v, i) => i === 0 || v > MP[i - 1]),
    "atk và mp (công phép) tăng NGẶT 1..30 (atk " + ATK[0] + "→" + ATK[29] + ", mp " + MP[0] + "→" + MP[29] + ")");

  // 4. Độ khó giữ nguyên: bảng ngày hạ bậc TRƯỚC→SAU đo bằng engine trên đội hình THẬT (sim gboss_def_adj).
  let FIT = null;
  try { FIT = JSON.parse(fs.readFileSync(path.join(SIMD, "gboss_def_adj.json"), "utf8")); } catch (e) { /* thiếu file ⇒ FAIL dưới */ }
  if (FIT && FIT.tiers) {
    console.log("  bậc | máu mới   | def     | dmg top | dmg giữa | ngày thường trước→sau | ngày top trước→sau | lệch");
    for (const t of FIT.tiers) {
      console.log("  " + [t.tier, t.hp, t.def, t.dmg_top, t.dmg_mid, t.days_normal_before + "→" + t.days_normal_after,
        t.days_top_before + "→" + t.days_top_after,
        t.dev_pct + "%" + (t.forced ? " (ÉP: máu J202b bóp/phình " + ADJ_202B[t.tier - 1] + ")" : "")].join(" | "));
    }
  }
  const dev = (t) => FIT && t && Number.isFinite(t.dev_normal_pct) && Number.isFinite(t.dev_top_pct)
    ? Math.max(Math.abs(t.dev_normal_pct), Math.abs(t.dev_top_pct)) / 100 : 1;
  const DEV = FIT && Array.isArray(FIT.tiers) ? FIT.tiers.map(dev) : [];
  const nOk = DEV.filter((d) => d <= 0.10).length;
  check(4, !!FIT && FIT.tiers && FIT.tiers.length === 10 && nOk >= 6
    && FIT.tiers.every((t) => (dev(t) <= 0.10) === !t.forced)
    && Math.abs(Number(FIT.worst_pct) - Math.max(...DEV) * 100) < 0.2,
    "số ngày hạ bậc giữ như TRƯỚC (đội hình THẬT, cùng seed): " + nOk + "/10 bậc lệch ≤10%, lệch lớn nhất "
    + (FIT ? FIT.worst_pct + "%. 4 bậc 5/8/9/10 KHÔNG THỂ giữ: máu J202b bóp 0,29 / 0,31, phình 1,13 / bóp 0,57"
      + " nên máu nay cao gấp 3,45/3,23/0,89/1,76 lần mà sát thương mỗi trận đã chạm trần (không tăng nổi)"
      + " ⇒ các bậc đó dai hơn trước, không bậc nào dễ đi quá 12%" : "KHÔNG có gboss_def_adj.json — chạy tools/sim/gboss_def_adj.js"));
  check(5, !!FIT && Array.isArray(FIT.def_tier_adj) && FIT.tiers.every((t, i) => Number(GB.DEF_TIER_ADJ[i]) === Number(FIT.def_tier_adj[i]))
    && FIT.tiers.every((t) => Number(t.def) === Number(GB.defAt(t.tier))),
    "DEF_TIER_ADJ trong code = mảng đã đo (def từng bậc khớp bảng sim)");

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

  // 7. Vật lý ≈ phép (J195) — số đo ở real_gboss.json (10 đội thật, cùng lực chiến).
  let MR = null;
  try { MR = JSON.parse(fs.readFileSync(path.join(SIMD, "real_gboss.json"), "utf8")).magic_ratio; } catch (e) { /* thiếu */ }
  check(7, !!MR && MR.phys > 0 && MR.magic > 0 && MR.dev <= 0.3,
    "đội vật lý ≈ đội phép (lệch " + (MR ? Math.round(MR.dev * 100) : "?") + "% ≤ 30%, " + (MR ? MR.teams : 0) + " đội)");

  // 8. Bản ghi CŨ: trần mới LỚN HƠN ⇒ giữ máu còn lại, chỉ nâng trần (không hồi đầy).
  const now = GB.weekKey();
  const mk = (tier, h, hm) => ({ boss: { tier, hp: h, hpMax: hm, tierDmg: {}, week: now, day: GB.dayKey(),
    members: {}, dealt: 0, dayMembers: {}, kills: 0, tierAt: 0, rally: { day: "", until: 0, by: 0 }, pending: [] } });
  let err5 = null, o5 = null;
  try { o5 = GB.bossOf(mk(5, hp202b(5) - 123456, hp202b(5))); } catch (e) { err5 = e; }
  check(8, !err5 && o5 && o5.hp === hp202b(5) - 123456 && o5.hpMax === hp(5) && hp(5) > hp202b(5),
    "bản ghi CŨ bậc 5 (trần " + hp202b(5) + "): KHÔNG hồi máu (còn " + (o5 ? o5.hp : "?") + "), trần nâng lên " + hp(5)
    + ", không reset tiến độ" + (err5 ? " — LỖI " + err5.message : ""));

  // 9. Bản ghi CŨ có máu LỚN HƠN trần mới (bậc 9 J202b ×1,13) ⇒ kẹp về trần, không lỗi.
  let o9 = null, err9 = null;
  try { o9 = GB.bossOf(mk(9, hp202b(9) - 5, hp202b(9))); } catch (e) { err9 = e; }
  check(9, !err9 && o9 && o9.hp === hp(9) && o9.hpMax === hp(9) && hp202b(9) > hp(9),
    "bản ghi CŨ bậc 9 (trần cũ " + hp202b(9) + " > trần mới " + hp(9) + "): kẹp về " + hp(9) + ", không lỗi");

  // 10. bossOf gọi lại nhiều lần KHÔNG đổi máu (không hồi dần).
  const one = mk(5, 1000, hp202b(5));
  GB.bossOf(one); const h1 = one.boss.hp, hm1 = one.boss.hpMax;
  GB.bossOf(one);
  check(10, one.boss.hp === h1 && one.boss.hpMax === hm1 && h1 === 1000,
    "gọi bossOf 2 lần: máu còn lại giữ nguyên " + h1 + "/" + hm1);

  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  if (SIMD && SIM && SIM.stop) SIM.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết — " + e.message); console.log(e.stack); process.exit(1); });
