// MẪU kịch bản kiểm mới (≤ 35 dòng) — copy thành <tên>.js rồi sửa 3 chỗ TODO.
//   node work/tools/click/scenarios/<tên>.js --fresh --shots work/tools/reports/T27/shots
// Khung: common.prepare (fixture dựng tài khoản + Chrome vào ĐÚNG nhân vật) → open.js mở màn → bấm như
// người chơi → kiểm bằng nhãn màn / lệnh client gửi / reply server → PASS/FAIL + ảnh.
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const { c, acc, shots, result } = await common.prepare({
    name: "ten_kich_ban",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8 },   // TODO hồ sơ tối thiểu màn cần kiểm
  });

  const opened = await openMod.open(c, "home", {});             // TODO màn cần kiểm (open.js --screen …)
  result.check("mở màn cần kiểm", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }

  await lib.hookReplies(c);                                     // reply server: lib.repliesTake(c)
  // Bấm NHƯ NGƯỜI CHƠI. Nút ẢNH không nhãn: act.clickMember(c, "_btn_gold") (xem act.js --members).
  const r = await act.click(c, "Khiêu chiến", { wait: 1500, shot: path.join(shots, "buoc_1.png") });
  result.check("bấm được nút", r.ok && r.reaction !== "dead", r.reaction || r.why);
  result.check("có lệnh gửi server", (r.cmds || []).length > 0, JSON.stringify(r.cmds));
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
