"use strict";
// J391 — dòng lịch sử Liên server 7v7 phải có ĐỦ 7 ván (is_atk_win_N + atk_heros_N/def_heros_N JSON) — trước cố định
// 3 cột Lôi Đài ⇒ CrossNotesView không dựng ván nào ⇒ màn Lịch sử trống (đen). Lôi Đài 3 ván giữ nguyên dạng.
const path = require("path");
const M = require(path.join(__dirname, "../../server/arena_match.js"));
let pass = 0, fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? pass++ : fail++; };
const team = (id) => JSON.stringify([{ hero_id: id, lv: 50, quality: 10, beast: 0, bagate_level: 0 }]);
const st = () => ({ arena: {}, misc: {} });
const rc = (kind, n) => ({ kind, atk: { fighter_id: 1, player_name: "A", player_lv: 9, icon: 1, heros: Array.from({ length: n }, (_, i) => team(10010 + i * 10)) },
  foe: { fighter_id: 2, player_name: "B", player_lv: 8, icon: 2, heros: Array.from({ length: n }, (_, i) => team(10190)) } });
// 7v7: thắng 4-1, 2 ván cuối không đánh (0)
let s = st(); let r = M.note(s, rc("crossDark", 7), true, 5, 0, true, [1, 2, 1, 1, 1, 0, 0]);
check(r && [1, 2, 3, 4, 5, 6, 7].every((i) => ("is_atk_win_" + i) in r), "7v7: đủ cột is_atk_win_1..7");
check(JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((i) => r["is_atk_win_" + i])) === "[1,2,1,1,1,0,0]", "7v7: kết quả từng ván đúng (ván không đánh = 0)");
check([1, 2, 3, 4, 5, 6, 7].every((i) => JSON.parse(r["atk_heros_" + i])[0].hero_id === 10010 + (i - 1) * 10 && JSON.parse(r["def_heros_" + i])[0].hero_id === 10190), "7v7: atk/def_heros_N là JSON đúng đội từng ván");
// mô phỏng CrossNotesView: số ván hiện = cột có is_atk_win khác 0 và khác 3
const shown = [1, 2, 3, 4, 5, 6, 7].filter((i) => r["is_atk_win_" + i] && r["is_atk_win_" + i] != 3).length;
check(shown === 5, "7v7: màn Lịch sử dựng 5 ván (trước: 0 ván ⇒ trống)");
// client cũ (chỉ biết kết quả chung) ⇒ ít nhất 1 ván
s = st(); r = M.note(s, rc("crossDark", 7), false, 0, 0, true, [2]);
check(r.is_atk_win_1 === 2 && r.atk_heros_1 !== "[]", "7v7 client cũ: vẫn có ván 1 để xem");
// Lôi Đài: đúng 3 cột như cũ
s = st(); r = M.note(s, rc("dark", 3), true, 1, 0, true, [1, 1, 0]);
check(!("is_atk_win_4" in r) && r.is_atk_win_1 === 1 && r.is_atk_win_3 === 0 && JSON.parse(r.atk_heros_2)[0].hero_id === 10020, "Lôi Đài: giữ 3 cột, ván 3 không đánh = 0");
s = st(); r = M.note(s, { kind: "dark", atk: {}, foe: {} }, false, 0, 0, true, null);
check(r.atk_heros_1 === "[]" && r.is_atk_win_2 === 0 && !("is_atk_win_4" in r), "Lôi Đài thiếu dữ liệu: mặc định '[]' + 0 như cũ");
console.log("t391_cross_history: " + pass + " PASS, " + fail + " FAIL");
process.exit(fail ? 1 : 0);
