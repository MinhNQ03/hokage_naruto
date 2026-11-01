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

// ---- 2. từ nay có hạng là có thẻ: chỉ mở danh sách đối thủ (không ArenaInfo) cũng lưu thẻ ----
S.setPlayerId(C);
check(!LADDER.cardOf(C), "C chưa vào Đấu trường: chưa có thẻ");
call("MatchFighters");
const card = LADDER.cardOf(C);
check(!!card && Number(card.rank) === LADDER.rankOf(C) && LADDER.rankOf(C) > 0,
  "C chỉ gọi MatchFighters (chưa ArenaInfo) ⇒ đã có hạng + thẻ đội thủ để người khác khiêu chiến khi C offline",
  JSON.stringify({ rank: LADDER.rankOf(C), card: card && card.rank }));

// ---- 3. đối chứng: người giữ hạng CÓ thẻ thì NPC cùng hạng vẫn bị từ chối (không đánh "NPC ma") ----
S.setPlayerId(B);
const cRank = LADDER.rankOf(C);
const npcOfC = call("ArenaFight", [LADDER.npcId(cRank), 1, "", "", 1]);
check(errCode(npcOfC) === 20003, "hạng " + cRank + " do C (có thẻ) giữ ⇒ NPC " + LADDER.npcId(cRank) + " không còn (20003)",
  JSON.stringify(npcOfC.error || {}));

console.log("\n== t12e_arena_foe_fightable: " + pass + " PASS, " + fail + " FAIL ==");
process.exit(fail ? 1 : 0);
