// LƯỢT ĐÁNH ẢI trong ngày + MUA THÊM LƯỢT (T11b #18, #91).
//
// Loại lỗi (NGUYÊN TẮC SỐ 1 — work/tools/dsh/LESSONS.md): "con số trên UI không đổi". Khung ải hiện
// "còn lại / tổng" và nút mua lượt; trước T11b server trả cứng {todayCount: 0, resetCount: 0} nên khung
// ải luôn 50/50 dù đã đánh bao nhiêu, và ResetChapter nằm trong danh sách "chưa model" nên hết lượt là
// hết đường (đặc tả cot_truyen.md mục 7, #91).
//
// Client đọc:
//   FightGoView.js:261-266   ChapterCountInfo [chapterId, difficult] -> todayCount (đã đánh), resetCount
//   FightGoView.js:318/:692  còn lại = chapter.per_day_count * (multi+1) - todayCount
//   FightGoView.js:739-757   giá mua lượt = Config.goods2[9201][resetCount + 1] (price, need_vip_lv)
//   BuyFightCountView.js:42-58  ResetChapter xong: còn lại += per_day_count, resetCount += 1
// Bộ đếm nằm ở chapter_count.js (một chỗ, xoá cùng mốc 05:00 ở side_effects.resetDayCounters).
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const S = require("../state");
const { E } = require("../errors");
const CC = require("../chapter_count");
const SPECIAL = require("../special_fight");

const RESET_GOODS = 9201; // ConfigGoods2 关卡重置 (FightGoView.js:740)
const chapters = {};
CONF.chapter.forEach((c) => { chapters[c.id] = c; });
// Config.goods2[id] là MẢNG đánh theo `buy_count` (Config.js:851-866) nên dòng giá thứ N có
// buy_count = N: resetCount 0 -> buy_count 1 (10 KC, VIP 0) … resetCount 20 -> buy_count 21 (210 KC,
// VIP 20). Hết dòng = client tự báo "đã dùng hết lượt chongzhi" (FightGoView.js:743-747).
const resetRows = {};
CONF.goods2.filter((r) => Number(r.id) === RESET_GOODS).forEach((r) => { resetRows[Number(r.buy_count)] = r; });

module.exports = {
  ChapterCountInfo: (params = []) => {
    const chapterId = Number(params[0]);
    // Không có id (lệnh dò) thì trả 0 — không tạo bộ đếm rác cho khoá "NaN".
    if (!chapters[chapterId]) return { todayCount: 0, resetCount: 0 };
    const difficult = Number(params[1]) || 1;
    if (Number(chapters[chapterId].difficult) === 8) {
      const st = SPECIAL.stateOf(SPECIAL.familyOf(chapterId));
      return { todayCount: st.count, resetCount: 0 };
    }
    return { todayCount: CC.today(chapterId, difficult), resetCount: CC.resetCount(chapterId, difficult) };
  },

  // Mua thêm lượt: trừ đúng giá của dòng `resetCount + 1`, kiểm VIP của dòng đó, rồi trả lại
  // `per_day_count` lượt của chính ải này (client cộng lại đúng chừng ấy ở BuyFightCountView.js:49-51).
  ResetChapter: (params = []) => {
    const chapterId = Number(params[0]);
    const ch = chapters[chapterId];
    if (!ch) return E.chapterMissing();
    const difficult = Number(params[1]) || 1;
    const row = resetRows[CC.resetCount(chapterId, difficult) + 1];
    if (!row) return E.buyLimit();
    if ((Number(S.attr.vip_lv) || 0) < (Number(row.need_vip_lv) || 0)) return E.noVip(row.need_vip_lv);
    const fail = S.charge(Number(row.price_type), Number(row.price) || 0);
    if (fail) return fail;
    const r = CC.markReset(chapterId, difficult, Number(ch.per_day_count) || 0);
    return { todayCount: r.today, resetCount: r.reset };
  },
};
