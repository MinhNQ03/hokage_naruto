// J120 — Đấu Trường Giới Hạn: 8 lệnh client gọi (ArenaLimitedView.js). Nằm trong `zzz_*` để nạp SAU
// handlers_ext.js và ghi đè 8 stub "unsupported" trước đây (đã xoá khỏi handlers_ext.js).
// Hình dạng tham số/phản hồi lấy từ đúng chỗ client đọc:
//  · Info/Lineup/BuyFights/ClearCD trả CẢ object info (client gán `_info = data.data`);
//  · Rank → {ranks}, History → {history}, Opponents → {fighters};
//  · Fight → {isWin, newRank, fight_data, seed}.
"use strict";
const LA = require("../limited_arena");

module.exports = {
  LimitedArenaInfo: () => LA.info(),

  // [ "attack"|"defense", "id,id,…", day, revision ] — trả cả object info (ArenaLimitedView.js:560/635)
  LimitedArenaLineup: (params = []) => LA.saveLineup(params[0], params[1], params[2], params[3]),

  LimitedArenaOpponents: () => LA.opponents(),

  // [ fighter_id, day, revision ] — mô phỏng bằng engine (async như Đấu trường thường), phần đồng bộ
  // (trừ lượt + đặt cooldown) đã ghi trước khi chờ; hạng/lịch sử chốt trong `done`.
  LimitedArenaFight: (params = []) => {
    const st = LA.startFight(params[0], params[1], params[2]);
    if (st.fail) return st.fail;
    return { __async: st.sim, done: (res) => LA.applyFight(st, res) };
  },

  LimitedArenaHistory: () => LA.historyInfo(),
  LimitedArenaRank: () => LA.rankInfo(),

  // [ day, revision, buyCount ]
  LimitedArenaBuyFights: (params = []) => LA.buyFights(params[0], params[1]),
  // [ day, revision, lastFightTime ] — server tự so `lastFightTime` của mình, không tin số client gửi
  LimitedArenaClearCD: (params = []) => LA.clearCD(params[0], params[1]),
};
