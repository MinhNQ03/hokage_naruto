// T1c-3 regression: feeding a tailed beast must move the numbers the player sees.
// UpgradeBeastByStone [heroId, beastId] spends BEAST_PER_STONE diamonds for BEAST_PER_STONE_EXP exp
// (TailsUpgrade.js:932/958); the bar the client draws is BeastInfo.Beasts[heroId][..].lv/exp.
// Flow: PlayerInfo (KC) -> mua 20 hồn Naruto (shop Bó Ren) -> UnlockBreast [hero] -> BeastInfo (beasts of that hero)
//   -> UpgradeBeastByStone -> BeastInfo (exp/lv must grow) -> PlayerInfo (KC down by BEAST_PER_STONE).
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const GV = {};
for (const g of CONFIG.global_var) GV[g.k] = g.v_string;
const HERO = require(require("path").join(__dirname, "../../server/data/starter.json")).heroes[0].id; // ninja khởi đầu duy nhất của tài khoản mới (game thật: Rock Lee)
// T4c: tài khoản mới KHÔNG có vĩ thú nào, mở khoá cần 20 hồn của chính ninja (BEAST_UNLOCK_NEED_SOUL,
// beast.md). Shop Bó Ren bán 20 hồn/lần (BuySoulShopItem), nên mua 1 lần trước khi mở. Hồn KHÔNG bị trừ.
const SOUL_HERO = HERO;
const STONE = Number(GV.BEAST_PER_STONE);
// A beast at its last config level cannot gain exp (store.addExp drops it), so only the charge is
// checked then; otherwise the bar must really move.
const maxLv = (beastId) => Math.max(...CONFIG.beast.filter((b) => b.id === beastId).map((b) => b.level));

let stone0 = null;
let beast = null;
let step = "start";
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
const send = (fn, params) => ws.send(JSON.stringify({ func_name: fn, params }));
const done = (ok, msg) => { console.log(msg); console.log(ok ? "PASS" : "FAIL"); ws.close(); process.exit(ok ? 0 : 1); };
const timeout = setTimeout(() => done(false, "FAIL: timeout"), 15000);

ws.on("open", () => send("PlayerInfo", []));

ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  if (pkg.error) return done(false, "FAIL: " + pkg.func_name + " lỗi: " + JSON.stringify(pkg.error));
  const d = pkg.data || {};
  if (pkg.func_name === "PlayerInfo") {
    if (step === "start") {
      stone0 = d.player_attr.stone;
      step = "souls";
      return send("BuySoulShopItem", [SOUL_HERO, 1]);
    }
    const stone = d.player_attr.stone;
    if (stone !== stone0 - STONE) return done(false, "FAIL: KC " + stone0 + " -> " + stone + ", kỳ vọng -" + STONE);
    return done(true, "PASS: KC -" + STONE + " (còn " + stone + "), vĩ thú cấp " + beast.lv + " exp " + beast.exp);
  }
  if (pkg.func_name === "BuySoulShopItem") {
    if (step !== "souls") return done(false, "FAIL: mua hồn ngoài luồng");
    step = "unlock";
    return send("UnlockBreast", [HERO]);
  }
  if (pkg.func_name === "UnlockBreast") {
    const owned = ((d.Beasts || {})[HERO] || []).length;
    if (owned !== 1) return done(false, "FAIL: mở khoá phải ra ĐÚNG 1 vĩ thú, thực tế " + owned);
    step = "info-beast";
    return send("BeastInfo", []);
  }
  if (pkg.func_name === "UpgradeBeastByStone") { step = "after-beast"; return send("BeastInfo", []); }
  if (pkg.func_name === "BeastInfo") {
    const list = (d.Beasts || {})[HERO] || [];
    if (!list.length) return done(false, "FAIL: BeastInfo không có vĩ thú cho hero " + HERO);
    if (step === "info-beast") {
      beast = Object.assign({}, list[0]);
      step = "after-beast";
      return send("UpgradeBeastByStone", [HERO, beast.beast_id]);
    }
    const after = list.find((b) => b.beast_id === beast.beast_id);
    const maxed = beast.lv >= maxLv(beast.beast_id);
    if (!maxed && after.lv + "@" + after.exp === beast.lv + "@" + beast.exp) {
      return done(false, "FAIL: nuôi vĩ thú không đổi gì (" + beast.lv + "@" + beast.exp + " -> " + after.lv + "@" + after.exp + ")");
    }
    if (maxed) console.log("  (vĩ thú đã cấp tối đa " + beast.lv + " — chỉ kiểm tra trừ KC)");
    beast = Object.assign({}, after);
    step = "after-feed";
    return send("PlayerInfo", []);
  }
});
