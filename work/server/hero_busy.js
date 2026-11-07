// Cờ "BẬN" của ninja — MỘT chỗ tính, dùng chung cho mọi lệnh trả trạng thái ninja
// (GetHeros/Hero/GetAllHeroStatus) và mọi lệnh nhận danh sách ninja (DugTreasure, SetHire...).
//
// Client dùng ĐÚNG ba giá trị này (`baseModel/Hero.js:1093-1099`):
//   0 = rảnh (IDLE_STATUS), 1 = đang phái ở trại lính bang (CAMP_STATUS), 2 = đang trấn giữ cứ điểm
//   (MINING_STATUS). Màn chọn ninja chỉ đọc `hero.idle` để vẽ nhãn "Đang bận" và chặn bấm
//   (`MineralTeamItem.js:80-105`, `DispatchHiresView.js:57-62,109-121`), nên server phải trả cờ này ở
//   MỌI lệnh có `status` — không chỉ ở GetAllHeroStatus.
//
// Hai nguồn bận:
//   · mỏ đang khai thác: state theo NHÂN VẬT `S.misc.treasures` (server/mineral_state.js) — sống qua
//     lần đăng nhập lại (#131) nên ninja vẫn bận sau khi chơi lại.
//   · lính đang phái: state CHUNG của bang (server/guild_store.js `g.hires`).
// Hết mỏ (thu hoạch) hoặc gọi lính về đội ⇒ hai tập này rỗng ⇒ ninja tự hết bận, không cần cờ lưu riêng.
const S = require("./state");
const MINERAL = require("./mineral_state");
const G = require("./guild_store");

const IDLE = 0;
const CAMP = 1;
const MINE = 2;

// Hai tập id đang bận của NHÂN VẬT ĐANG CHƠI (state.js `current`).
function busySets() {
  return { mining: MINERAL.miningIds(), camp: G.dispatchedHeroIds(S.currentPlayerId()) };
}
function statusOf(heroId, sets) {
  const b = sets || busySets();
  const id = Number(heroId) || 0;
  if (b.mining.has(id)) return MINE;
  if (b.camp.has(id)) return CAMP;
  return IDLE;
}
// Nhãn cho câu lỗi: "Hokage IV (đang trấn giữ cứ điểm)" / "Tenten (đang ở trại lính)".
// #174: dùng TÊN ninja đúng như client hiện (`hero.config.name` = ConfigData.hero.name — cùng bảng
// config), KHÔNG dùng id thô: người chơi thấy "Ninja 10020 (đang trấn giữ cứ điểm)" thì không biết là
// ninja nào. Chưa có trong bảng hero ⇒ giữ id để câu lỗi không rỗng.
const heroName = {};
for (const r of S.CONFIG.hero || []) heroName[Number(r.id)] = String(r.name || "");
function label(heroId, sets) {
  const st = statusOf(heroId, sets);
  const who = heroName[Number(heroId)] || String(heroId);
  return who + (st === MINE ? " (đang trấn giữ cứ điểm)" : st === CAMP ? " (đang ở trại lính)" : "");
}

module.exports = { IDLE, CAMP, MINE, busySets, statusOf, label };
