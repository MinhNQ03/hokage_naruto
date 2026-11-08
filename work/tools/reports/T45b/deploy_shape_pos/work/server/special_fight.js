// Ải đặc biệt — Săn Bắt (difficult 5) và Thí Luyện Ninja (difficult 4): LƯỢT/NGÀY và THỜI GIAN HỒI.
// Một chỗ duy nhất cho luật này, dùng bởi handler ải (handlers/z_seed_fight.js: Before/After/Sweep) và
// bộ đếm ngày (handlers/zz_events.js DailyInfo).
//
// Nguồn luật: work/docs/game_spec/san_bat_thi_luyen.md mục A3.4/A6 + client:
//   · `DailyInfo` trả `CHAPTER_DIFFICULT_<floor(chapterId/10)>` = số lượt ĐÃ DÙNG hôm nay và
//     `SPECIAL_CHAPTER_TIME_<...>` = mốc lần đánh trước (TrainChooseView.js:54-59).
//   · Lượt/ngày = `chapter.per_day_count` × (multi+1) — `GetChapterPerDayCountMulti` trả multi 0
//     (g2.js:44); VIP ≥ 4 cộng thêm 1 cho difficult 5 (TrainChooseView.js:96).
//   · Hồi `chapter.cd_time` = 600 s giữa hai lần đánh, VIP < 11 mới bị tính (TrainChooseView.js:180,
//     :220-223).
// Trước T11a mock không có 2 khoá đó ⇒ client luôn tính "0 lượt đã dùng" (đánh vô hạn) và mốc hồi
// = now (đồng hồ 600 s không bao giờ chạy) — bug #64.
const S = require("./state");
const TUNE = require("./tunables");
const { E } = require("./errors");

const NOW = () => Math.floor(Date.now() / 1000);
const chapterById = {};
for (const c of S.CONFIG.chapter) chapterById[c.id] = c;
// Khu nào thuộc nhóm ải đặc biệt: 55001 → 5500, 55011 → 5501, 55021 → 5502 (Thí Luyện),
// 55031 → 5503, 55041 → 5504 (Săn Bắt). 0 = ải thường, không có lượt/hồi riêng.
const FAMILIES = [5500, 5501, 5502, 5503, 5504];

function familyOf(chapterId) {
  const ch = chapterById[Number(chapterId)];
  if (!ch) return 0;
  const difficult = Number(ch.difficult);
  if (difficult !== 4 && difficult !== 5) return 0;
  const family = Math.floor(Number(chapterId) / 10);
  return FAMILIES.indexOf(family) >= 0 ? family : 0;
}

const bag = () => S.miscGet("specialFight", () => ({}));
function stateOf(family) {
  const b = bag();
  return (b[family] = b[family] || { count: 0, at: 0 });
}

function perDay(ch) {
  const vip = Number(S.attr.vip_lv) || 0;
  // T31 #176: lượt gốc từ config; phần cộng thêm khi VIP cao và phần cộng thêm chung là thông số server.
  const base = Number(ch.per_day_count) || 0;
  const vipBonus = Number(ch.difficult) === 5 && vip >= 4 ? TUNE.get("special_fight.vip_bonus") : 0;
  return base + vipBonus + TUNE.get("special_fight.daily_bonus");
}

// Lý do không vào được ải (hết lượt / còn hồi), hoặc null khi được phép.
function block(chapterId) {
  const family = familyOf(chapterId);
  if (!family) return null;
  const ch = chapterById[Number(chapterId)];
  const st = stateOf(family);
  if (Number(st.count) >= perDay(ch)) return E.chapterLimit("Khu ải này");
  const cd = Number(ch.cd_time) || 0;
  const vip = Number(S.attr.vip_lv) || 0;
  if (cd > 0 && vip < 11 && Number(st.at) > 0) {
    const left = cd - (NOW() - Number(st.at));
    if (left > 0) return E.chapterCd(left);
  }
  return null;
}

// Một lượt đã dùng: +1 lượt/ngày và đặt mốc hồi (client tự đếm ngược từ mốc này).
function charge(chapterId) {
  const family = familyOf(chapterId);
  if (!family) return;
  const st = stateOf(family);
  st.count = (Number(st.count) || 0) + 1;
  st.at = NOW();
}

// Các khoá DailyInfo mà màn chọn ải đọc (luôn đủ 5 khu, kể cả khi chưa đánh lần nào).
function dailyKeys(out) {
  for (const family of FAMILIES) {
    const st = stateOf(family);
    out["CHAPTER_DIFFICULT_" + family] = Number(st.count) || 0;
    out["SPECIAL_CHAPTER_TIME_" + family] = Number(st.at) || 0;
  }
  return out;
}

module.exports = { FAMILIES, familyOf, perDay, block, charge, dailyKeys, bag, stateOf, NOW };
