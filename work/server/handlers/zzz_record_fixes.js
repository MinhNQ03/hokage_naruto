// Fixes from tools/scan_records.py + check_records.js and tools/scan_index_reads*.py (see
// tools/record_scan.md). Loads last ("zzz_"), wrapping earlier handlers where they exist.
const S = require("../state");
const heroIds = S.NPC_IDS;
const chapterInfo = require("./z_seed_fight").ChapterInfo;
const worship = require("./g3").GetWorShipGold;

// Dark arena (Shadow/ChallengeView): the view iterates data's keys as opponents, so {fighters: []}
// rendered one bogus opponent; its detail (ShadowFoeDetial) reads def_heros_1..3 (JSON strings of
// full hero records, parsed after a .length check) and win_count.
const shadowNames = ["Uchiha Madara", "Orochimaru", "Kisame Hoshigaki", "Deidara", "Sasori"];
const shadowFoe = (i) => ({
  fighter_id: 800001 + i, player_name: shadowNames[i], player_lv: 48 + i, icon: 10010,
  fight_value: 160000 + i * 20000, rank: i + 1,
});
const team = (start) => JSON.stringify(heroIds.slice(start, start + 3).map((id) => S.npcHero(id, 50)));

module.exports = {
  MatcDarkhFighters: () => {
    const out = {};
    shadowNames.forEach((_, i) => { out[i + 1] = shadowFoe(i); });
    return out;
  },
  // Đội hình thủ của MỘT đối thủ bóng tối (client chỉ gửi fighter_id lấy từ MatcDarkhFighters). Trước T4c
  // id lạ ([1], [999999], []) bị kẹp về đối thủ #1 ⇒ trả dữ liệu bịa cho id không tồn tại — cùng lỗi với
  // `GetPlayerInfo` đã sửa. Nay id ngoài 800001..800005 trả lỗi tiếng Việt.
  PlayerDarkArenaInfo: (params = []) => {
    const i = Number(params[0]) - 800001;
    if (!(i >= 0 && i < shadowNames.length)) return require("../errors").E.invalidMsg("Không tìm thấy đối thủ này");
    return { def_heros_1: team(i * 3), def_heros_2: team(i * 3 + 3), def_heros_3: team(i * 3 + 6), win_count: 5 * (i + 1) };
  },
  // Cross-server lists: same key-iteration pattern; the modes are closed, so return no opponents
  // instead of one bogus row.
  CrossMatcDarkhFighters: () => ({}),
  CrossMatchArenaFighters: () => ({}),
  // WorshipView prints "Hôm nay bạn đã lễ bái %s lần" with data.count2 (was undefined).
  GetWorShipGold: (params) => Object.assign({ count2: 0, gold: 0 }, worship ? worship(params) : {}),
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
