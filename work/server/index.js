// Local mock backend for Shinobi Saga (Ninja Rebirth) browser testing.
// HTTP /auth for signin/signup; WebSocket /rpc-style JSON protocol {func_name, params} -> {func_name, data}.
// Every account (new or existing) plays the same local player (userId 1); see state.js.
const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = 8899;
const SESSION = "local-session";
// One stable numeric id per account name (FNV-1a): the client stores the saved battle lineup and the
// tutorial step under "<id>common_army" / "game_guide_step_<id>", so a shared id made every new
// account start with the previous account's lineup and guide step (#16). Same account -> same id.
function accountId(name) {
  const s = String(name || "guest");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 100000 + ((h >>> 0) % 900000);
}
const NOW = () => Math.floor(Date.now() / 1000);

const STATE = require("./state");
const player = STATE.player;
const playerAttr = STATE.attr;
// Fight sessions belong to the battle scene the client is showing; a closed socket means that
// scene is gone, so its sign can never be settled and must not linger.
const FIGHT_SESSION = require("./fight_session");

// Shared currency view for handler modules (ShopPriceType ids from the client config).
global.__currency = STATE.currency;
global.__player = playerAttr;

// Handler table (core commands, then handlers_ext.js, then handlers/*.js in file order) lives in
// rpc_handlers.js so the audits load exactly the same commands the server serves.
const handlers = require("./rpc_handlers").loadHandlers();

const httpServer = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  const u = new URL(req.url, "http://localhost");
  if (req.method === "POST" && u.pathname === "/auth") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const api = u.searchParams.get("api");
      res.setHeader("Content-Type", "application/json");
      console.log("[HTTP] api=" + api);
      let args = [];
      try { args = JSON.parse(body || "[]"); } catch (e) { args = []; }
      if (!Array.isArray(args)) args = [];
      const accountName = String((args && args[0]) || "");
      switch (api) {
        case "signin":
        case "signup":
          return res.end(JSON.stringify([accountId(accountName), SESSION]));
        case "check_guest_user":
          return res.end(JSON.stringify(["admin", "admin", accountId("admin"), SESSION]));
        case "get_server_list":
          return res.end(JSON.stringify({ servers: [{ id: 1, host: "127.0.0.1", port: PORT, serverip: "127.0.0.1:" + PORT, name: "S1 Làng Lá", newer: 1, hot: 1, remark: "local", status: 1 }] }));
        case "get_notifications":
          return res.end(JSON.stringify([]));
        case "change_password":
        case "change_username":
          return res.end(JSON.stringify([accountId(accountName), SESSION]));
        default:
          return res.end(JSON.stringify({ err_code: 1, err_msg: "unsupported api: " + api }));
      }
    });
    return;
  }
  if (req.method === "GET" && u.pathname === "/static/clientConfigData.json") {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ hotfix: [] }));
  }
  // Local-only shutdown hook so regress.sh can restart the mock without walking /proc (readlink is
  // blocked in the sandbox). Only the loopback may call it.
  if (req.method === "GET" && u.pathname === "/__shutdown") {
    const addr = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    if (addr === "127.0.0.1" || addr === "::1") {
      res.end("ok");
      setTimeout(() => process.exit(0), 20);
    } else {
      res.statusCode = 403;
      res.end("forbidden");
    }
    return;
  }
  res.statusCode = 404;
  res.end("not found");
});

const wss = new WebSocketServer({ server: httpServer });
wss.on("connection", (ws) => {
  let lastAttr = JSON.stringify(playerAttr);
  // Player.rander (the PlayerInfo reply) is what fills gamePlayer and sets _last_lv; a PlayerAttr
  // push before it makes team_lv (default 1) > _last_lv (0), so the client pops TeamLevelUpView
  // with last_lv 0 and throws (Config.level[0].init_sp on a broken level). Nothing is pushed until
  // that reply: the client gets the current values from PlayerInfo itself.
  let ready = false;
  // The player this socket logged in as (Login). Each command runs as that player, so per-player
  // tables (fight sessions, guide step) never act on another socket's player.
  let connPlayer = 0;
  ws.on("close", () => FIGHT_SESSION.clearFor(connPlayer || STATE.currentPlayerId()));
  ws.on("message", (raw) => {
    let pkg;
    try { pkg = JSON.parse(raw.toString()); } catch (e) { return; }
    const name = pkg.func_name;
    console.log("[WS] <- " + name + " " + JSON.stringify(pkg.params));
    const fn = handlers[name];
    if (!fn) console.log("[WS] unhandled command: " + name);
    if (connPlayer) STATE.setPlayerId(connPlayer);
    let result;
    try {
      result = fn ? fn(pkg.params) : {};
    } catch (e) {
      // A broken handler must fail its own request, not take the whole mock server down.
      console.log("[WS] handler error in " + name + ": " + e.stack);
      result = { error: { code: -1, msg: "Lỗi máy chủ test: " + name } };
    }
    const out = { func_name: name, data: result };
    // The client reads failures from pkg.error.{code,msg} (Macro.js getPkgError), not from data.
    if (result && typeof result === "object" && (result.error || result.err_code)) {
      const { error, err_code, err_msg, ...rest } = result;
      out.error = error || { code: err_code, msg: err_msg || "" };
      out.msg = out.error.msg; // custom screens (Raid) read packet.msg
      out.data = rest;
    }
    // Like the real server, push what changed: Item/Equip/Hero/Hero2Soul before the reply (BuyBox
    // reads Hero2Soul before showing its popup), PlayerAttr after it.
    for (const p of STATE.takePushes()) ws.send(JSON.stringify(p));
    ws.send(JSON.stringify(out));
    if (name === "Login") connPlayer = STATE.currentPlayerId();
    if (name === "PlayerInfo") ready = true;
    const attrNow = JSON.stringify(playerAttr);
    if (attrNow !== lastAttr) {
      if (ready) ws.send(JSON.stringify({ func_name: "PlayerAttr", data: playerAttr }));
      lastAttr = attrNow;
    }
  });
});

httpServer.listen(PORT, "127.0.0.1", () => console.log("Mock backend on http://127.0.0.1:" + PORT));
