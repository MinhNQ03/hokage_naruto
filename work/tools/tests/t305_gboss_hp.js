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
const strictUp = (a) => a.every((v, i) => i === 0 || v > a[i - 1]);

(async () => {
  let FIT = null;
  try { FIT = JSON.parse(fs.readFileSync(path.join(SIMD, "gboss_def_adj.json"), "utf8")); } catch (e) { /* thiếu file ⇒ FAIL dưới */ }
  const TI = (FIT && Array.isArray(FIT.tiers)) ? FIT.tiers : [];

  // 1. Máu tăng NGẶT 1..30 (bậc 5 > bậc 4 — đúng điểm người chơi báo) và khớp bảng đo.
  const HP = rng(30).map(hp);
  const hAdj = Array.isArray(GB.HP_TIER_ADJ) ? GB.HP_TIER_ADJ : [];
  check(1, strictUp(HP) && hAdj.length === 10 && hAdj.every((v) => Number(v) > 0)
    && TI.every((t) => Number(t.hp) === hp(t.tier)),
    "máu boss tăng NGẶT bậc 1..30 (" + HP[0] + " → " + HP[29] + "; bậc 4 " + HP[3] + " < bậc 5 " + HP[4]
    + "), HP_TIER_ADJ > 0 và khớp bảng đo");

  // 2. def = mp_def = defAt tăng NGẶT 1..30 (engine dùng đúng số này, không hệ số ẩn).
  const DEF = rng(30).map((k) => Number(rec(k).def));
  const dAdj = Array.isArray(GB.DEF_TIER_ADJ) ? GB.DEF_TIER_ADJ : [];
  check(2, rng(30).every((k) => Number(rec(k).mp_def) === DEF[k - 1] && DEF[k - 1] === GB.defAt(k))
    && strictUp(DEF) && dAdj.length === 10 && TI.every((t) => Number(t.def) === DEF[t.tier - 1]),
    "def = mp_def = defAt, tăng NGẶT 1..30 (" + DEF[0] + " → " + DEF[29] + ", bậc 10 " + DEF[9] + ")");

  // 3. atk/mp tăng NGẶT 1..30, mỗi bậc ≥ bậc trước ×1,02 (luật J305), khớp bảng đo.
  const ATK = rng(30).map((k) => Number(rec(k).atk)), MP = rng(30).map((k) => Number(rec(k).mp));
  check(3, strictUp(ATK) && rng(30).every((k) => k === 1 || ATK[k - 1] >= Math.ceil(ATK[k - 2] * 1.0199))   // làm tròn ⇒ ~1,02×; mp (công phép) KHÔNG ép tăng ngặt (J305: hệ số atk theo bậc đo trên atk)
    && TI.every((t) => Number(t.atk) === ATK[t.tier - 1]),
    "atk tăng NGẶT ≥~1,02×/bậc 1..30 (atk " + ATK[0] + "→" + ATK[29] + ", mp " + MP[0] + "→" + MP[29] + ")");

  // 4. Số ngày hạ bậc (engine thật, đội hình THẬT) TĂNG DẦN ĐỀU theo đường thiết kế; guild thường tăng ngặt.
  if (TI.length === 10) {
    console.log("  bậc | def     | atk    | máu      | dmg top | dmg giữa | ngày top (đường) | ngày thường | lệch");
    for (const t of TI) {
      console.log("  " + [t.tier, t.def, t.atk, t.hp, t.dmg_top, t.dmg_mid, t.days_top + " (" + t.target + ")",
        t.days_normal, t.dev_pct + "%"].join(" | "));
    }
  }
  const T_ = TI.map((t) => Number(t.days_top)), N_ = TI.map((t) => Number(t.days_normal));
  const devOk = TI.every((t) => Number.isFinite(Number(t.dev_pct)) && Math.abs(Number(t.days_top) / TOP_TARGET[t.tier - 1] - 1) <= 0.15 + 1e-9);
  const growOk = T_.every((v, i) => i === 0 || v >= T_[i - 1] * 1.15 - 1e-9);
  check(4, TI.length === 10 && devOk && growOk && strictUp(N_) && TI.every((t) => Number(t.target) === TOP_TARGET[t.tier - 1]),
    "ngày top đúng đường thiết kế (sai ≤15%), tăng ≥1,15×/bậc: " + T_.join(" · ")
    + "; ngày guild THƯỜNG tăng NGẶT: " + N_.join(" · ")
    + " (lệch lớn nhất " + (FIT ? FIT.worst_pct + "%" : "?") + ")");

  // 5. Ba mảng hệ số trong code = mảng đã đo (sim gboss_def_adj.js) và ba hệ số đều dương, tăng ngặt hiệu dụng.
  check(5, !!FIT && Array.isArray(FIT.def_tier_adj) && Array.isArray(FIT.atk_tier_adj) && Array.isArray(FIT.hp_tier_adj)
    && FIT.def_tier_adj.length === 10 && FIT.atk_tier_adj.length === 10 && FIT.hp_tier_adj.length === 10
    && rng(10).every((k) => Number(GB.DEF_TIER_ADJ[k - 1]) === Number(FIT.def_tier_adj[k - 1])
      && Number(GB.ATK_TIER_ADJ[k - 1]) === Number(FIT.atk_tier_adj[k - 1])
      && Number(GB.HP_TIER_ADJ[k - 1]) === Number(FIT.hp_tier_adj[k - 1])),
    "DEF/ATK/HP_TIER_ADJ trong code = mảng đã đo: def " + (FIT ? FIT.def_tier_adj.join(",") : "?")
    + " | atk " + (FIT ? FIT.atk_tier_adj.join(",") : "?") + " | máu " + (FIT ? FIT.hp_tier_adj.join(",") : "?"));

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

  // 7. Bản ghi CŨ (máu J202b): trần mới LỚN HƠN ⇒ giữ máu còn lại, chỉ nâng trần, KHÔNG hồi đầy.
  const now = GB.weekKey();
  const mk = (tier, h, hm) => ({ boss: { tier, hp: h, hpMax: hm, tierDmg: {}, week: now, day: GB.dayKey(),
    members: {}, dealt: 0, dayMembers: {}, kills: 0, tierAt: 0, rally: { day: "", until: 0, by: 0 }, pending: [] } });
  let err5 = null, o5 = null;
  try { o5 = GB.bossOf(mk(5, hp202b(5) - 123456, hp202b(5))); } catch (e) { err5 = e; }
  check(7, !err5 && o5 && o5.hp === hp202b(5) - 123456 && o5.hpMax === hp(5) && hp(5) > hp202b(5),
    "bản ghi CŨ bậc 5 (trần " + hp202b(5) + "): KHÔNG hồi máu (còn " + (o5 ? o5.hp : "?") + "), trần nâng lên " + hp(5)
    + ", không reset tiến độ" + (err5 ? " — LỖI " + err5.message : ""));

  // 8. Bậc giữa cũng không hồi máu; gọi bossOf nhiều lần KHÔNG đổi máu (không hồi dần).
  const one = mk(5, 1000, hp202b(5));
  GB.bossOf(one); const h1 = one.boss.hp, hm1 = one.boss.hpMax;
  GB.bossOf(one);
  check(8, one.boss.hp === h1 && one.boss.hpMax === hm1 && h1 === 1000,
    "gọi bossOf 2 lần: máu còn lại giữ nguyên " + h1 + "/" + hm1 + " (không hồi dần)");

  // 9. Vật lý ≈ phép (J195) — số đo ở real_gboss.json (10 đội thật, cùng lực chiến).
  let MR = null;
  try { MR = JSON.parse(fs.readFileSync(path.join(SIMD, "real_gboss.json"), "utf8")).magic_ratio; } catch (e) { /* thiếu */ }
  check(9, !!MR && MR.phys > 0 && MR.magic > 0 && MR.dev <= 0.3,
    "đội vật lý ≈ đội phép (lệch " + (MR ? Math.round(MR.dev * 100) : "?") + "% ≤ 30%, " + (MR ? MR.teams : 0) + " đội)");

  // 10. def/mp_def/atk/mp của 30 bậc lấy ĐÚNG hàm của server (không bảng chép tay lệch).
  check(10, rng(30).every((k) => Number(rec(k).def) === GB.defAt(k) && Number(rec(k).atk) > 0 && Number(rec(k).mp) > 0)
    && GB.hpParams().adj === GB.HP_TIER_ADJ,
    "30 bậc dùng đúng defAt + hpParams().adj = HP_TIER_ADJ (một nguồn số, không chép tay)");

  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  if (SIM && SIM.stop) SIM.stop();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết — " + e.message); console.log(e.stack); process.exit(1); });
