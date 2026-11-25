// T181: chữ luật tự khớp hệ thống đang chạy — RuleVars (server/rule_vars.js) + RuleText (client/src/mainCtrl/RuleText.js).
// Chạy: MOCK_PORT=60400 PGDATABASE=ninja_test node work/tools/tests/t181_rule_vars.js   (~12 s, có chờ nhịp đẩy 5 s)
const path = require("path");
const fs = require("fs");
const vm = require("vm");
const W = path.join(__dirname, "../..");
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails += 1; };
const S = require(path.join(W, "server/state"));
const TUNE = require(path.join(W, "server/tunables"));
const RV = require(path.join(W, "server/rule_vars"));
const handlers = require(path.join(W, "server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
const setTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const REQUIRED = ["reset_hour", "arena_daily", "arena_cd_min", "arena_mail_hour", "dark_daily", "dark_cd_min", "dark_mail_hour",
  "dark_teams", "dark_allow_from", "dark_accrue_from", "dark_accrue_to", "limited_daily", "limited_cd_min", "limited_team",
  "limited_min_fights", "limited_cycle", "apples_per_key", "keys_per_exchange", "cs_mail_hour", "cs_arena_ban_q", "cs1_daily",
  "cs7_teams", "cs7_daily", "cs7_cd_min", "cs_max_point", "cs7_point_table", "cs_boss_daily", "cs_boss_iron_keys", "tower_layers", "tower_box1",
  "tower_box4", "tower_ex_pumpkin", "tower_ex_fight_sec", "ninja_open_lv", "ninja_vip10_extra", "mineral_dig_h",
  "mineral_protect_h", "mineral_plunder_pct", "cs_night_from", "cs_night_to"];

// Nạp RuleText.js trong sandbox (không cần engine): LANSTR giả, Netty/EventDispatcher giả.
function loadRuleText(lan) {
  const sent = [];
  const listeners = {};
  const sb = {
    cc: { log() {} },
    LANSTR: Object.assign({ language: "vn" }, lan),
    Netty: { shared: () => ({ sendPackage: (c) => sent.push(c) }) },
    EventDispatcher: { shared: () => ({ addListener: (k, f) => { listeners[k] = f; } }) },
    pkgReader: { getPkgError: () => null },
  };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(W, "client/src/mainCtrl/RuleText.js"), "utf8") + "\n;this.RuleText = RuleText;", sb);
  return { sb, sent, listeners, RT: sb.RuleText };
}

(async () => {
  await setTune({});
  const base = handlers.RuleVars([]);
  // 1. đủ key + không có giá trị rỗng/NaN
  const miss = REQUIRED.filter((k) => !(k in base));
  check(miss.length === 0, "RuleVars đủ " + REQUIRED.length + " key bắt buộc" + (miss.length ? " — thiếu: " + miss.join(",") : ""));
  check(Object.keys(base).every((k) => base[k] !== undefined && base[k] !== null && !(typeof base[k] === "number" && isNaN(base[k]))), "không key nào undefined/NaN");
  check(base.cs_boss_daily === 5 && base.cs_mail_hour === 20 && base.ninja_open_lv === 30 && base.mineral_plunder_pct === 50 && base.apples_per_key === 100,
    "giá trị mặc định = luật đang chạy (Boss 5 lượt, LSV 20:00, Tranh Bá cấp 30, cướp 50%, 100 Táo)");
  check(/^Hạng 1: 300 /.test(base.cs7_point_table) && /Hạng 101~200: 20 /.test(base.cs7_point_table), "bảng điểm 7v7 lấy từ bảng gốc CS_ShadowExplain_rule điều 13 (300…20)");

  // 2. đổi tunable/config ⇒ RuleVars đổi
  await setTune({ "arena.mail_hour": 18, "arena.daily_fights": 9, "mineral.dig_seconds": 7200 });
  const oldBoss = S.GV.CS_BOSS_MAX_FIGHT_COUNT;
  S.GV.CS_BOSS_MAX_FIGHT_COUNT = "7";
  const ch = handlers.RuleVars([]);
  check(ch.arena_mail_hour === 18 && ch.arena_daily === 9 && ch.mineral_dig_h === 2, "đổi tunable arena.mail_hour/daily_fights, mineral.dig_seconds ⇒ RuleVars đổi (18, 9, 2h)");
  check(ch.cs_boss_daily === 7, "đổi lượt cs_boss ⇒ cs_boss_daily = 7");
  const ev = require(path.join(W, "server/activity_store")).ALL.find((e) => Number(e.id) === 400101);
  const oldCond = ev.conditions;
  ev.conditions = "999999;0;1,10150,250";
  check(handlers.RuleVars([]).apples_per_key === 250, "đổi event 400101 ⇒ apples_per_key = 250");
  ev.conditions = oldCond;
  S.GV.CS_BOSS_MAX_FIGHT_COUNT = oldBoss;

  // 3. quét tĩnh: mọi {x} dùng trong client phải có trong build()
  const keys = new Set(Object.keys(base));
  const { RT, sb } = loadRuleText({});
  const used = new Map();
  const scan = (txt, where) => { let m; const re = /\{([a-z0-9_]+)\}/g; while ((m = re.exec(txt))) used.set(m[1], where); };
  for (const [k, v] of Object.entries(RT.OVERRIDE)) scan(v, "OVERRIDE." + k);
  for (const rel of ["client/src/modules/pk/ArenaLimitedView.js"]) {
    const src = fs.readFileSync(path.join(W, rel), "utf8");
    const re = /RuleText\.fmt\(("(?:[^"\\]|\\.)*")/g; let m;
    while ((m = re.exec(src))) scan(m[1], rel);
  }
  const bad = [...used.keys()].filter((k) => !keys.has(k));
  check(bad.length === 0, "mọi {key} trong OVERRIDE + RuleText.fmt có trong build() (" + used.size + " key)" + (bad.length ? " — LẠ: " + bad.map((k) => k + "@" + used.get(k)).join(", ") : ""));
  const badDef = Object.keys(RT.DEFAULTS).filter((k) => !keys.has(k));
  check(badDef.length === 0, "DEFAULTS chỉ có key của build()");
  for (const [k, v] of Object.entries(RT.DEFAULTS)) if (String(base[k]) !== String(v)) { check(false, "DEFAULTS." + k + "=" + v + " lệch luật chạy " + base[k]); }

  // 3b. T184: mỗi tunable phải được nối chữ luật (build() dùng) hoặc nằm trong NOT_RULE_TEXT kèm lý do
  const rvSrc = fs.readFileSync(path.join(W, "server/rule_vars.js"), "utf8").split("const NOT_RULE_TEXT")[0];
  const notText = new Set(RV.NOT_RULE_TEXT.map((r) => r[0]));
  check(RV.NOT_RULE_TEXT.every((r) => r[1] && r[1].length > 5 && Object.prototype.hasOwnProperty.call(TUNE.DEFS, r[0])), "NOT_RULE_TEXT: mỗi dòng có lý do + key tồn tại trong tunables.js");
  // 23/11: khoá coboss theo mức được đọc qua tên ghép `t("reward_gold_key_" + d)` (d = 1..9 trong per()/vòng mức)
  // ⇒ quét chữ cố định không thấy. Nhận tiền tố ghép đó (chỉ khi hậu tố là số mức 1–6).
  const dynPrefix = [...rvSrc.matchAll(/\bt\("([a-z_]+_)" \+ d\)/g)].map((m) => "coboss." + m[1]);
  const wired = (k) => rvSrc.indexOf('"' + k + '"') >= 0 || dynPrefix.some((p) => k.startsWith(p) && /^[1-9]$/.test(k.slice(p.length))   /* J408: per() và vòng mức đã tới 9 */);
  for (const k of Object.keys(TUNE.DEFS)) {
    check(wired(k) || notText.has(k), wired(k) || notText.has(k) ? "tunable " + k + " đã quyết định" : "tunable " + k + " chưa nối chữ luật: thêm vào rule_vars.build() + RuleText OVERRIDE, hoặc NOT_RULE_TEXT kèm lý do");
  }
  check([...notText].every((k) => !wired(k)), "NOT_RULE_TEXT không chứa key đã nối build() (dọn khi nối)");

  // 4. RuleText: có vars ⇒ không còn {x}; đổi vars ⇒ chữ đổi; màn không override đọc LANSTR như cũ
  const lan = {};
  for (const k of Object.keys(RT.OVERRIDE)) lan[k] = "GỐC:" + k;
  lan.PkExplain_pkintro2 = "Quy tắc Đấu Trường: ";   // không có override
  const t = loadRuleText(lan);
  t.RT.install();
  check(t.sb.LANSTR.PkExplain_pkintro3 === "GỐC:PkExplain_pkintro3", "chưa có vars ⇒ trả chuỗi gốc (server cũ)");
  check(t.sent.length >= 1 && t.sent[0] === "RuleVars", "đọc chữ luật khi chưa có vars ⇒ client gửi RuleVars");
  t.listeners.RuleVars("RuleVars", { data: JSON.parse(JSON.stringify(base)) });
  let unresolved = 0;
  for (const k of Object.keys(RT.OVERRIDE)) if (/\{[a-z0-9_]+\}/.test(t.sb.LANSTR[k])) { unresolved += 1; console.log("  còn {x}: " + k); }
  check(unresolved === 0, "có vars ⇒ mọi OVERRIDE thay hết {key}");
  check(t.sb.LANSTR.CS_BossExplain_rule.indexOf("5 lần") > 0, "Boss LSV hiện 5 lần/ngày (không còn '1 lần')");
  check(t.sb.LANSTR.RuleView_01.indexOf("cấp 30") > 0 && t.sb.LANSTR.ExpeditionEmbattleView_tixing.indexOf("Cấp 30") === 0, "Tranh Bá cấp 30 ở cả 2 chỗ");
  check(t.sb.LANSTR.MineralExplain_6.indexOf("50%") > 0, "Khoáng sản cướp 50%");
  check(t.sb.LANSTR.CS_ShadowExplain_rule.indexOf("22:00") > 0 && t.sb.LANSTR.CS_ShadowExplain_rule.indexOf("Hạng 1: 300") > 0 && t.sb.LANSTR.CS_ShadowExplain_rule.indexOf("20:00") < 0, "LSV 7v7: 22:00 (cs7_mail_hour) + bảng 300…");
  const before = t.sb.LANSTR.PkExplain_pkintro3;
  t.listeners.RuleVars("RuleVars", { data: Object.assign({}, base, { arena_mail_hour: 18 }) });
  check(t.sb.LANSTR.PkExplain_pkintro3 !== before && t.sb.LANSTR.PkExplain_pkintro3.indexOf("tối 18h") > 0, "vars đổi (mail_hour 18) ⇒ chữ Đấu trường đổi theo");
  check(t.sb.LANSTR.PkExplain_pkintro2 === "Quy tắc Đấu Trường: ", "ĐỐI CHỨNG ÂM: màn không có override vẫn đọc LANSTR như cũ");
  const noKey = JSON.parse(JSON.stringify(base)); delete noKey.arena_daily;
  t.listeners.RuleVars("RuleVars", { data: noKey });
  check(t.sb.LANSTR.PkExplain_pkintro3 === "GỐC:PkExplain_pkintro3", "thiếu 1 key ⇒ rơi về chuỗi gốc, không in {x}");
  check(t.RT.fmt("a {limited_daily} b {zzz}") === "a 5 b ?", "fmt: dùng DEFAULTS, khoá lạ không lọt {x}");
  const en = loadRuleText({ language: "en", PkExplain_pkintro3: "EN" }); en.RT.install();
  check(en.sb.LANSTR.PkExplain_pkintro3 === "EN", "gói ngôn ngữ khác vn không bị đụng");

  // 5. server tự đẩy RuleVars khi số đổi (nhịp 5 s, chỉ khi có socket)
  const AN = require(path.join(W, "server/admin_notify"));
  const got = [];
  const fake = new Set([{ _ready: true, send: (m) => got.push(JSON.parse(m)) }]);
  AN.sockets.set("t181", fake);
  await setTune({});
  await sleep(5600);                       // nhịp 1: ghi mốc
  const n0 = got.length;
  await sleep(5200);                       // nhịp 2: không đổi ⇒ không gửi
  check(got.length === n0, "không đổi số ⇒ không đẩy (không spam)");
  await setTune({ "dark_arena.mail_hour": 22 });
  await sleep(5600);
  const push = got.filter((g) => g.func_name === "RuleVars").pop();
  check(push && push.data.dark_mail_hour === 22, "admin đổi dark_arena.mail_hour ⇒ server đẩy RuleVars mới cho người online");
  AN.sockets.delete("t181");
  await setTune({});
  console.log(fails ? "TỔNG: " + fails + " FAIL" : "TỔNG: tất cả PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("LỖI " + (e.stack || e)); process.exit(1); });
