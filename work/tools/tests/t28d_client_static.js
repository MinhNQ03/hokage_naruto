// T28d (J109) — kiểm TĨNH nhánh CLIENT chạy trận Liên server: chỉ đọc tệp, không cần đăng nhập/chơi game.
//  1. Reply có `local_fight` (server/cross_arena.js hàm `fight` — T28c) ⇒ CrossPKEmbattleView (1v1) và
//     CrossShadowEmbattleView (7v7) phải rẽ nhánh dựng trận local, KHÔNG chỉ phát lại `fightData1`.
//  2. Nhánh mới phải báo kết quả bằng đúng lệnh server chờ: `ArenaFightReport` (handlers/zzz_dark_arena.js
//     hàm ArenaFightReport → CROSS.report). Đối chứng ÂM: KHÔNG được báo bằng lệnh khác.
//  3. Giữ nhánh phát lại cũ (`fightData1` / `fightDataN`) cho server CÓ replay.
//  4. 7v7 nhiều ván phải có hook trong FightScene (roundEnd + finishAll của CrossArenaLive).
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t28d_client_static.js
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log("PASS " + name + (detail ? " — " + detail : "")); }
  else { fail++; console.log("FAIL " + name + (detail ? " — " + detail : "")); }
}

const pk = read("client/src/modules/crossPK/CrossPKEmbattleView.js");
const shadow = read("client/src/modules/crossShadow/CrossShadowEmbattleView.js");
const fight = read("client/src/modules/battle/FightScene.js");

// ---- 1. 1v1: có nhánh local_fight, dùng đúng hàm dựng trận, vẫn giữ nhánh replay ----
check("1v1 CrossPKEmbattleView có nhánh `data.data.local_fight`", /data\.data\.local_fight/.test(pk));
check("1v1 gọi CrossArenaLive.start(..., 1) — đúng 1 ván", /CrossArenaLive\.start\(this,\s*data\.data,\s*1\)/.test(pk));
check("1v1 GIỮ nhánh phát lại fightData1 (server có replay)", /var records = \[data\.data\.fightData1\]/.test(pk));
check("1v1 dựng đội thủ từ bản ghi server (parseHeros + def_heros)", /parseHeros/.test(pk) && /def_heros/.test(pk));

// ---- 2. 7v7: có nhánh local_fight + số ván lấy từ reply team_num ----
check("7v7 CrossShadowEmbattleView có nhánh `local_fight`", /data\.data\.local_fight/.test(shadow));
check("7v7 gọi CrossArenaLive.start(..., team_num)", /CrossArenaLive\.start\(this,\s*data\.data,\s*Number\(data\.data\.team_num\)/.test(shadow));
check("7v7 GIỮ nhánh phát lại fightDataN (server có replay)", /\["fightData"\+\(n\+1\)\]/.test(shadow));

// ---- 3. Lệnh báo cáo: ArenaFightReport (đúng lệnh server chờ) ----
const pkgCalls = (pk.match(/sendPackage\("([A-Za-z0-9_]+)"/g) || []).map((s) => s.replace(/.*"([^"]+)"/, "$1"));
check("CrossArenaLive báo đúng lệnh `ArenaFightReport`", pkgCalls.indexOf("ArenaFightReport") >= 0, "lệnh gửi: " + pkgCalls.join(","));
check("ĐỐI CHỨNG ÂM: không báo bằng lệnh DarkArena/Cross khác", pkgCalls.every((c) => c === "ArenaFightReport" || c === "ArenaFightQuit" || c === "CrossSetArenaLineup" || c === "CrossArenaFight" || c === "CrossDarkArenaFight" || c === "CrossSetDarkArenaLineup"), "lệnh gửi: " + pkgCalls.join(","));

// ---- 4. Hook FightScene cho 7v7 nhiều ván ----
check("FightScene.onBattleEnd có hook CrossArenaLive.roundEnd", /CrossArenaLive\.roundEnd\(bm, crossLayer\)/.test(fight));
check("FightScene.finishArenaFight có hook CrossArenaLive.finishAll (thoát giữa trận vẫn tính)", /CrossArenaLive\.finishAll\(bm, this\)/.test(fight));
check("Hook 7v7 chỉ chạy khi bm.crossArenaMatch (không đổi Đấu trường/Lôi Đài)", /bm\.crossArenaMatch && typeof CrossArenaLive !== "undefined"/.test(fight));

// ---- 5. 7v7: luật "đạt 4 ván thắng trước" (vn.json CS_ShadowExplain_rule điều 4) ----
check("7v7 dừng khi một bên đủ số ván cần thắng (needed = ⌊N/2⌋+1)", /needed: Math\.floor\(n \/ 2\) \+ 1/.test(pk));
check("7v7 gom kết quả từng ván (wins/replays) trước khi báo", /m\.wins\[i\] = bm\.result \? 1 : 2/.test(pk));
// FightScene chỉ BẬT GHI biên bản khi bm.arenaFoeId (beginWithModle(..., !!bm.arenaFoeId)) ⇒ ván 7v7
// phải mang arenaFoeId, nếu không replay rỗng và report() từ chối báo (đã gặp: wins đủ 4 mà không có
// dòng lịch sử nào). Đối chứng: dòng gán nằm trong nhánh nhiều ván, cạnh bm.crossArenaMatch.
check("7v7 bật ghi biên bản (bm.arenaFoeId + arenaSeed) cho từng ván", /bm\.crossArenaMatch = match;[\s\S]{0,400}bm\.arenaFoeId = match\.foeId;/.test(pk));
check("7v7 đánh dấu arenaSettled để không báo trùng đường Đấu trường", /bm\.arenaSettled = true;/.test(pk));

console.log(`\nT28D CLIENT STATIC: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
