// T1c regression (review): buying arena fights must raise the REMAINING count.
// ArenaInfo.fightCount is the number of fights ALREADY used: PkVo.js:19 "剩余次数",
// PkView.js:131 (còn lại = DAILY_FIGHTS - fightCount), :193 (nút mua hiện khi đã dùng hết),
// PkFoeItemRender.js:50. So ArenaFight adds one and BuyGoods2 [3001] takes used fights away.
// Flow: PlayerInfo -> DailyGet(count) -> ArenaInfo (rem = 5 - fightCount)
//   -> ArenaFight (1 trận) -> ArenaInfo (rem giảm 1) -> BuyGoods2 [3001] (KC - giá cấp hiện tại)
//   -> ArenaInfo (rem tăng lại) -> PlayerInfo (KC đúng bằng KC cũ - giá).
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const DAILY_FIGHTS = 5; // PkView.DAILY_FIGHTS
const rows = CONFIG.goods2.filter((r) => r.id === 3001);
const priceFor = (count) => Number((rows[count] || rows[rows.length - 1]).price);
const rem = [];
let stone0 = null;
let price = null;

const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
const send = (fn, params) => ws.send(JSON.stringify({ func_name: fn, params }));
const done = (ok, msg) => { console.log(msg); console.log(ok ? "PASS" : "FAIL"); ws.close(); process.exit(ok ? 0 : 1); };
const timeout = setTimeout(() => done(false, "FAIL: timeout"), 10000);
let step = "info";

ws.on("open", () => send("PlayerInfo", []));

ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  if (pkg.error) return done(false, "FAIL: " + pkg.func_name + " lỗi: " + JSON.stringify(pkg.error));

  if (step === "info" && pkg.func_name === "PlayerInfo") {
    stone0 = pkg.data.player_attr.stone;
    step = "count";
    return send("DailyGet", ["PLAYER_GOODS2_COUNT_ID_3001"]);
  }
  if (step === "count" && pkg.func_name === "DailyGet") {
    price = priceFor(Number(pkg.data.value) || 0);
    step = "rem0";
    return send("ArenaInfo", []);
  }
  if (step === "rem0" && pkg.func_name === "ArenaInfo") {
    rem.push(DAILY_FIGHTS - pkg.data.fightCount);
    step = "fight";
    return send("ArenaFight", [900001, 1, 0, 0, 12345]);
  }
  if (step === "fight" && pkg.func_name === "ArenaFight") {
    step = "rem1";
    return send("ArenaInfo", []);
  }
  if (step === "rem1" && pkg.func_name === "ArenaInfo") {
    rem.push(DAILY_FIGHTS - pkg.data.fightCount);
    step = "buy";
    return send("BuyGoods2", [3001]);
  }
  if (step === "buy" && pkg.func_name === "BuyGoods2") {
    step = "rem2";
    return send("ArenaInfo", []);
  }
  if (step === "rem2" && pkg.func_name === "ArenaInfo") {
    rem.push(DAILY_FIGHTS - pkg.data.fightCount);
    step = "final";
    return send("PlayerInfo", []);
  }
  if (step === "final" && pkg.func_name === "PlayerInfo") {
    clearTimeout(timeout);
    const stoneOk = pkg.data.player_attr.stone === stone0 - price;
    const ok = rem[1] < rem[0] && rem[2] > rem[1] && stoneOk;
    done(ok, "remCount: " + rem.join(" -> ") + " (kỳ vọng giảm 1 khi đánh, tăng khi mua) | KC " + stone0 +
      " -> " + pkg.data.player_attr.stone + " (kỳ vọng -" + price + ")");
  }
});
