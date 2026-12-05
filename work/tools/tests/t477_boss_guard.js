"use strict";
// J477 — CỔNG BẢO VỆ SÁT THƯƠNG BOSS bằng ĐỘI THẬT của người chơi (chép prod 04/12: có Mu 10960, lính 10970, đội cắt
// máu tối đa nặng). Sinh ra sau ngày 04/12: J472 đổi cách đo, chỉ thử đội thường ⇒ đội Mu bị tính 2,3 tỷ; sửa số tay
// theo trung bình ⇒ trả thiếu. Test này CHẶN cả hai kiểu:
//  (A) đối chứng độc lập: máu boss mất (defLost — số Boss Guild/Huyết Nguyệt dùng) == tổng đòn trúng − hồi máu đếm
//      từng đòn (defHits/defHeal), mọi đội thật × 2 seed. Sai ⇒ FAIL.
//  (B) số VÀNG: defLost + recD (số Boss Liên server dùng) của từng đội/seed phải y hệt lần ghi trước. Đổi engine/
//      snapshot/cách đo làm đổi số ⇒ FAIL, kể cả khi (A) vẫn đúng. Cố ý đổi thì ghi lại:
//      T477_RECORD=1 T477_REASON="J… lý do" node work/tools/tests/t477_boss_guard.js   (lý do lưu vào file vàng)
// update.sh tự chạy test này khi commit sắp phát đụng engine/boss (cổng J477) — FAIL ⇒ không phát.
//   node work/tools/tests/t477_boss_guard.js
const path = require("path"), fs = require("fs");
const W = path.resolve(__dirname, "../..");
const SIM = require(W + "/server/battle/engine_node");
const GB = require(W + "/server/guild_boss");
const CSB = require(W + "/server/cs_boss");
const REPLAY = require(W + "/server/arena_replay");
const FIX = path.join(__dirname, "fixtures/t477_real_teams.json");
const GOLD = path.join(__dirname, "fixtures/t477_golden.json");
const SEEDS = [11, 22];

let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log("PASS  " + m); } else { fail++; console.log("FAIL  " + m + (d ? " — " + d : "")); } };
const M = (x) => (Number(x) / 1e6).toFixed(2) + "M";

const teams = JSON.parse(fs.readFileSync(FIX, "utf8")).teams;
const gold = fs.existsSync(GOLD) ? JSON.parse(fs.readFileSync(GOLD, "utf8")) : null;
const now = { reason: process.env.T477_REASON || "", at: new Date().toISOString(), rows: {} };
const warn = [];

for (const t of teams) {
  for (const seed of SEEDS) {
    const key = t.tag + " #" + seed;
    const pool = t.tier >= 10 ? 3e9 : 1e8;
    const r = SIM.simulate({ atk: t.atk, def: GB.teamFor(t.tier, pool), seed }, {});
    const rec = REPLAY.validRecord(r.fightData, seed, r.result);
    const recD = CSB.damageOf(rec, t.atk.length);
    const lost = Number(r.defLost), hits = Number(r.defHits), heal = Number(r.defHeal) || 0;
    ok(Number.isFinite(lost) && lost >= 0 && Number.isFinite(hits) && hits >= 0, key + ": engine trả defLost + defHits", JSON.stringify({ lost: r.defLost, hits: r.defHits }));
    ok(Math.abs(lost - (hits - heal)) <= Math.max(2, lost * 1e-6),
      key + ": máu mất " + M(lost) + " = tổng đòn " + M(hits) + (heal ? " − hồi " + M(heal) : "") + (r.defCut ? " (cắt máu " + M(r.defCut) + " đã loại)" : ""));
    if (lost > 1e5 && (recD < 0.85 * lost || recD > 1.15 * lost)) warn.push(key + ": số trên màn (Boss Liên server dùng) " + M(recD) + " vs máu mất thật " + M(lost) + " (" + (recD / lost).toFixed(2) + "×)");
    now.rows[key] = { defLost: lost, recD };
  }
}

if (process.env.T477_RECORD === "1") {
  if (!now.reason) { console.log("FAIL  T477_RECORD=1 cần T477_REASON=\"mã việc + lý do đổi số\""); process.exit(1); }
  now.history = ((gold && gold.history) || []).concat([{ at: now.at, reason: now.reason }]);
  fs.writeFileSync(GOLD, JSON.stringify(now, null, 1));
  console.log("ĐÃ GHI số vàng mới: " + GOLD + " — lý do: " + now.reason);
} else if (!gold) {
  ok(false, "chưa có số vàng " + path.basename(GOLD), "chạy T477_RECORD=1 T477_REASON=\"…\" một lần");
} else {
  for (const [k, v] of Object.entries(now.rows)) {
    const g = gold.rows[k];
    ok(g && g.defLost === v.defLost && g.recD === v.recD, k + ": số giống lần ghi vàng",
      g ? "vàng defLost " + M(g.defLost) + " recD " + M(g.recD) + " ⇒ nay " + M(v.defLost) + " / " + M(v.recD) + " — đổi cách đo/engine? kiểm MỌI chế độ boss rồi mới T477_RECORD" : "không có trong file vàng");
  }
}
if (warn.length) { console.log("CẢNH BÁO (đã biết, chưa sửa — Boss Liên server tính theo số trên màn):"); warn.forEach((w) => console.log("  ! " + w)); }
console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
