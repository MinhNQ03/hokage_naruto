// T1c regression: the PlayerAttr push must be FLAT (gold/stone/team_lv at the top level), so the
// client's Player.updatePlayer(data.data) copies them onto gamePlayer and the HUD updates.
// Flow: PlayerInfo -> old gold; BuyBox [1,10] (Thiên Đường = 90000 gold, no gold in its drop pool)
// -> receive the PlayerAttr push -> simulate updatePlayer (copy keys) -> gold == old - price.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const GV = {};
for (const g of CONFIG.global_var) GV[g.k] = g.v_string;
const box = {};
for (const b of CONFIG.box) box[b.id] = b;
const PRICE = Math.round(box[Number(GV.NORMAL_BRONZE_ID)].open_price * 10 * Number(GV.BRONZE_TEN_DISCOUNT));

const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
let oldGold = null;
let buyboxReply = null;

const timeout = setTimeout(() => { console.log("FAIL: timeout chờ push PlayerAttr"); process.exit(1); }, 8000);

ws.on("open", () => ws.send(JSON.stringify({ func_name: "PlayerInfo", params: [] })));

ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  if (pkg.func_name === "PlayerInfo") {
    oldGold = pkg.data && pkg.data.player_attr && pkg.data.player_attr.gold;
    if (typeof oldGold !== "number") { console.log("FAIL: PlayerInfo thiếu player_attr.gold"); process.exit(1); }
    console.log("oldGold =", oldGold, "| PRICE(10x Thiên Đường) =", PRICE);
    ws.send(JSON.stringify({ func_name: "BuyBox", params: [1, 10] }));
    return;
  }
  if (pkg.func_name === "BuyBox") {
    if (pkg.error) { console.log("FAIL: BuyBox lỗi", JSON.stringify(pkg.error)); process.exit(1); }
    buyboxReply = pkg;
    return;
  }
  // T141: push ngay sau PlayerInfo chỉ mang avatar_frame_ids (không có gold) — bỏ qua, chờ push vàng.
  if (pkg.func_name === "PlayerAttr" && !(pkg.data && pkg.data.gold !== undefined)) return;
  if (pkg.func_name === "PlayerAttr") {
    clearTimeout(timeout);
    const data = pkg.data || {};
    // Simulate client Player.updatePlayer(data): copy each key onto gamePlayer.
    const gamePlayer = {};
    for (const k in data) gamePlayer[k] = data[k];

    const flatOk = data.player_attr === undefined;
    const goldOk = typeof data.gold === "number";
    const expOk = gamePlayer.gold === oldGold - PRICE;
    const hudFields = ["gold", "stone", "team_lv", "team_name", "vip_lv", "sp"];
    const fieldsOk = hudFields.every((f) => typeof data[f] !== "undefined");

    console.log("PlayerAttr data keys:", Object.keys(data).join(","));
    console.log("flat (không có player_attr):", flatOk);
    console.log("gold là số:", goldOk, "| gamePlayer.gold =", gamePlayer.gold, "| kỳ vọng =", oldGold - PRICE);
    console.log("HUD fields (gold,stone,team_lv,team_name,vip_lv,sp) đủ:", fieldsOk);

    const pass = flatOk && goldOk && expOk && fieldsOk && !!buyboxReply;
    console.log(pass ? "PASS" : "FAIL");
    ws.close();
    process.exit(pass ? 0 : 1);
  }
});
