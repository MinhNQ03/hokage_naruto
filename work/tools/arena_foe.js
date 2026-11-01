// arena_foe.js — lấy ĐỐI THỦ Đấu trường có THẬT, đúng đường client đọc.
//
// Client vẽ 5 ô khiêu chiến từ `MatchFighters` (PkView.js:97-100: khoá = hạng, mỗi giá trị một PkVo).
// Từ T12 (server/arena_ladder.js) NPC mang `fighter_id = 900000 + hạng`, nên `900001` CHỈ tồn tại khi
// hạng 1 chưa có nhân vật thật giữ — viết cứng id đó trong tool/test là giả định cũ: sau khi có người
// thắng hạng 1 (chính các test đấu trường làm việc này), `ArenaFight [900001]` trả 20003 "chưa tìm
// thấy đối thủ" và phép kiểm lặng lẽ kiểm câu lỗi thay vì bản tin client đọc.
//
// Dùng: `const arena = require("../arena_foe")` rồi
//   const id = await arena.foeId((cmd, params) => api.ask(cmd, params));
// `ask` chỉ cần trả về package {data} như mọi tool WS trong work/tools.

const list = (pkg) => Object.values((pkg && pkg.data) || {})
  .filter((x) => x && Number(x.fighter_id))
  .sort((a, b) => Number(a.rank) - Number(b.rank));

// Bóc reply `MatchFighters` thành danh sách đối thủ đã sắp theo hạng (dùng cho tool đã có sẵn reply,
// ví dụ load_test vừa gọi xong — không gọi lặp lần hai).
const rows = (pkg) => list(pkg);

// Toàn bộ đối thủ client đang thấy (hạng cao hơn mình trước).
async function foes(ask) {
  const r = await ask("MatchFighters", []);
  return r && !r.timeout ? list(r) : [];
}

// fighter_id của đối thủ thứ `i` (0 = ô đầu); 0 khi không có đối thủ nào.
async function foeId(ask, i) {
  const all = await foes(ask);
  const row = all[Number(i) || 0];
  return row ? Number(row.fighter_id) : 0;
}

// Bản ĐỒNG BỘ cho tool gọi handler in-process (delta_audit / isolation_audit — handler trả thẳng object
// `data`, không có package). `call(cmd, params)` = hàm gọi handler.
function foeIdSync(call, i) {
  const data = call("MatchFighters", []) || {};
  const rows = Object.values(data).filter((x) => x && Number(x.fighter_id))
    .sort((a, b) => Number(a.rank) - Number(b.rank));
  const row = rows[Number(i) || 0];
  return row ? Number(row.fighter_id) : 0;
}

// `fighter_id` của NPC giữ hạng — MỘT chỗ duy nhất (server/arena_ladder.js: NPC_BASE + hạng), để tool
// không tự viết lại `900000 + r`.
function npcId(rank) {
  const BASE = Number(require("../server/arena_ladder").NPC_BASE) || 900000;
  return BASE + (Number(rank) || 0);
}

module.exports = { rows, foes, foeId, foeIdSync, npcId };
