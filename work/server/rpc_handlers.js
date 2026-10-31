// Single source of truth for the RPC handler table, so tools/ (delta_audit, regress robustness) audit
// exactly what index.js serves. Load order: the core commands below, then handlers_ext.js, then every
// handlers/*.js in file-name order — later files override earlier ones (zz_*, zzz_* win).
const fs = require("fs");
const path = require("path");

// Core commands answered by index.js itself (no account data needed).
const CORE = {
  // params[0] is the account user id from /auth (Game.js:337, LoginLogic.js:34): the mock keeps one
  // shared character, but the id the client keys its per-player storage by must follow the account.
  Login: (params = []) => { require("./state").setPlayerId(params[0]); return { player_id: require("./state").currentPlayerId() }; },
  // Client Cache.setServerTime reads data.time (seconds) and data.offset (timezone seconds).
  Time: () => ({ time: Math.floor(Date.now() / 1000), offset: 25200 }),
  GetLastGuide: () => ({ guide: 0 }),
  PlayerInfo: () => ({ player: require("./state").player, player_attr: require("./state").attr }),
  GetSecrets: () => ({ secrets: [] }),
  LanternInfo: () => ({}),
  Set: () => ({}),
  GetAllEventsProcess: () => ({ process_list: [] }),
  GetLvRewardInfo: () => ({ rewards: [], lv_rewards: [] }),
  MessageInfo: () => ({ messages: [], unread: 0 }),
  DailyGet: () => ({}),
  SignInInfo: () => ({}),
  SpInfo: () => ({ sp: 999 }),
  DailyInfo: () => ({}),
  GetAllEvents: () => ({ event_list: [] }),
  BeastInfo: () => ({ beasts: [] }),
  ServerInfo: () => ({}),
  GetHeros: () => ({ heros: [] }),
  GetFaceBookUrl: () => ({ url: "" }),
  ChatMessage: () => ({}),
  ChangeIcon: () => ({}),
  SetLastGuide: () => ({}),
  Get: () => ({}),
};

function loadHandlers() {
  const handlers = Object.assign({}, CORE);
  Object.assign(handlers, require("./handlers_ext"));
  const dir = path.join(__dirname, "handlers");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".js")).sort()) {
    Object.assign(handlers, require(path.join(dir, f)));
  }
  return handlers;
}

module.exports = { CORE, loadHandlers };
