// T1c regression: no PlayerAttr push may reach the client before the PlayerInfo reply.
// Why: Player.rander (the PlayerInfo reply) fills gamePlayer and sets _last_lv; a push arriving
// earlier makes team_lv (default 1) > _last_lv (0), so Player.js:100 opens TeamLevelUpView with
// last_lv 0 and throws "Cannot read properties of undefined (reading 'init_sp')" (browser console).
// Flow: BuyGoods2 [2001] (10 diamonds -> 10000 gold, so the attr really changes) BEFORE PlayerInfo
//   -> no PlayerAttr push in that window; PlayerInfo reply carries the new gold
//   -> a purchase after the init still pushes PlayerAttr (gold = value read from PlayerInfo + VALUE).
// #124: mua vàng có BẠO KÍCH ×2 (`server/gold_crit.js`, tỉ lệ `global_var.BUY_GOLD_CRIT`) nên vàng
// tăng không còn luôn = `value`. File này kiểm THỨ TỰ push, nên vàng tăng được nhận theo luật:
// = value (không bạo kích) hoặc = 2×value và lượt đó CÓ push `Goods2Crit` (bạo kích).
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const row = CONFIG.goods2.filter((r) => r.id === 2001)[0];
const VALUE = Number(row.value); // first tier, only used in the comment above
const MULT = 2; // ShopGold.js:162 "x2"

const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
let purchases = 0;
let pushesBeforeInfo = 0;
let goldAtInfo = null;
let lastValue = 0; // value of the latest purchase (the tier grows, so read it from the reply)
let critSeen = false; // đã thấy push Goods2Crit cho lượt đang chạy
let crit2 = false;    // lượt thứ 2 (sau PlayerInfo) có bạo kích hay không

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
    const want = goldAtInfo + lastValue * (crit2 ? MULT : 1);
    const ok = pushesBeforeInfo === 0 && data.gold === want;
    done(ok, "push sau init: gold = " + data.gold + " | kỳ vọng " + want + " (bạo kích ×" + (crit2 ? MULT : 1) + ") | push trước PlayerInfo: " + pushesBeforeInfo + " (kỳ vọng 0)");
    return;
  }
  // Bạo kích của lượt mua vàng đi kèm push `Goods2Crit`, tới TRƯỚC reply của chính lượt đó.
  if (pkg.func_name === "Goods2Crit") { critSeen = true; return; }
  if (pkg.func_name === "BuyGoods2") {
    if (pkg.error) return done(false, "FAIL: BuyGoods2 lỗi: " + JSON.stringify(pkg.error));
    purchases++;
    if (pkg.data && typeof pkg.data.value === "number") lastValue = pkg.data.value;
    if (purchases === 1) {
      // Let the (wrongly early) push arrive if the server sent one, then initialise the client.
      setTimeout(() => ws.send(JSON.stringify({ func_name: "PlayerInfo", params: [] })), 300);
    } else {
      crit2 = critSeen;
    }
    return;
  }
  if (pkg.func_name === "PlayerInfo" && goldAtInfo === null) {
    const attr = pkg.data && pkg.data.player_attr;
    if (!attr || typeof attr.gold !== "number") return done(false, "FAIL: PlayerInfo thiếu player_attr.gold");
    goldAtInfo = attr.gold;
    critSeen = false;
    ws.send(JSON.stringify({ func_name: "BuyGoods2", params: [2001] }));
  }
});
