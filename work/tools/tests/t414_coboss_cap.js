// J414 — Huyết Nguyệt: trần 5 trận THẮNG nhận thưởng/ngày, chìa vàng theo mức, quà theo hệ số mức,
// chìa sắt thư hạng Boss Liên, cờ cc_immune chỉ từ mức 7. Thuần (không DB).
//   MOCK_PORT=$((19300+RANDOM%500)) node work/tools/tests/t414_coboss_cap.js
"use strict";
const path = require("path");
const fs = require("fs");
const ROOT = path.join(__dirname, "../..");
const S = require(path.join(ROOT, "server/state"));
const CB = require(path.join(ROOT, "server/coboss"));
const CS = require(path.join(ROOT, "server/cs_boss"));
const TUNE = require(path.join(ROOT, "server/tunables"));
const T = (k) => Number(TUNE.get("coboss." + k));
let passes = 0, fails = 0;
const check = (ok, msg, d) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (d === undefined ? "" : " — " + d)); if (ok) passes += 1; else fails += 1; };
const mk = (pid, o) => ({ player: { id: pid }, attr: { team_lv: 50, team_name: "p" + pid }, items: Object.assign({}, o.items), misc: { dayCounts: Object.assign({}, o.dc) }, heroes: {} });

// (1) trần
const CAP = T("reward_daily_cap");   // J431: mặc định 25 (trước 15)
check(CAP === 25, "1) reward_daily_cap mặc định 25 (J431)", CAP);
const tu = (o) => CB.turnsOfState(mk(1, o));
check(tu({ dc: { coboss_rwin: CAP - 1 }, items: {} }).rewardLeft === 1, "2) CAP-1 trận thắng ⇒ còn 1");
check(tu({ dc: { coboss_rwin: CAP }, items: {} }).rewardLeft === 0, "3) CAP trận thắng ⇒ hết trần");
check(tu({ dc: { coboss_reward: 5 }, items: { 10410: 9 } }).rewardLeft === CAP, "4) THUA (đã tốn 5 lượt thưởng, 0 thắng) KHÔNG dùng trần");
check(tu({ dc: { coboss_rwin: CAP, coboss_reward: 3 }, items: { 10410: 9 } }).rewardLeft === 0 && tu({ dc: { coboss_rwin: CAP, coboss_reward: 3 }, items: { 10410: 9 } }).bag === 9, "5) free + túi đều tính: còn chìa túi mà đủ 15 thắng vẫn hết trần; chìa giữ nguyên");
const hp = tu({ dc: { coboss_rwin: CAP }, items: {} });
check(hp.help > 0, "6) hết trần vẫn còn lượt Trợ giúp", hp.help);
// prepare: đủ 5 thắng + hết Trợ giúp ⇒ từ chối đúng câu; đủ 5 thắng còn Trợ giúp ⇒ KHÔNG bị chặn (vào chế độ trợ giúp)
const tryP = (pid, dc) => {
  S.registerOnline(mk(pid, { dc, items: { 10410: 5 } }));
  const mem = [{ pid, name: "A", heroes: [1], ready: true }, { pid: pid + 1, name: "B", heroes: [1], ready: true }];
  S.registerOnline(mk(pid + 1, { dc: {}, items: { 10410: 5 } }));
  try { return JSON.stringify(CB._prepare({ sid: 1, code: "ZZ", diff: 1, members: mem, version: 0 }, "t414") || {}); } catch (e) { return "EXC " + e.message; }
};
const rCap = tryP(990001, { coboss_rwin: CAP, coboss_help: 999 });
check(new RegExp("Hôm nay đã đủ " + CAP + " trận thắng nhận thưởng — vẫn có thể Trợ giúp").test(rCap), "7) bắt đầu trận thưởng sau 15 thắng (hết Trợ giúp) ⇒ bị từ chối đúng câu", rCap.slice(0, 160));
const rHelp = tryP(990011, { coboss_rwin: CAP });
check(!/Hôm nay đã đủ/.test(rHelp) && !/Hết chìa/.test(rHelp), "7b) đủ 5 thắng nhưng còn Trợ giúp ⇒ không bị chặn", rHelp.slice(0, 100));
const rOk = tryP(990021, { coboss_rwin: 4, coboss_reward: 4 });
check(!/Hôm nay đã đủ/.test(rOk), "7c) mới 4 thắng ⇒ trận thưởng thứ 5 vẫn được", rOk.slice(0, 100));
const srcCb = fs.readFileSync(path.join(ROOT, "server/coboss.js"), "utf8");
check(/if \(job\.win\) for \(const r of rows\) if \(r\.mode === "reward" && r\.reason !== "low_share"/.test(srcCb), "8) đếm thắng chỉ khi job.win + chế độ thưởng + không low_share (thua không đếm)");

// (2) chìa vàng + quà theo mức
const gk = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => CB.goldKeys(d));
check(gk.join(",") === "0,0,1,1,2,2,3,3,4", "9) chìa vàng mức 1..9 = 0,0,1,1,2,2,3,3,4", gk.join(","));
const rv = (d) => CB.rewardView(d);
for (const f of ["gold", "stone", "rose"]) {
  let inc = true; for (let d = 6; d <= 9; d += 1) if (!(rv(d)[f] > rv(d - 1)[f])) inc = false;
  check(inc, "10) " + f + " tăng nghiêm ngặt mức 5→9", [5, 6, 7, 8, 9].map((d) => rv(d)[f]).join("<"));
}
check([1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => T("reward_factor_" + d)).join(",") === "1,2,3,4,5,6.5,8,10,12.5", "11) reward_factor_1..9 mặc định");
const bc = (d) => CB.baseCells(d, true).filter((c) => c.item_id === 10430).reduce((a, c) => a + c.amount, 0);
check(bc(8) === 3 && bc(9) === 4 && bc(1) === 0, "12) baseCells thắng: Chìa vàng 10430 theo mức", [1, 8, 9].map(bc).join("/"));

// (3) chìa sắt thư hạng
const ik = (r) => CS.ironKeys(r);
check([1, 2, 3, 4, 10, 11, 20, 150].map(ik).join(",") === "10,8,6,5,4,3,3,1", "13) chìa sắt hạng (bảng cũ J417): 10,8,6,5,4,3,3,1", [1, 2, 3, 4, 10, 11, 20, 150].map(ik).join(","));
check(/10/.test(CS.ironKeyText()) && !/: 0/.test(CS.ironKeyText()), "14) rule text cs_boss_iron_keys khớp bảng", CS.ironKeyText());

// (4) cc_immune
const NOW = Math.floor(Date.now() / 1000);
let okFlag = true, det = [];
for (let d = 1; d <= 9; d += 1) {
  const team = CB.bossTeam(d, NOW);
  const all = team.length > 0 && team.every((u) => u.cc_immune === 1), none = team.every((u) => u.cc_immune === undefined);
  det.push(d + ":" + (all ? "Y" : none ? "n" : "?"));
  if (d >= 7 ? !all : !none) okFlag = false;
}
check(okFlag, "15) cc_immune chỉ có ở mức ≥ 7 (mọi đơn vị)", det.join(" "));
console.log("TỔNG: " + passes + " PASS, " + fails + " FAIL");
process.exit(fails ? 1 : 0);
