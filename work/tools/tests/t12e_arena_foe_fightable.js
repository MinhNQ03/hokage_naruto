// T12e — Đấu trường, loại lỗi "danh sách hiện đối thủ nhưng bấm đánh báo 20003 Chưa tìm thấy đối thủ".
// Nguyên nhân (state_audit đỏ khi chạy regress song song): người giữ một hạng mà KHÔNG có thẻ đội thủ
// (được cấp hạng qua MatchFighters/ArenaRank, chưa từng gọi ArenaInfo, rồi offline) ⇒ rowAt vẽ NPC
// 900000+hạng ở danh sách người khác, còn ArenaFight lại từ chối NPC đó vì "hạng đã có người giữ".
// Luật: MỌI fighter_id MatchFighters/ArenaRank trả ra phải được ArenaFight chấp nhận; có hạng ⇒ có thẻ.
// Chạy trong tiến trình (không cần mock / DB): node work/tools/tests/t12e_arena_foe_fightable.js
const path = require("path");
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const LADDER = require(path.join(SERVER, "arena_ladder"));
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

let pass = 0, fail = 0;
function check(ok, name, detail) {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (ok) pass += 1; else fail += 1;
}
const call = (cmd, params) => handlers[cmd](params || []);
const isErr = (r) => !!(r && r.error);
const errCode = (r) => (r && r.error && r.error.code) || 0;

const A = 71001, B = 71002, C = 71003;
const B_RANK = 105;                          // matchRanks(105) = 101, 97, 93, 89, 85 (step 4)
const A_RANK = LADDER.matchRanks(B_RANK)[0]; // A giữ ô đầu trong danh sách của B

// A có hạng nhưng KHÔNG có thẻ (dữ liệu cũ / chỉ được cấp hạng) và đang offline.
LADDER.setRank(A, A_RANK);
check(!LADDER.cardOf(A) && !S.onlineState(A), "dựng tình huống: A giữ hạng " + A_RANK + ", offline, chưa có thẻ đội thủ");

// ---- 1. dữ liệu cũ thiếu thẻ: đối thủ ở danh sách vẫn đánh được ----
S.setPlayerId(B);
LADDER.setRank(B, B_RANK);
S.arena.fight_count = 0;
const mf = call("MatchFighters");
const rows = Object.keys(mf).map((k) => mf[k]);
check(!isErr(mf) && rows.length >= 5, "MatchFighters của B có 5 đối thủ", "n=" + rows.length);
for (const row of rows) {
  S.arena.fight_count = 0;                   // mỗi lượt thử: còn lượt + không đang chờ
  const m = S.getState().misc; if (m && m.chargesCd) m.chargesCd.arena = 0;
  const before = { b: LADDER.rankOf(B), a: LADDER.rankOf(A) };
  const r = call("ArenaFight", [Number(row.fighter_id), 1, "", "", 1]);
  check(errCode(r) !== 20003, "hạng " + row.rank + " (fighter_id " + row.fighter_id + ") ở danh sách ⇒ ArenaFight KHÔNG báo 20003",
    JSON.stringify(r.error || { isWin: r.isWin }));
  // trả bảng hạng về như cũ cho ô kế tiếp
  LADDER.setRank(B, 0); LADDER.setRank(A, 0);
  LADDER.setRank(A, before.a); LADDER.setRank(B, before.b);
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
// Hạng A_RANK do A giữ (A offline, KHÔNG có thẻ) và hạng B_RANK do B giữ. B đánh "NPC" của hạng A_RANK
// (thứ danh sách vẽ ra) và báo THẮNG ⇒ swapWin đổi chỗ B ↔ A: A phải nhận hạng cũ của B, không ai mất
// hạng, không hai người một hạng. A offline nên KHÔNG có state để `persist.editOther` sửa (không ghi DB
// của người khác) — biên nhận `swap.foePid` mới là dấu vết kế toán, phải trỏ đúng A.
const inv0 = invariants();
const ranks0 = Object.keys(LADDER.bag().byRank).sort().join(",");
S.setPlayerId(B);
LADDER.setRank(B, B_RANK);
S.arena.fight_count = 0;
const mm = S.getState().misc; if (mm && mm.chargesCd) mm.chargesCd.arena = 0;
const ghostRow = call("MatchFighters")[A_RANK];
const ghostId = Number(ghostRow && ghostRow.fighter_id);
const loss = call("ArenaFight", [ghostId, 1, "", "", 1]);
const won = call("ArenaFightReport", [ghostId, 1, 0]);          // báo kết quả THẬT: B thắng
check(!isErr(loss) && !isErr(won), "B đánh được NPC " + ghostId + " (hạng " + A_RANK + " của A) và báo thắng", JSON.stringify(won.error || {}));
check(LADDER.rankOf(B) === A_RANK && LADDER.holder(A_RANK) === B,
  "thắng ⇒ B lên hạng " + A_RANK + " (hạng cũ của chính mình " + B_RANK + " để trống cho A)", JSON.stringify({ b: LADDER.rankOf(B) }));
check(LADDER.rankOf(A) === B_RANK && LADDER.holder(B_RANK) === A,
  "người giữ cũ A (offline, thiếu thẻ) sang ĐÚNG hạng cũ của B là " + B_RANK, JSON.stringify({ a: LADDER.rankOf(A) }));
check(invariants().ok && invariants().n === inv0.n,
  "bất biến byRank/rankOf sạch, không ai mất hạng (" + inv0.n + " hạng)", JSON.stringify(invariants().bad.slice(0, 3)));
check(Object.keys(LADDER.bag().byRank).sort().join(",") === ranks0, "tập hạng trước/sau giống hệt nhau");
check(Number(S.misc.arenaLast && S.misc.arenaLast.swap && S.misc.arenaLast.swap.foePid) === A,
  "biên nhận swap trỏ đúng người giữ A (ledger/editOther sẽ ghi cho A, không phải NPC)", JSON.stringify((S.misc.arenaLast || {}).swap));
check(!S.onlineState(A) && !LADDER.cardOf(A), "A vẫn offline + chưa có thẻ ⇒ không ghi state của người khác, fallback vẫn dùng được");
check(Number((LADDER.cardOf(B) || {}).rank) === A_RANK, "thẻ đội thủ của B cập nhật theo hạng mới " + A_RANK);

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
