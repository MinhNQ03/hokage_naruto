// T1c regression (review): buying arena fights must raise the REMAINING count.
// ArenaInfo.fightCount is the number of fights ALREADY used: PkVo.js:19 "剩余次数",
// PkView.js:131 (còn lại = DAILY_FIGHTS - fightCount), :193 (nút mua hiện khi đã dùng hết),
// PkFoeItemRender.js:50. So ArenaFight adds one and BuyGoods2 [3001] takes used fights away.
// Flow: đăng nhập tài khoản mới -> DailyGet(count) -> ArenaInfo (rem = 5 - fightCount)
//   -> ArenaFight (1 trận) -> ArenaInfo (rem giảm 1) -> BuyGoods2 [3001] (KC - giá cấp hiện tại)
//   -> ArenaInfo (rem tăng lại) -> PlayerInfo (KC đúng bằng KC cũ - giá).
//
// T12 (arena_ladder.js): tài khoản mới nhận hạng TRỐNG ngẫu nhiên 2000–4000 và NPC là 900000+hạng, nên
// đối thủ phải lấy từ MatchFighters như client (PkView.js vẽ 5 ô lấy từ MatchFighters) — không viết cứng
// fighter_id 900001 (hạng 1 có thể đã do một nhân vật thật giữ). Phiên /rpc dùng chung còn có thể đang
// chờ 600 s của phép kiểm khác, nên dùng phiên ĐĂNG NHẬP riêng như người chơi thật.
const path = require("path");
const ARENA = require("../arena_foe");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const DAILY_FIGHTS = 5; // PkView.DAILY_FIGHTS
const rows = CONFIG.goods2.filter((r) => r.id === 3001);
const priceFor = (count) => Number((rows[count] || rows[rows.length - 1]).price);
const rem = [];
const ACC = "t1c_arena_" + String(Date.now()).slice(-7);

const auth = (api, args) => fetch("http://127.0.0.1:" + PORT + "/auth?api=" + api, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(args),
}).then((r) => r.json());

(async () => {
  let ws;
  let stone0 = null;
  let price = null;
  try {
    const [uid, sess] = await auth("signup", [ACC, "123456"]);
    ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
    const waiting = new Map();
    ws.on("message", (m) => {
      const pkg = JSON.parse(m.toString());
      const cb = waiting.get(pkg.func_name);
      if (cb) { waiting.delete(pkg.func_name); cb(pkg); }
    });
    await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
    const send = (fn, params) => new Promise((res) => {
      waiting.set(fn, res);
      ws.send(JSON.stringify({ func_name: fn, params }));
      setTimeout(() => { if (waiting.has(fn)) { waiting.delete(fn); res({ timeout: true }); } }, 5000);
    });
    const ask = async (fn, params) => {
      const r = await send(fn, params);
      if (r.timeout) throw new Error(fn + " không trả lời");
      if (r.error) throw new Error(fn + " lỗi: " + JSON.stringify(r.error));
      return r.data || {};
    };

    await ask("Login", [uid, sess, 0]);
    stone0 = Number((await ask("PlayerInfo", [])).player_attr.stone);
    price = priceFor(Number((await ask("DailyGet", ["PLAYER_GOODS2_COUNT_ID_3001"])).value) || 0);
    rem.push(DAILY_FIGHTS - Number((await ask("ArenaInfo", [])).fightCount));
    // Đối thủ: ô đầu tiên client vẽ (khoá MatchFighters là hạng của đối thủ, fighter_id = 900000+hạng).
    // Luật "đối thủ đấu trường" nằm MỘT chỗ: work/tools/arena_foe.js (MatchFighters như client).
    // `ask` của test này trả thẳng `data`; arena_foe cần package {data} ⇒ dùng `send`.
    const foeId = await ARENA.foeId((cmd, params) => send(cmd, params));
    if (!foeId) throw new Error("MatchFighters rỗng — không có đối thủ nào");
    await ask("ArenaFight", [foeId, 1, 0, 0, 12345]);
    rem.push(DAILY_FIGHTS - Number((await ask("ArenaInfo", [])).fightCount));
    await ask("BuyGoods2", [3001]);
    rem.push(DAILY_FIGHTS - Number((await ask("ArenaInfo", [])).fightCount));
    const stone1 = Number((await ask("PlayerInfo", [])).player_attr.stone);

    const stoneOk = stone1 === stone0 - price;
    const ok = rem[1] < rem[0] && rem[2] > rem[1] && stoneOk;
    console.log("remCount: " + rem.join(" -> ") + " (kỳ vọng giảm 1 khi đánh, tăng khi mua) | KC " + stone0 +
      " -> " + stone1 + " (kỳ vọng -" + price + ")");
    console.log(ok ? "PASS" : "FAIL");
    ws.close();
    process.exit(ok ? 0 : 1);
  } catch (e) {
    console.log("FAIL: " + e.message);
    if (ws) ws.close();
    process.exit(1);
  }
})();
