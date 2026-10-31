// T4a — bug class "màn mở đầu tính năng nhận reply sai DẠNG" (#69 Tranh Bá, #80 bang hội).
//
// Người chơi thấy: vào Tranh Bá bấm ải đầu tiên là game văng (TypeError); vào Bang Hội lại thấy màn
// "đã có bang" với tên bang trống dù chưa vào bang nào.
// Kỳ vọng đối chiếu với CHÍNH mã client (field client đọc + cách dùng):
//  · `NinjaFightInfo.fightWaves[i]` — EnemyInforView.js:27 `obj["npc"].split(",")`,
//    :42-45 `obj.npc_lv` / `obj.npc_name`, EnemyInforItem.js:18 `obj.npc_quality`
//    (dùng `#head_quality_<n>.png`), ExpeditionEmbattleView.js:697 `MonsterUnitGenerater.gen(hero_id,
//    npc_quality, npc_lv, 0)`.
//  · `PlayerGroupInfo.playerGroup` — UnionView.js:46 `if (this._data.playerGroup)` → object rỗng là
//    truthy nên phải là null khi chưa có bang; `group` cùng nghĩa (UnionWarView.js:325).
//  · Các màn mở đầu khác: kiểm container mà client duyệt ngay khi mở màn (ArenaRank.ranks,
//    PlayerTowerInfo.layer, ChapterInfo.chapters, BagInfo.items, GetHeros.heros, MessageInfo.messages,
//    DailyInfo.dailyCount, ShopInfo.playerShop.info, GetAllEvents.events, LuckyInfo.luckys/items).
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const PORT = Number(process.env.MOCK_PORT || 8899);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isArr = (v) => Array.isArray(v);

const heroIds = new Set(CONF.hero.map((h) => Number(h.id)));

function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 3000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}
const data = (reply) => (reply && reply.data) || {};

(async () => {
  const stamp = Date.now();
  const pw = "pw" + stamp;
  const up = await auth("signup", ["t4a_open_" + stamp, pw]);
  const sock = await connect();
  await sock.ask("Login", [up[0], up[1], 1]);
  await sock.ask("PlayerInfo", []);

  // ---- 1. Tranh Bá (#69): mỗi đợt phải có đủ 4 field đội hình địch
  const nf = data(await sock.ask("NinjaFightInfo", []));
  check(isArr(nf.fightWaves) && nf.fightWaves.length > 0, "NinjaFightInfo.fightWaves là mảng có " + (nf.fightWaves || []).length + " đợt");
  let wavesOk = true;
  for (const w of nf.fightWaves || []) {
    const npc = String(w.npc || "");
    const ids = npc.split(",").filter(Boolean).map(Number);
    const ok = ids.length > 0 && ids.every((id) => heroIds.has(id)) &&
      Number.isFinite(Number(w.npc_lv)) && typeof w.npc_name === "string" && String(w.npc_name).length > 0 &&
      Number.isFinite(Number(w.npc_quality));
    if (!ok) {
      wavesOk = false;
      console.log("FAIL  đợt " + w.wave + ": npc=" + JSON.stringify(w.npc) + " npc_lv=" + w.npc_lv + " npc_name=" + JSON.stringify(w.npc_name) + " npc_quality=" + w.npc_quality);
    }
  }
  check(wavesOk, "mỗi đợt có npc (chuỗi id ninja có trong config) + npc_lv + npc_name + npc_quality (#69: EnemyInforView.js:27 không còn TypeError)");
  check(isObj(nf.ninjaFight) && Number.isFinite(Number(nf.ninjaFight.difficult)), "NinjaFightInfo.ninjaFight có difficult (ExpeditionMain.js:188)");
  check(Number(nf.hasPass3) === 0 || Number(nf.hasPass3) === 1, "hasPass3 là cờ 0/1");

  // ---- 2. Bang hội (#80): chưa có bang thì playerGroup/group phải là null
  const g = data(await sock.ask("PlayerGroupInfo", []));
  check(g.playerGroup === null, "PlayerGroupInfo.playerGroup = null khi chưa có bang (UnionView.js:46 vào màn 'chưa có bang') — thực tế " + JSON.stringify(g.playerGroup));
  check(g.group === null, "PlayerGroupInfo.group = null khi chưa có bang — thực tế " + JSON.stringify(g.group));

  // ---- 3. container của các màn mở đầu khác (client duyệt ngay khi mở)
  const rank = data(await sock.ask("ArenaRank", []));
  check(isArr(rank.ranks), "ArenaRank.ranks là mảng (PkRankView)");
  const tower = data(await sock.ask("PlayerTowerInfo", []));
  check(isObj(tower.layer) && isObj(tower.tower), "PlayerTowerInfo.layer/tower là object (LostTowerView)");
  const ch = data(await sock.ask("ChapterInfo", []));
  check(isObj(ch.chapters) && isArr(ch.chapters["1"]), "ChapterInfo.chapters[\"1\"] là mảng (Map.js đọc .star)");
  const bag = data(await sock.ask("BagInfo", []));
  check(isObj(bag.items) && isObj(bag.equip), "BagInfo.items/equip là object theo id (LoginLogic.js:279-293)");
  const heroes = data(await sock.ask("GetHeros", []));
  check(isObj(heroes.heros) && Object.keys(heroes.heros).length > 0, "GetHeros.heros là object theo id ninja");
  const mail = data(await sock.ask("MessageInfo", []));
  check(isArr(mail.messages), "MessageInfo.messages là mảng (MailView.js:47-66)");
  const daily = data(await sock.ask("DailyInfo", []));
  check(isObj(daily.dailyCount), "DailyInfo.dailyCount là object khoá/giá trị (MissionMain)");
  const shop = data(await sock.ask("ShopInfo", [1]));
  const ps = shop.playerShop || {};
  check(isObj(ps) && typeof ps.info === "string", "ShopInfo.playerShop.info là chuỗi JSON (ShopItem.js:30)");
  const events = data(await sock.ask("GetAllEvents", []));
  check(isObj(events.events) && Object.keys(events.events).length > 0, "GetAllEvents.events là object các nhóm sự kiện (ActiveView.js:140)");
  const lucky = data(await sock.ask("LuckyInfo", []));
  check(isObj(lucky.luckys) && isObj(lucky.items), "LuckyInfo.luckys/items là object theo id vòng quay (ActivityDataManager.js:65)");
  const sign = data(await sock.ask("SignInInfo", []));
  check(isArr(sign.days), "SignInInfo.days là mảng (SignInView)");
  // Shop nạp (#32): client gửi danh sách id rồi `.split(";")` / `.split(",")` (ShopStone.js:344-346).
  const stone = data(await sock.ask("GoodsInfo", ["1001;1002;1003;1004;1005;1006;1007"]));
  const goodsIds = String(stone.goodsId || "").split(";").filter(Boolean);
  const buyCounts = String(stone.buyCount || "").split(",").filter(Boolean);
  const confGoods = new Set(CONF.goods.map((g) => Number(g.id)));
  check(goodsIds.length === 7 && buyCounts.length === goodsIds.length && goodsIds.every((id) => confGoods.has(Number(id))),
    "GoodsInfo.goodsId/buyCount là chuỗi ghép theo config, cùng số phần tử (#32: hết TypeError khi mở tab nạp)");
  const beast = data(await sock.ask("BeastInfo", []));
  // LoginLogic.js:491 đọc data.data["Beasts"] (chữ B hoa) — field này từng sai tên ở CORE stub.
  check(isObj(beast.Beasts), "BeastInfo.Beasts là object theo ninja (LoginLogic.js:491)");

  sock.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
