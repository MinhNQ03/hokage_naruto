// J298 — THOÁT GIỮA TRẬN PK KHÔNG ĐƯỢC "QUIT" SỚM (server chốt bằng mô phỏng của nó ⇒ khác trận đã xem).
//
// Sự cố 17/11 (người dùng báo): Lôi Đài — xem hết ván 1 và ván 2 đều THẮNG, bấm thoát ra thì kết quả
// thành THUA 3-0 và "xem lại" ra 3 trận khác. Nguyên nhân: client gặp cờ `server_settle:1` (hybrid T45d)
// khi thoát liền gửi `ArenaFightQuit` rồi thôi ⇒ server chốt NGAY bằng mô phỏng nền CỦA NÓ; còn báo cáo
// `ArenaFightReport` (kết quả + biên bản trận người chơi vừa xem) không bao giờ được gửi ⇒ lệch.
//
// Luật đúng (T61): mô phỏng nốt ván đang chạy + các ván còn lại bằng CHÍNH engine (cùng seed) rồi báo
// ArenaFightReport; server chốt theo báo cáo hợp lệ. Chỉ khi KHÔNG có biên bản để báo mới gửi Quit.
//
// Test này ghim CẤU TRÚC CODE CLIENT (không chạy được engine trong node): client chỉ còn đường "báo",
// không còn nhánh "serverSettle ⇒ Quit" — và 3 tệp vẫn qua cổng ES5 của engine native.
//
// Chạy: node work/tools/tests/t298_client_exit_report.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "../..");
const rd = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const CLIENT = "client/src";
const SHADOW = CLIENT + "/modules/Shadow/ShadowEmbattleView.js";
const CROSS = CLIENT + "/modules/crossPK/CrossPKEmbattleView.js";
const FIGHT = CLIENT + "/modules/battle/FightScene.js";

let pass = 0, fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? pass++ : fail++; };
// Vùng code từ `start` tới cuối hàm (dòng "    }," ở mức thụt 4 — mọi hàm trong object literal).
const fnBody = (src, start) => {
  const i = src.indexOf(start);
  if (i < 0) return "";
  const j = src.indexOf("\n    },", i + start.length);
  return src.slice(i, j < 0 ? undefined : j);
};
// Tìm LỜI GỌI thật, không tính chú thích có nhắc tên lệnh.
const quitCall = (s) => s.indexOf('sendPackage("ArenaFightQuit"');

// ============ (1) LÔI ĐÀI: finishAll báo trước, Quit chỉ là đường dự phòng ============
{
  const src = rd(SHADOW);
  const fn = fnBody(src, "finishAll: function");
  check(fn.length > 0, "(1) thấy ShadowArenaLocal.finishAll");
  const iReport = Math.max(fn.indexOf("this.report(m)"), fn.indexOf("self.report(m)"));   // J479: bước nền dùng self
  const iQuit = quitCall(fn);
  check(iReport >= 0, "(1) finishAll CÓ gọi this.report(m) (báo kết quả + biên bản)");
  check(!/if \(m\.serverSettle\) \{ try \{ Netty\.shared\(\)\.sendPackage\("ArenaFightQuit"/.test(fn),
    "(1) KHÔNG còn nhánh 'serverSettle ⇒ sendArenaQuit rồi return'");
  check(iQuit < 0 || iQuit > iReport, "(1) nếu còn Quit thì nằm SAU report (chỉ dự phòng khi không có biên bản)");
  check(/if \(!(this|self)\.report\(m\) && m\.serverSettle\)/.test(fn), "(1) Quit chỉ khi report() trả false (không có biên bản)");
  check(/return true;/.test(fnBody(src, "report: function")), "(1) report() trả true/false");
  // J302: mỗi ván Lôi Đài PHẢI đặt arenaFoeId để FightScene BẬT ghi biên bản (beginWithModle `!!bm.arenaFoeId`),
  // nếu không replay rỗng ⇒ server từ chối ArenaFightReport ⇒ lịch sử sai (xem lại ra trận khác).
  check(/bm\.arenaFoeId = match\.foeId;/.test(src), "(1) buildBm đặt bm.arenaFoeId = match.foeId (ghi biên bản mỗi ván)");
  // J303: best-of-3 dừng sớm — 2 ván đầu cùng thắng/thua (2-0/0-2) thì chốt ngay, 1-1 mới đánh ván 3.
  check(/decided: function\(m\)/.test(src), "(1) có helper decided(m) (best-of-3)");
  check(/if \(i === 1 && this\.decided\(m\)\)/.test(src), "(1) roundEnd dừng sớm sau ván 2 khi đã quyết định");
  check(/m\.wins\[i\] === 1 \? 1 : \(m\.wins\[i\] === 2 \? 2 : 0\)/.test(src), "(1) report gửi ván chưa đánh = 0 (không bịa ván 3)");
  check(!/simulateTail/.test(src), "(1) KHÔNG còn simulateTail (không mô phỏng ngầm ván 3)");
}

// ============ (2) LIÊN SERVER nhiều ván: cùng luật ============
{
  const src = rd(CROSS);
  const fn = fnBody(src, "finishAll: function");
  check(fn.length > 0, "(2) thấy CrossArenaLive.finishAll");
  const iReport = Math.max(fn.indexOf("this.report(m)"), fn.indexOf("self.report(m)"));   // J479: bước nền dùng self
  const iQuit = quitCall(fn);
  check(iReport >= 0, "(2) finishAll CÓ gọi this.report(m)");
  check(!/if \(m\.serverSettle\) \{ try \{ Netty\.shared\(\)\.sendPackage\("ArenaFightQuit"/.test(fn),
    "(2) KHÔNG còn nhánh 'serverSettle ⇒ Quit rồi return'");
  check(iQuit < 0 || iQuit > iReport, "(2) Quit (nếu còn) nằm SAU report");
  check(/if \(!(this|self)\.report\(m\) && m\.serverSettle\)/.test(fn), "(2) Quit chỉ khi report() thất bại");
}

// ============ (3) FightScene.finishArenaFight: không Quit sớm cho Lôi Đài / Liên server ============
{
  const src = rd(FIGHT);
  const fn = fnBody(src, "finishArenaFight: function");
  check(fn.length > 0, "(3) thấy FightScene.finishArenaFight");
  check(!/if \(sm && sm\.serverSettle\) this\.sendArenaQuit/.test(fn),
    "(3) KHÔNG còn 'if (sm && sm.serverSettle) sendArenaQuit' ở đầu hàm");
  const iDark = fn.indexOf("ShadowArenaLocal.finishAll");
  const iCross = fn.indexOf("CrossArenaLive.finishAll");
  const iQuit = fn.indexOf("sendArenaQuit(");
  check(iDark >= 0 && iCross >= 0, "(3) vẫn gọi ShadowArenaLocal.finishAll + CrossArenaLive.finishAll");
  check(iQuit > 0 && iQuit > iDark && iQuit > iCross, "(3) sendArenaQuit chỉ còn ở cuối (dự phòng 1 ván)");
  check(/if \(!bm\.arenaSettled\) this\.sendArenaQuit\(bm, bm\.arenaFoeId\)/.test(fn),
    "(3) 1 ván (Đấu trường/Liên server 1v1): báo trước, chỉ Quit khi KHÔNG báo được");
  check(/if \(sceneExit && bm && \(\(bm\.darkArenaMatch && bm\.darkLeft\) \|\| \(bm\.crossArenaMatch && bm\.crossLeft\)\)\) return;/.test(fn),
    "(3) cảnh bị HỦY để mở ván kế (darkLeft/crossLeft + sceneExit) ⇒ KHÔNG chốt (không đứng hình ván sau)");
  check(/finishArenaFight\(true\)/.test(src), "(3) FightScene.onExit truyền sceneExit=true");
  check(/finishArenaFight: function\(sceneExit\)/.test(src), "(3) finishArenaFight nhận cờ sceneExit");
}

// ============ (4) 3 tệp vẫn qua cổng ES5 (engine native iOS/Android) ============
{
  const files = [SHADOW, CROSS, FIGHT].map((r) => path.join(ROOT, r));
  let ok = true, out = "";
  try {
    out = execFileSync(process.execPath, [path.join(ROOT, "tools/hotfix/es5_check.js")].concat(files), { encoding: "utf8" });
  } catch (e) { ok = false; out = String((e && (e.stdout || e.message)) || e); }
  check(ok && /ES5: OK/.test(out), "(4) 3 tệp sửa vẫn ES5 (engine native chạy được)");
}

console.log("\n t298: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
