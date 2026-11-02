// Fixes from tools/scan_records.py + check_records.js and tools/scan_index_reads*.py (see
// tools/record_scan.md). Loads last ("zzz_"), wrapping earlier handlers where they exist.
const chapterInfo = require("./z_seed_fight").ChapterInfo;

// Dark arena (Shadow/ChallengeView): 3 đối thủ bịa (cùng avatar `icon: 10010` = Hokage IV/Minato, lv
// 48/49/50, chiến lực 160000/180000/200000, đội hình ninja cấp 50) đã bị BỎ ở J63 (#137). Nay
// handlers/zzz_dark_arena.js + server/dark_arena.js trả đối thủ NPC đúng avatar/cấp/chỉ số theo config
// và trả lỗi cho fighter_id lạ (audits vẫn gọi 800001 = hạng 1 của bảng Lôi Đài).

module.exports = {
  // Cross-server lists: same key-iteration pattern; the modes are closed, so return no opponents
  // instead of one bogus row.
  CrossMatcDarkhFighters: () => ({}),
  CrossMatchArenaFighters: () => ({}),
  // GetWorShipGold (lễ bái bang hội) nay trả số thật: handlers/zz_guild.js + guild_store.js (T11d,
  // bug #83) — không ghi đè ở đây nữa (file này nạp sau zz_* nên sẽ đè mất handler thật).
  // LoginLogic reads chapters["1"][0].chapter_id unguarded: always keep the tutorial row 50001 first.
  ChapterInfo: (params) => {
    const r = chapterInfo(params);
    const list = (r.chapters && r.chapters["1"]) || [];
    if (!list.length || list[0].chapter_id !== 50001) {
      // star 0: tài khoản mới chưa đánh ải nào (trước T4c ghi 3 = "đã 3 sao").
      r.chapters = Object.assign({}, r.chapters, { "1": [{ chapter_id: 50001, star: 0 }].concat(list.filter((x) => x.chapter_id !== 50001)) });
    }
    return r;
  },
};
