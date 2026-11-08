// SAO CỦA MỘT CHƯƠNG trên bản đồ ải — MỘT chỗ đếm cho server, khớp từng bước với cửa sổ sao của client.
//
// Luật lấy từ client: MapMain.updateStar (work/client/src/modules/map/MapMain.js:794-836) — cửa sổ sao
// của "chương đang mở" cộng sao của MỌI ải thuộc chương đó trên CẢ 4 trang bản đồ chính (Thường / Tinh
// Anh / Anh Hùng / Ác Mộng); ải thuộc chương nào tính bằng `parseInt((id % mod) / 10) - 1`, với
// mod = 500/510/520/530 theo trang. Rương mốc sao của chương là dòng thành tựu `target_type = 8`:
// `target_quality` = SỐ CHƯƠNG (1..16), `target_count` = 24/48/72 (mỗi chương 8 ải × 3 sao = 24 sao một
// độ khó) — MapMain.js:822-833 ghép rương theo `target_quality`, MapBoxRewardView.js:83-85 so
// `_starNum >= target_count`.
//
// Nguồn sao: `S.misc.fightProgress[<độ khó>][<ải>]` — CŨNG là nguồn mà ChapterInfo trả về cho bản đồ
// (handlers/z_seed_fight.js `chapterInfo` hợp nhất đúng object này), nên số server kiểm và số client vẽ
// là một con số.
const S = require("./state");

const PAGES = [
  { difficult: 1, mod: 500, label: "Thường" },
  { difficult: 2, mod: 510, label: "Tinh Anh" },
  { difficult: 3, mod: 520, label: "Anh Hùng" },
  { difficult: 16, mod: 530, label: "Ác Mộng" },
];

// Số chương của một ải trên trang có `mod`: 1..16 (0 = ải mở đầu, client không đếm vào cửa sổ sao).
const chapterNoOf = (id, mod) => Math.floor((Number(id) % mod) / 10);

const progress = () => S.miscGet("fightProgress", () => ({}));

// Tổng sao của chương `chapterNo` trên cả 4 trang — đúng con số client đưa vào MapBoxRewardView.
function starsOfChapter(chapterNo) {
  const want = Number(chapterNo) || 0;
  if (want <= 0) return 0;
  const prog = progress();
  let total = 0;
  for (const page of PAGES) {
    const rows = prog[page.difficult] || {};
    for (const id of Object.keys(rows)) {
      if (chapterNoOf(id, page.mod) === want) total += Number(rows[id]) || 0;
    }
  }
  return total;
}

module.exports = { PAGES, chapterNoOf, starsOfChapter };
