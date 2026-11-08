// ĐIỀU KIỆN NHẬN THƯỞNG THÀNH TỰU — MỘT chỗ quyết định cho MỌI `target_type` của bảng `achievement`
// (ConfigData), để một loại mới không lặng lẽ rơi vào một câu từ chối sai nghĩa.
//
// Bảng loại (client `baseModel/Honor.js:70-77` là nguồn số hiệu; điều kiện đọc ở
// `modules/honor/HonorMain.js:215-266`):
//   1  đã qua ải `target_id`            HonorMain.js:216-236 (theo id thành tựu: 10/11/12 = Thường/Tinh Anh/Anh Hùng)
//   3  cấp đội ≥ `target_count`          HonorMain.js:237-239 (dòng 30xxx) và :263-265 (dòng 80xxx)
//   4  số ninja sở hữu ≥ `target_count`  HonorMain.js:240-242
//   5  sở hữu ninja `target_id`          HonorMain.js:243-249
//   6  số ninja tiến giai tới bậc `target_id` ≥ `target_count`   HonorMain.js:250-260
//   7  hạng đấu trường cao nhất ≤ `target_count` (và > 0)        HonorMain.js:261-262
//   8  tổng sao của CHƯƠNG `target_quality` ≥ `target_count` — RƯƠNG MỐC SAO của bản đồ ải
//      (MapMain.js:822-833 ghép rương theo `target_quality`, MapBoxRewardView.js:83-85 so mốc;
//       số sao đếm ở server/chapter_stars.js, cùng nguồn với ChapterInfo)
// Loại 2 (`Honor.FIGHT_SECOND`) không có dòng nào trong config bản này; nếu về sau có dòng loại 2 hay
// loại mới nào khác, `evaluate` trả `modeled: false` để chỗ gọi báo ĐÚNG "loại này chưa hiểu" thay vì
// "chưa đáp ứng đủ điều kiện" (câu đó SAI nghĩa: người chơi đã đạt điều kiện, server không biết đọc).
const S = require("./state");
const STARS = require("./chapter_stars");

const TYPE = {
  FIGHT: 1,
  TEAM_LEVEL: 3,
  HERO_NUM: 4,
  OWN_HERO: 5,
  HERO_QUALITY: 6,
  PK_RANK: 7,
  CHAPTER_STARS: 8,
};

// Số chương mà một dòng rương sao nói tới (target_quality). 0 = config thiếu ⇒ không hiểu được dòng.
const chapterOf = (row) => Number(row.target_quality) || 0;

// { modeled, met } — modeled: server hiểu LOẠI này; met: điều kiện đã đạt.
function evaluate(row) {
  const type = Number(row && row.target_type) || 0;
  const need = Number(row && row.target_count) || 0;
  const tid = Number(row && row.target_id) || 0;
  switch (type) {
    case TYPE.FIGHT: {
      // Đã thắng ải `target_id` (đánh dấu trong tiến độ ải của chính nhân vật, mọi độ khó).
      const prog = S.miscGet("fightProgress", () => ({}));
      for (const d of Object.keys(prog)) if (prog[d] && Number(prog[d][tid]) > 0) return { modeled: true, met: true };
      return { modeled: true, met: false };
    }
    case TYPE.TEAM_LEVEL:
      return { modeled: true, met: (Number(S.attr.team_lv) || 0) >= need };
    case TYPE.HERO_NUM:
      return { modeled: true, met: Object.keys(S.heroes).length >= need };
    case TYPE.OWN_HERO:
      return { modeled: true, met: Boolean(S.heroes[tid]) };
    case TYPE.HERO_QUALITY: {
      let n = 0;
      for (const id of Object.keys(S.heroes)) if ((Number(S.heroes[id].quality) || 0) >= tid) n += 1;
      return { modeled: true, met: n >= need };
    }
    case TYPE.PK_RANK: {
      const best = Number(S.arena.best_rank) || 0;
      return { modeled: true, met: best > 0 && best <= need };
    }
    case TYPE.CHAPTER_STARS: {
      const chapter = chapterOf(row);
      if (!chapter) return { modeled: false, met: false }; // dòng rương không nói chương nào: không đoán
      return { modeled: true, met: STARS.starsOfChapter(chapter) >= need };
    }
    default:
      return { modeled: false, met: false };
  }
}

// Loại này server có hiểu không (dùng cho audit/test: mọi target_type của config phải được hiểu).
const knows = (type) => {
  const t = Number(type) || 0;
  return t === TYPE.FIGHT || t === TYPE.TEAM_LEVEL || t === TYPE.HERO_NUM || t === TYPE.OWN_HERO ||
    t === TYPE.HERO_QUALITY || t === TYPE.PK_RANK || t === TYPE.CHAPTER_STARS;
};

module.exports = { TYPE, knows, evaluate, chapterOf };
