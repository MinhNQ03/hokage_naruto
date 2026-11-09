// T64: thẻ đội thủ (Đấu trường/Lôi Đài/Liên server) + sổ mỏ chung LUÔN là ảnh chụp state mới nhất, ghi mỗi khi state
// đổi (persist.onChange, kể cả đang online), lúc Login và lúc thoát — người khác chỉ ĐỌC thẻ, không rẽ nhánh online/offline.
const CROSS = require("./cross_arena");
const PEND = require("./pending_edits");
function cardsAndMines(st, exiting) {
  if (!st || !st.player || !st.heroes) return;
  try { require("./handlers/zz_arena").saveMyCard(st); } catch (e) { console.log("[arena] thẻ: " + e.message); }
  try { require("./dark_arena").saveMyCard(st); } catch (e) { console.log("[dark-arena] thẻ: " + e.message); }
  try { if (exiting) CROSS.saveAllCards(st); else CROSS.refreshCards(st); } catch (e) { console.log("[cross-arena] thẻ: " + e.message); }
  try { PEND.syncMines(st); } catch (e) { console.log("[pending] sổ mỏ: " + e.message); }
}
module.exports = { cardsAndMines };
