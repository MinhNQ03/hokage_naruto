// Bộ đếm LƯỢT của ải, theo NHÂN VẬT (nằm trong S.misc nên T5b lưu vào characters.data).
//
// Loại lỗi (NGUYÊN TẮC SỐ 1 — work/tools/dsh/LESSONS.md): "con số trên khung ải không đổi / đổi sai".
// Trước T11b `ChapterCountInfo` trả cứng {todayCount:0, resetCount:0} nên khung ải luôn hiện 50/50 dù
// đã đánh bao nhiêu lượt, và `ResetChapter` báo "chưa hỗ trợ" nên hết lượt là hết đường. Cả hai đọc
// CHÍNH bộ đếm này, và `resetDayCounters` (mốc 05:00) xoá nó cùng mọi bộ đếm "hôm nay" khác.
//
// Client đọc (work/docs/game_spec/cot_truyen.md mục 7):
//   FightGoView.js:261-266  ChapterCountInfo -> todayCount (số lượt ĐÃ đánh), resetCount (số lần mua thêm)
//   FightGoView.js:318      lượt còn lại = per_day_count * multi - todayCount
//   FightGoView.js:739-757  giá lượt mua thêm = Config.goods2[9201][resetCount+1] (price / need_vip_lv)
//   BuyFightCountView.js:42-58  ResetChapter xong: todayCount -= per_day_count, resetCount += 1
const S = require("./state");
const SIDE = require("./side_effects"); // dayKey / RESET_HOUR: MỘT mốc ngày 05:00 cho cả server

const key = (chapterId, difficult) => Number(chapterId) + ":" + (Number(difficult) || 1);

const bag = () => S.miscGet("chapterCount", () => ({ day: "", rows: {} }));

// Chỉ sang ngày MỚI HƠN mới xoá (đồng hồ bị lùi không xoá lượt người chơi vừa đánh) — cùng luật với
// side_effects.resetIfDue. Lazy để lệnh ải đầu tiên của ngày mới không phải chờ vòng tick.
function roll() {
  const b = bag();
  const d = SIDE.dayKey();
  if (b.day !== d && (!b.day || b.day < d)) { b.day = d; b.rows = {}; }
  return b;
}

function row(chapterId, difficult) {
  const b = roll();
  const k = key(chapterId, difficult);
  if (!b.rows[k]) b.rows[k] = { today: 0, reset: 0, last: 0 };
  return b.rows[k];
}

module.exports = {
  key, row,
  today: (c, d) => row(c, d).today,
  resetCount: (c, d) => row(c, d).reset,
  // Đánh xong một lượt (thắng hay thua đều mất lượt: lượt tiêu lúc vào trận).
  addToday: (c, d, n) => (row(c, d).today += Math.max(0, Number(n) || 0)),
  // Mua thêm lượt: trả lại `perDay` lượt (todayCount giảm, không xuống dưới 0) và tăng resetCount.
  markReset: (c, d, perDay) => {
    const r = row(c, d);
    r.reset += 1;
    r.today = Math.max(0, r.today - Math.max(0, Number(perDay) || 0));
    return r;
  },
  last: (c, d) => row(c, d).last,
  markFight: (c, d, nowSec) => { row(c, d).last = Math.floor(Number(nowSec) || Date.now() / 1000); },
};
