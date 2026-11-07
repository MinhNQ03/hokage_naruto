// Non-fight commands that still reported missing fields (see work/tools/missing_data.json).
// Field names follow the client listeners.
const S = require("../state");

// Đội hình THỦ của chính người chơi cho đấu trường bóng tối / liên server: client đọc
// rank.def_heros_1..3 (ShadowView.js:107-183, CrossPkView.js:149-183) và, khi chuỗi RỖNG, tự gửi
// SetDarkArenaLineup bằng ninja của mình. Trước T4c mock trả sẵn 5 ninja 10010 cấp 100 (tài khoản mới
// không có ninja nào như vậy). Nay lấy từ đội hình đã lưu của nhân vật (S.arena.*_lineups).
// J63 (#137): đội THỦ là cột 2 (`SetDarkArenaLineup [2, …]`), KHÔNG phải cột 1 (đội công) — trước đây
// đọc `bag[1]` nên màn Lôi Đài vẽ đội công vào chỗ "Đội hình thủ". Màn Lôi Đài nay do
// handlers/zzz_dark_arena.js trả (có đủ hạng/atk_heros/hour_point); hàm này chỉ còn cho 2 chế độ LSV.
const savedLineup = (bag, col, team) => {
  const ids = (((bag || {})[team || 2] || [])[col] || []).filter((id) => S.heroes[id]);
  return ids.length ? JSON.stringify(ids.map((hero_id) => ({ hero_id }))) : "";
};
const rankBlock = (bag) => ({ rank: 0, def_heros_1: savedLineup(bag, 0), def_heros_2: savedLineup(bag, 1), def_heros_3: savedLineup(bag, 2) });

module.exports = {
  // Tutorial step: 0 = story intro + newbie battle, >= 12 finished (state.js: 12 only for MOCK_ADMIN);
  // SetLastGuide persists whatever the client reports (until the mock restarts).
  GetLastGuide: () => ({ lastGuideId: S.guideStep() }),
  SetLastGuide: (params) => { S.setGuideStep(params && params[0]); return { lastGuideId: S.guideStep() }; },
  OpenTowerBox: () => ({ item: [{ type: 1, item_id: 20001, amount: 1 }], layer: 1 }),
  // Đội hình bang chiến của một thành viên: chưa ai lưu (SetGroupFightLineup chưa model) ⇒ rỗng, không
  // bịa 5 ninja cấp 100 không có trong tài khoản (bug #8x, bang_hoi.md "Hiện trạng mock").
  // J63: `DarkArenaInfo` (Lôi Đài, chế độ MỞ) chuyển sang handlers/zzz_dark_arena.js — bản cũ chỉ trả
  // `rank + fightCount`, thiếu atk_heros_*/lastFightTime/hour_point/total_point (bug #137).
  Get: () => ({ key: "", value: 0 }),
  Chat: (params) => ({
    chat: { player_id: S.currentPlayerId(), send_to: Number((params && params[2]) || 0), type: Number((params && params[0]) || 0), value: String((params && params[3]) || "") },
    value: 0,
  }),
  NinjaFightInfo: () => ({
    fightWaves: [],
    hasPass3: 0,
    ninjaFight: { difficult: 1, current_wave: 1, hero_info: [], hire_hero: [], hire_info: {}, hire_key: "" },
  }),
  // Chưa có bang: `playerGroup` phải là null (UnionView.js:46 kiểm `if (this._data.playerGroup)` —
  // object rỗng là truthy nên vào nhầm màn "đã có bang" với tên bang undefined, #80).
  PlayerGroupInfo: () => ({ group: null, playerGroup: null }),
  // #182 (J118): WarEmbattleView.js:54 guard `hero_info != ""` — `undefined != ""` là TRUE nên khi handler
  // thiếu 2 trường này, listener vào nhánh và `JSON.parse(undefined)` ⇒ SyntaxError ⇒ toast "Có lỗi khi
  // hiển thị dữ liệu" khi mở đội hình Bang Chiến (OpponentPlayerPopup.js:64). Dạng RỖNG HỢP LỆ mà chính
  // client dùng là chuỗi "" (không phải bỏ trường, cũng không phải `{}`).
  // `hire_key` cũng phải là "" (không phải bỏ trường): WarEmbattleView.js:381 `if (hire_key == "")` —
  // `undefined == ""` là FALSE nên rơi vào nhánh else và `JSON.parse(this._personData.hire_hero)` =
  // JSON.parse(undefined) ⇒ SyntaxError, cùng màn đội hình Bang Chiến khi bấm tab "Lính".
  GetGroupFighter: () => ({ fighter: { role: 1, hero_id: 0, hero_info: "", hire_info: "", hire_key: "" } }),
  CsGetGroupFighter: () => ({ fighter: { role: 1, hero_id: 0, hero_info: "", hire_info: "", hire_key: "" } }),
  Secret: () => ({ secret: {} }),
  DeleteSecret: () => ({ secret: {} }),
};
