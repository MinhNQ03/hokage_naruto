// J475b: defLost (J472) KHÔNG được đếm phần máu boss bị cắt do hiệu ứng "máu tối đa −%" (SKILLEFFECT_MAXHP, vd Mu 10600
// −32%). Trước bản vá: id25 s1 04/12 một trận Boss Guild bậc 12 ghi 1,57 tỷ trong khi sát thương thật ~10 triệu.
//   node work/tools/tests/t475b_deflost_maxhp.js        (T475B_OLD=1 ⇒ đối chứng: kỳ vọng FAIL trên công thức cũ)
const path = require("path"), SV = path.join(__dirname, "../../server");
const GB = require(SV + "/guild_boss"), SIM = require(SV + "/battle/pool");
const CSB = require(SV + "/cs_boss"), REPLAY = require(SV + "/arena_replay");
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
(async () => {
  // Đội thật (chỉ chỉ số ninja, không tên) có Mu 10600 + Oonoki 10430 + Toneri 10710 — Mu NPC không kích hoạt hiệu ứng.
  const atk = require(path.join(__dirname, "fixtures/t475b_mu_team.json"));
  for (const pool of [3.03e9, 3.41e9]) for (const seed of [11, 22]) {
    const r = await SIM.simulate({ atk, def: GB.teamFor(12, pool), seed }, {});
    let rec = ""; try { rec = REPLAY.validRecord(r.fightData, seed, !!r.result) || ""; } catch (e) {}
    const d = CSB.damageOf(rec, atk.length);
    ok(!r.result && d > 1e6 && Number.isFinite(r.defLost) && r.defLost <= d * 1.3 && r.defLost >= d * 0.7,
      "bậc 12 máu " + (pool / 1e9).toFixed(2) + " tỷ seed " + seed + ": defLost " + r.defLost + " ≈ sát thương thật " + d + " (không đếm máu bị cắt)");
  }
  console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL ngoại lệ " + e.message); process.exit(1); });
