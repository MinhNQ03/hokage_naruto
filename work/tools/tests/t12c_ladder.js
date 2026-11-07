// T12c — BẤT BIẾN của BẢNG XẾP HẠNG ĐẤU TRƯỜNG (work/server/arena_ladder.js).
//
// Đây là lõi mà màn BXH (`PkRankView` ← `ArenaRank` → `rowAt`) và 5 ô đối thủ (`MatchFighters`)
// cùng đọc, nên hai lỗi người chơi thấy ngay nếu lõi sai là:
//   · **hai dòng CÙNG một hạng** (2 người giữ hạng 1) — `byRank`/`rankOf` lệch nhau;
//   · **mất hạng** sau khi đổi chỗ (người thắng hoặc người thủ biến khỏi bảng), hoặc hạng ra ngoài
//     1..MAX_RANK / về 0 (client vẽ ảnh `pvp_panel_0.png` không có ⇒ bảng trắng, đúng lỗi T12c đã sửa);
//   · `matchRanks` trả về chính hạng của mình, trùng hạng, hoặc rỗng ⇒ PkView vẽ thiếu ô.
// Test thuần RAM (không mock, không DB): `save()` bỏ qua khi store chưa `ensureLoaded`, nên chạy được
// offline và không ảnh hưởng job khác.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t12c_ladder.js
const path = require("path");
const L = require(path.join(__dirname, "../../server/arena_ladder"));
const STORE = require(path.join(__dirname, "../../server/server_store"));

let pass = 0, fail = 0;
const check = (cond, name, detail) => {
  console.log((cond ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (cond) pass += 1; else fail += 1;
};

// Kho RiÊNG của test: thay object bảng hạng của server 1 bằng kho rỗng (không đụng state khác) và
// làm trống chỉ mục `rankOf` (bag() dựng lại từ byRank).
const SID = 987001;
function reset() {
  const s = STORE.forServer(SID);
  s.arenaLadder = { byRank: {}, cards: {} };
  return L.bag(SID);
}

// Bất biến: mỗi pid giữ ≤ 1 hạng; mỗi hạng có ≤ 1 pid; hạng trong 1..MAX; byRank khớp rankOf.
function invariants(tag) {
  const b = L.bag(SID);
  const bad = [];
  const ranks = Object.keys(b.byRank).map(Number);
  const pids = Object.values(b.byRank).map(Number);
  for (const r of ranks) {
    if (!(r >= 1 && r <= L.MAX_RANK)) bad.push("hạng ngoài 1.." + L.MAX_RANK + ": " + r);
    if (!(Number(b.byRank[r]) > 0)) bad.push("hạng " + r + " có pid không hợp lệ");
  }
  if (new Set(ranks).size !== ranks.length) bad.push("trùng hạng");
  if (new Set(pids).size !== pids.length) bad.push("một pid giữ nhiều hạng: " +
    JSON.stringify(pids.filter((p, i) => pids.indexOf(p) !== i)));
  for (const [pid, r] of Object.entries(b.rankOf)) {
    if (Number(b.byRank[Number(r)]) !== Number(pid)) bad.push("rankOf lệch byRank cho pid " + pid);
  }
  for (const [r, pid] of Object.entries(b.byRank)) {
    if (Number(b.rankOf[Number(pid)]) !== Number(r)) bad.push("byRank lệch rankOf cho hạng " + r);
  }
  return { ok: bad.length === 0, bad: bad.slice(0, 4), tag };
}

// ------------------------------------------------------------------ 1. cấp hạng ban đầu
reset();
const N = 120;
const granted = [];
for (let i = 1; i <= N; i++) granted.push(L.ensureRank(i, SID));
let inv = invariants("sau 120 ensureRank");
check(granted.every((r) => r >= L.START_MIN && r <= L.START_MAX),
  "ensureRank cấp hạng trong [" + L.START_MIN + "," + L.START_MAX + "]",
  "min=" + Math.min(...granted) + " max=" + Math.max(...granted));
check(new Set(granted).size === N, "120 nhân vật nhận 120 hạng KHÁC nhau (không đè lên nhau)",
  "trùng=" + (N - new Set(granted).size));
check(inv.ok, "bất biến bảng hạng sau khi cấp hạng", JSON.stringify(inv.bad));
check(L.ensureRank(1, SID) === granted[0], "ensureRank gọi lại trả ĐÚNG hạng cũ (không cấp thêm hạng)");
check(granted.every((r) => L.holder(r, SID) > 0) && L.rankOf(1, SID) === granted[0],
  "holder(hạng) và rankOf(pid) đọc lại khớp");

// ------------------------------------------------------------------ 2. thắng ⇒ ĐỔI CHỖ, thua/hạng thấp hơn ⇒ không đổi
reset();
L.setRank(11, 300, SID);
L.setRank(22, 100, SID);
const rec = L.swapWin(11, 100, SID);   // pid 11 (hạng 300, số lớn = hạng thấp) thắng người hạng 100
check(!!rec && L.rankOf(11, SID) === 100 && L.rankOf(22, SID) === 300,
  "swapWin: thắng người hạng cao hơn ⇒ ĐỔI CHỖ (11: 300→100, 22: 100→300)",
  JSON.stringify({ a: L.rankOf(11, SID), b: L.rankOf(22, SID) }));
check(invariants("sau swapWin").ok, "bất biến sau swapWin", JSON.stringify(invariants("x").bad));
L.unswap(rec, SID);
check(L.rankOf(11, SID) === 300 && L.rankOf(22, SID) === 100,
  "unswap hoàn lại ĐÚNG hai hạng (client báo kết quả khác)",
  JSON.stringify({ a: L.rankOf(11, SID), b: L.rankOf(22, SID) }));
check(L.swapWin(22, 300, SID) === null,
  "swapWin từ chối khi hạng mình CAO hơn hạng đối thủ (không đổi chỗ ngược)");
check(L.swapWin(999, 100, SID) === null, "swapWin từ chối người chưa có hạng");
check(invariants("sau các lần từ chối").ok, "bảng hạng vẫn sạch sau các lần bị từ chối",
  JSON.stringify(invariants("x").bad));

// ------------------------------------------------------------------ 3. đổi chỗ với NPC (hạng trống)
reset();
L.setRank(33, 500, SID);
const rec2 = L.swapWin(33, 200, SID);  // hạng 200 là NPC (chưa ai giữ)
check(!!rec2 && rec2.foePid === 0 && L.rankOf(33, SID) === 200 && L.holder(500, SID) === 0,
  "thắng NPC: mình sang hạng 200, chỗ cũ 500 TRỞ LẠI thành NPC (không giữ pid ma)",
  JSON.stringify({ mine: L.rankOf(33, SID), old: L.holder(500, SID) }));

// ------------------------------------------------------------------ 4. setRank: chuyển hạng, bỏ hạng, hạng rác
reset();
L.setRank(44, 700, SID);
const refused = L.setRank(55, 700, SID);   // hạng đã có chủ ⇒ setRank TỪ CHỐI (đổi chỗ là việc của swapWin)
check(refused === 0 && L.rankOf(44, SID) === 700 && L.rankOf(55, SID) === 0 && L.holder(700, SID) === 44,
  "setRank vào hạng NGƯỜI KHÁC đang giữ bị từ chối: người cũ giữ hạng, không 2 người 1 hạng",
  JSON.stringify({ refused, old: L.rankOf(44, SID), now: L.rankOf(55, SID) }));
check(invariants("sau setRank trùng").ok, "bất biến sau khi 2 người tranh cùng hạng",
  JSON.stringify(invariants("x").bad));
L.setRank(44, 0, SID);
check(L.rankOf(44, SID) === 0 && L.holder(700, SID) === 0, "setRank(pid, 0) bỏ hạng hoàn toàn");
L.setRank(66, L.MAX_RANK + 5, SID);
check(L.rankOf(66, SID) === 0 && L.holder(L.MAX_RANK + 5, SID) === 0,
  "setRank với hạng > MAX_RANK KHÔNG ghi vào bảng (không sinh hạng rác cho BXH)");
L.setRank(77, -3, SID);
check(L.rankOf(77, SID) === 0, "setRank với hạng âm KHÔNG ghi vào bảng");
check(invariants("sau setRank rác").ok, "bất biến sau setRank rác", JSON.stringify(invariants("x").bad));

// ------------------------------------------------------------------ 5. dải khởi đầu KÍN ⇒ cấp hạng kế tiếp sau START_MAX
reset();
const span = L.START_MAX - L.START_MIN + 1;
for (let r = L.START_MIN; r <= L.START_MAX; r++) L.setRank(100000 + r, r, SID);
const overflow = L.ensureRank(424242, SID);
check(overflow > L.START_MAX && overflow <= L.MAX_RANK,
  "dải " + L.START_MIN + ".." + L.START_MAX + " kín ⇒ người mới nhận hạng > START_MAX (" + overflow + ")");
check(invariants("sau khi dải kín").ok, "bất biến khi dải khởi đầu kín", JSON.stringify(invariants("x").bad));

// ------------------------------------------------------------------ 6. matchRanks: 5 ô đối thủ hợp lệ
reset();
function checkMatches(myRank, label) {
  const out = L.matchRanks(myRank);
  const band = new Set(L.rankBand(myRank));
  // #167 (J97): dải là MỘT NỬA hạng ⇒ hạng 3 chỉ có 2 hạng cao hơn (1, 2).
  // J99: TOP 4 thấy cả 3 hạng còn lại của {1,2,3,4} (gồm cả hạng THẤP hơn mình) ⇒ hạng 1/2/3/4 trả
  // đúng 3 ô (trước đây hạng 1 lấy 5 hạng ngay dưới, hạng 3 chỉ 2 ô); hạng ≥ 5 = min(5, số hạng dải).
  const want = myRank >= 1 && myRank <= 4 ? 3 : Math.min(5, band.size);
  const bad = [];
  if (out.length !== want) bad.push("không phải " + want + " ô: " + out.length);
  if (out.includes(myRank)) bad.push("có chính hạng mình");
  if (new Set(out).size !== out.length) bad.push("trùng hạng");
  if (out.some((r) => !(r >= 1 && r <= L.MAX_RANK))) bad.push("hạng ngoài 1..MAX");
  if (out.some((r) => !band.has(r))) bad.push("có hạng NGOÀI dải");
  check(bad.length === 0, "matchRanks(" + myRank + ") " + label + ": " + want + " hạng khác nhau, khác mình, trong 1..MAX",
    bad.length ? bad.join("; ") + " " + JSON.stringify(out) : JSON.stringify(out));
}
checkMatches(1, "hạng 1 (đỉnh bảng: 2,3,4)");
checkMatches(3, "hạng 3 (top 4: 1,2,4)");
checkMatches(4, "hạng 4 (top 4: 1,2,3)");
checkMatches(6, "hạng 6 (biên top 6)");
checkMatches(2000, "hạng 2000 (đầu dải khởi đầu)");
checkMatches(L.START_MAX, "hạng " + L.START_MAX);
checkMatches(L.MAX_RANK, "hạng cuối bảng");
check(L.matchRanks(0).length === 0, "người CHƯA có hạng ⇒ không có ô đối thủ (không bịa hạng)");

// ------------------------------------------------------------------ 7. dữ liệu lưu bị hỏng ⇒ chuẩn hoá, không ném
const bagNow = L.bag(SID);
bagNow.byRank["abc"] = "xyz";      // rác: hạng không phải số, pid không phải số
bagNow.byRank[-5] = 12;            // hạng âm
bagNow.byRank[L.MAX_RANK + 1] = 13;// hạng vượt trần
const rows = [];
for (let r = 1; r <= 8; r++) rows.push(L.at(r, SID));
check(rows.every((x) => x && (x.real ? x.pid > 0 : Number(x.row.rank) === undefined || x.row.rank >= 1)),
  "at(hạng) với byRank có rác vẫn trả dòng dùng được (không ném, không trả undefined)", "");

console.log("\n== t12c_ladder: " + pass + " PASS, " + fail + " FAIL ==");
process.exit(fail ? 1 : 0);
