// delta_audit.js — keep the "a number the player sees must change, and by the config amount" class
// of bug out of the mock (NGUYÊN TẮC SỐ 1).
//
// For every command that takes currency / items / stamina / a claim, it snapshots the state, calls
// the handler with valid params (from ConfigData), snapshots again and FAILs when:
//   - the reply is an error but the state changed (a failed purchase must cost nothing),
//   - the reply is OK and nothing changed (no-op success),
//   - the reply is OK and something was only taken away (charge-only),
//   - a delta differs from the amount the config/client uses (wrong amount).
// Commands whose "gain" is not a number we model (shop refresh, started mining, opened mail without
// gifts, ...) are listed in EXCEPTIONS with the reason, so a new silent no-op still fails.
//
// Usage: node delta_audit.js        exit 0 = all good, 1 = at least one FAIL
const path = require("path");
const fs = require("fs");
const SERVER = path.join(__dirname, "../server");
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;

const handlers = {};
Object.assign(handlers, require(path.join(SERVER, "handlers_ext")));
for (const f of fs.readdirSync(path.join(SERVER, "handlers")).filter((x) => x.endsWith(".js")))
  Object.assign(handlers, require(path.join(SERVER, "handlers", f)));

const CONF = S.CONFIG;
const GV = S.GV;
const ATTR_NUM = ["gold", "stone", "sp", "team_lv", "team_exp", "vip_lv", "vip_exp", "arena_point",
  "group_point", "cs_group_point", "ninja_point", "dark_arena_point", "cs_dark_arena_point"];

// ---------- snapshot / restore ----------
function snap() {
  const out = {};
  for (const k of ATTR_NUM) out["attr." + k] = Number(S.attr[k]) || 0;
  for (const [id, n] of Object.entries(S.items)) out["item." + id] = n;
  for (const [id, n] of Object.entries(S.equips)) out["equip." + id] = n;
  for (const [id, n] of Object.entries(S.tools)) out["tool." + id] = n;
  for (const [id, h] of Object.entries(S.heroes)) {
    out["hero." + id + ".lv"] = h.lv;
    out["hero." + id + ".exp"] = h.exp;
    out["hero." + id + ".quality"] = h.quality;
    for (let e = 1; e <= 6; e++) out["hero." + id + ".equip_" + e] = h["equip_" + e] || 0;
    for (let s = 1; s <= 12; s++) out["hero." + id + ".skill_" + s] = h["skill_" + s + "_lv"] || 0;
  }
  out["_skill_points"] = handlers.SkillUpgradeInfo().leftCount;
  out["_arena_fights"] = handlers.ArenaInfo().fightCount;
  out["_g2_2001"] = handlers.DailyGet(["PLAYER_GOODS2_COUNT_ID_2001"]).value;
  return out;
}
const BASE = snap();
function restore() {
  for (const k of ATTR_NUM) if (k in BASE) S.attr[k] = BASE["attr." + k];
  const fill = (bag, prefix) => {
    for (const k of Object.keys(bag)) delete bag[k];
    for (const [key, v] of Object.entries(BASE)) if (key.startsWith(prefix)) bag[key.slice(prefix.length)] = v;
  };
  fill(S.items, "item.");
  fill(S.equips, "equip.");
  fill(S.tools, "tool.");
  for (const k of Object.keys(S.heroes)) delete S.heroes[k];
  for (const [key, v] of Object.entries(BASE)) {
    const m = /^hero\.(\d+)\.(lv|exp|quality|equip_\d|skill_\d+)$/.exec(key);
    if (!m) continue;
    const h = S.heroes[m[1]] || (S.heroes[m[1]] = { hero_id: Number(m[1]), lv: 1, exp: 0, quality: 1 });
    if (m[2] === "lv") h.lv = v;
    else if (m[2] === "exp") h.exp = v;
    else if (m[2] === "quality") h.quality = v;
    else if (m[2].startsWith("equip_")) h[m[2]] = v;
    else h[m[2] + "_lv"] = v;
  }
  S.takePushes();
}

function diff(before, after) {
  const out = {};
  for (const k of Object.keys(after)) {
    if (before[k] === undefined) { if (after[k]) out[k] = after[k]; continue; }
    if (after[k] !== before[k]) out[k] = after[k] - before[k];
  }
  return out;
}

// ---------- setup helpers (state the case needs, as the real game would reach it) ----------
const firstHero = () => Number(Object.keys(S.heroes)[0]);
const firstItem = (pred) => Number((CONF.item.find(pred) || {}).id) || 0;

const heroWithExp = () => {
  const id = firstHero();
  S.heroes[id].lv = 10;
  S.heroes[id].skill_1_lv = 1;
  return id;
};
const fullEquips = () => {
  const id = firstHero();
  const eq = Object.keys(S.equips).map(Number).filter((x) => S.equips[x] > 0);
  for (let e = 1; e <= 6; e++) S.heroes[id]["equip_" + e] = eq[(e - 1) % eq.length] || 20001;
  return id;
};

// BuyShopGoods takes [rowId, shopType, dropId]; the drop id is what ShopInfo offers right now.
function shopArgs() {
  const info = JSON.parse(handlers.ShopInfo([1]).playerShop.info);
  const key = Object.keys(info).find((k) => info[k]);
  const [rowId, dropId] = key.split("_").map(Number);
  return [rowId, 1, dropId];
}

const EXCEPTIONS = {
  // The "gain" of these is not a number in the state snapshot; each line states what it gains.
  BuyShopRefresh: "BuyGoods2 4001..9051: trả tiền để làm mới cửa hàng (reset danh sách đã bán), không phải một con số",
  ReadMessageNoGift: "ReadMessage trên thư không có quà: chỉ đổi trạng thái đã đọc (module mail), không phải con số",
  OpenTowerBox: "OpenTowerBox cần đã vượt tầng (cur_layer > n); rương vẫn được grant khi mở được",
  OpenNinjaFightBox: "OpenNinjaFightBox cần thắng wave trước; rương vẫn được grant khi mở được",
  ClearArenaFightCD: "xoá CD đấu trường: đổi mốc thời gian, mock chưa model lastFightTime",
  ResetChapter: "reset lượt ải trong ngày: mock chưa model bộ đếm lượt ải/ngày",
  TaskSweep: "không có dữ liệu nhiệm vụ (TaskInfo rỗng) nên trả lỗi thay vì thưởng giả",
  SendLatern: "gửi loa thế giới: mock chưa model lượt loa",
  Worship: "thờ thần: mock chưa model điểm thờ",
  ReceiveWorship: "nhận thưởng thờ thần: mock chưa model điểm thờ",
  ReceiveAchievement: "mock chưa model thành tựu",
  ReceiveVipGiftBag: "mock chưa model quà VIP",
  ReceiveFirstRecharge: "mock chưa model nạp đầu",
  BuySoulShopItem: "shop hồn trả danh sách rỗng (không có item để mua)",
  BuyWorldChatCount: "mock chưa model lượt loa thế giới",
  UpgradeGem: "mock chưa model ngọc",
  UpgradeSecret: "mock chưa model bí kíp",
  UpgradeBaMen: "mock chưa model bát môn",
  UpgradeBeastByEquip: "mock chưa model nuôi dưỡng vĩ thú",
  UpgradeBeastByStone: "mock chưa model nuôi dưỡng vĩ thú",
  UpgradeNinjaTool: "mock chưa model cấp ninja tool",
  UpgradeTfSkill: "mock chưa model kỹ năng chiến thuật",
  UseGiftBagCode: "mã quà do hệ thống ngoài cấp, mock không có mã",
  UnlockBreast: "mock chưa model vĩ thú",
};

// ---------- cases ----------
const item = firstItem((r) => (Number(r.sell_price) || 0) > 0 && Number(r.item_type) === 1);
const equipId = 20001;
const todaySignIn = CONF.sign_in.find((r) => r.month === new Date().getMonth() + 1 && r.day === new Date().getDate());
const taskType = (CONF.daily_task[0] || {}).task_type;

const CASES = [
  { cmd: "BuyGoods2", params: [2001], expect: { "attr.stone": -10, "attr.gold": 10000 }, note: "10 KC -> 10.000 vàng" },
  { cmd: "BuyGoods2", params: [1001], expect: { "attr.stone": -75, "attr.sp": 75 }, note: "75 KC -> 75 thể lực" },
  // fightCount = số lượt ĐÃ đánh (còn lại = DAILY_FIGHTS - fightCount) nên mua lượt phải giảm nó.
  { cmd: "BuyGoods2", params: [3001], setup: () => { S.arena.fight_count = 5; }, expect: { "attr.stone": -50, "_arena_fights": -5 }, negativeGain: ["_arena_fights"], note: "50 KC -> +5 lượt đấu trường (fightCount giảm)" },
  { cmd: "BuyGoods2", params: [9101], expect: { "attr.stone": -20, "_skill_points": 20 }, note: "20 KC -> 20 điểm kỹ năng" },
  { cmd: "BuyGoods2", params: [12001], errorOnly: true, note: "type 14 chưa model -> lỗi, không mất KC" },
  { cmd: "BuyShopGoods", params: () => shopArgs(), anyGain: true, note: "mua vật phẩm shop -> trừ tiền, nhận vật phẩm" },
  { cmd: "SellItem", setup: () => S.addItem(item, 3), params: [item, 1], expect: { ["item." + item]: -1, "attr.gold": (CONF.item.find((r) => r.id === item) || {}).sell_price }, note: "bán vật phẩm theo sell_price" },
  { cmd: "SellEquip", params: [equipId, 1], expect: { ["equip." + equipId]: -1, "attr.gold": (CONF.equip.find((r) => r.id === equipId) || {}).offer_pc }, note: "bán trang bị theo offer_pc" },
  { cmd: "SellManyItems", setup: () => { S.addItem(item, 2); }, params: [String(item)], anyGain: true, note: "bán nhiều: mất vật phẩm, nhận vàng" },
  { cmd: "BuyBox", params: [1, 1], anyGain: true, note: "rương free: nhận vật phẩm" },
  { cmd: "BuyBox", params: [2, 1], anyGain: true, note: "rương Động lực: trừ KC, nhận vật phẩm" },
  todaySignIn ? { cmd: "SignIn", params: [], anyGain: true, note: "điểm danh theo sign_in hôm nay" } : { cmd: "SignInInfo", params: [], readOnly: true, note: "hôm nay không có dòng sign_in" },
  { cmd: "ReadMessage", params: [1], expect: { "attr.gold": 1000000, "attr.stone": 1000 }, note: "thư tân thủ" },
  { cmd: "ReadMessage", params: [3], readOnly: true, note: EXCEPTIONS.ReadMessageNoGift },
  taskType ? { cmd: "DailyTaskAward", params: [taskType], anyGain: true, note: "thưởng nhiệm vụ ngày" } : { cmd: "DailyInfo", params: [], readOnly: true },
  { cmd: "ReceivedEventAward", params: [0, 9001], anyGain: true, note: "quà hoạt động 9001" },
  // Phần thưởng vòng quay là ngẫu nhiên: có lượt nhận ít hơn giá (net âm) là hợp lệ, chỉ cần state đổi
  // và reply có log -> case này bỏ luật charge-only/anyGain.
  { cmd: "Lucky", params: [9101, 1, 1], random: true, note: "quay 1 lượt bằng vàng" },
  { cmd: "UpgradeSkill", setup: heroWithExp, params: () => { const id = firstHero(); return [id, S.heroCfg[id].skill_id_1]; }, anyGain: true, note: "nâng kỹ năng: trừ vàng, +1 cấp" },
  { cmd: "UseItem", setup: () => { const b = firstItem((r) => Number(r.item_type) === 1 && Number(r.add_exp) > 0); S.addItem(b, 2); return b; }, params: (setup) => [setup, firstHero(), 1], anyGain: true, note: "dùng sách exp" },
  { cmd: "LearnEquip", params: [equipId, firstHero(), 1], anyGain: true, note: "học trang bị: mất trang bị, vào ô" },
  { cmd: "UpgradeQuality", setup: fullEquips, params: [firstHero()], anyGain: true, note: "nâng bậc: cần đủ 6 ô" },
  { cmd: "Sweep", params: [50011, 1, 1], expect: { "attr.sp": -6, "attr.gold": 500 }, note: "quét ải 1 lượt: thể lực theo cost_sp" },
  { cmd: "SchoolSweep", params: [1], anyGain: true, note: "quét khoá học: trừ tiền, nhận đồ" },
  { cmd: "FiveStar", params: [], anyGain: true, note: "thưởng đánh giá 5 sao" },
  { cmd: "OpenTowerBox", params: [1], skip: EXCEPTIONS.OpenTowerBox },
  { cmd: "OpenNinjaFightBox", params: [1], skip: EXCEPTIONS.OpenNinjaFightBox },
  { cmd: "TaskSweep", params: [], errorOnly: true, note: EXCEPTIONS.TaskSweep },
  { cmd: "ClearArenaFightCD", params: [], skip: EXCEPTIONS.ClearArenaFightCD },
  { cmd: "ResetChapter", params: [50011], skip: EXCEPTIONS.ResetChapter },
  { cmd: "SendLatern", params: ["xin chào"], skip: EXCEPTIONS.SendLatern },
  { cmd: "Worship", params: [1], skip: EXCEPTIONS.Worship },
  { cmd: "ReceiveWorship", params: [], skip: EXCEPTIONS.ReceiveWorship },
  { cmd: "ReceiveAchievement", params: [1], skip: EXCEPTIONS.ReceiveAchievement },
  { cmd: "ReceiveVipGiftBag", params: [1], skip: EXCEPTIONS.ReceiveVipGiftBag },
  { cmd: "ReceiveFirstRecharge", params: [], skip: EXCEPTIONS.ReceiveFirstRecharge },
  { cmd: "UpgradeGem", params: [1, 1], skip: EXCEPTIONS.UpgradeGem },
  { cmd: "UpgradeSecret", params: [1, 1], skip: EXCEPTIONS.UpgradeSecret },
  { cmd: "UpgradeBaMen", params: [1, 1], skip: EXCEPTIONS.UpgradeBaMen },
  { cmd: "UpgradeNinjaTool", params: [1], skip: EXCEPTIONS.UpgradeNinjaTool },
  { cmd: "BuyGoods2", params: [4001], skip: EXCEPTIONS.BuyShopRefresh },
];

// ---------- run ----------
let pass = 0, fail = 0, skipped = 0;
const fails = [];
const SKIP_KEYS = new Set(Object.keys(EXCEPTIONS));

for (const c of CASES) {
  const name = c.cmd + " " + JSON.stringify(typeof c.params === "function" ? "(auto)" : c.params);
  if (c.skip) { skipped++; console.log("SKIP  " + name + "  — " + c.skip); continue; }
  if (c.readOnly) { skipped++; console.log("SKIP  " + name + "  — " + (c.note || "read-only")); continue; }
  if (!handlers[c.cmd]) { fail++; fails.push(name + " — không có handler"); console.log("FAIL  " + name + "  — không có handler"); continue; }

  restore();
  let setupValue;
  if (c.setup) setupValue = c.setup();
  const before = snap();
  const reply = handlers[c.cmd](typeof c.params === "function" ? c.params(setupValue) : c.params);
  const after = snap();
  const d = diff(before, after);
  const isErr = !!(reply && (reply.error || reply.err_code));

  let problem = null;
  if (isErr) {
    if (Object.keys(d).length) problem = "trả lỗi nhưng state vẫn đổi: " + JSON.stringify(d);
  } else if (!Object.keys(d).length) {
    problem = "no-op: trả thành công mà không đổi gì (no-op success)";
  } else if (!c.anyGain && !c.expect && !c.random) {
    problem = "thiếu kỳ vọng cho case này";
  } else if (c.errorOnly) {
    problem = "đáng lẽ phải trả lỗi nhưng lại thành công";
  }
  // A gain can also be a counter that goes DOWN (case.negativeGain: vd fightCount = số lượt ĐÃ đánh).
  const gain = (keys) => Object.values(d).some((v) => v > 0)
    || (keys || []).some((k) => (d[k] || 0) < 0);
  // charge-only: every delta negative and nothing counts as a gain
  if (!problem && !isErr && !c.random) {
    const vals = Object.values(d);
    if (vals.every((v) => v < 0) && !gain(c.negativeGain)) problem = "charge-only: chỉ trừ, không cộng gì (" + JSON.stringify(d) + ")";
  }
  // anyGain: at least one gain somewhere
  if (!problem && c.anyGain && !c.random) {
    if (!gain(c.negativeGain)) problem = "không có gì được cộng thêm (" + JSON.stringify(d) + ")";
  }
  // exact amount check
  if (!problem && c.expect) {
    for (const [k, v] of Object.entries(c.expect)) {
      if (typeof v !== "number") continue;
      if ((d[k] || 0) !== v) { problem = "sai lượng: " + k + " đổi " + (d[k] || 0) + ", config kỳ vọng " + v; break; }
    }
  }

  if (problem) { fail++; fails.push(name + " — " + problem); console.log("FAIL  " + name + "  — " + problem); }
  else { pass++; console.log("PASS  " + name + "  " + Object.entries(d).map(([k, v]) => k + " " + (v > 0 ? "+" : "") + v).join(", ")); }
}

console.log("");
console.log("delta_audit: " + pass + " PASS, " + fail + " FAIL, " + skipped + " SKIP (" + SKIP_KEYS.size + " lý do ngoại lệ được ghi)");
if (fail) { console.log("FAIL chi tiết:\n- " + fails.join("\n- ")); process.exit(1); }
process.exit(0);
