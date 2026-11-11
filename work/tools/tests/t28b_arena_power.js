// T28b — Đối thủ Đấu trường / Lôi Đài / Liên server phải mang ĐỦ chiến lực (#168).
//
// LỖI NGƯỜI DÙNG: đối thủ là người thật có ninja cộng chỉ số từ mọi nguồn (trang bị, bí kíp/ngọc, nhẫn
// cụ, kỹ năng, phẩm bậc…) — trên máy họ 120k chiến lực, bên mình thấy ~10k (chỉ số gốc) và trận cũng
// đánh với bản chỉ số gốc.
// GỐC: server gửi `def_heros` chỉ {hero_id, lv, quality} (client dựng ninja 0 chỉ số) và `fight_value`
// tính bằng công thức rút gọn `S.heroPower` (chỉ số gốc + tổng cấp 12 ô kỹ năng).
//
// LUẬT (đọc từ client, không đoán):
//  · Client dựng ninja ĐỐI THỦ bằng `new Hero(Config.hero[hid]); hero.initUpdate(rec)`
//    (PkTeamSet.js:530-545 `parseFoeHeros`; PkVo.js:82-88 `updateDefHeros`) ⇒ bản ghi phải có chỉ số
//    (hp/atk/def/mp/mp_def/cri/mp_cri), lv/quality/has_awake, equip_1..6, skill_1..12_lv,
//    ninja_tool_1..6, secret_1..6_id/lv, sel_tf_skill (Hero.js:137-166).
//  · CHIẾN LỰC = `Hero.getPower` (Hero.js:668-713): chỉ số*trọng số + 4×Σ cấp kỹ năng MỞ
//    (`getAllSKillLevel`, Hero.js:718-731) + Σ `equip_level[lv][quality].fight_value` của bí kíp
//    (Hero.js:683-696) + Σ `ninja_tool.fight_value` (Hero.js:699-707) + phần chỉ số của ngọc
//    (`Hero.getGemStatPower`, Hero.js:1116-1141).
//
// ĐỐI CHỨNG ÂM (ghim commit master hiện tại, mặc định 8c2f3a8a): nạp NGUYÊN VĂN
//  · `git show <BASE>:work/server/state.js` → hàm `heroPower` cũ ⇒ chiến lực thấp hơn công thức client;
//  · `git show <BASE>:work/server/handlers/zz_arena.js` → gọi handler CŨ trên cùng state ⇒ `def_heros`
//    chỉ còn {hero_id}.
//
// Chạy: MOCK_PORT=53400 PGDATABASE=ninja_test node work/tools/tests/t28b_arena_power.js
const path = require("path");
const http = require("http");
const fs = require("fs");
const Module = require("module");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));

const SERVER = path.join(__dirname, "../../server");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const CLIENT = path.join(ROOT, "client/src");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const BASE_COMMIT = process.env.T28B_BASE_COMMIT || "8c2f3a8a";
const PORT = PORTS.mockPort(74, "T28B_MOCK_PORT");
const SCHEMA = PORTS.schema("t28b_arena_power");
const MOCK = "http://127.0.0.1:" + PORT;
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
process.env.PGOPTIONS = PGOPTIONS;

const { Client: PgClient } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const errText = (r) => { const e = r && r.error; return e ? "error " + e.code + " " + e.msg : (r && r.timeout ? "TIMEOUT" : "ok"); };

// ---------------------------------------------------------------- config tra cứu (bản sao client)
const skillCfg = {}, heroCfg = {}, equipCfg = {}, toolCfg = {}, equipLevel = {}, gemSkill = {};
CONF.skill.forEach((r) => { skillCfg[Number(r.id)] = r; });
CONF.hero.forEach((r) => { heroCfg[Number(r.id)] = r; });
CONF.equip.forEach((r) => { equipCfg[Number(r.id)] = r; if (Number(r.type) === 3) gemSkill[Number(r.skill)] = true; });
CONF.ninja_tool.forEach((r) => { toolCfg[Number(r.id)] = r; });
CONF.equip_level.forEach((r) => { (equipLevel[Number(r.lv)] = equipLevel[Number(r.lv)] || {})[Number(r.quality)] = Number(r.fight_value) || 0; });
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Bản sao ĐỘC LẬP của `Hero.getPower` (nguồn: các dòng client ghi ở đầu file). Dùng để tính con số
// MONG ĐỢI từ chính bản ghi B đọc được — không gọi module server nào.
function clientPower(rec, worn) {
  const hero = heroCfg[num(rec.hero_id)] || {};
  const quality = num(rec.quality) || 1;
  const slot = {};
  for (let i = 1; i <= 5; i += 1) {
    const sid = num(hero["skill_id_" + i]);
    if (!skillCfg[sid]) continue;
    const lv = Math.max(num(rec["skill_" + i + "_lv"]), num(rec["skill_" + (i + 5) + "_lv"]));
    if (lv > 0) slot[i] = { sid, lv };
  }
  for (const row of CONF.hero_quality_up) {
    if (Number(row.is_open) !== 1 || !Number(row.del_skill) || !(Number(row.quality) < quality)) continue;
    const sid = num(hero["skill_id_" + Number(row.new_skill)]);
    const lv = num(rec["skill_" + Number(row.new_skill) + "_lv"]);
    if (!lv || !sid || !skillCfg[sid]) continue;
    slot[Number(row.del_skill)] = { sid, lv };
  }
  const skills = Object.values(slot);
  const sid11 = num(hero.skill_id_11);
  if (sid11) {
    const use11 = num(rec.sel_tf_skill) === sid11;
    const sid = use11 ? sid11 : num(hero.skill_id_12);
    const lv = num(rec[use11 ? "skill_11_lv" : "skill_12_lv"]);
    if (skillCfg[sid] && lv > 0) skills.push({ sid, lv });
  }
  let skillSum = 0;
  for (const s of skills) if (Number(skillCfg[s.sid].quality) !== 0) skillSum += s.lv;

  const sheet = {
    maxhp: num(rec.hp), physicDmg: num(rec.atk), physicDef: num(rec.def), magicDmg: num(rec.mp),
    magicDef: num(rec.mp_def), physicCirt: num(rec.cri), magicCirt: num(rec.mp_cri),
  };
  let p = sheet.maxhp * 0.1 + sheet.physicDmg * 0.6 + sheet.physicDef * 0.3 + sheet.magicDmg * 0.6
    + sheet.magicDef * 0.3 + sheet.physicCirt * 25 + sheet.magicCirt * 25 + skillSum * 4;

  // Bí kíp/ngọc đang khảm: id ô = id TRANG BỊ (equip.type 2/3) → skill config.
  const tactics = [];
  for (const s of worn || []) {
    const eq = equipCfg[Number(s.equip_id)];
    const sid = eq && (Number(eq.type) === 2 || Number(eq.type) === 3) ? Number(eq.skill) : Number(s.equip_id);
    const cfg = skillCfg[sid];
    if (!cfg) continue;
    tactics.push({ cfg, lv: num(s.lv) || 1 });
    const row = equipLevel[num(s.lv) || 1];
    if (row && row[num(cfg.quality)] !== undefined) p += row[num(cfg.quality)];
  }
  for (let i = 1; i <= 6; i += 1) {
    const tool = toolCfg[num(rec["ninja_tool_" + i])];
    if (tool) p += num(tool.fight_value);
  }
  // Ngọc (config.equip type 3): phần CHÊNH LỆCH chỉ số so với sheet gốc — Hero.getGemStatPower.
  const fields = { 3: "maxhp", 4: "magicDmg", 7: "physicDmg", 8: "physicDef", 9: "magicDef" };
  const weights = { maxhp: 0.1, magicDmg: 0.6, physicDmg: 0.6, physicDef: 0.3, magicDef: 0.3 };
  const values = {};
  for (const k of Object.keys(weights)) values[k] = sheet[k];
  for (const t of tactics) {
    if (!gemSkill[Number(t.cfg.id)]) continue;
    for (let j = 1; j <= 3; j += 1) {
      const pre = "var_" + j + "_";
      const field = fields[num(t.cfg[pre + "effect"])];
      if (!field) continue;
      const amount = num(t.cfg[pre + "base"]) + (t.lv - 1) * num(t.cfg[pre + "inc"]);
      if (num(t.cfg[pre + "type"]) === 0) values[field] += amount;
      else values[field] *= 1 + amount;
    }
  }
  for (const k of Object.keys(weights)) p += (values[k] - sheet[k]) * weights[k];
  return Math.floor(p);
}

// ---------------------------------------------------------------- Postgres (schema riêng của test)
function pg() {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD, options: PGOPTIONS,
  };
  return new PgClient(cfg);
}
async function sql(text, params) {
  const c = pg();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }, extra);

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    // MOCK_RESET="": test tự quản dữ liệu của mình (regress.sh export MOCK_RESET=1, restart ở sectionD
    // sẽ xoá sạch schema làm signin báo "Sai tên đăng nhập"). Xem tests/t11h_arena.js.
    env: env({ MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 200; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return { child, logs };
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + PORT + ":\n" + logs.join("").slice(-800));
}
async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 8000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
const D = (r) => (r && r.data) || {};
const ERR = (r) => (r && r.error) || null;

async function login(acc) {
  const re = await auth("signin", [acc.user, acc.pass]);
  if (!Array.isArray(re)) throw new Error("signin lỗi: " + JSON.stringify(re));
  acc.accounts = Number(re[0]); acc.token = re[1];
  const s = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const r = await s.ask("Login", [acc.accounts, acc.token, 1]);
  if (ERR(r)) throw new Error("Login: " + errText(r));
  await s.ask("PlayerInfo", []);
  acc.s = s;
  return s;
}
async function account(tag) {
  const user = "t28b_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pass = "pw_t28b_1234";
  const reg = await auth("signup", [user, pass]);
  if (!Array.isArray(reg)) throw new Error("signup lỗi: " + JSON.stringify(reg));
  const acc = { user, pass, accounts: Number(reg[0]), token: reg[1], s: null };
  await login(acc);
  const row = (await sql("SELECT id FROM characters WHERE account_id = $1 ORDER BY id LIMIT 1", [acc.accounts]))[0];
  acc.charId = Number(row.id);
  return acc;
}

// Fixture B: một ninja mạnh (cấp/phẩm/trang bị/kỹ năng/nhẫn cụ/bí kíp) ghi thẳng DB lúc OFFLINE —
// mock nạp lại state ở lần Login sau, đúng đường "nâng bằng GM/fixture" của đề bài.
const FIX = {
  hero_id: 10010, lv: 80, exp: 1234, quality: 12,
  hp: 5000, atk: 900, def: 400, mp: 800, mp_def: 300, cri: 2.5, mp_cri: 1.5,
  equip_1: 21301, equip_2: 21302, equip_3: 21303, equip_4: 21304, equip_5: 21306, equip_6: 21306,
  skill_1_lv: 5, skill_2_lv: 4, skill_3_lv: 3, skill_4_lv: 2, skill_5_lv: 1, skill_7_lv: 9,
  skill_11_lv: 3, skill_12_lv: 6, sel_tf_skill: 40011, bagate_level: 2,
  ninja_tool_1: 100104, ninja_tool_2: 100103,
};
const SECRETS = [
  { id: 1, equip_id: 30104, lv: 5, exp: 0, pos: 1, status: 1, hero_id: 10010 },
  { id: 2, equip_id: 30102, lv: 3, exp: 0, pos: 2, status: 1, hero_id: 10010 },
];
const wornSecrets = (rec) => SECRETS.filter((r) => Number(r.hero_id) === Number(rec.hero_id));

async function writeFixture(acc) {
  acc.s.close();
  await sleep(600);
  const row = (await sql("SELECT data FROM characters WHERE id = $1", [acc.charId]))[0] || {};
  const data = Object.assign({}, row.data || {});
  data.misc = Object.assign({}, data.misc || {}, { secrets: SECRETS });
  for (let i = 0; i < 5; i += 1) {
    await sql("UPDATE characters SET data = $2 WHERE id = $1", [acc.charId, JSON.stringify(data)]);
    const hero = await sql("SELECT 1 FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [acc.charId, FIX.hero_id]);
    if (hero.length) await sql("UPDATE character_heroes SET data = $3 WHERE character_id = $1 AND hero_id = $2", [acc.charId, FIX.hero_id, JSON.stringify(FIX)]);
    else await sql("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3)", [acc.charId, FIX.hero_id, JSON.stringify(FIX)]);
    const got = (await sql("SELECT data FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [acc.charId, FIX.hero_id]))[0] || {};
    if (Number((got.data || {}).hp) === FIX.hp) return;
  }
}

// Dữ liệu CHỦ ninja (heroes/items/vip) đọc từ DB — đầu vào của duyên (state.js friendshipBonus).
async function ownerOf(acc) {
  const owner = { heroes: {}, items: {}, attr: {} };
  for (const r of await sql("SELECT hero_id, data FROM character_heroes WHERE character_id = $1", [acc.charId])) owner.heroes[r.hero_id] = r.data;
  for (const r of await sql("SELECT item_id, amount FROM character_items WHERE character_id = $1", [acc.charId])) owner.items[r.item_id] = r.amount;
  const c = (await sql("SELECT data FROM characters WHERE id = $1", [acc.charId]))[0] || {};
  owner.attr = (c.data || {}).attr || {};
  return owner;
}

// ============================================================ A. HỢP ĐỒNG CLIENT (kiểm tĩnh)
function sectionA() {
  const read = (p) => fs.readFileSync(path.join(CLIENT, p), "utf8");
  const team = read("modules/pk/PkTeamSet.js");
  check(/new Hero\(Config\.hero\[hid\]\)[\s\S]{0,80}?hero\.initUpdate\(rec\)/.test(team),
    "A1 client dựng ninja ĐỐI THỦ bằng new Hero + initUpdate từ từng bản ghi trong `def_heros` (PkTeamSet.js:530-545)");
  const vo = read("baseModel/PkVo.js");
  check(/updateDefHeros[\s\S]{0,700}?new Hero\(Config\.hero\[def\[j\]\.hero_id\]\)[\s\S]{0,120}?initUpdate\(def\[j\]\)/.test(vo),
    "A2 client dựng đội thủ khi xem thông tin cũng bằng initUpdate (PkVo.js:82-88)");
  const hero = read("baseModel/Hero.js");
  check(/getPower:\s*function/.test(hero) && /getGemStatPower/.test(hero) && /_tacticSkills/.test(hero),
    "A3 Hero.getPower cộng cả bí kíp + ngọc (Hero.js:668-713, 1116-1141)");
  check(/equip_level\[level\]\[quality\]/.test(hero) && /equipData\.fight_value/.test(hero),
    "A4 công thức client đọc `equip_level[lv][quality].fight_value` (bí kíp) và `ninja_tool.fight_value` (nhẫn cụ)");
  check(/initUpdate: function\(data\)[\s\S]{0,700}?initSkill\(data\);[\s\S]{0,200}?addEquip\(data\);[\s\S]{0,200}?updateNinjaTool\(data\)/.test(hero),
    "A5 initUpdate đọc chỉ số/kỹ năng/trang bị/nhẫn cụ/bí kíp từ CÙNG bản ghi (Hero.js:137-146)");
}

// ============================================================ B. ĐỐI CHỨNG ÂM (mã cũ từ git)
function oldModule(rel, name) {
  const src = execFileSync("git", ["show", BASE_COMMIT + ":work/server/" + rel], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const file = path.join(SERVER, path.dirname(rel), name);
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src, file);
  return m.exports;
}
function oldHeroPower(srcState) {
  const body = (srcState.match(/function heroPower\(h\) \{[\s\S]*?\n\}/) || [])[0];
  if (!body) return null;
  // eslint-disable-next-line no-new-func
  return new Function(body + "\nreturn heroPower;")();
}

// ============================================================ C. WS: A nhìn B (online + offline)
async function sectionC(mock) {
  const B = await account("b");
  await writeFixture(B);
  await login(B);
  const recB = (D(await B.s.ask("GetHeros", [])).heros || {})[String(FIX.hero_id)];
  const secB = D(await B.s.ask("GetSecrets", [])).secrets || [];
  check(!!recB && Number(recB.hp) > FIX.hp && Number(recB.lv) === FIX.lv && Number(recB.ninja_tool_1) === FIX.ninja_tool_1,
    "C1 fixture B: GetHeros trả ninja " + FIX.hero_id + " lv " + (recB && recB.lv) + " hp " + (recB && recB.hp) +
    " ninja_tool_1=" + (recB && recB.ninja_tool_1) + " skill_7_lv=" + (recB && recB.skill_7_lv));
  check(secB.filter((r) => Number(r.status) === 1 && Number(r.hero_id) === FIX.hero_id).length === 2,
    "C2 fixture B: 2 bí kíp đang khảm trên ninja (GetSecrets)");
  // Chiến lực + hp thẻ đội thủ = bản ghi + DUYÊN CỦA CHÍNH B (server cộng qua S.withFriendship(h, owner B),
  // zz_arena.js:64). Tính từ state.js + dữ liệu DB của B, không gõ số. Duyên của A (người xem) KHÔNG được cộng.
  const SB = require(path.join(SERVER, "state"));
  const ownerB = await ownerOf(B);
  const bonusB = SB.friendshipBonus(ownerB);
  const expect = clientPower(SB.withFriendship(recB, ownerB), wornSecrets(recB));
  const expectHp = Number(recB.hp) + bonusB.hp;
  check(bonusB.hp > 0 && expect > clientPower(recB, wornSecrets(recB)),
    "C2b duyên của chính B > 0 (hp +" + bonusB.hp + ") ⇒ kỳ vọng " + expect + " khác công thức trần " + clientPower(recB, wornSecrets(recB)));
  const oldP = oldHeroPower(execFileSync("git", ["show", BASE_COMMIT + ":work/server/state.js"], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 }));
  check(!!oldP && oldP(recB) < expect && oldP(recB) > 0,
    "C3 đối chứng âm: công thức CŨ (" + BASE_COMMIT + " `heroPower`) = " + (oldP && oldP(recB)) +
    " < công thức client đủ nguồn = " + expect + " — phép kiểm C6/C7 bắt được số thấp");

  const set = await B.s.ask("SetArenaLineup", [2, String(FIX.hero_id), "", ""]);
  check(!ERR(set), "C4 B lưu đội thủ 1 ninja " + FIX.hero_id + " (" + errText(set) + ")");
  const infoB = await B.s.ask("ArenaInfo", []);
  const rankB = Number((D(infoB).rank || {}).rank);
  check(!ERR(infoB) && rankB > 0, "C5 B vào đấu trường, hạng " + rankB + " (" + errText(infoB) + ")");

  const A = await account("a");
  await A.s.ask("ArenaInfo", []);
  const det = await A.s.ask("PlayerArenaInfo", [B.charId]);
  check(!ERR(det) && Number(D(det).fight_value) === expect,
    "C6 A thấy chiến lực B = " + D(det).fight_value + " (kỳ vọng " + expect + " = công thức client trên bản ghi thật) " + errText(det));
  const def = JSON.parse(D(det).def_heros || "[]");
  const h = def[0] || {};
  const need = ["hp", "atk", "def", "mp", "mp_def", "cri", "mp_cri", "lv", "quality", "has_awake",
    "equip_1", "equip_6", "skill_1_lv", "skill_7_lv", "ninja_tool_1", "ninja_tool_2", "secret_1_id", "secret_1_lv", "secret_2_id"];
  const miss = need.filter((k) => h[k] === undefined);
  check(def.length === 1 && miss.length === 0, "C7 PlayerArenaInfo.def_heros đủ trường client cần" +
    (miss.length ? " — THIẾU " + miss.join(",") : " (" + need.length + " trường)"));
  check(Number(h.hp) === expectHp && Number(h.skill_7_lv) === FIX.skill_7_lv && Number(h.secret_1_id) === 30104 &&
    Number(h.secret_1_lv) === 5 && Number(h.has_awake) === 1,
    "C8 def_heros mang ĐÚNG dữ liệu: hp " + h.hp + ", skill_7_lv " + h.skill_7_lv + ", secret_1 " + h.secret_1_id +
    "/" + h.secret_1_lv + ", has_awake " + h.has_awake);
  check(Number(h.fight_value) === expect, "C9 mỗi bản ghi trong def_heros có fight_value = " + h.fight_value + " (kỳ vọng " + expect + ")");

  // C10 (T45): trận do SERVER mô phỏng ⇒ không còn def_heros/local_fight trong reply; kiểm ở bước dưới (trong
  // tiến trình, sau khi dựng state) rằng ĐẦU VÀO engine của ArenaFight là đúng snapshot đội thủ.
  const myIds = Object.keys(D(await A.s.ask("GetHeros", [])).heros || {}).slice(0, 1).join(",");
  const fight = await A.s.ask("ArenaFight", [B.charId, "FIGHT_SCENE", myIds, 2, 991]);
  const fd = D(fight);
  check(!ERR(fight) && fd.settled === true && Number(fd.seed) > 0 && !fd.local_fight && typeof fd.fight_data === "string",
    "C10a ArenaFight do server mô phỏng + chốt (settled:true, có biên bản, không local_fight) " + errText(fight));

  // B offline: thẻ đội thủ (Postgres) phải vẫn đủ trường + đúng chiến lực.
  B.s.close();
  await sleep(1200);
  const det2 = await A.s.ask("PlayerArenaInfo", [B.charId]);
  const def2 = JSON.parse(D(det2).def_heros || "[]");
  check(!ERR(det2) && Number(D(det2).fight_value) === expect && def2.length === 1 && Number(def2[0].hp) === expectHp,
    "C11 B offline: thẻ đội thủ vẫn đủ trường, chiến lực " + D(det2).fight_value + " = " + expect + " " + errText(det2));

  // ĐỐI CHỨNG ÂM (handler cũ, cùng state trong tiến trình test): def_heros chỉ còn {hero_id}.
  const S = require(path.join(SERVER, "state"));
  const LADDER = require(path.join(SERVER, "arena_ladder"));
  const me = S.makeState();
  me.player.id = 910001;
  S.setState(me);
  S.setPlayerId(910001);
  me.heroes[10010] = S.newHero(10010, 20, 1);
  const foe = S.makeState();
  foe.player.id = 910002; foe.server_id = 1; foe.attr.team_name = "B";
  foe.heroes[FIX.hero_id] = Object.assign({}, recB);
  foe.misc.secrets = SECRETS;
  foe.arena.lineups[2] = [[FIX.hero_id]]; // đội thủ = đúng ninja mạnh (không lẫn ninja starter)
  S.registerOnline(foe);
  LADDER.ensureRank(910002);
  const NEW = require(path.join(SERVER, "handlers/zz_arena"));
  const OLD = oldModule("handlers/zz_arena.js", "zz_arena_T28b_old.js");
  const dOld = OLD.PlayerArenaInfo([910002]) || {}; // handler trả THẲNG object (chỉ WS mới bọc `data`)
  check(Number(dOld.fight_value) !== expect,
    "C12 đối chứng âm: handler CŨ trả fight_value = " + dOld.fight_value + " (thiếu bí kíp; công thức rút gọn " +
    BASE_COMMIT + " còn thấp hơn: " + oldP(recB) + ") ≠ " + expect + " ⇒ phép kiểm C6 đỏ");
  // Dòng đội thủ của code cũ (realFoeRow → MatchFighters / biên nhận trận) chỉ có {hero_id}.
  OLD.ArenaFight([910002, "FIGHT_SCENE", String(FIX.hero_id), 2, 77]);
  const MATCH = require(path.join(SERVER, "arena_match"));
  const pend = MATCH.pending(S.getState(), "arena") || {};
  const oldRowHeros = JSON.parse((pend.foe && pend.foe.heros) || "[]");
  check(oldRowHeros[0] && oldRowHeros[0].hp === undefined,
    "C13 đối chứng âm: dòng đội thủ cũ chỉ có " + JSON.stringify(oldRowHeros[0]) + " ⇒ client dựng ninja 0 chỉ số (C7 đỏ)");
  // C10b (T45): đầu vào engine của ArenaFight = ĐÚNG snapshot đội thủ (hp/mp_def + chiến lực tính lại = expect).
  {
    const POOL = require(path.join(SERVER, "battle/pool"));
    const realSim = POOL.simulate;
    let cap = null;
    POOL.simulate = (args) => { cap = args; return Promise.resolve({ result: true, fightData: null }); };
    try {
      require(path.join(SERVER, "live_state")).setCd(S.getState(), "arena", 0); // OLD.ArenaFight vừa đặt CD
      NEW.PlayerArenaInfo([910002]); // đặt đối thủ "đang hiện" như màn thẻ đội thủ
      const rr = NEW.ArenaFight([910002, "FIGHT_SCENE", String(10010), 2, 991]); if (!rr || !rr.__async) cap = { err: "ArenaFight: " + JSON.stringify(rr) };
    } catch (e) { cap = { err: String(e) }; }
    POOL.simulate = realSim;
    const fdef = (cap && cap.def) || [];
    check(fdef.length === 1 && Number(fdef[0].hp) === expectHp && Number(fdef[0].mp_def) === Number(recB.mp_def) &&
      clientPower(fdef[0], wornSecrets(fdef[0])) === expect,
      "C10b ArenaFight đưa vào engine ĐÚNG snapshot đội thủ: hp " + (fdef[0] && fdef[0].hp) + ", chiến lực tính lại " +
      (fdef[0] ? clientPower(fdef[0], wornSecrets(fdef[0])) : "?") + (cap && cap.err ? " " + cap.err : ""));
  }
  const dNew = NEW.PlayerArenaInfo([910002]) || {};
  const newDef = JSON.parse(dNew.def_heros || "[]");
  check(newDef[0] && Number(newDef[0].hp) === expectHp && Number(dNew.fight_value) === expect,
    "C14 handler MỚI (cùng state) trả def_heros đủ trường (hp " + (newDef[0] && newDef[0].hp) +
    ") + chiến lực " + dNew.fight_value + " = kỳ vọng " + expect);
  S.releaseOnline(foe);
}

// ============================================================ D. J98 — thẻ đội thủ làm mới khi THOÁT
// LỖI NGƯỜI DÙNG: B nâng ninja rồi thoát mà KHÔNG mở lại Đấu trường ⇒ A (đánh B lúc B offline) vẫn thấy
// chiến lực CŨ. GỐC: thẻ đội thủ (`arena_ladder.saveCard`) chỉ được ghi ở ArenaInfo/SetArenaLineup/sau
// trận (zz_arena.saveMyCard); lúc đóng socket không ai ghi, mà `hero_snapshot.team(pid)` lại đọc THẺ khi
// người chơi offline. J98: gọi saveMyCard(ws._state) ở đường thoát (index.js ws.on("close")).
const J98_BASE = process.env.T28B_J98_BASE_COMMIT || "045ecf44";
async function sectionD(mockIn) {
  const gitShow = (p) => execFileSync("git", ["show", J98_BASE + ":" + p], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  check(!/saveMyCard/.test(gitShow("work/server/index.js")) &&
    /saveMyCard/.test(fs.readFileSync(path.join(SERVER, "index.js"), "utf8")),
    "D0 đối chứng âm: index.js trước J98 (" + J98_BASE + ") KHÔNG lưu thẻ ở đường đóng socket, bản mới thì có");

  const B = await account("d");
  await writeFixture(B);
  await login(B);
  const recB = (D(await B.s.ask("GetHeros", [])).heros || {})[String(FIX.hero_id)];
  const SBd = require(path.join(SERVER, "state"));
  const oldExpect = clientPower(SBd.withFriendship(recB, await ownerOf(B)), wornSecrets(recB)); // + duyên của chính B
  const set = await B.s.ask("SetArenaLineup", [2, String(FIX.hero_id), "", ""]);
  const infoB = await B.s.ask("ArenaInfo", []);
  const rankB = Number((D(infoB).rank || {}).rank);
  check(!ERR(set) && !ERR(infoB) && rankB > 0 && oldExpect > 0,
    "D1 B có hạng Đấu trường " + rankB + ", thẻ chụp lúc mở Đấu trường: chiến lực CŨ = " + oldExpect);

  // Nâng ninja bằng LỆNH GAME THẬT (UpgradeSkill [heroId, skillId], zz_hero.js:117 — client bấm trong
  // SkillView), KHÔNG mở lại Đấu trường.
  const skillId = Number((heroCfg[FIX.hero_id] || {}).skill_id_1);
  const upg = await B.s.ask("UpgradeSkill", [FIX.hero_id, skillId]);
  const recB2 = (D(await B.s.ask("GetHeros", [])).heros || {})[String(FIX.hero_id)];
  const newExpect = clientPower(SBd.withFriendship(recB2, await ownerOf(B)), wornSecrets(recB2)); // + duyên của chính B
  check(!ERR(upg) && Number(recB2.skill_1_lv) > Number(recB.skill_1_lv) && newExpect > oldExpect,
    "D2 B nâng kỹ năng " + skillId + " qua UpgradeSkill: skill_1_lv " + recB.skill_1_lv + " → " +
    recB2.skill_1_lv + ", chiến lực MỚI = " + newExpect + " (" + errText(upg) + ")");

  // B đóng socket (KHÔNG mở lại Đấu trường) ⇒ thẻ đội thủ phải là bản MỚI (index.js gọi saveMyCard).
  B.s.close();
  await sleep(1200);
  const A = await account("da");
  await A.s.ask("ArenaInfo", []);
  const det = await A.s.ask("PlayerArenaInfo", [B.charId]);
  const def = JSON.parse(D(det).def_heros || "[]");
  check(!ERR(det) && Number(D(det).fight_value) === newExpect && def[0] && Number(def[0].skill_1_lv) === Number(recB2.skill_1_lv),
    "D3 B thoát (offline): A thấy thẻ MỚI — fight_value " + D(det).fight_value + " = " + newExpect +
    " (CŨ là " + oldExpect + "), skill_1_lv " + (def[0] && def[0].skill_1_lv) + " " + errText(det));
  const mx = await A.s.ask("MatchFighters", []);
  const rows = Object.values(D(mx) || {});
  const rowB = rows.find((r) => Number(r && (r.player_id || r.fighter_id)) === B.charId);
  // 5 ô đối thủ bốc NGẪU NHIÊN trong dải hạng trên A nên B không chắc có mặt; có thì phải đúng thẻ mới.
  check(!ERR(mx) && (!rowB || Number(rowB.fight_value) === newExpect),
    "D4 MatchFighters của A: " + (rowB ? "B trong 5 ô, fight_value " + Number(rowB.fight_value) + " = " + newExpect
      : "B không nằm trong 5 ô bốc ngẫu nhiên (đã kiểm qua PlayerArenaInfo ở D3)") + " " + errText(mx));

  // Restart mock: thẻ phải đã xuống Postgres (shutdown chờ ARENA.idle()).
  await stopMock(mockIn);
  const mock2 = await startMock();
  await login(A);
  const det2 = await A.s.ask("PlayerArenaInfo", [B.charId]);
  check(!ERR(det2) && Number(D(det2).fight_value) === newExpect,
    "D5 restart mock: thẻ đội thủ B vẫn " + D(det2).fight_value + " = " + newExpect + " " + errText(det2));
  A.s.close();

  // Đối chứng âm trong tiến trình: CÙNG state, đường thoát của code TRƯỚC J98 (không gọi saveMyCard) để
  // lại thẻ CŨ ⇒ hero_snapshot.team(pid) trả chiến lực cũ; đường thoát MỚI thì đúng.
  const S = require(path.join(SERVER, "state"));
  const LADDER = require(path.join(SERVER, "arena_ladder"));
  const SNAP = require(path.join(SERVER, "hero_snapshot"));
  const NEW = require(path.join(SERVER, "handlers/zz_arena"));
  const prevState = S.getState(), prevPlayer = global.__player;
  const st = S.makeState();
  st.player.id = 920001; st.server_id = 1; st.attr.team_name = "D";
  st.heroes[FIX.hero_id] = Object.assign({}, recB);
  st.misc.secrets = SECRETS;
  st.arena.lineups[2] = [[FIX.hero_id]];
  S.setState(st); global.__player = st.attr; S.setPlayerId(920001);
  S.registerOnline(st);
  LADDER.ensureRank(920001);
  NEW.saveMyCard(st); // thẻ chụp lúc "mở Đấu trường"
  const cardOld = Number((LADDER.cardOf(920001) || {}).fight_value);
  st.heroes[FIX.hero_id].skill_1_lv = Number(recB2.skill_1_lv); // nâng ninja, không mở lại Đấu trường
  const cardNewExpect = clientPower(SBd.withFriendship(st.heroes[FIX.hero_id], st), wornSecrets(st.heroes[FIX.hero_id])); // + duyên theo chủ state (như saveMyCard)
  S.releaseOnline(st); // đường thoát TRƯỚC J98: không lưu lại
  const seenOld = SNAP.team(920001);
  check(Number(seenOld.card.fight_value) === cardOld && cardOld !== cardNewExpect,
    "D6 đối chứng âm: thoát kiểu cũ (không lưu thẻ) ⇒ người khác thấy " + seenOld.card.fight_value +
    " = bản CŨ " + cardOld + " ≠ chiến lực mới " + cardNewExpect);
  S.registerOnline(st);
  NEW.saveMyCard(st); // đường thoát MỚI (index.js close)
  S.releaseOnline(st);
  const seenNew = SNAP.team(920001);
  check(Number(seenNew.card.fight_value) === cardNewExpect,
    "D7 đường thoát mới lưu thẻ từ state cuối ⇒ " + seenNew.card.fight_value + " = " + cardNewExpect);
  S.setState(prevState); global.__player = prevPlayer;
  return mock2;
}

(async () => {
  console.log("== mock=" + PORT + " db=" + process.env.PGDATABASE + " schema=" + SCHEMA + " base=" + BASE_COMMIT + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });
  let mock = await startMock();
  try {
    sectionA();
    await sectionC(mock);
    mock = await sectionD(mock);
  } finally {
    await stopMock(mock);
  }
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n").slice(1, 4).join("\n")); process.exit(1); });
