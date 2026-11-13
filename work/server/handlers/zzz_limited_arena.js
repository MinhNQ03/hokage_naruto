// J120 — Đấu Trường Giới Hạn: 8 lệnh client gọi (ArenaLimitedView.js). Nằm trong `zzz_*` để nạp SAU
// handlers_ext.js và ghi đè 8 stub "unsupported" trước đây (đã xoá khỏi handlers_ext.js).
// Hình dạng tham số/phản hồi lấy từ đúng chỗ client đọc:
//  · Info/Lineup/BuyFights/ClearCD trả CẢ object info (client gán `_info = data.data`);
//  · Rank → {ranks}, History → {history}, Opponents → {fighters};
//  · Fight → {isWin, newRank, fight_data, seed}.
"use strict";
const LA = require("../limited_arena");

// Nguồn lỗi lần đầu: cfg() trả DEF_CFG (heroes rỗng = mọi tướng) khi cấu hình chưa nạp xong, và
// cycle mặc định "week" làm revision() sai khi admin đặt "month". Chưa nạp ⇒ đợi đúng lần nạp rồi mới chạy.
const withCfg = (fn) => (params) => (LA.cfgReady() ? fn(params) : { __async: LA.ensureReady(), done: () => fn(params) });

module.exports = {
  LimitedArenaInfo: withCfg(() => LA.info()),

  // [ "attack"|"defense", "id,id,…", day, revision ] — trả cả object info (ArenaLimitedView.js:560/635)
  LimitedArenaLineup: withCfg((params = []) => LA.saveLineup(params[0], params[1], params[2], params[3])),

  LimitedArenaOpponents: withCfg(() => LA.opponents()),

  // [ fighter_id, day, revision ] — mô phỏng bằng engine (async như Đấu trường thường), phần đồng bộ
  // (trừ lượt + đặt cooldown) đã ghi trước khi chờ; hạng/lịch sử chốt trong `done`.
  LimitedArenaFight: (params = []) => {
    const st = LA.startFight(params[0], params[1], params[2]);
    if (st.fail) return st.fail;
    return { __async: st.sim, done: (res) => LA.applyFight(st, res) };
  },

  LimitedArenaHistory: withCfg(() => LA.historyInfo()),
  LimitedArenaRank: withCfg(() => LA.rankInfo()),

  // [ fighter_id ] — J131: bấm 1 dòng BXH Limited mở chi tiết (PkRankItemRender.js:47/64 dùng
  // `info_cmd` của dòng). Trả ĐÚNG định dạng PlayerArenaInfo (zz_arena.js:302) nhưng đội thủ/chiến
  // lực/số thắng lấy từ bảng Limited; NPC ⇒ đội NPC của hạng Limited.
  LimitedArenaPlayerInfo: withCfg((params = []) => LA.playerInfo((params || [])[0])),

  // [ day, revision, buyCount ]
  LimitedArenaBuyFights: withCfg((params = []) => LA.buyFights(params[0], params[1])),
  // [ day, revision, lastFightTime ] — server tự so `lastFightTime` của mình, không tin số client gửi
  LimitedArenaClearCD: withCfg((params = []) => LA.clearCD(params[0], params[1])),
};
