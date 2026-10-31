// Non-fight commands that still reported missing fields (see work/tools/missing_data.json).
// Field names follow the client listeners.
const S = require("../state");

// Đội hình THỦ của chính người chơi cho đấu trường bóng tối / liên server: client đọc
// rank.def_heros_1..3 (ShadowView.js:107-183, CrossPkView.js:149-183) và, khi chuỗi RỖNG, tự gửi
// SetDarkArenaLineup bằng ninja của mình. Trước T4c mock trả sẵn 5 ninja 10010 cấp 100 (tài khoản mới
// không có ninja nào như vậy). Nay lấy từ đội hình đã lưu của nhân vật (S.arena.*_lineups).
const savedLineup = (bag, col) => {
  const ids = ((bag[1] || [])[col] || []).filter((id) => S.heroes[id]);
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
  GetHeroLineup: () => ({ lineup: { def_heros: [] } }),
  GetGroupLinuUp: () => ({ lineup: { heros: "[]" } }),
  CrossArenaInfo: () => ({ rank: rankBlock(S.arena.cross_lineups), fightCount: 0 }),
  DarkArenaInfo: () => ({ rank: rankBlock(S.arena.dark_lineups), fightCount: 0 }),
  CrossDarkArenaInfo: () => ({ rank: rankBlock(S.arena.cross_dark_lineups), fightCount: 0 }),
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
  GetGroupFighter: () => ({ fighter: { role: 1, hero_id: 0 } }),
  CsGetGroupFighter: () => ({ fighter: { role: 1, hero_id: 0 } }),
  Secret: () => ({ secret: {} }),
  DeleteSecret: () => ({ secret: {} }),
};
