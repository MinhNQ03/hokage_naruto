// T3q17 — bug class "vật phẩm không về túi / client không thấy ngay" (T3q7), kiểm đầu-cuối qua WS.
// Ba đường người chơi gặp nhiều nhất:
//   1. MUA MẢNH TỪ SHOP (lỗi #12 người chơi báo: "mua mảnh từ shop không hiện trong Túi"):
//      BuyShopGoods -> phải có push `Item` đúng id + BagInfo tăng đúng số lượng;
//   2. MỞ RƯƠNG (BuyBox): mọi món trong reply `items` phải có push + vào túi;
//   3. NHẬN THƯỞNG LOẠI EXP ĐỘI (bảng TaskReward type 3 — trước đây bị bỏ qua nên mất quà):
//      DailyTaskAward / ReceiveAchievement phải đổi `team_exp`/`team_lv` VÀ có push `PlayerAttr`.
// Chạy: MOCK_PORT=19417 node tests/t3q17_item_grant.js (regress gọi; exit != 0 khi có FAIL)
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const PORT = Number(process.env.MOCK_PORT || 8899);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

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
  const api = { ws, pushes: [], pending: null };
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (api.pending && pkg.func_name === api.pending.fn) { const f = api.pending; api.pending = null; f.resolve(pkg); return; }
    api.pushes.push(pkg);
  });
  api.ask = (fn, params) => new Promise((resolve) => {
    const timer = setTimeout(() => { api.pending = null; resolve({ timeout: true }); }, 6000);
    api.pending = { fn, resolve: (p) => { clearTimeout(timer); resolve(p); } };
    ws.send(JSON.stringify(params === undefined ? { func_name: fn } : { func_name: fn, params }));
  });
  return new Promise((res) => ws.on("open", () => res(api)));
}

const asRows = (v) => (Array.isArray(v) ? v.filter(Boolean) : Object.values(v || {}).filter(Boolean));
const amountOf = (bag, key, id) => {
  const row = asRows(bag).find((r) => Number(r[key]) === Number(id));
  return row ? Number(row.amount) : 0;
};
async function bag(api) {
  const r = await api.ask("BagInfo", []);
  const d = (r && r.data) || {};
  return { items: asRows(d.items), equip: asRows(d.equip), tools: asRows(d.ninja_tools) };
}

// Kiểm MỘT danh sách quà: mỗi món phải có push đúng loại (Item/Equip/NinjaTool/Hero) và vào đúng
// ngăn của túi (items / equip / ninja_tools). Trả về danh sách lỗi.
const PUSH_OF = { 1: "Item", 6: "Item", 7: "Item", 2: "Equip", 13: "NinjaTool", 3: "Hero" };
const BAG_OF = { 1: ["items", "item_id"], 6: ["items", "item_id"], 7: ["items", "item_id"], 2: ["equip", "equip_id"], 13: ["tools", "ninja_tool_id"] };
function assertGrant(api, before, after, list) {
  const bad = [];
  for (const it of list || []) {
    const type = Number(it.type), id = Number(it.item_id);
    const pushName = PUSH_OF[type];
    if (!pushName) continue;                       // tiền/điểm: đi bằng PlayerAttr, kiểm ở ca khác
    const pushed = api.pushes.some((p) => {
      if (p.func_name !== pushName || !p.data) return false;
      if (pushName === "Item") return p.data.item && Number(p.data.item.item_id) === id;
      if (pushName === "Equip") return p.data.equip && Number(p.data.equip.equip_id) === id;
      if (pushName === "NinjaTool") return p.data.ninja_tool && Number(p.data.ninja_tool.ninja_tool_id) === id;
      if (pushName === "Hero") return p.data.hero && Number(p.data.hero.hero_id) === id;
      return false;
    });
    if (!pushed) bad.push("thiếu push " + pushName + " cho " + id);
    const bagOf = BAG_OF[type];
    if (bagOf) {
      const [box, key] = bagOf;
      if (amountOf(after[box], key, id) <= amountOf(before[box], key, id)) bad.push("túi " + box + " không tăng cho " + id);
    }
  }
  return bad;
}

(async () => {
  const stamp = Date.now();
  const acc = await auth("signup", ["t3q17_grant_" + stamp, "pw" + stamp]);
  if (!acc || !acc[0]) { console.log("FAIL  không tạo được tài khoản"); process.exit(1); }
  const api = await connect();
  const login = await api.ask("Login", [acc[0], acc[1], 1]);
  check(!login.error, "Login OK");
  await api.ask("SetLastGuide", [12]);
  const before0 = await api.ask("PlayerInfo", []);
  const attr0 = (before0.data || {}).player_attr || {};
  let teamExp = Number(attr0.team_exp) || 0;
  let teamLv = Number(attr0.team_lv) || 0;

  // 1. Mua mảnh từ shop (lỗi #12)
  // Ưu tiên hàng là VẬT PHẨM/MẢNH (drop type 1 = item) — đúng lỗi #12 người chơi báo ("mua mảnh từ
  // shop không hiện trong Túi"); không có thì lấy hàng đầu tiên.
  const dropTypeOf = (dropId) => {
    const row = CONF.box_drop.find((r) => Number(r.id) === Number(dropId));
    return row ? Number(row.type) : 0;
  };
  let key = null, info = {};
  for (const shopType of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const shopInfo = await api.ask("ShopInfo", [shopType]);
    let got = {};
    try { got = JSON.parse(((shopInfo.data || {}).playerShop || {}).info || "{}"); } catch (e) { got = {}; }
    const keys = Object.keys(got).filter((k) => got[k]);
    // Chỉ chọn hàng MUA ĐƯỢC với số tiền khởi đầu (giá theo price_type của chính bảng shop).
    const priceField = { 1: "gold", 2: "stone", 10: "arena_point", 11: "ninja_point", 12: "group_point", 50: "sp" };
    const affordable = keys.filter((k) => {
      const row = CONF.shop.find((r) => Number(r.id) === Number(k.split("_")[0]));
      if (!row) return false;
      const f = priceField[Number(row.price_type)];
      return f && Number(attr0[f] || 0) >= Number(row.price || 0);
    });
    const itemKey = affordable.find((k) => dropTypeOf(k.split("_")[1]) === 1) || affordable[0];
    if (itemKey) { key = itemKey; info = got; break; }
  }
  check(!!key, "ShopInfo có hàng để mua (" + key + ")");
  if (key) {
    const [rowId, dropId] = key.split("_").map(Number);
    const before = await bag(api);
    api.pushes.length = 0;
    const buy = await api.ask("BuyShopGoods", [rowId, 1, dropId]);
    await new Promise((r) => setTimeout(r, 120));
    check(!buy.error, "BuyShopGoods OK (" + JSON.stringify(buy.data).slice(0, 60) + ")");
    // id vật phẩm THẬT là items[0].item_id của reply (dropId chỉ là dòng trong box của cửa hàng).
    const got = ((buy.data || {}).items || [])[0] || {};
    const after = await bag(api);
    const bad = assertGrant(api, before, after, [got]);
    check(bad.length === 0, "mua shop: push đúng loại + vào túi ngay (type " + got.type + ", id " + got.item_id + ")" +
      (bad.length ? " — " + bad.join(", ") : ""));
    const pushName = PUSH_OF[Number(got.type)];
    const push = api.pushes.find((p) => p.func_name === pushName);
    if (push && pushName === "Item") check(Number(push.data.item.amount) === amountOf(after.items, "item_id", Number(push.data.item.item_id)),
      "push Item mang đúng số lượng mới (" + push.data.item.amount + ")");
  }

  // 2. Mở rương: mọi món trong reply items phải có push Item/Equip/Hero và vào túi
  const beforeBox = await bag(api);
  api.pushes.length = 0;
  const box = await api.ask("BuyBox", [1, 1]);
  await new Promise((r) => setTimeout(r, 120));
  check(!box.error, "BuyBox [1,1] OK");
  const items = (box.data || {}).items || [];
  check(items.length > 0, "rương trả danh sách món (" + items.length + ")");
  const afterBox = await bag(api);
  const missing = assertGrant(api, beforeBox, afterBox, items);
  check(missing.length === 0, "mọi món của rương có push đúng loại + vào túi" + (missing.length ? " (thiếu: " + missing.join(", ") + ")" : ""));

  // 3. Thưởng loại EXP ĐỘI (TaskReward type 3) qua nhiệm vụ ngày
  const taskRow = CONF.daily_task.find((t) => [t.award_type_1, t.award_type_2, t.award_type_3].map(Number).indexOf(3) >= 0);
  if (taskRow) {
    api.pushes.length = 0;
    const award = await api.ask("DailyTaskAward", [taskRow.task_type]);
    await new Promise((r) => setTimeout(r, 120));
    const info1 = await api.ask("PlayerInfo", []);
    const attr = (info1.data || {}).player_attr || {};
    const grew = Number(attr.team_exp) !== teamExp || Number(attr.team_lv) !== teamLv;
    check(!award.error || grew, "DailyTaskAward loại có thưởng exp đội chạy (" + JSON.stringify(award.error || "ok") + ")");
    check(grew, "thưởng exp đội (TaskReward type 3) THẬT SỰ được trao: team_exp " + teamExp + "->" + attr.team_exp + ", team_lv " + teamLv + "->" + attr.team_lv);
    check(api.pushes.some((p) => p.func_name === "PlayerAttr"), "thưởng exp đội có push PlayerAttr (HUD đổi ngay)");
  } else {
    console.log("SKIP  không có daily_task với award_type = 3");
  }

  // 4. Thưởng loại EXP ĐỘI qua thành tựu (item2_type = 3) — trước đây 48 mốc bị bỏ qua
  const ach = CONF.achievement.find((a) => Number(a.item2_type) === 3);
  if (ach) {
    const p0 = await api.ask("PlayerInfo", []);
    const a0 = (p0.data || {}).player_attr || {};
    api.pushes.length = 0;
    const rec = await api.ask("ReceiveAchievement", [ach.id]);
    await new Promise((r) => setTimeout(r, 120));
    const p1 = await api.ask("PlayerInfo", []);
    const a1 = (p1.data || {}).player_attr || {};
    check(!rec.error, "ReceiveAchievement " + ach.id + " OK");
    check(Number(a1.team_exp) !== Number(a0.team_exp) || Number(a1.team_lv) !== Number(a0.team_lv),
      "thành tựu item2_type=3 trao exp đội: team_exp " + a0.team_exp + "->" + a1.team_exp + ", team_lv " + a0.team_lv + "->" + a1.team_lv);
    check(api.pushes.some((p) => p.func_name === "PlayerAttr"), "thành tựu có push PlayerAttr");
  } else {
    console.log("SKIP  không có achievement item2_type = 3");
  }

  api.ws.close();
  console.log("TỔNG: " + (fails ? fails + " FAIL" : "PASS (0 FAIL)"));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  lỗi test: " + e.stack); process.exit(1); });
