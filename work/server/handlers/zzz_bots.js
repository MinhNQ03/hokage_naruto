// J448 — lệnh RIÊNG của dịch vụ bot (work/server/bots/runner.js). Phiên người chơi thường gọi ⇒ lỗi như
// lệnh lạ (không lộ tính năng). Luật ở ../bots.js.
const S = require("../state");
const { E } = require("../errors");
const BOTS = require("../bots");

module.exports = {
  BotWalletTopUp: (params = []) => {
    const st = S.getState();
    if (!BOTS.isBot(st)) return E.invalidMsg("Lệnh không hợp lệ");
    const r = BOTS.topUp(st, Number((params || [])[0]));
    if (r.error) return E.invalidMsg("bot_topup: " + r.error + (r.cap !== undefined ? " " + r.used + "/" + r.cap : ""));
    return r;
  },

  // BotGrow [templateCharacterId]: chép đội hình mẫu (bots.growFrom). Đọc mẫu bất đồng bộ (chỉ đọc, như dựng thẻ
  // đội thủ); sửa state trong `done` — index.js chụp persist ngay trước `done` nên thay đổi được ghi DB.
  BotGrow: (params = []) => {
    const st = S.getState();
    if (!BOTS.isBot(st)) return E.invalidMsg("Lệnh không hợp lệ");
    const id = Number((params || [])[0]) || 0;
    if (!id) return E.invalidMsg("bot_grow: thiếu mẫu");
    return {
      __async: require("../db/characters").loadManyReadOnly([id]),
      done: (rows, err) => {
        if (err || !rows || !rows[0]) return E.invalidMsg("bot_grow: không đọc được mẫu");
        const r = BOTS.growFrom(st, rows[0]);
        if (r.error) return E.invalidMsg("bot_grow: " + r.error);
        if (r.grown) st.push("PlayerAttr", st.attr);
        return r;
      },
    };
  },
};
