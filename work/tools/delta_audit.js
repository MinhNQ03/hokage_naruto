// delta_audit.js — keep the "a number the player sees must change, and by the config amount" class of
// bug out of the mock (NGUYÊN TẮC SỐ 1, see work/tools/dsh/LESSONS.md).
//
// The audit builds the handler table the same way index.js does (server/rpc_handlers.js), then puts
// EVERY effective handler in exactly one group:
//   (a) CASES     — has a case below: state is snapshotted, the handler is called with valid params and
//                   the delta must match the config price/reward (or the error must take nothing).
//   (b) READ_ONLY — display command: called with undefined and [], it must not touch the state and must
//                   not answer an error. A handler that calls a state-changing helper is refused here,
//                   so a stub cannot hide as "read only".
//   (c) EXEMPT    — one-line reason (needs a real replay, config missing, ...).
// A handler in no group, in two groups, or a READ_ONLY handler that moves a number => FAIL.
//
// Usage: node delta_audit.js        exit 0 = all good, 1 = at least one FAIL
const path = require("path");
const SERVER = path.join(__dirname, "../server");
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
const store = require(path.join(SERVER, "beast_store"));
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

const CONF = S.CONFIG;
const GV = S.GV;
const ATTR_NUM = Object.keys(S.attr).filter((k) => typeof S.attr[k] === "number");

// ---------- snapshot / restore ----------
function snap() {
  const out = {};
  for (const k of ATTR_NUM) out["attr." + k] = Number(S.attr[k]) || 0;
  for (const [id, n] of Object.entries(S.items)) out["item." + id] = n;
  for (const [id, n] of Object.entries(S.equips)) out["equip." + id] = n;
  for (const [id, n] of Object.entries(S.tools)) out["tool." + id] = n;
  for (const [id, h] of Object.entries(S.heroes)) {
    for (const [k, v] of Object.entries(h)) if (typeof v === "number") out["hero." + id + "." + k] = v;
  }
  for (const [heroId, list] of Object.entries(store.beastsByHero)) {
    for (const b of list) {
      out["beast." + heroId + "." + b.beast_id + ".lv"] = b.lv;
      out["beast." + heroId + "." + b.beast_id + ".exp"] = b.exp;
    }
  }
  out["S.arena"] = JSON.stringify(S.arena);
  out["S.goods2Count"] = JSON.stringify(S.goods2Count);
  out["_skill_points"] = handlers.SkillUpgradeInfo().leftCount;
  out["_arena_fights"] = handlers.ArenaInfo().fightCount;
  out["_g2_2001"] = handlers.DailyGet(["PLAYER_GOODS2_COUNT_ID_2001"]).value;
  return out;
}
const BASE = snap();
function restore() {
  for (const k of ATTR_NUM) if ("attr." + k in BASE) S.attr[k] = BASE["attr." + k];
  const fill = (bag, prefix) => {
    for (const k of Object.keys(bag)) delete bag[k];
    for (const [key, v] of Object.entries(BASE)) if (key.startsWith(prefix)) bag[key.slice(prefix.length)] = v;
  };
  fill(S.items, "item.");
  fill(S.equips, "equip.");
  fill(S.tools, "tool.");
  for (const k of Object.keys(S.heroes)) delete S.heroes[k];
  for (const [key, v] of Object.entries(BASE)) {
    const m = /^hero\.(\d+)\.(\w+)$/.exec(key);
    if (!m) continue;
    const h = S.heroes[m[1]] || (S.heroes[m[1]] = { hero_id: Number(m[1]), lv: 1, exp: 0, quality: 1 });
    h[m[2]] = v;
  }
  for (const heroId of Object.keys(store.beastsByHero)) delete store.beastsByHero[heroId];
  for (const [key, v] of Object.entries(BASE)) {
    const m = /^beast\.(\d+)\.(\d+)\.(lv|exp)$/.exec(key);
    if (!m) continue;
    const list = store.beastsByHero[m[1]] || (store.beastsByHero[m[1]] = []);
    let b = list.find((x) => x.beast_id === Number(m[2]));
    if (!b) { b = { beast_id: Number(m[2]), hero_id: Number(m[1]), lv: 1, exp: 0 }; list.push(b); }
    b[m[3]] = v;
  }
  for (const t of ["arena", "goods2Count"]) Object.assign(S[t], JSON.parse(BASE["S." + t]));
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

const list = (s) => String(s || "").split(",").map(Number);

// ---------- (a) CASES ----------
const item = firstItem((r) => (Number(r.sell_price) || 0) > 0 && Number(r.item_type) === 1);
const equipId = 20001;
const todaySignIn = CONF.sign_in.find((r) => r.month === new Date().getMonth() + 1 && r.day === new Date().getDate());
// A ninja that owns talent skills (skill_id_11) and a ninja the account already has for tool tests.
const tfHero = Number((CONF.hero.find((h) => Number(h.skill_id_11) > 0) || {}).id) || 10010;
const gemRow = CONF.equip.find((r) => Number(r.forge_id) && CONF.equip.some((x) => x.id === Number(r.forge_id)));
const beastHero = 10070; // INIT_HEROS[0] on a new account
const beastId = Number((CONF.beast.find((b) => b.level === 1) || {}).id);
const soulHero = Number((CONF.item.find((r) => r.item_type === 2) || {}).merge_id);

const CASES = [
  // --- shop / bag ---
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
  { cmd: "ReadMessage", params: [1], expect: { "attr.gold": 1000000, "attr.stone": 1000 }, note: "thư tân thủ (thư không quà id 3 chỉ đổi trạng thái đã đọc — module mail)" },
  { cmd: "ReceivedEventAward", params: [0, 9001], anyGain: true, note: "quà hoạt động 9001" },
  { cmd: "DailyTaskAward", params: [0], anyGain: true, note: "thưởng nhiệm vụ ngày (task_type 0, daily_task[0])" },
  { cmd: "BattlePassClaim", params: [1, "free"], anyGain: true, note: "nhận thưởng battle pass mốc 1 (vàng/thể lực)" },
  { cmd: "GuildDonate", params: ["gold"], chargeOnly: true, expect: { "attr.gold": -100000 }, note: "quyên góp bang bằng vàng (DONATIONS.gold); quỹ bang là module state" },
  { cmd: "Lucky", params: [9101, 1, 1], random: true, note: "quay 1 lượt bằng vàng" },
  { cmd: "FiveStar", params: [], anyGain: true, note: "thưởng đánh giá 5 sao" },
  { cmd: "Sweep", params: [50011, 1, 1], expect: { "attr.sp": -6, "attr.gold": 500 }, note: "quét ải 1 lượt: thể lực theo cost_sp" },
  { cmd: "SweepSpecial", params: [50011, 1, 1], expect: { "attr.sp": -6, "attr.gold": 500 }, note: "quét ải đặc biệt: như Sweep" },
  { cmd: "SchoolSweep", params: [1], anyGain: true, note: "quét khoá học: trừ tiền, nhận đồ" },
  { cmd: "CompleteSchoolWithoutFight", params: [1], anyGain: true, note: "hoàn thành khoá học bằng KC: nhận đồ" },
  { cmd: "OpenNoEndTowerBox", params: [10], anyGain: true, note: "mở rương tháp vô hạn: nhận thưởng" },

  // --- ninja growth ---
  { cmd: "UpgradeSkill", setup: heroWithExp, params: () => { const id = firstHero(); return [id, S.heroCfg[id].skill_id_1]; }, anyGain: true, note: "nâng kỹ năng: trừ vàng, +1 cấp" },
  { cmd: "UseItem", setup: () => { const b = firstItem((r) => Number(r.item_type) === 1 && Number(r.add_exp) > 0); S.addItem(b, 2); return b; }, params: (setup) => [setup, firstHero(), 1], anyGain: true, note: "dùng sách exp" },
  { cmd: "LearnEquip", params: [equipId, firstHero(), 1], anyGain: true, note: "học trang bị: mất trang bị, vào ô" },
  { cmd: "UpgradeQuality", setup: fullEquips, params: [firstHero()], anyGain: true, note: "nâng bậc: cần đủ 6 ô" },
  // Talent skill: gold + soul of that ninja (SkillItemTF.js:174), one level per call.
  {
    cmd: "UpgradeTfSkill",
    setup: () => {
      S.heroes[tfHero] = S.newHero ? S.newHero(tfHero, 70, 1) : Object.assign({ hero_id: tfHero, lv: 70, exp: 0, quality: 1, skill_11_lv: 1, skill_12_lv: 1 }, {});
      S.attr.gold = 1e9;
      S.addItem(tfHero + 10000, 1000);
      return S.heroCfg[tfHero].skill_id_11;
    },
    params: (skillId) => [tfHero, skillId],
    expect: { ["hero." + tfHero + ".skill_11_lv"]: 1, "attr.gold": -list(GV.TF_SKILL_UPGRADE_COST_GOLD)[0], ["item." + (tfHero + 10000)]: -list(GV.TF_SKILL_UPGRADE_COST_SOUL)[0] },
    note: "nâng kỹ năng thiên phú: +1 cấp, trừ vàng + hồn phách theo TF_SKILL_UPGRADE_*",
  },
  // Ninja tool: worn tool leaves the bag, comes back on unwear (Hero.js:612-622).
  {
    cmd: "WearNinjaTool",
    setup: () => { const id = Number((CONF.ninja_tool[0] || {}).id); S.addTool(id, 2); return id; },
    params: (toolId) => [beastHero, 1, toolId],
    expect: (setup) => ({ ["tool." + setup]: -1, ["hero." + beastHero + ".ninja_tool_1"]: setup }),
    note: "mặc ninja tool: túi -1, ô 1 của ninja nhận tool",
  },
  {
    cmd: "UnWearNinjaTool",
    setup: () => { const id = Number((CONF.ninja_tool[0] || {}).id); S.addTool(id, 1); handlers.WearNinjaTool([beastHero, 1, id]); return id; },
    params: () => [beastHero, 1],
    expect: (setup) => ({ ["tool." + setup]: 1, ["hero." + beastHero + ".ninja_tool_1"]: -setup }),
    note: "tháo ninja tool: túi +1, ô trống",
  },
  {
    cmd: "UpgradeNinjaTool",
    setup: () => { const id = Number((CONF.ninja_tool[0] || {}).id); S.attr.gold = 1e9; S.attr.stone = 1e5; S.addTool(id, 9); return { id, used: [id, id].join(",") }; },
    params: (setup) => [setup.id, setup.used],
    anyGain: true, note: "ghép ninja tool: ăn bản gốc + forge_amount bản sao, ra target_item",
  },
  // Gem/bí kíp forge: equip row with forge_id (e.g. 20101 -> 30101, forge_amount 3).
  gemRow ? {
    cmd: "UpgradeGem",
    setup: () => { S.attr.gold = 1e9; S.attr.stone = 1e5; S.addEquip(gemRow.id, Number(gemRow.forge_amount) || 3); return gemRow; },
    params: (row) => [row.id, 1],
    expect: (row) => ({ ["equip." + row.id]: -(Number(row.forge_amount) || 3), ["equip." + row.forge_id]: 1, "attr.gold": -(Number(row.forge_coin) || 0) }),
    note: "ghép ngọc: ăn forge_amount bản gốc, ra forge_id, trừ forge_coin",
  } : { cmd: "UpgradeGem", params: [0, 1], errorOnly: true, note: "không có dòng equip nào có forge_id" },
  {
    cmd: "SelectTfSkill",
    setup: () => {
      S.heroes[tfHero] = S.newHero ? S.newHero(tfHero, 70, 1) : { hero_id: tfHero, lv: 70, exp: 0, quality: 1 };
      S.heroes[tfHero].sel_tf_skill = 0;
      return S.heroCfg[tfHero].skill_id_11;
    },
    params: (skillId) => [tfHero, skillId],
    expect: (skillId) => ({ ["hero." + tfHero + ".sel_tf_skill"]: skillId }),
    note: "chọn kỹ năng thiên phú: sel_tf_skill đổi theo",
  },
  { cmd: "ChangeIcon", setup: () => { S.attr.icon = 10010; }, params: [10020], expect: { "attr.icon": 10 }, note: "đổi ảnh đại diện: attr.icon đổi theo" },

  // --- beasts (Vĩ thú) ---
  {
    cmd: "UpgradeBeastByStone",
    setup: () => { store.unlockBeasts(beastHero); return beastId; },
    params: (id) => [beastHero, id],
    expect: { "attr.stone": -Number(GV.BEAST_PER_STONE) },
    anyGain: true, note: "nuôi vĩ thú bằng KC: -BEAST_PER_STONE KC, exp/lv tăng",
  },
  (() => {
    const row = CONF.equip.find((r) => Number(r.forge_coin) > 0);
    return {
      cmd: "UpgradeBeastByEquip",
      setup: () => { store.unlockBeasts(beastHero); S.attr.gold = 1e9; S.addEquip(row.id, 2); return { [row.id]: 2 }; },
      params: (use) => [beastHero, beastId, use, {}],
      anyGain: true, note: "nuôi vĩ thú bằng trang bị: mất trang bị, trừ vàng theo BEAST_EQUIP_PER_GOLD, exp tăng",
    };
  })(),

  // --- shop hồn / quà / làm mới / lượt loa ---
  { cmd: "BuySoulShopItem", params: [soulHero, 1, 1], anyGain: true, note: "shop Bó Ren: 20 hồn vào túi" },
  { cmd: "BuyWorldChatCount", params: [], chargeOnly: true, expect: { "attr.stone": -Number((CONF.goods2.find((r) => r.id === 11001) || {}).price) }, note: "mua 10 lượt loa: trừ KC theo goods2 11001 (lượt loa là bộ đếm ngoài snapshot)" },
  { cmd: "RefreshTask", params: [1], chargeOnly: true, expect: { "attr.gold": -Number(GV.TASK_GOLD_REFRESH_COST) }, note: "làm mới nhiệm vụ bằng vàng (danh sách nhiệm vụ là module state)" },

  // --- fight rewards (After*Fight) ---
  { cmd: "AfterFight", setup: () => handlers.BeforeFight([50011, 1, 1]).sign, params: (sign) => [sign, 1, 3], anyGain: true, note: "thắng ải: vàng + exp đội + exp hero + đồ rơi" },
  { cmd: "AfterSpecialFight", setup: () => handlers.BeforeSpecialFight([50011, 1, 1]).sign, params: (sign) => [sign, 1, 3], anyGain: true, note: "thắng ải đặc biệt: như AfterFight" },
  { cmd: "AfterSchoolFight", setup: () => handlers.BeforeSchoolFight([1]).sign, params: (sign) => [sign, 1], anyGain: true, note: "thắng khoá học viện: nhận thưởng khoá" },
  { cmd: "AfterPlunderTreasure", params: [0, 1], anyGain: true, note: "cướp kho báu thắng: +vàng, +đồ" },
  { cmd: "ArenaFight", setup: () => { S.arena.fight_count = 0; }, params: [900001], expect: { "_arena_fights": 1 }, note: "đánh đấu trường: fightCount +1 (đã dùng 1 lượt)" },
  { cmd: "OpenTowerBox", setup: () => { handlers.AfterTowerFight(); handlers.AfterTowerFight(); }, params: [1], anyGain: true, note: "mở rương tháp: cần đã vượt tầng (setup 2 trận)" },
  { cmd: "OpenNinjaFightBox", setup: () => { handlers.AfterNinjaFight([0, 1]); }, params: [1], anyGain: true, note: "mở rương chiến dịch: cần thắng wave (setup)" },

  // --- lệnh chưa có dữ liệu: phải trả lỗi rõ ràng, không trừ tiền ---
  { cmd: "TaskSweep", params: [], errorOnly: true, note: "chưa có dữ liệu nhiệm vụ -> lỗi, không thưởng giả" },
  { cmd: "ClearArenaFightCD", params: [], errorOnly: true, note: "chưa model thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "ClearDarkArenaFightCD", params: [], errorOnly: true, note: "chưa model thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "CrossClearArenaFightCD", params: [], errorOnly: true, note: "chưa model thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "CrossClearDarkArenaFightCD", params: [], errorOnly: true, note: "chưa model thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "GetLvReward", params: [1], errorOnly: true, note: "bảng lv_reward rỗng -> lỗi, không thưởng giả" },
  { cmd: "UseGiftBagCode", params: ["TEST"], errorOnly: true, note: "mock không có mã quà -> lỗi" },
  { cmd: "UpgradeSecret", params: [1, 1], errorOnly: true, note: "chưa có dữ liệu bí kíp -> lỗi" },
  { cmd: "WearSecret", params: [beastHero, 1, 1], errorOnly: true, note: "chưa có dữ liệu bí kíp -> lỗi" },
  { cmd: "UnWearSecret", params: [beastHero, 1], errorOnly: true, note: "chưa có dữ liệu bí kíp -> lỗi" },
  { cmd: "UpgradeBaMen", params: [1], errorOnly: true, note: "chưa có dữ liệu bát môn -> lỗi" },
];

// ---------- (b) READ_ONLY: display commands, verified below (no state change, no error) ----------
const READ_ONLY = [
  "AduitGroupApplyLog", "ArenaFightHistory", "ArenaInfo", "ArenaRank", "BagInfo", "BattleInfo",
  "BattlePassInfo", "Beast", "BeastInfo", "BestMatchGroups", "BlackList", "ChapterCountInfo",
  "ChapterInfo", "ChatMessage", "CheckTowerTime", "Connected", "CrossArenaAllRankInfo",
  "CrossArenaFightHistory", "CrossArenaFightHistoryInfo", "CrossArenaInfo", "CrossArenaRank",
  "CrossBossInfo", "CrossBossRank", "CrossDarkArenaAllRankInfo", "CrossDarkArenaFightHistory",
  "CrossDarkArenaFightHistoryInfo", "CrossDarkArenaInfo", "CrossDarkArenaRank",
  "CrossMatcDarkhFighters", "CrossMatchArenaFighters", "CrossPlayerArenaInfo",
  "CrossPlayerDarkArenaInfo", "CrossServerStatus", "CsBattleInfo", "CsGetGroupFighter",
  "CsGetGroupLinuUp", "CsGetHeroLineup", "CsGroupFightHistoryInfo", "CsGroupFightHistorys",
  "CsGroupFightInfo", "CsGroupFightStatus", "CsGroupRank", "CsGroupSeasonRank", "CsOpponentInfo",
  "DailyGet", "DailyInfo", "DarkArenaFightHistory", "DarkArenaFightHistoryInfo", "DarkArenaInfo",
  "DarkArenaRank", "Equip", "Get", "GetAllEvents", "GetAllEventsProcess", "GetAllHeroStatus",
  "GetChapterPerDayCountMulti", "GetChatFightData", "GetEventProcess", "GetFaceBookUrl",
  "GetGroupFighter", "GetGroupHires", "GetGroupInfo", "GetGroupLinuUp", "GetGroupResource",
  "GetHeroAwakeTasks", "GetHeroLineup", "GetHeros", "GetLastDialog", "GetLastGuide",
  "GetLvRewardInfo", "GetNinjaPassData", "GetPlayerHireEx", "GetPlayerHires", "GetPlayerId",
  "GetPlayerInfo", "GetSecrets", "GetSoulShopInfo", "GetTowerLayer", "GetTreasureDropMulti",
  "Goods2Crit", "GoodsInfo", "GroupApplyLogList", "GroupEventLogs", "GroupFightHistoryInfo",
  "GroupFightHistorys", "GroupFightInfo", "GroupFightStatus", "GroupMembers", "GroupRank",
  "GroupSetting", "GroupStatus", "GuildGrowthInfo", "HasSepcialChapterOpenInEvent",
  { cmd: "Hero", params: [10070] },
  "Hero2Soul", "HireStatus", "HireStatusInfo", "Item", "Lantern", "LanternInfo", "Login",
  "LsvChatHistory", "LuckyInfo", "LuckyLogs", "MatcDarkhFighters", "MatchFighters", "MessageInfo",
  "MidnightGet", "NinjaFightInfo", "NinjaTool", "NoEndTowerInfo", "NoEndTowerRank", "OpponentInfo",
  "PlayerArenaInfo", "PlayerAttr", "PlayerDarkArenaInfo", "PlayerGroupInfo", "PlayerInfo",
  "PlayerLuckyInfo", "PlayerSchoolInfo", "PlayerTowerInfo", "PlayerTreasure", "PlunderHistoryInfo",
  "PlunderHistorys", "RaidInfo", "Secret", "ServerInfo", "ShopInfo", "SignInInfo",
  "SkillUpgradeInfo", "SpInfo", "TaskInfo", "Time", "TreasureInfo",
];

// ---------- (c) EXEMPT: one line each, printed in the summary ----------
const EXEMPT = {
  // Trận đấu cần replay thật (TASKS_NEXT mục 1: không giả replay).
  AfterGroupFight: "thưởng đấu nhóm: cần replay trận thật",
  CsAfterGroupFight: "thưởng đấu nhóm liên server: cần replay trận thật",
  CrossArenaFight: "đấu trường liên server: cần replay trận thật",
  CrossBossFight: "boss liên server: cần replay trận thật",
  CrossDarkArenaFight: "đấu trường bóng tối liên server: cần replay trận thật",
  DarkArenaFight: "đấu trường bóng tối: cần replay trận thật",
  RaidCreate: "RAID: cần replay trận thật",
  RaidJoin: "RAID: cần replay trận thật",
  RaidLeave: "RAID: cần replay trận thật",
  RaidReplay: "RAID: cần replay trận thật (ERROR_REPLAYDATA)",
  RaidSelect: "RAID: cần replay trận thật",
  RaidStart: "RAID: cần replay trận thật (ERROR_REPLAYDATA)",
  // Tiến trình chỉ đổi bộ đếm nằm trong module, thưởng trao ở lệnh mở rương.
  AfterNinjaFight: "chỉ mở wave kế (bộ đếm module); thưởng ở OpenNinjaFightBox",
  AfterNoEndTowerFight: "chỉ tăng tầng (bộ đếm module); thưởng ở OpenNoEndTowerBox",
  AfterTowerFight: "chỉ tăng tầng (bộ đếm module); thưởng ở OpenTowerBox",
  AfterTaskFight: "chỉ ký phiên nhiệm vụ (bộ đếm module); thưởng ở TaskSweep/Award",
  BeforeFight: "chuẩn bị trận: kiểm thể lực + trả thông tin ải, thể lực trừ ở AfterFight",
  BeforeSpecialFight: "chuẩn bị trận đặc biệt: như BeforeFight",
  BeforeNinjaFight: "chuẩn bị trận chiến dịch: chỉ ký phiên",
  BeforeNoEndTowerFight: "chuẩn bị trận vô hạn: chỉ ký phiên",
  BeforePlunderTreasure: "chuẩn bị cướp kho báu: chỉ ký phiên",
  BeforeSchoolFight: "chuẩn bị trận học viện: chỉ ký phiên",
  BeforeTaskFight: "chuẩn bị trận nhiệm vụ: chỉ ký phiên",
  BeforeTowerFight: "chuẩn bị trận tháp: chỉ ký phiên",
  // Stub còn lại: chưa model, không phải con số người chơi thấy (xem báo cáo T1c3).
  AddBlack: "danh sách đen: chưa model danh sách",
  ApplyGroup: "xin vào bang: chưa model bang hội",
  CancelApplyGroup: "huỷ xin vào bang: chưa model bang hội",
  ChangeFrame: "khung avatar: chưa model khung",
  Chat: "gửi chat thế giới: chưa lưu tin nhắn (không phải con số)",
  CreateGroup: "tạo bang: chưa model bang hội",
  CreateOrder: "tạo đơn nạp: chưa có cổng thanh toán",
  CreateRole: "tạo nhân vật: mock dùng chung một nhân vật (state.js)",
  CsRegistration: "đăng ký đấu nhóm liên server: cần replay thật",
  DeleteSecret: "xoá bí kíp: chưa có dữ liệu bí kíp",
  DugTreasure: "đặt kho báu: tạo bản ghi kho báu (danh sách, không phải con số)",
  ExitGroup: "rời bang: chưa model bang hội",
  ExtendGroupBoss: "gia hạn boss bang: chưa model bang hội",
  GenerateAwakeTask: "sinh nhiệm vụ thức tỉnh: chưa model nhiệm vụ thức tỉnh",
  GetWorShipGold: "nhận vàng thờ thần: chưa model điểm thờ",
  HeroRecall: "hồi sinh ninja: chưa model trạng thái chết",
  LsvChatSend: "gửi tin liên server: chưa lưu tin nhắn",
  NoEndSkipLayer: "bỏ tầng vô hạn: chưa model lượt bỏ tầng",
  RechargeSuccess: "nạp thành công: chưa có cổng thanh toán",
  ReceiceDarkArenaRecordPoint: "nhận điểm bóng tối: chưa model điểm theo mùa",
  ReceiveAchievement: "thành tựu: chưa model thành tựu",
  ReceiveFirstRecharge: "quà nạp đầu: chưa model nạp",
  ReceiveVipGiftBag: "quà VIP: chưa model quà VIP",
  ReceiveWorship: "nhận thưởng thờ thần: chưa model điểm thờ",
  Registration: "đăng ký đấu nhóm: cần replay thật",
  RemoveFromBlack: "bỏ khỏi danh sách đen: chưa model danh sách",
  RemoveHire: "huỷ thuê ninja: chưa model danh sách thuê",
  ResetChapter: "reset lượt ải trong ngày: mock chưa model bộ đếm lượt ải",
  ResetTreasureLinneup: "đội hình kho báu: chưa model đội hình",
  SearchTreasure: "tìm kho báu: trả kho báu NPC (danh sách)",
  SendLatern: "gửi loa thế giới: mock chưa model lượt loa",
  Set: "lệnh Set chung của client (cài đặt), mock trả {} không đổi state",
  SetArenaLineup: "đội hình đấu trường: chưa model đội hình",
  SetDarkArenaLineup: "đội hình bóng tối: chưa model đội hình",
  SetGroupFightLineup: "đội hình đấu nhóm: chưa model đội hình",
  SetGroupFightLineupEx: "đội hình đấu nhóm: chưa model đội hình",
  SetGroupNotice: "thông báo bang: chưa model bang hội",
  SetGroupRole: "phân quyền bang: chưa model bang hội",
  SetHire: "đặt thuê ninja: chưa model danh sách thuê",
  SetLastDialog: "lưu hội thoại đã xem: bộ đếm trong module, không hiện trên UI",
  SetLastGuide: "lưu bước hướng dẫn: bộ đếm trong module z_seed_rest",
  SetNinjaFightDifficult: "đổi độ khó chiến dịch: reset wave (bộ đếm module)",
  TransferBoss: "chuyển boss bang: chưa model bang hội",
  UnlockBreast: "mở vĩ thú: mock mở sẵn cả bộ (chưa thu hồn phách theo BEAST_UNLOCK_NEED_SOUL)",
  BattlePassRedeem: "đổi XP battle pass (state trong module z_seed_battlepass, không phải số trong snapshot)",
  CrossReceiceDarkArenaRecordPoint: "nhận điểm bóng tối liên server: chưa model điểm theo mùa",
  CrossSetArenaLineup: "đội hình đấu trường liên server: chưa model đội hình",
  CrossSetDarkArenaLineup: "đội hình bóng tối liên server: chưa model đội hình",
  CsSetGroupFightLineup: "đội hình đấu nhóm liên server: chưa model đội hình",
  GuildSkillUpgrade: "nâng kỹ năng bang: trả bằng quỹ bang (state trong module z_seed_guild)",
  ResetNinjaFight: "reset tiến trình chiến dịch (state trong module zz_modes, không phải con số trên UI)",
  ResetTower: "reset tiến trình tháp (state trong module zz_modes)",
  ResetTowerEx: "reset tiến trình tháp vô hạn (state trong module zz_modes)",
  ReviceTreasure: "nhận kho báu phải chờ khai thác xong (DIG_SECONDS), audit không chờ được",
  SearchGroup: "tìm bang: trả danh sách nhóm (chưa model bang hội)",
  Worship: "thờ thần: chưa model điểm thờ",
  addSkillPoints: "lệnh nội bộ cấp điểm kỹ năng (BuyGoods2 9101 gọi), không phải lệnh client gửi",
};

// A READ_ONLY handler must not call a state-changing helper: otherwise the "no state change" check
// would only be measuring a handler that silently forgot to change anything.
const MUTATOR = /(^|[^.\w])(addItem|addEquip|addTool|addHero|addTeamExp|addHeroExp|grant|grantAll|charge|pushHero)\s*\(|S\.push\(/;

// ---------- run ----------
const fails = [];
const fail = (msg) => { fails.push(msg); console.log("FAIL  " + msg); };

// coverage: exactly one group per effective handler
const caseCmds = new Set(CASES.map((c) => c.cmd));
const roName = (e) => (typeof e === "string" ? e : e.cmd);
const roParams = (e) => (typeof e === "string" ? undefined : e.params);
const roSet = new Set(READ_ONLY.map(roName));
const exSet = new Set(Object.keys(EXEMPT));
const all = Object.keys(handlers).sort();
for (const name of all) {
  const n = (caseCmds.has(name) ? 1 : 0) + (roSet.has(name) ? 1 : 0) + (exSet.has(name) ? 1 : 0);
  if (n === 0) fail(name + " — không thuộc nhóm nào (thêm case, READ_ONLY hoặc EXEMPT kèm lý do)");
  else if (n > 1) fail(name + " — nằm ở nhiều nhóm");
}
for (const c of CASES) if (!handlers[c.cmd]) fail(c.cmd + " — case cho lệnh không tồn tại");
for (const n of roSet) if (!handlers[n]) fail(n + " — READ_ONLY cho lệnh không tồn tại");
for (const n of Object.keys(EXEMPT)) if (!handlers[n]) fail(n + " — EXEMPT cho lệnh không tồn tại");
for (const n of Object.keys(EXEMPT)) if (!EXEMPT[n]) fail(n + " — EXEMPT thiếu lý do");

// (a) cases
let cPass = 0;
const skipKeys = new Set();
for (const c of CASES) {
  const name = c.cmd + " " + JSON.stringify(typeof c.params === "function" ? "(auto)" : c.params);
  if (c.skip) { console.log("SKIP  " + name + "  — " + c.skip); skipKeys.add(c.cmd); continue; }
  if (!handlers[c.cmd]) { fail(name + " — không có handler"); continue; }
  restore();
  const setupValue = c.setup ? c.setup() : undefined;
  const before = snap();
  let reply, thrown = null;
  try { reply = handlers[c.cmd](typeof c.params === "function" ? c.params(setupValue) : c.params); }
  catch (e) { thrown = (e && e.message) || String(e); }
  const after = snap();
  const d = diff(before, after);
  const isErr = !!thrown || !!(reply && (reply.error || reply.err_code));
  const gain = (keys) => Object.values(d).some((v) => v > 0) || (keys || []).some((k) => (d[k] || 0) < 0);
  let problem = thrown ? "handler throw: " + thrown : null;
  if (!problem) {
    if (isErr && Object.keys(d).length) problem = "trả lỗi nhưng state vẫn đổi: " + JSON.stringify(d);
    else if (c.errorOnly && !isErr) problem = "đáng lẽ phải trả lỗi nhưng lại thành công";
    else if (isErr && !c.errorOnly) problem = "case kỳ vọng thành công nhưng handler trả lỗi: " + JSON.stringify(reply && (reply.error || reply.err_code));
    else if (!isErr && !Object.keys(d).length) problem = "no-op: trả thành công mà không đổi gì";
    else if (!isErr && !c.anyGain && !c.random && !c.chargeOnly && !c.expect) problem = "thiếu kỳ vọng cho case này";
    else if (!isErr && !c.random && !c.chargeOnly) {
      const vals = Object.values(d);
      if (vals.every((v) => v < 0) && !gain(c.negativeGain)) problem = "charge-only: chỉ trừ, không cộng gì (" + JSON.stringify(d) + ")";
      if (!problem && c.anyGain && !gain(c.negativeGain)) problem = "không có gì được cộng thêm (" + JSON.stringify(d) + ")";
    }
    if (!problem && c.expect) {
      const exp = typeof c.expect === "function" ? c.expect(setupValue) : c.expect;
      for (const [k, v] of Object.entries(exp)) {
        if (typeof v !== "number") continue;
        if ((d[k] || 0) !== v) { problem = "sai lượng: " + k + " đổi " + (d[k] || 0) + ", config kỳ vọng " + v; break; }
      }
    }
  }
  if (problem) fail(name + "  — " + problem + (c.note ? "  [" + c.note + "]" : ""));
  else { cPass++; console.log("PASS  " + name + "  " + Object.entries(d).slice(0, 4).map(([k, v]) => k + " " + (v > 0 ? "+" : "") + v).join(", ")); }
}
restore();

// (b) READ_ONLY verification: no state change and no error, with an empty param list and undefined
let roPass = 0;
for (const entry of READ_ONLY) {
  const name = roName(entry);
  const src = String(handlers[name]);
  if (MUTATOR.test(src)) { fail(name + " — nằm trong READ_ONLY nhưng gọi helper đổi state"); continue; }
  let ok = true;
  const paramSets = roParams(entry) ? [roParams(entry)] : [undefined, []];
  for (const params of paramSets) {
    restore();
    const before = snap();
    let reply, thrown = null;
    try { reply = handlers[name](params); } catch (e) { thrown = (e && e.message) || String(e); }
    const d = diff(before, snap());
    if (thrown) { fail(name + " — throw khi gọi với params rỗng: " + thrown); ok = false; break; }
    if (reply && (reply.error || reply.err_code)) { fail(name + " — READ_ONLY mà trả lỗi: " + JSON.stringify(reply.error || reply.err_code)); ok = false; break; }
    if (Object.keys(d).length) { fail(name + " — READ_ONLY nhưng đổi state: " + JSON.stringify(d).slice(0, 160)); ok = false; break; }
  }
  if (ok) roPass++;
}
restore();

// ---------- group table ----------
console.log("");
console.log("===== NHÓM HANDLER (bắt buộc: mỗi handler đúng 1 nhóm) =====");
console.log("(a) có case kiểm delta theo config : " + caseCmds.size);
console.log("(b) READ_ONLY (tự kiểm không đổi)  : " + roSet.size + "  (đã kiểm " + roPass + "/" + roSet.size + " đạt)");
console.log("(c) EXEMPT kèm lý do              : " + exSet.size);
console.log("tổng handler hiệu lực             : " + all.length + "  (a+b+c = " + (caseCmds.size + roSet.size + exSet.size) + ")");
const extra = [...caseCmds].filter((n) => !handlers[n]);
if (extra.length) console.log("case thừa (không có handler): " + extra.join(", "));

console.log("");
console.log("delta_audit: " + cPass + "/" + CASES.length + " case PASS, " + roPass + "/" + roSet.size + " READ_ONLY PASS, " + all.length + " handler phủ " + (fails.length ? "KHÔNG đủ" : "đủ"));
if (fails.length) { console.log("FAIL chi tiết:\n- " + fails.join("\n- ")); process.exit(1); }
console.log("KẾT QUẢ: PASS");
process.exit(0);
