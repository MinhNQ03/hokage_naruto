// Shared player state for the mock backend: one player, the bag, the heroes, and the pushes the
// real server sends after a change (PlayerAttr, Item, Equip, Hero, Hero2Soul).
//
// Default is a brand-new account built from the real config (global_var INIT_*): level 1, the
// tutorial starts at step 0 (story intro + newbie battle), one starting hero. Set MOCK_ADMIN=1
// for the old seeded test profile (level 50, 30 heroes lv100, full bag, tutorial finished).
const path = require("path");
const CONFIG = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));

const ADMIN = process.env.MOCK_ADMIN === "1";
const NOW = () => Math.floor(Date.now() / 1000);
const GV = {};
for (const g of CONFIG.global_var) GV[g.k] = g.v_string;
const ids = (s) => String(s || "").split(",").map(Number).filter(Boolean);

const heroCfg = {};
for (const h of CONFIG.hero) heroCfg[h.id] = h;
const itemCfg = {};
for (const i of CONFIG.item) itemCfg[i.id] = i;
const teamLevels = {};
for (const r of CONFIG.level) teamLevels[r.level] = r;
const heroLevels = {};
for (const r of CONFIG.hero_level) heroLevels[r.level] = r;
const qualities = {};
const qualityRow = {};
for (const r of CONFIG.hero_quality) {
  (qualities[r.hero_id] = qualities[r.hero_id] || []).push(r.quality);
  qualityRow[r.hero_id + ":" + r.quality] = r;
}
const equipCfg = {};
for (const e of CONFIG.equip) equipCfg[e.id] = e;

// The real server sends computed stats with each hero record (Hero.initUpdate reads hp/atk/def/mp/
// mp_def/cri/mp_cri); without them the client builds units with NaN stats and the battle anti-cheat
// ends every fight ("Illegal data"). Same growth formula the client uses for monsters
// (MonsterUnitGenerater: base + (lv - 1) * inc for the quality row), plus the worn equips.
function refreshStats(h) {
  const q = qualityRow[h.hero_id + ":" + h.quality] || qualityRow[h.hero_id + ":1"];
  if (!q) return h;
  const n = h.lv - 1;
  const st = {
    hp: q.hp + n * q.hp_inc, atk: q.atk + n * q.atk_inc, def: q.def + n * q.def_inc,
    mp: q.mp + n * q.mp_inc, mp_def: q.mpdef + n * q.mpdef_inc, cri: q.cri, mp_cri: q.mp_cri,
  };
  for (let e = 1; e <= 6; e++) {
    const eq = equipCfg[h["equip_" + e]];
    if (eq) for (const k of Object.keys(st)) st[k] += eq[k] || 0;
  }
  return Object.assign(h, st);
}

const player = {
  id: 1, user_id: 1, user_name: "admin", platform: "local", create_time: NOW(), last_signin_time: NOW(), last_signin_ip: "127.0.0.1",
};
// The client keys the saved lineup (gameArmy.common_str, baseModel/Army.js:28-33) and the tutorial
// flag (game_guide_step_<id>, GameGuide.js:345-390) by gamePlayer.id, i.e. by this id. A fixed id 1
// for every account made a brand-new account inherit the previous account's LINEUP, so the ải 1
// lineup was pre-filled while the guide asked the player to pick ninjas (#16). /auth now derives one
// id per account name and Login stores it here.
function currentPlayerId() {
  return Number(player.id) || 0;
}
function setPlayerId(id) {
  const n = Number(id);
  if (Number.isFinite(n) && n > 0) {
    player.id = n;
    player.user_id = n;
  }
}
// Tutorial step per player id: a new account starts at 0 (story intro + newbie battle) and the
// account it replaces keeps its own step instead of leaking it (z_seed_rest GetLastGuide).
const guides = {};
function guideStep() {
  if (ADMIN) return 12;
  const k = currentPlayerId();
  return guides[k] === undefined ? 0 : guides[k];
}
function setGuideStep(step) {
  const n = Number(step);
  if (Number.isFinite(n)) guides[currentPlayerId()] = n;
}
const attr = ADMIN ? {
  team_name: "Admin", team_lv: 50, team_exp: 0, vip_lv: 15, vip_exp: 0,
  gold: 999999999, stone: 999999999, sp: 999,
} : {
  team_name: "Nhẫn Giả " + (100 + Math.floor(Math.random() * 900)), team_lv: 1, team_exp: 0,
  vip_lv: Number(GV.INIT_VIP) || 0, vip_exp: 0,
  gold: Number(GV.INIT_GOLD) || 0, stone: Number(GV.INIT_STONE) || 0, sp: teamLevels[1].init_sp,
};
Object.assign(attr, {
  arena_point: 0, group_point: 0, cs_group_point: 0, ninja_point: 0, dark_arena_point: 0, cs_dark_arena_point: 0,
  icon: ADMIN ? 10010 : ids(GV.INIT_HEROS)[0] || 10070, had_recharge_gift: ADMIN ? 1 : 0, card_time: 0, is_card_forever: ADMIN ? 1 : 0,
});

// Bag keyed by config id: items {item_id: amount}, equips {equip_id: amount}, ninja tools {id: amount}.
const items = {}, equips = {}, tools = {};
const heroes = {};

// Skill 1 is always open; reaching quality q opens hero_quality_up[q-1].new_skill (as the client's
// quality-up flow expects).
const qualityUp = {};
for (const r of CONFIG.hero_quality_up) qualityUp[r.quality] = r;
function openSkills(quality) {
  const out = [1];
  for (let q = 1; q < quality; q++) if (qualityUp[q] && qualityUp[q].new_skill) out.push(qualityUp[q].new_skill);
  return out;
}

function newHero(id, lv, quality) {
  const h = {
    hero_id: id, lv, exp: 0, quality, status: 0, has_awake: 0,
    ninja_tool_1: 0, ninja_tool_2: 0, ninja_tool_3: 0, ninja_tool_4: 0, ninja_tool_5: 0, ninja_tool_6: 0,
  };
  for (let s = 1; s <= 12; s++) h["skill_" + s + "_lv"] = 0;
  for (const s of openSkills(quality)) h["skill_" + s + "_lv"] = ADMIN ? 10 : 1;
  for (let e = 1; e <= 6; e++) h["equip_" + e] = 0;
  return refreshStats(h);
}

if (ADMIN) {
  const best = Object.keys(qualities).map(Number).sort((a, b) => a - b).slice(0, 30);
  best.forEach((id) => { heroes[id] = newHero(id, 100, Math.max(...qualities[id])); });
  CONFIG.item.slice(0, 40).forEach((r) => { items[r.id] = 100; });
  CONFIG.item.filter((r) => r.item_type === 1).forEach((r) => { items[r.id] = 100; });
  CONFIG.equip.slice(0, 60).forEach((r) => { equips[r.id] = 1; });
  const toolIds = CONFIG.ninja_tool.slice(0, 10).map((r) => r.id);
  toolIds.forEach((id) => { tools[id] = 1; });
  best.slice(0, toolIds.length).forEach((hid, i) => { heroes[hid].ninja_tool_1 = toolIds[i]; tools[toolIds[i]] = 0; });
} else {
  ids(GV.INIT_HEROS).forEach((id) => { heroes[id] = newHero(id, 1, 1); });
  ids(GV.INIT_EQUIPS).forEach((id) => { equips[id] = (equips[id] || 0) + 1; });
  String(GV.INIT_ITEMS || "").split(";").filter(Boolean).forEach((s) => {
    const [id, n] = s.split(",").map(Number);
    if (id) items[id] = (items[id] || 0) + (n || 1);
  });
}

// Opponent (NPC) heroes for arena-style screens, independent of what the player owns.
const NPC_IDS = Object.keys(qualities).map(Number).sort((a, b) => a - b).slice(0, 30);
const npcHero = (id, lv) => newHero(id, lv, Math.max(...qualities[id]));

// Pushes queued by the handlers, flushed by index.js after each reply.
let pushes = [];
const push = (func_name, data) => pushes.push({ func_name, data });
const takePushes = () => { const p = pushes; pushes = []; return p; };

function addItem(id, n) {
  items[id] = Math.max(0, (items[id] || 0) + n);
  push("Item", { item: { item_id: Number(id), amount: items[id] } });
}
function addEquip(id, n) {
  equips[id] = Math.max(0, (equips[id] || 0) + n);
  push("Equip", { equip: { equip_id: Number(id), amount: equips[id] } });
}
function addTool(id, n) {
  tools[id] = Math.max(0, (tools[id] || 0) + n);
  push("NinjaTool", { ninja_tool: { ninja_tool_id: Number(id), amount: tools[id] } });
}
const pushHero = (id) => push("Hero", { hero: refreshStats(heroes[id]) });

// A duplicate hero becomes its soul stones (soul item id = hero id + 10000), like the real server.
function addHero(id) {
  if (heroes[id]) {
    const soul = Number(id) + 10000;
    const n = (heroCfg[id] && heroCfg[id].sum_soul) || 10;
    if (itemCfg[soul]) addItem(soul, n);
    push("Hero2Soul", { heroId: Number(id) });
    return;
  }
  heroes[id] = newHero(Number(id), 1, Math.min(...(qualities[id] || [1])));
  pushHero(id);
}

function maxTeamLv() { return Math.max(...Object.keys(teamLevels).map(Number)); }
function addTeamExp(n) {
  attr.team_exp += n;
  while (teamLevels[attr.team_lv + 1] && attr.team_exp >= teamLevels[attr.team_lv].upg_exp) {
    attr.team_exp -= teamLevels[attr.team_lv].upg_exp;
    attr.team_lv += 1;
    attr.sp += teamLevels[attr.team_lv].init_sp - teamLevels[attr.team_lv - 1].init_sp + 10;
  }
  if (attr.team_lv >= maxTeamLv()) attr.team_exp = 0;
}
// Hero level cap, as the client's UpgradeView: HERO_UPGRADE_LIMIT while the team is below it,
// then the team level.
function addHeroExp(id, n) {
  const h = heroes[id];
  if (!h || n <= 0) return;
  const cap = Math.max(Number(GV.HERO_UPGRADE_LIMIT) || 0, attr.team_lv);
  h.exp += n;
  while (heroLevels[h.lv + 1] && h.lv < cap && h.exp >= heroLevels[h.lv].upg_exp) {
    h.exp -= heroLevels[h.lv].upg_exp;
    h.lv += 1;
  }
  if (h.lv >= cap && heroLevels[h.lv]) h.exp = Math.min(h.exp, heroLevels[h.lv].upg_exp - 1);
  pushHero(id);
}

// Box-drop reward types (client ConfigBoxDrop.js BOXDROPTYPE_*).
function grant(r) {
  const n = Number(r.amount) || 1, id = Number(r.item_id);
  switch (Number(r.type)) {
    case 1: case 6: case 7: return addItem(id, n);
    case 2: return addEquip(id, n);
    case 3: return addHero(id);
    case 4: attr.gold += n; return;
    case 5: attr.stone += n; return;
    case 8: attr.ninja_point += n; return;
    case 9: attr.arena_point += n; return;
    case 10: attr.sp += n; return;
    case 11: attr.dark_arena_point += n; return; // BOXDROPTYPE_SHADOW (影子币)
    case 13: return addTool(id, n);                // BOXDROPTYPE_NINJA_TOOL: 158 box_drop rows
  }
}

// Weighted draw from a box_drop pool.
const pools = {};
for (const r of CONFIG.box_drop) (pools[r.box_id] = pools[r.box_id] || []).push(r);
function drawFrom(boxId) {
  const pool = pools[boxId] || [];
  if (!pool.length) return null;
  const total = pool.reduce((a, r) => a + (r.weight || 0), 0) || pool.length;
  let roll = Math.random() * total;
  const row = pool.find((r) => (roll -= (r.weight || (total === pool.length ? 1 : 0))) < 0) || pool[pool.length - 1];
  return { type: row.type, item_id: row.item_id, amount: row.amount || 1 };
}

const currency = { 1: "gold", 2: "stone", 10: "arena_point", 11: "ninja_point", 12: "group_point", 13: "dark_arena_point", 14: "cs_dark_arena_point", 15: "cs_group_point", 50: "sp" };
function charge(priceType, price) {
  const f = currency[priceType];
  if (!f || !price) return null;
  if (attr[f] < price) return { error: { code: 1, msg: f === "gold" ? "Không đủ vàng" : "Không đủ kim cương" } };
  attr[f] -= price;
  return null;
}

// Daily purchase counters of the goods2 rows (diamonds -> gold/stamina/...). DailyGet answers
// PLAYER_GOODS2_COUNT_ID_<id> from here; the price tier the client shows follows the same counter.
const goods2Count = {};
// Arena challenge fights bought with diamonds (goods2 3001); ArenaInfo.fightCount reads it.
// lineups/dark_lineups/cross_* hold the formation the player saves (SetArenaLineup & friends).
const arena = { fight_count: 0, lineups: {}, dark_lineups: {}, cross_lineups: {}, cross_dark_lineups: {} };

module.exports = {
  ADMIN, CONFIG, NPC_IDS, npcHero, qualityUp, refreshStats, GV, NOW, player, attr, items, equips, tools, heroes, heroCfg, itemCfg,
  push, takePushes, pushHero, addItem, addEquip, addTool, addHero, addTeamExp, addHeroExp, grant, drawFrom, charge, currency,
  goods2Count, arena,
  guides, currentPlayerId, setPlayerId, guideStep, setGuideStep,
};
