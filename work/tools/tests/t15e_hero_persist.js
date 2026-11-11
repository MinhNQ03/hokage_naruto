// J65 / bug #140 (BLOCKER mất dữ liệu): nâng bậc / sao / kỹ năng / trang bị ninja / ninja tool xong,
// thoát ra vào lại thì ninja quay về như cũ.
//
// GỐC: work/server/db/persist.js — `write()` chọn ninja cần ghi bằng DÒNG LEDGER (kind hero/hero_lv/
// hero_exp) trong khi `ledgerSnap()` chỉ so lv + exp. Lệnh đổi bậc/sao/kỹ năng/trang bị KHÔNG đổi lv
// cũng KHÔNG đổi exp ⇒ không có dòng ledger ⇒ bản ghi `character_heroes` không được ghi. Nhân vật được
// nâng từ lâu thì sau đó có thay đổi exp (đánh ải) nên "tình cờ" được ghi ⇒ chỉ tài khoản mới bị.
//
// Test này:
//  A. ĐƠN VỊ: chứng minh ledger KHÔNG đủ (diff() = 0 dòng khi chỉ đổi bậc) và bản ghi phải so sánh
//     bằng JSON từng ninja (heroRows()); serialize→applyData→serialize khép kín (characters.data đầy
//     đủ); bảng túi (items/equips/tools) đã được so sánh ĐẦY ĐỦ nên không thuộc loại lỗi này.
//  B. TỰ LIỆT KÊ mọi lệnh client/server ghi vào bản ghi ninja (quét mã nguồn, không viết tay danh
//     sách): mỗi lệnh phải có ca thật, hoặc có LÝ DO không dựng được ca (không bỏ im).
//  C. E2E từng lệnh: dựng vật liệu, gọi lệnh, ĐÓNG SOCKET NGAY, Login lại, so bản ghi GetHeros + DB
//     với trước khi đóng; vật liệu đã trừ không được hoàn lại.
//  D. Ca ngắt đột ngột (terminate), ca SIGTERM (mock restart thật), ca socket cũ chưa đóng hẳn.
//  E. Đường persist.editOther/markDirty (thay đổi của người khác) cũng phải ghi bản ghi ninja.
//  F. Đối chứng âm: mỗi ca ghi rõ "code cũ sẽ không ghi" (ledger không có dòng ninja) — với code cũ
//     các kiểm tra C/D/E FAIL.
//
// Chạy: MOCK_PORT=40000 PGDATABASE=ninja_test PGOPTIONS='-c search_path=j94,public' \
//       node work/tools/tests/t15e_hero_persist.js
const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");

const PORTS = require("../ports");

// Cổng + schema RIÊNG của test, suy ra từ MOCK_PORT của job (work/tools/ports.js) như các test khác:
// test này tự bật/tắt mock (có ca SIGTERM nên phải sở hữu chính tiến trình), nên không được dùng cổng
// hay schema mà regress đang dùng cho các test khác. Chạy tay: MOCK_PORT=40000 → mock 40130,
// schema t40000_t15e (hoặc T15E_SCHEMA=j94 như hồ sơ job).
const PORT = PORTS.mockPort(30, "T15E_MOCK_PORT");
const SERVER_DIR = path.join(__dirname, "../../server");
const SCHEMA = String(process.env.T15E_SCHEMA || PORTS.schema("t15e")).toLowerCase();
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const REPORT_DIR = path.join(__dirname, "../reports/T15e");
const MOCK_LOG = path.join(REPORT_DIR, "t15e_mock.log");

// Mock + test cùng một DB test và cùng một schema; đặt TRƯỚC khi require mô-đun server (db/config đọc
// env lúc require).
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = PGOPTIONS;
process.env.PGAPPNAME = process.env.PGAPPNAME || "t15e-test";

const WSC = require("../ws_client");
const { sql, sleep } = require("../t7b_harness");
const S = require(path.join(SERVER_DIR, "state"));
const persist = require(path.join(SERVER_DIR, "db/persist"));
const characters = require(path.join(SERVER_DIR, "db/characters"));
const { pool } = require(path.join(SERVER_DIR, "db/config"));

const Q = (text, params) => sql(text, params, SCHEMA);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; return !!ok; };
const section = (t) => console.log("\n--- " + t + " ---");

// ---------- so sánh ổn định (jsonb đổi thứ tự khoá) ----------
function stable(v) {
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
  return JSON.stringify(v);
}

// #163b: GetHeros trả chỉ số CÓ duyên của chủ, DB giữ chỉ số gốc. Đáp án = GetHeros TRỪ đúng duyên
// do chính server tính (S.friendshipBonus trên state nạp từ DB) — không hardcode, và vẫn bắt được lỗi
// lưu/nạp hp/atk/mp/def/mp_def.
const STAT_KEYS = ["hp", "atk", "mp", "def", "mp_def"];
function minusBonus(view, b) {
  if (!view || typeof view !== "object") return view;
  const o = Object.assign({}, view);
  for (const k of STAT_KEYS) o[k] = (Number(o[k]) || 0) - (Number(b[k]) || 0);
  return o;
}
async function bonusOf(c) {
  const [row] = await Q("SELECT name FROM characters WHERE id = $1", [c.cid]);
  const owner = (await characters.getOrCreate(c.acc[0], 1, row.name)).state;
  return S.friendshipBonus(owner);
}

// ---------- điều khiển mock ----------
function httpCall(method, urlPath) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: urlPath, method }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res({ code: r.statusCode, body: d }));
    });
    req.on("error", () => res({ code: 0, body: "" }));
    req.end();
  });
}

let mock = null;
function startMock(extra) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const env = Object.assign({}, process.env, {
    MOCK_PORT: String(PORT), MOCK_TEST: "1", PGDATABASE: PORTS.testDatabase(), PGOPTIONS,
    // MOCK_RESET=1 (regress đặt) TRUNCATE accounts/characters ⇒ mock khởi động LẠI sau SIGTERM ở ca D2
    // xoá sạch tài khoản vừa tạo, signin trả null ⇒ D2 đỏ. Test tự DROP/CREATE schema của mình nên
    // không bao giờ cần reset; ép MOCK_RESET=0 cho MỌI lần spawn (kể cả lần khởi động lại).
    MOCK_RESET: "0",
    PGAPPNAME: "t15e-mock",
  }, extra || {});
  const out = fs.openSync(MOCK_LOG, "a");
  fs.writeSync(out, "\n=== start " + new Date().toISOString() + " " + JSON.stringify(extra || {}) + " ===\n");
  mock = spawn(process.execPath, ["index.js"], { cwd: SERVER_DIR, env, stdio: ["ignore", out, out] });
  return mock;
}

async function waitReady(timeoutMs) {
  const end = Date.now() + (timeoutMs || 30000);
  while (Date.now() < end) {
    const r = await httpCall("GET", "/__metrics");
    if (r.code === 200) return true;
    await sleep(150);
  }
  return false;
}

async function stopMockByHttp() {
  await httpCall("GET", "/__shutdown");
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    if (mock && mock.exitCode !== null) return true;
    const r = await httpCall("GET", "/__metrics");
    if (r.code === 0) return true;
    await sleep(150);
  }
  return false;
}

// SIGTERM: đường dừng THẬT của systemd khi deploy (index.js bắt SIGTERM → persist.flush()).
function sigtermMock() {
  if (!mock) return Promise.resolve(false);
  const child = mock;
  return new Promise((res) => {
    const t = setTimeout(() => res(false), 25000);
    child.once("exit", () => { clearTimeout(t); res(true); });
    try { child.kill("SIGTERM"); } catch (e) { clearTimeout(t); res(false); }
  });
}

async function waitPersistIdle(timeoutMs) {
  const end = Date.now() + (timeoutMs || 8000);
  while (Date.now() < end) {
    const r = await httpCall("GET", "/__metrics");
    if (r.code === 200) {
      try { const j = JSON.parse(r.body); if (j.persist && j.persist.queued === 0) return true; } catch (e) { /* chờ */ }
    }
    await sleep(80);
  }
  return false;
}

function connect() { return WSC.connect(PORT, { defaultTimeoutMs: 15000 }); }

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

// ---------- DB ----------
async function dbHeroes(cid) {
  const rows = await Q("SELECT hero_id, data FROM character_heroes WHERE character_id = $1 ORDER BY hero_id", [cid]);
  const map = {};
  for (const r of rows) map[Number(r.hero_id)] = r.data;
  return map;
}
async function dbBag(cid) {
  const [it, eq, ch] = await Promise.all([
    Q("SELECT item_id, amount FROM character_items WHERE character_id = $1", [cid]),
    Q("SELECT equip_id, amount FROM character_equips WHERE character_id = $1", [cid]),
    Q("SELECT gold, stone FROM characters WHERE id = $1", [cid]),
  ]);
  const items = {}, equips = {}, tools = {};
  for (const r of it) items[Number(r.item_id)] = Number(r.amount);
  for (const r of eq) equips[Number(r.equip_id)] = Number(r.amount);
  return { items, equips, tools, gold: Number(ch[0].gold), stone: Number(ch[0].stone) };
}
async function ledgerOf(cid, cmdName) {
  return Q("SELECT cmd, kind, ref_id, before, after, params, ts FROM ledger WHERE character_id = $1 AND cmd = $2 ORDER BY id", [cid, cmdName]);
}
async function waitGone(cid, timeoutMs) {
  const end = Date.now() + (timeoutMs || 8000);
  while (Date.now() < end) {
    const r = await Q("SELECT online_at FROM characters WHERE id = $1", [cid]);
    if (r.length && r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}

// ---------- trạng thái người chơi nhìn thấy ----------
async function snap(sock) {
  const info = (await sock.ask("PlayerInfo", [])).data || {};
  const attr = info.player_attr || {};
  const bag = (await sock.ask("BagInfo", [])).data || {};
  const heros = (await sock.ask("GetHeros", [])).data || {};
  const items = {}, equips = {}, tools = {};
  for (const r of Object.values(bag.items || {})) items[Number(r.item_id)] = Number(r.amount);
  for (const r of Object.values(bag.equip || {})) equips[Number(r.equip_id)] = Number(r.amount);
  for (const r of Object.values(bag.ninja_tools || {})) tools[Number(r.ninja_tool_id)] = Number(r.amount);
  const heroes = {};
  for (const [id, rec] of Object.entries(heros.heros || {})) heroes[Number(id)] = rec;
  return { items, equips, tools, gold: Number(attr.gold), stone: Number(attr.stone), heroes };
}

// Dựng vật liệu bằng SQL (fixture): nhân vật phải OFFLINE, nếu không state trong RAM sẽ ghi đè.
async function seedChar(cid, want) {
  if (want.gold !== undefined) await Q("UPDATE characters SET gold = $2 WHERE id = $1", [cid, want.gold]);
  if (want.stone !== undefined) await Q("UPDATE characters SET stone = $2 WHERE id = $1", [cid, want.stone]);
  for (const [id, n] of Object.entries(want.items || {})) {
    await Q("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, $3) " +
      "ON CONFLICT (character_id, item_id) DO UPDATE SET amount = EXCLUDED.amount", [cid, Number(id), n]);
  }
  for (const [id, n] of Object.entries(want.equips || {})) {
    await Q("INSERT INTO character_equips (character_id, equip_id, amount) VALUES ($1, $2, $3) " +
      "ON CONFLICT (character_id, equip_id) DO UPDATE SET amount = EXCLUDED.amount", [cid, Number(id), n]);
  }
  if (want.tools) {
    await Q("UPDATE characters SET data = jsonb_set(COALESCE(data, '{}'::jsonb), '{tools}', $2::jsonb) WHERE id = $1",
      [cid, JSON.stringify(want.tools)]);
  }
  for (const h of want.heroes || []) {
    // Bản ghi dựng bằng chính hàm của server (đủ trường như newHero + stats), rồi ghi đè vài trường.
    const rec = Object.assign(S.npcHeroQ(Number(h.id), Number(h.lv) || 1, Number(h.quality) || 1), h.override || {});
    await Q("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3::jsonb) " +
      "ON CONFLICT (character_id, hero_id) DO UPDATE SET data = EXCLUDED.data", [cid, Number(h.id), JSON.stringify(rec)]);
  }
}

async function newCharacter(tag) {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const user = "t15e_" + tag + "_" + stamp, pass = "pw" + stamp;
  const acc = await auth("signup", [user, pass]);
  if (!Array.isArray(acc) || !acc[0]) throw new Error("signup lỗi: " + JSON.stringify(acc));
  const sock = await connect();
  const login = await sock.ask("Login", [acc[0], acc[1], 1]);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  return { user, pass, acc, sock, cid: Number(login.data.player_id) };
}

// Đóng socket, chờ nhân vật xuống offline + hàng đợi ghi rỗng, rồi Login lại.
async function relogin(c, hard) {
  if (hard) { try { c.sock.ws.terminate(); } catch (e) { /* đã đóng */ } } else { c.sock.close(); }
  await waitGone(c.cid);
  await waitPersistIdle();
  const sock = await connect();
  const login = await sock.ask("Login", [c.acc[0], c.acc[1], 1]);
  if (!login.data || Number(login.data.player_id) !== c.cid) throw new Error("Login lại lỗi: " + JSON.stringify(login.error || login));
  c.sock = sock;
  return sock;
}

// =====================================================================================
// A. ĐƠN VỊ — ledger không đủ, bản ghi phải được so sánh
// =====================================================================================
function unitChecks() {
  section("A. Đơn vị: ledger chỉ theo lv/exp, bản ghi ninja phải so sánh bằng JSON");
  const st = S.makeState();
  st.heroes[10070] = S.npcHeroQ(10070, 1, 1);
  const cap = persist.capture(st);
  // chỉ đổi BẬC (không đổi lv/exp, không tiêu gì) — đúng ca người dùng báo
  st.heroes[10070].quality = 2;
  const rows = persist.diff(cap.led, persist.ledgerSnap(st));
  check(rows.length === 0, "diff() của lần nâng bậc = 0 dòng ledger ⇒ code cũ không chọn ninja nào để ghi");
  const after = { json: "", led: persist.ledgerSnap(st), heroes: {} };
  for (const h of characters.serialize(st).heroes) after.heroes[h.hero_id] = JSON.stringify(h.data);
  const sel = persist.heroRows(cap, after, rows);
  check(sel.touched.has(10070), "heroRows() chọn ninja 10070 theo SO SÁNH BẢN GHI dù ledger rỗng (đối chứng âm: code cũ ∅)");

  // cùng phép kiểm cho kỹ năng / trang bị / ninja tool (3 trường khác của bản ghi)
  const fields = [["skill_1_lv", 2], ["equip_1", 20001], ["ninja_tool_1", 100001], ["sel_tf_skill", 20071]];
  let okAll = true;
  for (const [f, v] of fields) {
    const s2 = S.makeState();
    s2.heroes[10070] = S.npcHeroQ(10070, 1, 1);
    const c2 = persist.capture(s2);
    s2.heroes[10070][f] = v;
    const r2 = persist.diff(c2.led, persist.ledgerSnap(s2));
    const a2 = { json: "", led: persist.ledgerSnap(s2), heroes: {} };
    for (const h of characters.serialize(s2).heroes) a2.heroes[h.hero_id] = JSON.stringify(h.data);
    const sel2 = persist.heroRows(c2, a2, r2);
    if (!(r2.length === 0 && sel2.touched.has(10070))) { okAll = false; console.log("      thiếu: " + f); }
  }
  check(okAll, "diff() = 0 dòng nhưng heroRows() vẫn chọn ninja cho skill / equip / ninja tool / sel_tf_skill");

  // bảng túi: ledgerSnap so ĐẦY ĐỦ items/equips/tools nên luôn có dòng ⇒ không thuộc loại lỗi #140
  const s3 = S.makeState();
  const c3 = persist.capture(s3);
  s3.items[10010] = (s3.items[10010] || 0) + 3;
  s3.equips[20001] = (s3.equips[20001] || 0) + 1;
  s3.tools[100001] = 1;
  const r3 = persist.diff(c3.led, persist.ledgerSnap(s3));
  check(r3.some((r) => r.kind === "item") && r3.some((r) => r.kind === "equip") && r3.some((r) => r.kind === "tool"),
    "bảng character_items/character_equips + tools (trong characters.data) có dòng ledger riêng ⇒ đã phủ đủ, không phải gốc #140");

  // serialize → applyData → serialize khép kín: characters.data nạp lại ĐẦY ĐỦ trường
  const full = S.makeState();
  full.heroes[10070] = Object.assign(S.npcHeroQ(10070, 12, 2), { ninja_tool_1: 100001, equip_2: 20101, sel_tf_skill: 20071 });
  full.items[10010] = 7; full.equips[20001] = 3; full.tools[100001] = 2;
  full.guide.step = 9; full.gold = 123456;
  full.attr.vip_exp = 55; full.attr.icon = 10010; full.attr.card_time = 77; full.attr.had_recharge_gift = 1;
  full.arena.lineups[1] = [[10070]]; full.arena.rank = 5; full.goods2Count[2001] = 2; full.boxDraws[1] = 3;
  full.misc.school = { school_1: 1101 }; full.misc.fightProgress = { 50011: 3 };
  const ser = characters.serialize(full);
  const loaded = characters.applyData(S.makeState(), {
    id: 1, name: ser.name, level: ser.level, vip_lv: ser.vip_lv, gold: ser.gold, stone: ser.stone, sp: ser.sp,
    data: ser.data, created_at: new Date(), last_seen_at: new Date(),
  }, ser.heroes, ser.items, ser.equips);
  // json dựng từ chuỗi TỪNG bản ghi ninja (để capture không stringify hai lần) phải GIỐNG TỪNG BYTE
  // với JSON.stringify(ser) — lệch một byte là mọi phép so sánh "có đổi không" sai theo.
  check(persist.capture(full).json === JSON.stringify(characters.serialize(full)),
    "json của capture() giống từng byte JSON.stringify(serialize(st)) (bản ghi ninja chèn đúng chỗ)");
  check(stable(characters.serialize(loaded)) === stable(ser),
    "serialize → applyData → serialize khép kín (mọi trường characters.data + bảng đều nạp lại)");
}

// =====================================================================================
// B. TỰ LIỆT KÊ mọi lệnh ghi vào bản ghi ninja
// =====================================================================================
// Mẫu "ghi vào bản ghi ninja" trong mã nguồn server (không liệt kê tay danh sách lệnh).
const HERO_WRITE = [
  /h\[key\]\s*=/, /h\["skill_/, /h\["equip_/, /h\["ninja_tool_/, /h\.quality\s*[+\-]?=/,
  /h\.sel_tf_skill\s*=/, /\bh\.exp\s*[+\-]?=/, /\bh\.lv\s*[+\-]?=/,
  /\.addHeroExp\s*\(/, /\.addHero\s*\(/,
];

function listServerFiles() {
  const out = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir)) {
      if (f === "node_modules" || f === "db") continue;
      const p = path.join(dir, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else if (f.endsWith(".js")) out.push(p);
    }
  };
  walk(SERVER_DIR);
  out.push(path.join(SERVER_DIR, "db/characters.js"));
  return out;
}

// Trả về { commands:Set, files:[...] } — lệnh của những file có ghi bản ghi ninja.
function heroWritingCommands() {
  const handlers = {};
  for (const f of fs.readdirSync(path.join(SERVER_DIR, "handlers")).filter((x) => x.endsWith(".js")).sort()) {
    const p = path.join(SERVER_DIR, "handlers", f);
    handlers[f] = Object.keys(require(p)).filter((k) => typeof require(p)[k] === "function");
  }
  const commands = new Set(), files = [];
  for (const file of listServerFiles()) {
    const text = fs.readFileSync(file, "utf8");
    const hit = HERO_WRITE.some((re) => re.test(text));
    if (!hit) continue;
    const base = path.basename(file);
    if (base === "state.js" || base === "characters.js") {
      // state.addHeroExp/addHero: lấy lệnh của MỌI file handler gọi tới chúng (quá rộng cũng được —
      // mỗi lệnh vẫn phải được phân loại).
      for (const f of Object.keys(handlers)) {
        const t = fs.readFileSync(path.join(SERVER_DIR, "handlers", f), "utf8");
        if (/addHeroExp\s*\(|\.addHero\s*\(/.test(t)) {
          const tag = "handlers/" + f + " (" + base + ")";
          if (!files.includes(tag)) files.push(tag);
          handlers[f].forEach((c) => commands.add(c));
        }
      }
      continue;
    }
    if (handlers[base]) {
      files.push("handlers/" + base);
      handlers[base].forEach((c) => commands.add(c));
    }
  }
  return { commands, files };
}

// =====================================================================================
// C. E2E — bảng ca theo lệnh
// =====================================================================================
// cost: số lượng MONG ĐỢI sau lệnh = trước + cost (âm = đã tiêu). strictBag: mọi khoá khác phải
// KHÔNG đổi (false khi lệnh mở rương forge — phần thưởng ngẫu nhiên).
const CASES = [
  {
    cmd: "LearnEquip", hero: 10070, tag: "learnequip",
    seed: { heroes: [{ id: 10070, lv: 20, quality: 1 }] },
    params: [20001, 10070, 1],
    cost: { equips: { 20001: -1 } }, strictBag: true,
    expect: (b, a) => a.equip_1 === 20001 && b.equip_1 === 0,
    desc: "gắn trang bị ninja vào ô 1",
  },
  {
    cmd: "UpgradeQuality", hero: 10070, tag: "quality",
    seed: { heroes: [{ id: 10070, lv: 20, quality: 1 }] },
    prepare: async (sock) => {
      // 6 ô phải mang ĐÚNG nhẫn của bậc 1 (hero_quality[10070,1].equip_1..6 = 20001,20001,20002,
      // 20002,20005,20006) — dựng bằng chính lệnh LearnEquip của client.
      const order = [20001, 20001, 20002, 20002, 20005, 20006];
      for (let i = 0; i < order.length; i++) {
        const r = await sock.ask("LearnEquip", [order[i], 10070, i + 1]);
        if (!r.data || r.error) throw new Error("prepare LearnEquip ô " + (i + 1) + ": " + JSON.stringify(r.error || r));
      }
    },
    params: [10070],
    cost: {}, strictBag: true,
    expect: (b, a) => a.quality === b.quality + 1 && a.equip_1 === 0 && a.skill_2_lv >= 1,
    desc: "nâng bậc (phẩm chất) 1 → 2, ô trang bị reset, mở kỹ năng 2",
  },
  {
    cmd: "UpgradeSkill", hero: 10070, tag: "skill", seed: { heroes: [{ id: 10070, lv: 20, quality: 1 }] },
    params: [10070, 20071], cost: { gold: -500 }, strictBag: true,
    expect: (b, a) => a.skill_1_lv === b.skill_1_lv + 1 && a.lv === b.lv && a.exp === b.exp,
    desc: "nâng kỹ năng thường (lv1 → 2, KHÔNG đổi lv/exp)",
  },
  {
    cmd: "UpgradeTfSkill", hero: 10010, tag: "tfskill",
    seed: {
      gold: 30000000, items: { 20010: 200 },
      heroes: [{ id: 10010, lv: 30, quality: 1, override: { skill_11_lv: 1 } }],
    },
    params: [10010, 40011], cost: { gold: -10000000, items: { 20010: -100 } }, strictBag: true,
    expect: (b, a) => a.skill_11_lv === b.skill_11_lv + 1,
    desc: "nâng kỹ năng talent (kỹ năng 11 lv1 → 2)",
  },
  {
    cmd: "SelectTfSkill", hero: 10010, tag: "selecttf",
    seed: { heroes: [{ id: 10010, lv: 30, quality: 1, override: { skill_11_lv: 1 } }] },
    // #172: lúc nạp nhân vật server chuẩn hoá sẵn thiên phú mặc định = `skill_id_11` (40011); ca
    // kiểm đổi sang thiên phú THỨ HAI (40012) để vẫn chứng minh lệnh ghi bền đúng thay đổi.
    params: [10010, 40012], cost: {}, strictBag: true,
    expect: (b, a) => a.sel_tf_skill === 40012 && Number(b.sel_tf_skill) === 40011,
    desc: "chọn kỹ năng talent đang dùng",
  },
  {
    cmd: "WearNinjaTool", hero: 10070, tag: "weartool", seed: { tools: { 100001: 3 } },
    params: [10070, 1, 100001], cost: { tools: { 100001: -1 } }, strictBag: true,
    expect: (b, a) => a.ninja_tool_1 === 100001 && b.ninja_tool_1 === 0,
    desc: "gắn ninja tool vào ô 1",
  },
  {
    cmd: "UnWearNinjaTool", hero: 10070, tag: "unweartool", seed: { tools: { 100001: 3 } },
    prepare: async (sock) => {
      const r = await sock.ask("WearNinjaTool", [10070, 1, 100001]);
      if (!r.data || r.error) throw new Error("prepare WearNinjaTool: " + JSON.stringify(r.error || r));
    },
    params: [10070, 1], cost: { tools: { 100001: 1 } }, strictBag: true,
    expect: (b, a) => a.ninja_tool_1 === 0 && b.ninja_tool_1 === 100001,
    desc: "tháo ninja tool khỏi ô 1",
  },
  {
    cmd: "UpgradeNinjaTool", hero: 10070, tag: "uptool", seed: { tools: { 100001: 3 } },
    params: [100001, "100001,100001"], cost: { tools: { 100001: -3 }, gold: -500000, stone: -50 },
    gains: { tools: { 100002: 1 } }, looseGain: true,
    strictBag: false, heroChanges: false,
    expect: () => true,
    desc: "nâng cấp ninja tool (đổi TÚI + characters.data.tools, không đổi bản ghi ninja)",
  },
  {
    cmd: "UpgradeGem", hero: 10070, tag: "gem",
    params: [20101, 1], cost: { equips: { 20101: -3 }, gold: -20 },
    gains: { equips: { 30101: 1 } }, looseGain: true,
    strictBag: false, heroChanges: false,
    expect: () => true,
    desc: "ghép ngọc (đổi TÚI trang bị)",
  },
  {
    cmd: "UseItem", hero: 10070, tag: "expbook",
    params: [10010, 10070, 1], cost: { items: { 10010: -1 } }, strictBag: true,
    expect: (b, a) => a.exp !== b.exp || a.lv !== b.lv,
    desc: "dùng sách exp (lv/exp — ledger đã phủ)",
  },
  {
    cmd: "UseItem", hero: 10020, tag: "soul", seed: { items: { 20020: 30 } },
    params: [20020, 0, 1], cost: { items: { 20020: -10 } }, strictBag: true,
    expect: () => true, needNewHero: 10020,
    desc: "dùng hồn để mở ninja mới (bản ghi MỚI → INSERT)",
  },
  {
    cmd: "AfterFight", hero: 10070, tag: "fight",
    prepare: async (sock, ctx) => {
      const bf = await sock.ask("BeforeFight", [50011, 1, "10070"]);
      if (!bf.data || !bf.data.sign) throw new Error("prepare BeforeFight: " + JSON.stringify(bf.error || bf));
      ctx.sign = bf.data.sign;
    },
    params: (ctx) => [ctx.sign, 1, 3], cost: {}, strictBag: false,
    expect: (b, a) => a.exp !== b.exp || a.lv !== b.lv,
    desc: "thắng ải 1 (exp ninja — ledger đã phủ)",
  },
];

// Lệnh ghi bản ghi ninja nhưng KHÔNG dựng được ca — phải ghi lý do, không bỏ im.
const NO_FIXTURE = {
  UpgradeSecret: "server chưa model bí kíp (zzz_hero_growth.UpgradeSecret trả E.unsupported)",
  WearSecret: "server chưa model bí kíp (E.unsupported)",
  UnWearSecret: "server chưa model bí kíp (E.unsupported)",
  UpgradeBaMen: "server chưa model Bát Môn (E.unsupported)",
  GetLastDialog: "cùng file với lệnh đổi ninja nhưng chỉ ĐỌC (kiểm ở phần quét: không ghi bản ghi)",
  SetLastDialog: "cùng file, KHÔNG chạm bản ghi ninja (đổi misc/dialog)",
  SkillUpgradeInfo: "cùng file, chỉ ĐỌC điểm kỹ năng",
  addSkillPoints: "không phải lệnh client gửi (hàm nội bộ gọi từ BuyGoods2)",
  Sweep: "cùng file, đánh ải tự động: chỉ lv/exp qua addHeroExp (ledger đã phủ, ca AfterFight ở trên)",
  SweepSpecial: "cùng file, như Sweep",
  BeforeTaskFight: "cùng file, mở phiên trận (chưa tới đường cộng exp)",
  BeforeSchoolFight: "cùng file, mở phiên trận",
  BeforeTowerFight: "cùng file, mở phiên trận",
  BeforeNoEndTowerFight: "cùng file, mở phiên trận",
  BeforeNinjaFight: "cùng file, mở phiên trận",
  ChapterInfo: "cùng file (z_seed_fight), chỉ ĐỌC tiến độ ải",
  BeforeFight: "cùng file, mở phiên trận ải thường (AfterFight ở trên đã phủ đường cộng exp)",
  BeforeSpecialFight: "cùng file, mở phiên trận đặc biệt",
  AfterSpecialFight: "cùng file, cộng exp như AfterFight (cùng hàm reward ⇒ cùng đường đã phủ)",
  GetHeros: "cùng file (z_seed_heroes), chỉ ĐỌC danh sách ninja",
  GetAllHeroStatus: "cùng file, chỉ ĐỌC",
  Hero: "cùng file, chỉ ĐỌC",
  BagInfo: "cùng file, chỉ ĐỌC",
  Item: "cùng file, chỉ ĐỌC",
  Equip: "cùng file, chỉ ĐỌC",
  NinjaTool: "cùng file, chỉ ĐỌC",
  GetSecrets: "cùng file, chỉ ĐỌC",
  Secret: "cùng file, chỉ ĐỌC",
  DeleteSecret: "cùng file, chỉ ĐỌC",
};

// =====================================================================================
// Chạy
// =====================================================================================
async function runCase(c, spec) {
  const label = spec.cmd + " (" + spec.desc + ")";
  if (spec.seed) {
    c.sock.close();
    await waitGone(c.cid);
    await waitPersistIdle();
    await seedChar(c.cid, spec.seed);
    c.sock = await connect();
    const l = await c.sock.ask("Login", [c.acc[0], c.acc[1], 1]);
    if (!l.data || Number(l.data.player_id) !== c.cid) throw new Error("Login sau seed lỗi: " + JSON.stringify(l.error || l));
  }
  const ctx = {};
  if (spec.prepare) {
    await spec.prepare(c.sock, ctx);
    await waitPersistIdle();          // các lệnh chuẩn bị phải xuống DB trước khi chụp "trước"
  }
  const before = await snap(c.sock);
  const dbBefore = await dbHeroes(c.cid);
  const heroBefore = before.heroes[spec.hero];
  if (!spec.needNewHero) {
    check(!!heroBefore, label + " — có bản ghi ninja " + spec.hero + " trước lệnh");
    const bonusB = await bonusOf(c);
    const ramDbOk = dbBefore[spec.hero] && heroBefore && stable(minusBonus(heroBefore, bonusB)) === stable(dbBefore[spec.hero]);
    check(ramDbOk, label + " — bản ghi ninja trong DB khớp RAM trước lệnh (baseline sạch)");
  }

  // LỆNH + ĐÓNG SOCKET NGAY
  const params = typeof spec.params === "function" ? spec.params(ctx) : spec.params;
  const reply = await c.sock.ask(spec.cmd, params);
  const replied = !reply.timeout && reply.data !== undefined && !reply.error;
  check(replied, label + " — lệnh thành công" + (reply.error ? " (" + JSON.stringify(reply.error) + ")" : ""));
  await relogin(c);                    // đóng socket ngay + Login lại

  const after = await snap(c.sock);
  const dbAfter = await dbHeroes(c.cid);
  const heroAfter = after.heroes[spec.hero];
  check(!!heroAfter, label + " — còn bản ghi ninja " + spec.hero + " sau khi Login lại");

  // 1. bản ghi ĐÃ ĐỔI so với trước khi đóng socket
  if (spec.needNewHero) {
    check(!!heroAfter && !heroBefore, label + " — ninja mới " + spec.needNewHero + " còn sau khi Login lại (INSERT xuống DB)");
  } else if (spec.heroChanges === false) {
    check(!!heroAfter && stable(heroAfter) === stable(heroBefore),
      label + " — bản ghi ninja KHÔNG đổi (lệnh chỉ đổi túi) và vẫn khớp DB");
  } else {
    check(!!heroAfter && stable(heroAfter) !== stable(heroBefore),
      label + " — bản ghi ninja ĐỔI và còn sau khi Login lại (trước đây quay về như cũ)");
  }
  // 2. đúng thay đổi của lệnh
  if (spec.expect && heroBefore && heroAfter) {
    check(spec.expect(heroBefore, heroAfter), label + " — đúng thay đổi của lệnh (bậc/kỹ năng/ô trang bị)");
  }
  // 3. DB == RAM
  const bonusA = await bonusOf(c);
  const dbSame = heroAfter && dbAfter[spec.hero] && stable(minusBonus(heroAfter, bonusA)) === stable(dbAfter[spec.hero]);
  check(!!dbSame, label + " — dòng character_heroes trong DB khớp RAM sau khi Login lại"
    + (dbSame || !heroAfter ? "" : " (DB: " + stable(dbAfter[spec.hero]).slice(0, 120) + " · RAM: " + stable(heroAfter).slice(0, 120) + ")"));
  // 4. vật liệu đã trừ, không hoàn lại
  let costOk = true, costMsg = [];
  for (const [kind, list] of Object.entries(spec.cost || {})) {
    if (kind === "gold" || kind === "stone") {
      if (after[kind] !== before[kind] + list) { costOk = false; costMsg.push(kind + " " + before[kind] + "→" + after[kind] + " (mong " + (before[kind] + list) + ")"); }
      continue;
    }
    for (const [id, n] of Object.entries(list)) {
      const b = before[kind][id] || 0, a = after[kind][id] || 0;
      if (a !== b + n) { costOk = false; costMsg.push(kind + "[" + id + "] " + b + "→" + a + " (mong " + (b + n) + ")"); }
    }
  }
  check(costOk, label + " — vật liệu đã trừ KHÔNG hoàn lại sau Login lại" + (costMsg.length ? ": " + costMsg.join(", ") : ""));
  let gainOk = true, gainMsg = [];
  for (const [kind, list] of Object.entries(spec.gains || {})) {
    for (const [id, n] of Object.entries(list)) {
      const b = before[kind][id] || 0, a = after[kind][id] || 0;
      if (spec.looseGain ? a < b + n : a !== b + n) { gainOk = false; gainMsg.push(kind + "[" + id + "] " + b + "→" + a + " (mong ≥" + (b + n) + ")"); }
    }
  }
  if (spec.gains) check(gainOk, label + " — phần thưởng của lệnh cũng xuống DB" + (gainMsg.length ? ": " + gainMsg.join(", ") : ""));
  if (spec.strictBag) {
    const extra = [];
    for (const kind of ["items", "equips", "tools"]) {
      const ids = new Set(Object.keys(before[kind]).concat(Object.keys(after[kind])));
      for (const id of ids) {
        if ((spec.cost[kind] || {})[id] !== undefined) continue;
        if ((before[kind][id] || 0) !== (after[kind][id] || 0)) extra.push(kind + "[" + id + "] " + (before[kind][id] || 0) + "→" + (after[kind][id] || 0));
      }
    }
    check(extra.length === 0, label + " — túi không đổi ngoài chi phí" + (extra.length ? ": " + extra.join(", ") : ""));
  }

  // 5. ĐỐI CHỨNG ÂM: ledger của lệnh này không có dòng ninja ⇒ code cũ (chọn theo dòng ledger) =
  //    không ghi ninja nào ⇒ kiểm tra trên FAIL. Lệnh đổi lv/exp thì ledger CÓ dòng.
  const rows = await ledgerOf(c.cid, spec.cmd);
  const heroRows = rows.filter((r) => ["hero", "hero_lv", "hero_exp"].includes(r.kind));
  const oldTouched = heroRows.filter((r) => !(r.kind === "hero" && Number(r.after) === 0)).map((r) => Number(r.ref_id));
  if (spec.needNewHero) {
    check(oldTouched.includes(spec.needNewHero), label + " — ledger có dòng 'hero' (đường cũ cũng phủ ca này)");
  } else if (["AfterFight", "UseItem"].includes(spec.cmd) && !spec.needNewHero) {
    check(heroRows.length > 0, label + " — ledger có dòng hero_lv/hero_exp (lv/exp đã được phủ)");
  } else {
    check(oldTouched.length === 0,
      label + " — [đối chứng âm] ledger KHÔNG có dòng ninja ⇒ code cũ không ghi bản ghi này (test FAIL trên code cũ)");
  }
  return { cid: c.cid, label };
}

(async () => {
  // ---------- schema riêng + mock ----------
  if (mock) await stopMockByHttp();
  const pre = await httpCall("GET", "/__metrics");
  if (pre.code === 200) {
    // mock mồ côi của lần chạy trước trên ĐÚNG cổng riêng này: dừng nó (không phải mock của regress).
    await httpCall("GET", "/__shutdown");
    for (let i = 0; i < 60 && (await httpCall("GET", "/__metrics")).code !== 0; i++) await sleep(150);
  }
  await Q("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await Q("CREATE SCHEMA " + SCHEMA);
  require("child_process").execFileSync(process.execPath, [path.join(SERVER_DIR, "db/migrate.js")],
    { env: Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }), encoding: "utf8", timeout: 180000 });
  startMock({});
  check(await waitReady(), "mock khởi động trên cổng " + PORT + " (schema " + SCHEMA + ", DB " + PORTS.testDatabase() + ")");

  unitChecks();

  // ---------- B. liệt kê ----------
  section("B. Tự liệt kê mọi lệnh ghi vào bản ghi ninja");
  const { commands, files } = heroWritingCommands();
  console.log("      file có ghi bản ghi ninja: " + files.join(", "));
  const classified = new Set(CASES.map((c) => c.cmd).concat(Object.keys(NO_FIXTURE)));
  const missing = Array.from(commands).filter((c) => !classified.has(c)).sort();
  check(missing.length === 0, "mọi lệnh ghi bản ghi ninja đều được phân loại (" + commands.size + " lệnh)"
    + (missing.length ? " — CHƯA PHÂN LOẠI: " + missing.join(", ") : ""));
  const withCase = CASES.map((c) => c.cmd);
  check(new Set(withCase).size === withCase.length - 1, "12 ca thật phủ " + new Set(withCase).size + " lệnh khác nhau (UseItem 2 ca)");
  console.log("      lý do không dựng ca: " + Object.keys(NO_FIXTURE).length + " lệnh");

  // ---------- C. E2E theo lệnh ----------
  section("C. E2E: gọi lệnh → đóng socket NGAY → Login lại → so GetHeros + DB");
  for (const spec of CASES) {
    const c = await newCharacter(spec.tag);
    await runCase(c, spec);
    c.sock.close();
    await waitGone(c.cid);
    await waitPersistIdle();
  }

  // ---------- D. ngắt đột ngột / SIGTERM / socket cũ chưa đóng ----------
  section("D. Ca ngắt kết nối: terminate đột ngột, SIGTERM (mock restart), socket cũ chưa đóng hẳn");
  {
    // D1: terminate (không FIN) ngay sau lệnh
    const c = await newCharacter("hard");
    await seedChar(c.cid, { gold: 3000000, heroes: [{ id: 10070, lv: 20, quality: 1 }] });
    await relogin(c);
    const b = await snap(c.sock);
    const up = await c.sock.ask("UpgradeSkill", [10070, 20071]);
    check(up.data && !up.error, "D1 ngắt đột ngột — lệnh nâng kỹ năng thành công");
    await relogin(c, true);  // terminate: không chờ đóng mềm
    const a = await snap(c.sock);
    check(stable(a.heroes[10070]) !== stable(b.heroes[10070]) && a.heroes[10070].skill_1_lv === b.heroes[10070].skill_1_lv + 1,
      "D1 ngắt đột ngột (terminate) — kỹ năng vẫn còn sau khi Login lại");
  }
  {
    // D2: SIGTERM ngay sau lệnh (mock restart thật) — dữ liệu phải flush trước khi thoát.
    const c = await newCharacter("sigterm");
    await seedChar(c.cid, { gold: 3000000, heroes: [{ id: 10070, lv: 20, quality: 1 }] });
    await relogin(c);
    const b = await snap(c.sock);
    const up = await c.sock.ask("UpgradeSkill", [10070, 20071]);
    check(up.data && !up.error, "D2 SIGTERM — lệnh nâng kỹ năng thành công");
    const dead = await sigtermMock();
    check(dead, "D2 SIGTERM — mock thoát sạch (persist.flush trước khi thoát)");
    startMock({});
    check(await waitReady(), "D2 SIGTERM — mock khởi động lại (tiến trình mới, không reset DB)");
    // Session nằm trong RAM của tiến trình cũ ⇒ phải signin lại qua /auth như client thật.
    const again = await auth("signin", [c.user, c.pass]);
    check(Array.isArray(again) && again[0], "D2 SIGTERM — signin lại qua /auth (session cũ đã mất theo tiến trình)");
    const sock = await connect();
    const l = await sock.ask("Login", [again[0], again[1], 1]);
    check(l.data && Number(l.data.player_id) === c.cid, "D2 SIGTERM — Login lại đúng nhân vật");
    const a = await snap(sock);
    check(a.heroes[10070] && a.heroes[10070].skill_1_lv === b.heroes[10070].skill_1_lv + 1,
      "D2 SIGTERM — kỹ năng đã nâng còn sau khi mock restart");
    sock.close();
    await waitGone(c.cid);
  }
  {
    // D3: socket cũ CHƯA đóng hẳn (hai socket cùng nhân vật): ghi vẫn phải xuống DB.
    const c = await newCharacter("stale");
    await seedChar(c.cid, { gold: 3000000, heroes: [{ id: 10070, lv: 20, quality: 1 }] });
    await relogin(c);
    const again = await auth("signin", [c.user, c.pass]);
    const stale = await connect();
    const ls = await stale.ask("Login", [again[0], again[1], 1]);
    check(ls.data && Number(ls.data.player_id) === c.cid, "D3 socket cũ chưa đóng — socket thứ hai cùng nhân vật");
    const b = await snap(c.sock);
    const up = await c.sock.ask("UpgradeSkill", [10070, 20071]);
    check(up.data && !up.error, "D3 socket cũ chưa đóng — lệnh nâng kỹ năng thành công");
    c.sock.close();                       // đóng socket gửi lệnh, socket 'stale' VẪN MỞ
    check(await waitPersistIdle(), "D3 socket cũ chưa đóng — hàng đợi ghi đã rỗng dù còn socket mở");
    const db = await dbHeroes(c.cid);
    check(db[10070] && db[10070].skill_1_lv === b.heroes[10070].skill_1_lv + 1,
      "D3 socket cũ chưa đóng — bản ghi đã xuống DB khi vẫn còn socket cũ");
    const s2 = await snap(stale);
    check(s2.heroes[10070].skill_1_lv === b.heroes[10070].skill_1_lv + 1, "D3 socket cũ chưa đóng — socket cũ thấy state mới");
    stale.close();
    await waitGone(c.cid);
    await waitPersistIdle();
    const sock = await connect();
    const l2 = await sock.ask("Login", [c.acc[0], c.acc[1], 1]);
    check(l2.data && Number(l2.data.player_id) === c.cid, "D3 socket cũ chưa đóng — Login lại được");
    const a = await snap(sock);
    check(a.heroes[10070].skill_1_lv === b.heroes[10070].skill_1_lv + 1, "D3 socket cũ chưa đóng — kỹ năng còn sau Login lại");
    sock.close();
    await waitGone(c.cid);
  }

  // ---------- E. đường editOther/markDirty ----------
  section("E. Đường markDirty/editOther (thay đổi của NGƯỜI KHÁC) cũng phải ghi bản ghi ninja");
  {
    const stamp = Date.now();
    const user = "t15e_other_" + stamp;
    const acc = await auth("signup", [user, "pw" + stamp]);
    const got = await characters.getOrCreate(acc[0], 1, user);
    const st = got.state;
    S.registerOnline(st);
    persist.track(st);
    const cid = Number(st.player.id);
    const heroBefore = JSON.parse(JSON.stringify(st.heroes[10070] || {}));
    // trước: DB có bản ghi chưa (nhân vật mới chưa được mock ghi) → ghi một lần để có baseline
    persist.markDirty(st, "Baseline", {});
    await persist.idle();
    const db0 = await dbHeroes(cid);
    check(db0[10070] && stable(db0[10070]) === stable(st.heroes[10070]), "E — baseline bản ghi ninja đã xuống DB");

    const L = await Q("SELECT count(*)::int AS n FROM ledger WHERE character_id = $1", [cid]);
    persist.editOther(cid, "AdminGrow", { by: "gm" }, (s2) => {
      s2.heroes[10070].quality += 1;          // chỉ đổi BẬC: không đổi lv/exp, không tiêu gì
      return s2.heroes[10070].quality;
    });
    await persist.idle();
    const db1 = await dbHeroes(cid);
    check(db1[10070] && db1[10070].quality === heroBefore.quality + 1,
      "E — editOther() đổi bậc thì bản ghi ninja xuống DB (đường thứ hai của #140)");
    const lrows = await Q("SELECT kind FROM ledger WHERE character_id = $1 AND cmd = 'AdminGrow'", [cid]);
    const lAfter = await Q("SELECT count(*)::int AS n FROM ledger WHERE character_id = $1", [cid]);
    check(lrows.length === 0 && lAfter[0].n === L[0].n,
      "E — [đối chứng âm] ledger KHÔNG thêm dòng giả cho thay đổi không phải lv/exp (code cũ không ghi gì)");
    S.releaseOnline(st);
    persist.untrack(st);
  }

  // ---------- dọn ----------
  await stopMockByHttp();
  await pool.end().catch(() => {});
  console.log("");
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL " + ((e && e.stack) || e));
  try { await stopMockByHttp(); } catch (x) { /* thôi */ }
  process.exit(1);
});

// Không để mock mồ côi nếu test chết giữa đường.
process.on("exit", () => { if (mock && mock.exitCode === null) { try { mock.kill("SIGKILL"); } catch (e) { /* thôi */ } } });
