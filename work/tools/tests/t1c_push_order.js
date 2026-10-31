// T1c regression: no PlayerAttr push may reach the client before the PlayerInfo reply.
// Why: Player.rander (the PlayerInfo reply) fills gamePlayer and sets _last_lv; a push arriving
// earlier makes team_lv (default 1) > _last_lv (0), so Player.js:100 opens TeamLevelUpView with
// last_lv 0 and throws "Cannot read properties of undefined (reading 'init_sp')" (browser console).
// Flow: BuyGoods2 [2001] (10 diamonds -> 10000 gold, so the attr really changes) BEFORE PlayerInfo
//   -> no PlayerAttr push in that window; PlayerInfo reply carries the new gold
//   -> a purchase after the init still pushes PlayerAttr (gold = value read from PlayerInfo + VALUE).
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const row = CONFIG.goods2.filter((r) => r.id === 2001)[0];
const VALUE = Number(row.value); // first tier, only used in the comment above

const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
let purchases = 0;
let pushesBeforeInfo = 0;
let goldAtInfo = null;
let lastValue = 0; // value of the latest purchase (the tier grows, so read it from the reply)

const done = (ok, msg) => { console.log(msg); console.log(ok ? "PASS" : "FAIL"); ws.close(); process.exit(ok ? 0 : 1); };
const timeout = setTimeout(() => done(false, "FAIL: timeout"), 8000);

ws.on("open", () => ws.send(JSON.stringify({ func_name: "BuyGoods2", params: [2001] })));

ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  if (pkg.func_name === "PlayerAttr") {
    if (goldAtInfo === null) { pushesBeforeInfo++; return; }
    if (purchases < 2) return;
    clearTimeout(timeout);
    const data = pkg.data || {};
    const ok = pushesBeforeInfo === 0 && data.gold === goldAtInfo + lastValue;
    done(ok, "push sau init: gold = " + data.gold + " | kỳ vọng " + (goldAtInfo + lastValue) + " | push trước PlayerInfo: " + pushesBeforeInfo + " (kỳ vọng 0)");
    return;
  }
  if (pkg.func_name === "BuyGoods2") {
    if (pkg.error) return done(false, "FAIL: BuyGoods2 lỗi: " + JSON.stringify(pkg.error));
    purchases++;
    if (pkg.data && typeof pkg.data.value === "number") lastValue = pkg.data.value;
    if (purchases === 1) {
      // Let the (wrongly early) push arrive if the server sent one, then initialise the client.
      setTimeout(() => ws.send(JSON.stringify({ func_name: "PlayerInfo", params: [] })), 300);
    }
    return;
  }
  if (pkg.func_name === "PlayerInfo" && goldAtInfo === null) {
    const attr = pkg.data && pkg.data.player_attr;
    if (!attr || typeof attr.gold !== "number") return done(false, "FAIL: PlayerInfo thiếu player_attr.gold");
    goldAtInfo = attr.gold;
    ws.send(JSON.stringify({ func_name: "BuyGoods2", params: [2001] }));
  }
});
