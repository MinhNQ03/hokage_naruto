// T306 (người dùng 19/11): "Bắt đầu lại" Tranh Bá = 1 lượt/ngày cho MỌI người (đúng client gốc chạy thật —
// ExpeditionMain.js gốc :152-161 hard-code totalCount = 1, đoạn chia lượt theo VIP bị comment).
// Thêm lượt VIP chỉ áp NGÀY người chơi LÊN VIP10 (từ < 10 lên ≥ 10): ngày đó được thêm
// `ninja_hard.vip10_extra` lượt; bộ đếm nằm trong dayCounts nên 05:00 hôm sau tự hết, các ngày sau về 1.
// Một hàm cho mọi đường lên cấp (ví, admin online, state) + gọi lười khi mở Tranh Bá (admin cấp lúc
// offline). Hồ sơ cũ chưa có `ninjaVip` ⇒ ghi cấp hiện tại, KHÔNG thưởng (đã VIP từ trước).
const TUNE = require("./tunables");
const KEY = "ninjaResetVip";
function note(st) {
  if (!st || !st.attr) return;
  if (!st.misc) st.misc = {};
  const m = st.misc;
  const lv = Number(st.attr.vip_lv) || 0;
  const seen = m.ninjaVip && Number.isFinite(Number(m.ninjaVip.lv)) ? Number(m.ninjaVip.lv) : null;
  m.ninjaVip = { lv };
  if (seen === null || !(seen < 10 && lv >= 10)) return;
  const dc = m.dayCounts || (m.dayCounts = {});
  dc[KEY] = (Number(dc[KEY]) || 0) + Math.max(0, Number(TUNE.get("ninja_hard.vip10_extra")) || 0);
}
const bonusToday = (st) => Number((((st && st.misc) || {}).dayCounts || {})[KEY]) || 0;
module.exports = { note, bonusToday, KEY };
