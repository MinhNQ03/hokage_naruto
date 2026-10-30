// Non-fight commands that still reported missing fields (see work/tools/missing_data.json).
// Field names follow the client listeners; hero ids come from the seeded admin heroes.
const path = require("path");
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const DEF_HEROES = (CONFIG.hero_quality || []).slice(0, 5).map((r) => ({ hero_id: r.hero_id, lv: 100 }));
const DEF_JSON = JSON.stringify(DEF_HEROES);
const rankBlock = { rank: 0, def_heros_1: DEF_JSON, def_heros_2: DEF_JSON, def_heros_3: DEF_JSON };

const guideState = require("../state").guide;

module.exports = {
  // Tutorial step: 0 = story intro + newbie battle, >= 12 finished (state.js: 12 only for MOCK_ADMIN);
  // SetLastGuide persists whatever the client reports (until the mock restarts).
  GetLastGuide: () => ({ lastGuideId: guideState.step }),
  SetLastGuide: (params) => { const s = Number(params && params[0]); if (Number.isFinite(s)) guideState.step = s; return { lastGuideId: guideState.step }; },
  OpenTowerBox: () => ({ item: [{ type: 1, item_id: 20001, amount: 1 }], layer: 1 }),
  GetHeroLineup: () => ({ lineup: { def_heros: DEF_HEROES } }),
  GetGroupLinuUp: () => ({ lineup: { heros: DEF_JSON } }),
  CrossArenaInfo: () => ({ rank: rankBlock, fightCount: 0 }),
  DarkArenaInfo: () => ({ rank: rankBlock, fightCount: 0 }),
  CrossDarkArenaInfo: () => ({ rank: rankBlock, fightCount: 0 }),
  Get: () => ({ key: "", value: 0 }),
  Chat: (params) => ({
    chat: { player_id: 1, send_to: Number((params && params[2]) || 0), type: Number((params && params[0]) || 0), value: String((params && params[3]) || "") },
    value: 0,
  }),
  NinjaFightInfo: () => ({
    fightWaves: [],
    hasPass3: 0,
    ninjaFight: { difficult: 1, current_wave: 1, hero_info: [], hire_hero: [], hire_info: {}, hire_key: "" },
  }),
  PlayerGroupInfo: () => ({ group: {}, playerGroup: {} }),
  GetGroupFighter: () => ({ fighter: { role: 1, hero_id: 0 } }),
  CsGetGroupFighter: () => ({ fighter: { role: 1, hero_id: 0 } }),
  Secret: () => ({ secret: {} }),
  DeleteSecret: () => ({ secret: {} }),
};
