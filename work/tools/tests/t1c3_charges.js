// T1c-3 regression: every command that charges a currency must take the config amount, and every
// command without the data to do it right must fail with a message instead of a silent success.
//   BuySoulShopItem [heroId, slot, playerId]  ShopBoRen "×20" souls must land in the bag (Item push)
//   RefreshTask [1 vàng | 2 kim cương]        TASK_GOLD_REFRESH_COST / TASK_STONE_REFRESH_COST
//   BuyWorldChatCount                         goods2 11001 price
//   ClearDarkArenaFightCD / GetLvReward / UseGiftBagCode  -> error, and no currency may be taken
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const GV = {};
for (const g of CONFIG.global_var) GV[g.k] = g.v_string;
const HERO = 10010; // soul shop sells heroes that own a soul item (item_type 2, merge_id = hero id)
const SOUL = HERO + 10000; // state.addHero: a duplicate hero becomes hero id + 10000
const CHAT_PRICE = Number(CONFIG.goods2.find((r) => r.id === 11001).price);

const attr = { gold: 0, stone: 0 };
const bag = {};
const fails = [];
let pending = new Map();

const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
const timeout = setTimeout(() => { console.log("FAIL: timeout"); process.exit(1); }, 20000);

function ask(fn, params = []) {
  return new Promise((resolve) => {
    pending.set(fn, resolve);
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
}
function readAttr() { return { gold: attr.gold, stone: attr.stone }; }
function check(name, cond, msg) { if (cond) console.log("  OK   " + name + " " + msg); else { fails.push(name + ": " + msg); console.log("  FAIL " + name + " " + msg); } }

ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  if (pkg.func_name === "Item" && pkg.data && pkg.data.item && pkg.data.item.item_id === SOUL) bag[SOUL] = pkg.data.item.amount;
  if (pkg.func_name === "PlayerInfo" && pkg.data && pkg.data.player_attr) {
    attr.gold = pkg.data.player_attr.gold;
    attr.stone = pkg.data.player_attr.stone;
  }
  const cb = pending.get(pkg.func_name);
  if (cb) { pending.delete(pkg.func_name); cb(pkg); }
});

ws.on("open", async () => {
  await ask("PlayerInfo");
  if (bag[SOUL]) { console.log("FAIL: tài khoản đã có hồn " + SOUL + " — dùng tài khoản mới (restart mock)"); process.exit(1); }

  // 1. Shop Bó Ren: 20 hồn vào túi, không trừ tiền (UI không hiện giá)
  let t0 = readAttr();
  let r = await ask("BuySoulShopItem", [HERO, 1, 1]);
  check("BuySoulShopItem", !r.error && (bag[SOUL] || 0) >= 20, "hồn " + SOUL + " trong túi = " + (bag[SOUL] || 0) + (r.error ? " (lỗi: " + r.error.msg + ")" : ""));
  await ask("PlayerInfo");
  check("BuySoulShopItem không trừ tiền", readAttr().gold === t0.gold && readAttr().stone === t0.stone, "vàng/KC " + t0.gold + "/" + t0.stone + " -> " + readAttr().gold + "/" + readAttr().stone);

  // 2. Mua lần 2: phải lỗi, không trừ thêm
  t0 = readAttr();
  r = await ask("BuySoulShopItem", [HERO, 1, 1]);
  check("BuySoulShopItem lần 2", !!r.error, r.error ? "lỗi đúng: " + r.error.msg : "đáng lẽ phải lỗi");
  await ask("PlayerInfo");
  check("lần 2 không trừ tiền", readAttr().gold === t0.gold && readAttr().stone === t0.stone, "không đổi");

  // 3. Làm mới nhiệm vụ bằng vàng / kim cương
  t0 = readAttr();
  r = await ask("RefreshTask", [1]);
  await ask("PlayerInfo");
  check("RefreshTask [1] trừ vàng", !r.error && readAttr().gold === t0.gold - Number(GV.TASK_GOLD_REFRESH_COST), (readAttr().gold - t0.gold) + " vàng (kỳ vọng -" + GV.TASK_GOLD_REFRESH_COST + ")" + (r.error ? " lỗi: " + r.error.msg : ""));
  t0 = readAttr();
  r = await ask("RefreshTask", [2]);
  await ask("PlayerInfo");
  check("RefreshTask [2] trừ KC", !r.error && readAttr().stone === t0.stone - Number(GV.TASK_STONE_REFRESH_COST), (readAttr().stone - t0.stone) + " KC (kỳ vọng -" + GV.TASK_STONE_REFRESH_COST + ")" + (r.error ? " lỗi: " + r.error.msg : ""));

  // 4. Mua lượt loa thế giới: giá goods2 11001
  t0 = readAttr();
  r = await ask("BuyWorldChatCount");
  await ask("PlayerInfo");
  check("BuyWorldChatCount trừ KC", !r.error && readAttr().stone === t0.stone - CHAT_PRICE, (readAttr().stone - t0.stone) + " KC (kỳ vọng -" + CHAT_PRICE + ")" + (r.error ? " lỗi: " + r.error.msg : ""));

  // 5. Lệnh chưa có dữ liệu: lỗi rõ ràng, không trừ tiền
  for (const [name, params] of [["ClearDarkArenaFightCD", []], ["GetLvReward", [1]], ["UseGiftBagCode", ["TEST"]]]) {
    t0 = readAttr();
    r = await ask(name, params);
    await ask("PlayerInfo");
    check(name, !!r.error, r.error ? "lỗi đúng: " + r.error.msg : "đáng lẽ phải lỗi");
    check(name + " không trừ tiền", readAttr().gold === t0.gold && readAttr().stone === t0.stone, "không đổi");
  }

  clearTimeout(timeout);
  console.log(fails.length ? "FAIL" : "PASS");
  ws.close();
  process.exit(fails.length ? 1 : 0);
});
