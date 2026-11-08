// Single source of truth for the RPC handler table, so tools/ (delta_audit, regress robustness) audit
// exactly what index.js serves. Load order: the core commands below, then handlers_ext.js, then every
// handlers/*.js in file-name order — later files override earlier ones (zz_*, zzz_* win).
const fs = require("fs");
const path = require("path");

// Core commands answered by index.js itself (no account data needed). Login is handled specially by
// index.js (session -> account -> character, loading the character id from Postgres), so it is not
// part of this table: the per-player id is the DB character id, not a value a handler could set here.
const CORE = {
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
  // Client reads data.facebook_group_url / data.facebook_page_url and opens them in a web view
  // (MainScene.js:2880-2895, ActivityDataManager.js:140-160); a bare `url` was never read (#45).
  GetFaceBookUrl: () => ({ facebook_group_url: "", facebook_page_url: "", url: "" }),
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
