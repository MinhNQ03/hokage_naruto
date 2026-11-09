// T12e — Đấu trường, loại lỗi "danh sách hiện đối thủ nhưng bấm đánh báo 20003 Chưa tìm thấy đối thủ".
// Nguyên nhân (state_audit đỏ khi chạy regress song song): người giữ một hạng mà KHÔNG có thẻ đội thủ
// (được cấp hạng qua MatchFighters/ArenaRank, chưa từng gọi ArenaInfo, rồi offline) ⇒ rowAt vẽ NPC
// 900000+hạng ở danh sách người khác, còn ArenaFight lại từ chối NPC đó vì "hạng đã có người giữ".
// Luật: MỌI fighter_id MatchFighters/ArenaRank trả ra phải được ArenaFight chấp nhận; có hạng ⇒ có thẻ.
//
// LUẬT ĐẤU TRƯỜNG HIỆN TẠI (#116/#117, server/arena_match.js — KHÔNG đổi ở test này): ArenaFight chỉ MỞ
// trận (local_fight + đội thủ + seed, tiêu 1 lượt, chỉ nhận đối thủ ĐANG hiện ở MatchFighters/ArenaRank/
// PlayerArenaInfo); hạng/lịch sử chỉ được áp khi client báo kết quả THẬT ở ArenaFightReport
// [fighter_id, isWin, seed, biên bản] ⇒ test phải đánh RỒI báo, không còn đọc kết quả ngay từ ArenaFight.
// Chạy trong tiến trình (không cần mock / DB): node work/tools/tests/t12e_arena_foe_fightable.js
process.env.MOCK_TEST = "1"; // T45: tham số thứ 6 "WIN" ép kết quả (chỉ MOCK_TEST)
const path = require("path");
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const LADDER = require(path.join(SERVER, "arena_ladder"));
const persist = require(path.join(SERVER, "db/persist"));
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

let pass = 0, fail = 0;
function check(ok, name, detail) {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (ok) pass += 1; else fail += 1;
}
const call = (cmd, params) => handlers[cmd](params || []);
const isErr = (r) => !!(r && r.error);
const errCode = (r) => (r && r.error && r.error.code) || 0;
// MatchFighters trả OBJECT khoá theo hạng (PkView.js:97-100) ⇒ đối thủ là các giá trị.
const rowsOf = (reply) => Object.keys(reply || {}).map((k) => reply[k]).filter((row) => row && row.fighter_id);
// Một lượt thử = còn lượt + không đang chờ (fight_count là số lượt ĐÃ dùng, PkView.js:124-131).
function newTurn() {
  S.arena.fight_count = 0;
  const m = S.getState().misc;
  if (m && m.chargesCd) m.chargesCd.arena = 0;
}

const A = 71001, B = 71002, C = 71003;
const B_RANK = 105;                          // matchRanks(105): step 4 × 5 = 20 ⇒ dải 85..104
const A_RANK = 85;                           // đáy dải trên: hạng A giữ nằm trong vùng bốc của B

// A có hạng nhưng KHÔNG có thẻ (dữ liệu cũ / chỉ được cấp hạng) và đang offline.
LADDER.setRank(A, A_RANK);
check(!LADDER.cardOf(A) && !S.onlineState(A), "dựng tình huống: A giữ hạng " + A_RANK + ", offline, chưa có thẻ đội thủ");

// ---- 1. dữ liệu cũ thiếu thẻ: đối thủ ở danh sách vẫn đánh được ----
S.setPlayerId(B);
LADDER.setRank(B, B_RANK);
newTurn();
const mf = call("MatchFighters");
const rows = rowsOf(mf);
check(!isErr(mf) && rows.length >= 5, "MatchFighters của B có 5 đối thủ", "n=" + rows.length);
for (const row of rows) {
  newTurn();                                 // mỗi lượt thử: còn lượt + không đang chờ
  const r = call("ArenaFight", [Number(row.fighter_id), 1, "", "", 1]);
  check(errCode(r) !== 20003, "hạng " + row.rank + " (fighter_id " + row.fighter_id + ") ở danh sách ⇒ ArenaFight KHÔNG báo 20003",
    JSON.stringify(r.error || { local_fight: r.local_fight }));
}

// Bất biến của bảng hạng: byRank và rankOf là HAI chỉ mục của CÙNG một sự thật (không người nào hai
// hạng, không hạng nào hai người, không hạng mồ côi) — lỗi "hai dòng cùng một hạng" làm bảng trắng.
function invariants() {
  const bag = LADDER.bag();
  const byRank = bag.byRank || {}, rankOf = bag.rankOf || {};
  const bad = [];
  const seen = new Set();
  for (const r of Object.keys(byRank)) {
    const pid = Number(byRank[r]);
    if (Number(rankOf[pid]) !== Number(r)) bad.push("byRank[" + r + "]=" + pid + " nhưng rankOf=" + rankOf[pid]);
    if (seen.has(pid)) bad.push("nhân vật " + pid + " giữ 2 hạng");
    seen.add(pid);
  }
  for (const pid of Object.keys(rankOf)) {
    if (Number(byRank[rankOf[pid]]) !== Number(pid)) bad.push("rankOf[" + pid + "]=" + rankOf[pid] + " nhưng byRank trỏ người khác");
  }
  return { ok: !bad.length, bad, n: Object.keys(byRank).length };
}

// ---- 2. thắng NPC của hạng có chủ THIẾU thẻ: người giữ cũ phải sang ĐÚNG hạng cũ của mình, bảng sạch
// Lấy đối thủ từ ĐÚNG danh sách MatchFighters (dạng reply hiện tại: object khoá theo hạng), rồi cho A giữ
// hạng của ô NPC đó mà KHÔNG có thẻ và offline — danh sách người khác vẫn vẽ NPC 900000+hạng y như trước.
// B đánh "NPC" đó (thứ danh sách vẽ ra), client chạy trận rồi báo THẮNG ở ArenaFightReport ⇒ swapWin đổi
// chỗ B ↔ A: A phải nhận hạng cũ của B, không ai mất hạng, không hai người một hạng. A offline nên
// KHÔNG có state để `persist.editOther` sửa (không ghi DB của người khác) — đích của kế toán hạng
// (`editOther`) mới là dấu vết ĐÚNG người giữ A, không phải id NPC.
S.setPlayerId(B);
newTurn();
const shown = rowsOf(call("MatchFighters"));
const ghostRow = shown.find((row) => LADDER.isNpcId(row.fighter_id) && !LADDER.holder(Number(row.rank)));
const ghostRank = Number(ghostRow && ghostRow.rank);
const ghostId = Number(ghostRow && ghostRow.fighter_id);
check(!!ghostRow && ghostId === LADDER.npcId(ghostRank),
  "MatchFighters trả ô NPC " + ghostId + " (hạng " + ghostRank + ") — đúng dạng danh sách client vẽ");
LADDER.setRank(A, ghostRank);                // A giữ đúng hạng vừa hiện, KHÔNG có thẻ, offline
check(LADDER.holder(ghostRank) === A && !LADDER.cardOf(A) && !S.onlineState(A),
  "A giữ hạng " + ghostRank + " + offline + chưa có thẻ ⇒ danh sách người khác vẫn vẽ NPC " + ghostId);

(async () => {
const inv0 = invariants();
const ranks0 = Object.keys(LADDER.bag().byRank).sort().join(",");
// T45: ArenaFight trả {__async, done}: server mô phỏng (worker) rồi `done` chốt kết quả — đúng như index.js làm.
const resolveAsync = async (r) => (r && r.__async ? r.done(await r.__async.then((v) => v, () => null), null) : r);
// Kế toán cho người bị đổi chỗ đi qua persist.editOther ⇒ bắt đích của lời gọi đó.
const writes = [];
const origEditOther = persist.editOther;
persist.editOther = function (id) { writes.push(Number(id)); return origEditOther.apply(persist, arguments); };
// T64: biên bản người thủ đi MỘT đường pending_edits.push (offline ⇒ hàng đợi, online ⇒ editOther) — bắt đích ở đó.
const PEND = require(path.join(SERVER, "pending_edits")); const origPush = PEND.push;
PEND.push = function (pid) { writes.push(Number(pid)); return origPush.apply(PEND, arguments); };
const open = await resolveAsync(call("ArenaFight", [ghostId, 1, "", "", 1, "WIN"]));
check(!isErr(open) && open.settled === true && Number(open.isWin) === 1 && !open.local_fight,
  "B vào trận với NPC " + ghostId + " (hạng " + ghostRank + " của A): server mô phỏng + CHỐT THẮNG ngay",
  JSON.stringify(open.error || { seed: open.seed, isWin: open.isWin }));
persist.editOther = origEditOther; PEND.push = origPush;
const won = call("ArenaFightReport", [ghostId, 1, Number(open.seed) || 0]);
check(!isErr(won), "client báo lại THẮNG đã chốt: trả kết quả đã chốt, không áp lại", JSON.stringify(won.error || { isWin: won.isWin }));
check(LADDER.rankOf(B) === ghostRank && LADDER.holder(ghostRank) === B,
  "thắng ⇒ B lên hạng " + ghostRank + " (hạng cũ của chính mình " + B_RANK + " để trống cho A)", JSON.stringify({ b: LADDER.rankOf(B) }));
check(LADDER.rankOf(A) === B_RANK && LADDER.holder(B_RANK) === A,
  "người giữ cũ A (offline, thiếu thẻ) sang ĐÚNG hạng cũ của B là " + B_RANK, JSON.stringify({ a: LADDER.rankOf(A) }));
check(invariants().ok && invariants().n === inv0.n,
  "bất biến byRank/rankOf sạch, không ai mất hạng (" + inv0.n + " hạng)", JSON.stringify(invariants().bad.slice(0, 3)));
check(Object.keys(LADDER.bag().byRank).sort().join(",") === ranks0, "tập hạng trước/sau giống hệt nhau");
check(writes.includes(A) && !writes.includes(ghostId),
  "kế toán hạng của người bị đổi chỗ trỏ đúng A (editOther nhận A, không phải NPC " + ghostId + ")", JSON.stringify(writes));
check(!S.onlineState(A) && !LADDER.cardOf(A), "A vẫn offline + chưa có thẻ ⇒ không ghi state của người khác, fallback vẫn dùng được");
check(Number((LADDER.cardOf(B) || {}).rank) === ghostRank, "thẻ đội thủ của B cập nhật theo hạng mới " + ghostRank);
// Đối chứng âm (#115): luật CŨ `if (LADDER.holder(rank)) return null;` (trước eb41ce94) TỪ CHỐI đúng đối
// thủ đang hiện ở trên ⇒ nếu ai đó trả lại code cũ thì mục 2 đỏ ngay, không phải test tự cho qua.
const oldRuleRejects = !!LADDER.holder(ghostRank);
check(oldRuleRejects, "đối chứng âm: luật cũ (hạng có chủ ⇒ NPC mất) từ chối đúng đối thủ " + ghostId + " ⇒ #115 code cũ FAIL");

// ---- 3. từ nay có hạng là có thẻ: chỉ mở danh sách đối thủ (không ArenaInfo) cũng lưu thẻ ----
S.setPlayerId(C);
check(!LADDER.cardOf(C), "C chưa vào Đấu trường: chưa có thẻ");
call("MatchFighters");
const card = LADDER.cardOf(C);
check(!!card && Number(card.rank) === LADDER.rankOf(C) && LADDER.rankOf(C) > 0,
  "C chỉ gọi MatchFighters (chưa ArenaInfo) ⇒ đã có hạng + thẻ đội thủ để người khác khiêu chiến khi C offline",
  JSON.stringify({ rank: LADDER.rankOf(C), card: card && card.rank }));

// ---- 4. đối chứng: người giữ hạng CÓ thẻ thì NPC cùng hạng vẫn bị từ chối (không đánh "NPC ma") ----
S.setPlayerId(B);
const cRank = LADDER.rankOf(C);
const npcOfC = call("ArenaFight", [LADDER.npcId(cRank), 1, "", "", 1]);
check(errCode(npcOfC) === 20003, "hạng " + cRank + " do C (có thẻ) giữ ⇒ NPC " + LADDER.npcId(cRank) + " không còn (20003)",
  JSON.stringify(npcOfC.error || {}));

console.log("\n== t12e_arena_foe_fightable: " + pass + " PASS, " + fail + " FAIL ==");
process.exit(fail ? 1 : 0);
})();
