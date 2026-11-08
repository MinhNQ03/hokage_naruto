// Bổ sung MỘT trường cho hồ sơ người chơi mở từ tên người nói trong chat.
//
// ChatContentItemRender.js:122-134 bấm tên/avatar người gửi → ChatHeroPopup(obj, data) và popup đọc
// `data.group_name` để hiện dòng "Đến từ bang hội <tên>" (ChatHeroPopup.js:43). Reply của
// handlers/g3.js (một chủ của lệnh GetPlayerInfo) chỉ có `player`/`player_attr` nên MỌI người chơi đều
// hiện "Chưa gia nhập Bang Hội", kể cả người đang ở trong bang.
//
// Luật "ai ở bang nào" nằm ở guild_store.js, nên ở đây KHÔNG viết lại lệnh: gọi đúng bản của g3 rồi
// thêm trường. File nạp sau g3.js và là file CUỐI định nghĩa GetPlayerInfo (kiểm bằng
// `grep -ln "GetPlayerInfo" work/server/handlers work/server/handlers_ext.js`).
const g3 = require("./g3");
const S = require("../state");
const GUILD = require("../guild_store");

module.exports = {
  GetPlayerInfo: (params = []) => {
    const out = g3.GetPlayerInfo(params);
    if (!out || out.error) return out; // lý do (không tìm thấy người chơi...) do g3 quyết
    const id = Number(params[0]) || Number(S.currentPlayerId()) || 0;
    const add = (o) => {
      if (!o || o.error) return o;
      const g = id ? GUILD.guildOf(id) : null;
      return Object.assign({}, o, { group_name: g ? String(g.name || "") : "" });
    };
    // T58: người offline trả `{__async, done}` — bọc `done` để vẫn thêm group_name.
    if (out.__async) return { __async: out.__async, done: (res, err) => add(out.done(res, err)) };
    return add(out);
  },
};
