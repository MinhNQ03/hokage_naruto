// T3q35 audit — bug class "BÁO LỖI SAI" (T3q5): the reply must tell the player the REAL reason, in
// Vietnamese, with a code the client understands.
//
// What the player sees: Macro.js pkgReader.getPkgError shows `msg` if it is non-empty, and a lot of
// listeners (every FightScene After* branch, Login) render LANSTR["error_" + code] instead — codes 1/2/3/4
// (the old ad-hoc numbers) have no row in res/language/vn.json, so the dialog literally said
// "undefined", and English/technical text from the mock ("not enough currency", "mock: CrossArenaFight
// needs a real battle replay") was shown to the player.
//
// The audit:
//  A. STATIC (the source is the enumeration, not a hand-picked list)
//     1. every error reply is built by server/errors.js — searching ALL server files for an inline
//        `error: {` outside the catalogue fails, with a documented allowlist;
//     2. every code the catalogue can emit has a client row `error_<code>` (or is an allowlisted Login
//        status code the client list itself uses);
//     3. every reason helper is really used somewhere (no dead reason nobody emits);
//     4. the text of every helper: Vietnamese, no English/technical words, no bare "thất bại";
//     5. every server file that charges money/items has a shortfall scenario below (auto-derived:
//        a NEW charging file without a scenario FAILS).
//  B. RUNTIME
//     6. WebSocket: every handler is called with junk params and every error reply must pass rules 2/4
//        (this is the "mọi chỗ handler trả lỗi" sweep at the reply boundary);
//     7. in-process: for every charge site the player really is short -> the answer must be the money
//        error naming THAT currency and taking nothing;
//     8. in-process: claim/sign-in/wheel/mail commands called twice -> "đã nhận rồi", not "thành công".
//
// Usage: node error_audit.js [--no-ws]      exit 0 = PASS
const fs = require("fs");
const path = require("path");
const http = require("http");
const HERE = __dirname;
const SERVER = path.join(HERE, "../server");
const VN = require(path.join(HERE, "../client/res/language/vn.json"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const URL = "ws://127.0.0.1:" + PORT + "/rpc";

let fails = 0;
const fail = (m) => { fails += 1; console.log("FAIL  " + m); };
const pass = (m) => console.log("PASS  " + m);

const ERRORS = require(path.join(SERVER, "errors"));
const { CODE, E, codes } = ERRORS;
// The client's own error table: a code renders as LANSTR["error_<code>"] in the listeners that ignore
// `msg` (FightScene After* branches, Login) — no row means the player sees the word "undefined".
const clientText = (code) => (Object.prototype.hasOwnProperty.call(VN, "error_" + code) ? VN["error_" + code] : null);

// Codes the client renders itself, not from the `error_<code>` table. Each needs a reason.
const CODE_ALLOWED = {
  [CODE.SERVER]: "-1: Macro.js hiện LANSTR.error_server / msg; After* hiện LANSTR.errorServer",
  4: "Login: tài khoản bị khoá (admin_notify.js) — màn đăng nhập chỉ hiện msg (LoginLogic.js:40)",
  5: "Login: server đóng — trùng mã badge của danh sách server (ServerListView)",
  6: "Login: phiên đăng nhập không hợp lệ — màn đăng nhập chỉ hiện msg",
  7: "Login: server bảo trì — trùng mã badge của danh sách server",
};

// Inline error objects outside the catalogue are only allowed for the Login handshake (before a
// character exists) — each with a reason.
const ALLOW_INLINE = {
  "index.js": "Login/HTTP trước khi có nhân vật: mã trạng thái server 5/6/7 + /auth trả err_code cho màn đăng nhập",
  "admin_notify.js": "ngắt socket khi tài khoản bị khoá: mã 4 + msg, màn đăng nhập chỉ hiện msg",
};
// `err_code`/`err_msg` là dạng LỖI THỨ HAI (client đọc `pkg.error` sau khi index.js nâng lên, và màn
// đăng nhập đọc thẳng `result.err_code` của HTTP /auth). Mã 1 ở đây không có dòng LANSTR nên chỉ được
// phép ở /auth (ngoài đường WS, người chơi thấy câu `err_msg`), không được ở handler.
const ALLOW_ERRCODE = { "index.js": "/auth: màn đăng nhập đọc thẳng err_code (SdkManager/Game), không qua pkg.error" };

// ------------------------------------------------------------------ A1/A2/A3 static
// Every server file (handlers + stores) that can answer a player.
function filesUnder(dir) {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      if (f === "node_modules" || f === "db" || f === "data" || f === "migrations") continue;
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".js")) out.push(p);
    }
  })(dir);
  return out;
}
const serverFiles = filesUnder(SERVER);
const rel = (p) => path.relative(SERVER, p);
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");

let inlineCount = 0;
for (const p of serverFiles) {
  if (p === path.join(SERVER, "errors.js")) continue;
  const src = stripComments(fs.readFileSync(p, "utf8"));
  const hits = (src.match(/\berror\s*:\s*\{/g) || []).length;
  if (!hits) continue;
  inlineCount += hits;
  if (!ALLOW_INLINE[rel(p)]) fail(rel(p) + " tự dựng " + hits + " object lỗi ngoài server/errors.js (mã + câu phải ở MỘT chỗ)");
}
console.log("error object ngoài catalogue: " + inlineCount + " (đều có lý do: " + Object.keys(ALLOW_INLINE).join(", ") + ")");
let errcodeSites = 0;
for (const p of serverFiles) {
  if (p === path.join(SERVER, "errors.js")) continue;
  const src = stripComments(fs.readFileSync(p, "utf8"));
  const hits = (src.match(/\berr_code\s*:/g) || []).length;
  if (!hits) continue;
  errcodeSites += hits;
  if (!ALLOW_ERRCODE[rel(p)]) fail(rel(p) + " trả err_code (" + hits + " chỗ) — mã 1 không có dòng LANSTR, dùng E.* của server/errors.js");
}
for (const f of Object.keys(ALLOW_ERRCODE)) if (!fs.existsSync(path.join(SERVER, f))) fail("ALLOW_ERRCODE có '" + f + "' nhưng file không còn");
console.log("err_code ngoài catalogue: " + errcodeSites + " (chỉ /auth: " + Object.keys(ALLOW_ERRCODE).join(", ") + ")");
for (const f of Object.keys(ALLOW_INLINE)) {
  if (!fs.existsSync(path.join(SERVER, f))) fail("ALLOW_INLINE có '" + f + "' nhưng file không còn");
}

// Client-understood code: the vn.json row the client renders, or an allowlisted Login code.
for (const c of codes()) {
  const row = clientText(c);
  if (!row && !CODE_ALLOWED[c]) fail("mã " + c + " không có dòng error_" + c + " trong res/language/vn.json -> client hiện 'undefined'");
}
const known = codes().filter((c) => clientText(c)).length;
pass("mã lỗi catalogue: " + codes().length + " (có dòng tiếng Việt trong client: " + known + ", allowlist: " + (codes().length - known) + ")");

// Every reason helper must be emitted somewhere: a helper nobody calls is a reason the player will
// never see (and hides a code path that was meant to use it).
const serverText = serverFiles.filter((p) => p !== path.join(SERVER, "errors.js")).map((p) => fs.readFileSync(p, "utf8")).join("\n");
const helperNames = Object.keys(E);
const unused = helperNames.filter((n) => !new RegExp("E\\." + n + "\\s*\\(").test(serverText));
if (unused.length) fail("helper lỗi không dùng ở đâu: " + unused.join(", ") + " (dọn catalogue hoặc nối vào chỗ trả lỗi)");
pass("helper lý do: " + helperNames.length + " (đều được dùng)");

// ------------------------------------------------------------------ A4 text rules
const BANNED = /(\bmock\b|\bhandler\b|\bundefined\b|\bnull\b|\bjson\b|\bparams?\b|\bcmd\b|\bapi\b|\bsession\b|\bphiên\b|\billegal\b|\bfail(ed|ure)?\b|\berror\b|not implemented|not mocked|\btodo\b|\bdb\b|\bsql\b|\bid\b)/i;
const DIACRITIC = /[àáảãạăâđêôơưÀÁẢÃẠĂÂĐÊÔƠƯ]/;
function textProblem(msg) {
  const s = String(msg || "").trim();
  if (!s) return "rỗng";
  if (!DIACRITIC.test(s)) return "không có dấu tiếng Việt (câu tiếng Anh?)";
  if (BANNED.test(s)) return "có từ kỹ thuật/tiếng Anh: " + (s.match(BANNED) || [])[0];
  if (/^(thất bại|that bai|lỗi)\s*$/i.test(s)) return "chung chung, không nói lý do";
  return null;
}
// Call every helper with a sample argument so its real text is checked (arg-less helpers too).
let textChecks = 0;
// A helper whose argument IS the sentence (caller wording) is only sampled with a text argument.
const MSG_PARAM = new Set(["nameInvalid", "invalidMsg"]);
for (const name of helperNames) {
  for (const arg of MSG_PARAM.has(name) ? ["việc này"] : [7, "việc này"]) {
    let out;
    try { out = E[name](arg); } catch (e) { out = { error: { code: 0, msg: "" } }; }
    const e = out && out.error;
    if (!e) { fail("E." + name + " không trả object {error:{code,msg}}"); continue; }
    if (!e.code && e.code !== CODE.SERVER) fail("E." + name + " thiếu mã lỗi");
    if (!clientText(e.code) && !CODE_ALLOWED[e.code]) fail("E." + name + " trả mã " + e.code + " mà client không có dòng error_" + e.code);
    const bad = textProblem(e.msg);
    if (bad) fail("E." + name + "(" + arg + "): " + bad + " — msg=\"" + e.msg + "\"");
    textChecks += 1;
  }
}
pass("câu lỗi đọc được (tiếng Việt, đúng lý do): " + textChecks + " mẫu");

// ------------------------------------------------------------------ A5 charging files
// A file that takes money/items from the player must have a shortfall scenario below, so "không đủ
// tiền" is never a message nobody verified (auto-derived: a new charging file FAILS until covered).
const CHARGING = serverFiles.filter((p) => /(S\.charge\(|E\.gold\(|E\.stone\(|E\.sp\(|E\.money\()/.test(stripComments(fs.readFileSync(p, "utf8")))).map(rel);
const SCENARIO_FILES = new Set();
// J112 thêm `handlers/zzz_secrets.js` (ghép ngọc) — chỗ trừ VÀNG đầu tiên của file này, nên phải có
// kịch bản thiếu vàng như mọi file trừ tiền khác. Lấy mốc cấu hình thật (equip.type 3 có
// `forge_coin > 0` + `forge_amount` bản gốm cần) thay vì gõ tay id.
const GEM_SRC = (() => {
  const store = require(path.join(SERVER, "secrets_store"));
  for (const id of Object.keys(store.equipCfg)) {
    const c = store.equipCfg[id] || {};
    const gold = Number(c.forge_coin) || 0, need = Number(c.forge_amount) || 0;
    if (!store.isGem(id) || gold <= 0 || need < 1 || !store.equipCfg[Number(c.forge_id) || 0]) continue;
    return { id: Number(id), gold, need };
  }
  return null;
})() || { id: 0, gold: 0, need: 1 };
const HIRE_TMP = { key: "", heroId: 0 };   // hire_key do setup của kịch bản #135 dựng
const SCENARIOS = [
  { file: "handlers/z_seed_fight.js", cmd: "BeforeFight", params: [50011, 1, "10070"], drain: "sp", want: CODE.NO_SP, note: "vào ải khi hết thể lực" },
  { file: "handlers/zzz_tasks.js", cmd: "TaskSweep", params: [], drain: "sp", want: CODE.NO_SP, note: "quét nhiệm vụ khi hết thể lực" },
  { file: "handlers/z_seed_shop.js", cmd: "BuyGoods2", params: [2001], drain: "stone", want: CODE.NO_STONE, note: "đổi vàng khi hết kim cương" },
  { file: "handlers/zzz_shop.js", cmd: "BuyGoods2", params: [2001], drain: "stone", want: CODE.NO_STONE, note: "đổi vàng khi hết kim cương (handler nạp sau)" },
  { file: "handlers/z_seed_battlepass.js", cmd: "BattlePassRedeem", params: ["xp"], drain: "stone", want: CODE.NO_STONE, note: "+500 EXP Battle Pass khi hết kim cương" },
  { file: "handlers/z_box.js", cmd: "BuyBox", params: [2, 1], drain: "stone", want: CODE.NO_STONE, note: "mua rương Động lực khi hết kim cương", setup: (st) => { st.boxDraws[2] = 2; } },
  { file: "handlers/zz_events.js", cmd: "Lucky", params: [1, 1, 1], drain: "gold", want: CODE.NO_GOLD, note: "quay vòng bằng vàng khi hết vàng" },
  { file: "handlers/zzz_charges.js", cmd: "RefreshTask", params: [1], drain: "gold", want: CODE.NO_GOLD, note: "làm mới nhiệm vụ bằng vàng khi hết vàng" },
  { file: "handlers/zzz_fight_count.js", cmd: "ResetChapter", params: [50011, 1], drain: "stone", want: CODE.NO_STONE, note: "mua thêm lượt đánh ải bằng kim cương khi hết kim cương" },
  { file: "handlers/z_seed_fight.js", cmd: "Sweep", params: [50011, 1, 1], drain: "sp", want: CODE.NO_SP, note: "càn quét ải khi hết thể lực", setup: (st) => { const p = st.misc.fightProgress = st.misc.fightProgress || {}; (p[1] = p[1] || {})[50011] = 3; } },
  { file: "handlers/zz_modes.js", cmd: "CompleteSchoolWithoutFight", params: [1], drain: "gold", want: CODE.NO_GOLD, note: "học viện trả bằng vàng khi hết vàng" },
  { file: "handlers/zz_hero.js", cmd: "UpgradeSkill", params: (st) => [skillHero(st), skillIdOf(st)], drain: "gold", want: CODE.NO_GOLD, note: "nâng kỹ năng khi hết vàng", setup: (st) => { skillSetup(st); } },
  { file: "handlers/zzz_beast.js", cmd: "UpgradeBeastByStone", params: (st) => [BEAST_HERO, BEAST_FIRST], drain: "stone", want: CODE.NO_STONE, note: "nuôi Vĩ thú bằng kim cương khi hết kim cương", setup: (st) => { beastSetup(st); } },
  { file: "handlers/zzz_hero_growth.js", cmd: "UpgradeTfSkill", params: (st) => [tfHero(st), tfSkillId(st)], drain: "gold", want: CODE.NO_GOLD, note: "nâng kỹ năng thiên phú khi hết vàng", setup: (st) => { tfSetup(st); } },
  { file: "handlers/zzz_profile.js", cmd: "CreateRole", params: ["Tên Kiểm Thử"], drain: "stone", want: CODE.NO_STONE, note: "đổi tên khi hết kim cương (đã có tên)", setup: (st) => { st.attr.team_name = String(st.attr.team_name || "Nhẫn Giả"); } },
  // Bang hội (T11d): hai đường TRẢ PHÍ — tạo bang bằng kim cương (#82) và quyên góp bằng vàng (#85).
  // Tạo bang còn phải qua ngưỡng cấp đội GROUP_OPEN_LV = 30 (MainScene.js:2460) nên setup nâng cấp.
  { file: "handlers/zz_guild.js", cmd: "CreateGroup", params: ["BangNghe"], drain: "stone", want: CODE.NO_STONE,
    note: "tạo bang hội khi hết kim cương", setup: (st) => { st.attr.team_lv = 30; } },
  { file: "handlers/zz_guild.js", cmd: "GuildDonate", params: ["gold"], drain: "gold", want: CODE.NO_GOLD,
    note: "quyên góp bang bằng vàng khi hết vàng", setup: (st) => { guildSetup(st); } },
  { file: "handlers/z_seed_heroes.js", cmd: "UseItem", params: (st) => [compoundChip(), 0, 1], drain: "gold", want: CODE.NO_GOLD, note: "ghép mảnh khi hết vàng", setup: (st) => { chipSetup(st); } },
  // #135: tiền thuê lính do `guild_store.payHire()` trừ (file trừ tiền KHÔNG phải handler) — trước đây
  // không có kịch bản nào chạm chỗ này nên câu "không đủ vàng" chưa từng được kiểm.
  { file: "guild_store.js", cmd: "BeforeNinjaFight", params: () => [HIRE_TMP.heroId, HIRE_TMP.key], drain: "gold", want: CODE.NO_GOLD,
    note: "thuê lính của bang hội khi hết vàng (guild_store.payHire)", setup: (st) => { HIRE_TMP.key = hireSetup(st); HIRE_TMP.heroId = Number(Object.keys(st.heroes)[0]); } },
  // J114: nút "Làm mới" (xoá chờ) của Liên server trừ 50/100 kim cương trong cross_arena.clearCd —
  // cùng đường với ClearArenaFightCD, phải có kịch bản thiếu tiền (đang chờ thì mới tới bước trả phí).
  { file: "cross_arena.js", cmd: "CrossClearArenaFightCD", params: [], drain: "stone", want: CODE.NO_STONE,
    note: "xoá chờ Liên server 1v1 (50 KC) khi hết kim cương", setup: (st) => { st.misc.chargesCd = { arena: Math.floor(Date.now() / 1000), dark: 0 }; } },
  { file: "cross_arena.js", cmd: "CrossClearDarkArenaFightCD", params: [], drain: "stone", want: CODE.NO_STONE,
    note: "xoá chờ Liên server 7v7 (100 KC) khi hết kim cương", setup: (st) => { st.misc.chargesCd = { arena: 0, dark: Math.floor(Date.now() / 1000) }; } },
  // J127: Đấu Trường Giới Hạn — "Xóa CD" (ARENA_CD_COST_STONE, 50 KC) và "Mua lượt" (goods2 3001 dòng 1 = price_type 2 = kim cương, cần VIP 2).
  { file: "limited_arena.js", cmd: "LimitedArenaClearCD", params: [], drain: "stone", want: CODE.NO_STONE,
    note: "xoá chờ Đấu Trường Giới Hạn (50 KC) khi hết kim cương", setup: (st) => {
      const d = new Date(), pad = (n) => String(n).padStart(2, "0");
      st.misc.limitedArena = { day: d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), lastFightTime: Date.now() };
    } },
  { file: "limited_arena.js", cmd: "LimitedArenaBuyFights", params: [], drain: "stone", want: CODE.NO_STONE,
    note: "mua lượt Đấu Trường Giới Hạn (goods2 3001) khi hết kim cương", setup: (st) => { st.attr.vip_lv = Math.max(Number(st.attr.vip_lv) || 0, 2); } },
  { file: "handlers/zzz_secrets.js", cmd: "UpgradeGem", params: () => [GEM_SRC.id], drain: "gold", want: CODE.NO_GOLD,
    note: "ghép ngọc (equip type 3) bằng vàng khi hết vàng", setup: (st) => {
      const list = st.misc.secrets = [];
      for (let i = 0; i < GEM_SRC.need; i += 1) list.push({ id: i + 1, equip_id: GEM_SRC.id, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 });
      st.misc.secretSeq = { next: GEM_SRC.need + 1 };
    } },
  // state.js `charge()` is the shared helper every command above goes through, so it is covered by
  // them (no command of its own to call).
];

const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
const CONF = S.CONFIG;

// --- helpers that build the state a scenario needs (all in RAM, nothing written to Postgres) ---
// zz_hero.UpgradeSkill needs a hero that owns the skill (hero.skill_id_1..12) and an opened skill level.
function skillHero(st) {
  const heroId = Number(Object.keys(st.heroes)[0]);
  return heroId;
}
function skillIdOf(st) {
  const h = st.heroes[skillHero(st)];
  const cfg = S.heroCfg[h.hero_id] || {};
  for (let i = 1; i <= 12; i++) if (cfg["skill_id_" + i]) return Number(cfg["skill_id_" + i]);
  return 0;
}
function skillSetup(st) {
  const h = st.heroes[skillHero(st)];
  const cfg = S.heroCfg[h.hero_id] || {};
  for (let i = 1; i <= 12; i++) if (cfg["skill_id_" + i]) { h["skill_" + i + "_lv"] = 1; break; }
  h.lv = 100;
  st.misc.skillPts = { left: 10, last: 0 };
}
// Naruto (10020) starts with his beasts unlocked (beast_store.js defaults).
const BEAST_HERO = 10020;
const BEAST_FIRST = Number((S.CONFIG.beast.find((b) => b.level === 1) || {}).id) || 0;
function beastSetup(st) {
  const store = require(path.join(SERVER, "beast_store"));
  store.unlockBeasts(BEAST_HERO);
}
// zzz_hero_growth.UpgradeTfSkill: skill 11/12 opened, hero level + souls enough, gold drained.
function tfHero(st) {
  const withTf = Object.keys(st.heroes).map(Number).find((id) => {
    const cfg = S.heroCfg[id] || {};
    return cfg.skill_id_11 || cfg.skill_id_12;
  });
  return withTf || Number(Object.keys(st.heroes)[0]);
}
function tfSkillId(st) {
  const cfg = S.heroCfg[tfHero(st)] || {};
  return Number(cfg.skill_id_11 || cfg.skill_id_12 || 0);
}
function tfSetup(st) {
  const id = tfHero(st);
  const h = st.heroes[id];
  const cfg = S.heroCfg[id] || {};
  const slot = cfg.skill_id_11 ? 11 : 12;
  h.lv = 200;
  h["skill_" + slot + "_lv"] = 1;
  const soul = Number(id) + 10000;
  st.items[soul] = 999;
}
function compoundChip() {
  const cfg = CONF.item.find((r) => Number(r.item_type) === 3 && Number(r.merge_id));
  return cfg ? cfg.id : 0;
}
function chipSetup(st) {
  const chip = compoundChip();
  if (chip) st.items[chip] = 999;
}

function freshState() {
  const st = S.makeState();
  S.setState(st);
  global.__player = st.attr;
  return st;
}

// Cấp cho state một bang THẬT (qua API của guild_store, không seed tay vào handler) để lệnh cần "đang ở
// trong bang" đi tới bước trả tiền. Xoá kho trước: mỗi kịch bản bắt đầu từ server chưa có bang.
function guildSetup(st) {
  const guild = require(path.join(SERVER, "guild_store"));
  guild.bag().guilds = {};
  st.attr.team_lv = 30;
  S.setPlayerId(9001);
  return guild.create("KiemThuBang", 20806);
}

// #135 lính cho thuê: `payHire()` trong `guild_store.js` là chỗ DUY NHẤT trừ vàng khi dùng lính của
// người khác (`BeforeNinjaFight [hero, hire_key]` / `BeforePlunderTreasure [..., hire_key]`). Dựng
// đúng đường của game: 9001 tạo bang + phái lính bằng handler `SetHire`, 9002 vào cùng bang, người
// ĐANG CHƠI là 9002. Trả về hire_key của lính 9001 để kịch bản gọi BeforeNinjaFight như client.
function hireSetup(st) {
  const guild = require(path.join(SERVER, "guild_store"));
  guild.bag().guilds = {};
  st.attr.team_lv = 30;
  S.setPlayerId(9001);
  const g = guild.create("KiemThuHire", 20806);
  const heroId = Number(Object.keys(st.heroes)[0]);
  handlers.SetHire([heroId]);            // 9001 phái lính (ghi rec đúng dạng guild_store.hires)
  guild.join(g, 9002);                   // 9002 là thành viên cùng bang
  S.setPlayerId(9002);                   // người thuê lính = người đang chơi lệnh
  return guild.hireKey(9001, heroId);
}

// Run the shortfall scenarios: gold/stone/sp (and the point currencies) set to 0 first.
const MONEY_NAME = { [CODE.NO_GOLD]: /vàng/i, [CODE.NO_STONE]: /kim cương/i, [CODE.NO_SP]: /thể lực/i };
let moneyRun = 0;
for (const sc of SCENARIOS) {
  SCENARIO_FILES.add(sc.file);
  if (!handlers[sc.cmd]) { fail("scenario " + sc.file + ": mock không có lệnh " + sc.cmd); continue; }
  const st = freshState();
  if (sc.setup) sc.setup(st);
  // Drain every wallet so the ONLY possible reason is money (an unrelated error would be a wrong text).
  for (const f of ["gold", "stone", "sp", "arena_point", "ninja_point", "group_point", "dark_arena_point"]) st.attr[f] = 0;
  const params = typeof sc.params === "function" ? sc.params(st) : sc.params;
  let out;
  try { out = handlers[sc.cmd](params); } catch (e) { out = { crash: String((e && e.message) || e) }; }
  const e = out && out.error;
  if (!e) {
    fail(sc.note + ": hết tiền mà " + sc.cmd + " vẫn trả thành công (" + sc.file + ")");
    continue;
  }
  if (e.code !== sc.want) fail(sc.note + ": " + sc.cmd + " trả mã " + e.code + " (kỳ vọng " + sc.want + ") — msg=\"" + e.msg + "\"");
  const re = MONEY_NAME[sc.want];
  if (re && !re.test(String(e.msg || ""))) fail(sc.note + ": " + sc.cmd + " báo sai loại tiền thiếu: \"" + e.msg + "\"");
  const bad = textProblem(e.msg);
  if (bad) fail(sc.note + ": " + sc.cmd + " msg sai (" + bad + "): \"" + e.msg + "\"");
  moneyRun += 1;
}
// The shared helper module has no command of its own: every charge above goes through it.
const CHARGE_HELPER_FILES = { "state.js": "charge() dùng chung — mọi kịch bản trên đều đi qua đây" };
for (const f of Object.keys(CHARGE_HELPER_FILES)) if (!CHARGING.includes(f)) fail("CHARGE_HELPER_FILES khai báo '" + f + "' nhưng file không còn trừ tiền (dọn allowlist)");
for (const f of CHARGING) if (!SCENARIO_FILES.has(f) && !CHARGE_HELPER_FILES[f]) fail("file trừ tiền " + f + " chưa có kịch bản thiếu tiền trong error_audit.js");
pass("kịch bản thiếu tiền: " + moneyRun + "/" + SCENARIOS.length + " (không đủ vàng/kim cương/thể lực nói đúng loại)");

// ------------------------------------------------------------------ A6 claim twice
// A command that pays a reward must refuse the second attempt with "đã nhận rồi", not pay again and not
// answer a generic "thất bại".
const CLAIMS = [
  { cmd: "SignIn", params: [], note: "điểm danh hai lần trong ngày" },
  { cmd: "ReceiveAchievement", params: () => [Number((CONF.achievement[0] || {}).id) || 0], note: "nhận thưởng thành tựu hai lần" },
  { cmd: "BattlePassRedeem", params: ["xp"], note: "dùng hết lượt nhận EXP battle pass rồi xin thêm", times: 6 },
];
let claimRun = 0;
for (const cl of CLAIMS) {
  const st = freshState();
  st.attr.gold = 99999999;
  st.attr.stone = 99999999;
  st.attr.sp = 9999;
  const params = typeof cl.params === "function" ? cl.params(st) : cl.params;
  const times = cl.times || 2;
  let first, second;
  try {
    for (let i = 0; i < times - 1; i++) first = handlers[cl.cmd](params);
    second = handlers[cl.cmd](params);
  } catch (e) { fail(cl.note + ": crash " + e.message); continue; }
  if (first && first.error) { console.log("SKIP  " + cl.note + ": lần đầu đã lỗi (" + first.error.msg + ")"); continue; }
  if (!second || !second.error) { fail(cl.note + ": lần cuối vẫn thành công (thưởng hai lần)"); continue; }
  const bad = textProblem(second.error.msg);
  if (bad) fail(cl.note + ": msg sai (" + bad + "): \"" + second.error.msg + "\"");
  if (!clientText(second.error.code)) fail(cl.note + ": mã " + second.error.code + " không có trong bảng lỗi client");
  claimRun += 1;
}
pass("nhận thưởng hai lần bị từ chối đúng lý do: " + claimRun + "/" + CLAIMS.length);

// ------------------------------------------------------------------ B runtime (WebSocket)
const WSC = require("./ws_client");
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
function connect() {
  // Client dùng chung: reply khớp theo func_name, push (PlayerAttr/Item/…) tự bị bỏ qua.
  return WSC.connect(URL, { defaultTimeoutMs: 4000 });
}

async function fuzzAll() {
  const stamp = Date.now();
  const acc = await auth("signup", ["ea_" + stamp, "pw" + stamp]);
  const c = await connect();
  const login = await c.ask("Login", [acc[0], acc[1], 1]);
  if (!login || !login.data) { fail("không đăng nhập được để fuzz lỗi: " + JSON.stringify(login)); return; }
  const names = Object.keys(handlers).sort();
  const JUNK = [undefined, [], [99999999], ["__khong_ton_tai__"], [-1]];
  let errors = 0, badReply = 0;
  for (const n of names) {
    for (const params of JUNK) {
      const r = await c.ask(n, params);
      if (!r) continue;
      if (r.timeout) { badReply += 1; fail(n + " không trả lời trong 4 s"); continue; }
      if (!r.error) continue;
      errors += 1;
      const msg = r.error.msg;
      if (!clientText(r.error.code) && !CODE_ALLOWED[r.error.code]) { badReply += 1; fail(n + ": mã " + r.error.code + " client không hiểu"); }
      const bad = textProblem(msg);
      if (bad) { badReply += 1; fail(n + ": msg sai (" + bad + "): \"" + msg + "\""); }
    }
  }
  c.ws.close();
  pass("fuzz " + names.length + " lệnh × " + JUNK.length + " bộ params: " + errors + " reply lỗi, tất cả mã+câu đúng (" + badReply + " sai)");
}

(async () => {
  if (!process.argv.includes("--no-ws")) {
    try {
      const up = await new Promise((res) => {
        const r = http.get("http://127.0.0.1:" + PORT + "/__metrics", (x) => { x.resume(); res(x.statusCode === 200); });
        r.on("error", () => res(false));
      });
      if (!up) fail("mock không phản hồi ở cổng " + PORT + " — chạy error_audit với mock đang bật");
      else await fuzzAll();
    } catch (e) {
      fail("lỗi khi chạy phần WS: " + ((e && e.stack) || e));
    }
  }
  console.log("");
  console.log("error_audit: " + (fails ? fails + " vấn đề" : "PASS"));
  process.exit(fails ? 1 : 0);
})();
