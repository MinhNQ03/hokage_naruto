// Đội hình THỦ bang chiến (bug #87). Bang hội (danh sách/tạo/xin vào/lễ bái/cấu hình/tài nguyên) đã
// model ở handlers/zz_guild.js + server/guild_store.js (T11d, bug #81-#86) — file đó nạp SAU file này
// nên mọi lệnh liên quan bang hội nằm ở đó; ở đây chỉ còn phần đội hình của NHÂN VẬT.
//
// Client gửi `SetGroupFightLineupEx [heroIdsCSV]` (Army.js:181-185) và đọc lại bằng `GetGroupLinuUp`
// → `lineup.heros` = CHUỖI JSON [{hero_id, lv}] (UnionWarView.js:77-98); xem đội thủ của thành viên
// khác bằng `GetHeroLineup`/`CsGetHeroLineup` → `lineup.def_heros1..5` (CrossMyItemRender.js:107-128).
// Trước T11b ba lệnh Set báo "chưa hỗ trợ" (không lưu được) còn ba lệnh Get trả đội hình bịa 5 ninja
// 10010 cấp 100 mà tài khoản không có (dữ liệu mồi, T4c). State theo nhân vật (S.misc) như mọi tiến
// độ khác.
const S = require("../state");

const lineupIds = () => S.miscGet("groupLineup", () => ({ ids: [] })).ids;
function saveLineup(heroIdsCsv) {
  // Tối đa 5 ninja (một đội), giữ đúng thứ tự client gửi; bỏ id không sở hữu (không bịa ninja).
  const ids = String(heroIdsCsv || "").split(",").map(Number).filter((id) => S.heroes[id]).slice(0, 5);
  // GÁN mảng mới thay vì sửa tại chỗ: persist.capture so sánh giá trị đã chụp, sửa in-place có thể
  // không được coi là thay đổi và đội hình không xuống DB (T5b).
  S.miscGet("groupLineup", () => ({ ids: [] })).ids = ids;
  return {};
}
const lineupJson = () => JSON.stringify(lineupIds().map((id) => ({ hero_id: id, lv: Number((S.heroes[id] || {}).lv) || 1 })));

module.exports = {
  // Lưu đội hình thủ bang chiến (cả bản thường và bản liên server dùng chung một đội hình local).
  SetGroupFightLineup: (params = []) => saveLineup((params || [])[0]),
  SetGroupFightLineupEx: (params = []) => saveLineup((params || [])[0]),
  CsSetGroupFightLineup: (params = []) => saveLineup((params || [])[0]),
  // Đọc lại: danh sách ninja của mình (UnionWarView) và 5 đội thủ khi xem người khác.
  GetGroupLinuUp: () => ({ lineup: { heros: lineupJson() } }),
  // `def_heros1..5` là dạng client đọc khi xem đội thủ của thành viên khác; `def_heros` giữ cho màn đọc
  // đội của CHÍNH mình (cùng một chuỗi JSON) — hai khoá cùng nội dung, không thêm dữ liệu mới.
  GetHeroLineup: () => ({ lineup: { def_heros: lineupJson(), def_heros1: lineupJson(), def_heros2: "", def_heros3: "", def_heros4: "", def_heros5: "" } }),
  CsGetHeroLineup: () => ({ lineup: { def_heros: lineupJson(), def_heros1: lineupJson(), def_heros2: "", def_heros3: "", def_heros4: "", def_heros5: "" } }),
};
