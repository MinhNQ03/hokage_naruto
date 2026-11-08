// J82 — bug #157: "ninja đã thức tỉnh không vào được Tháp ưu tú" (tháp mở rộng).
//
// GỐC: client chỉ mở tháp mở rộng khi `hero.has_awake == 1` (`modules/losttower/NoEndEmbattleView.js:62-65`)
// và Hero.installAwakenSkill đổi bộ kỹ năng thức tỉnh theo cờ đó (`baseModel/Hero.js:275,962`). Server
// chỉ ghi `has_awake: 0` lúc tạo ninja (state.js newHero) và KHÔNG BAO GIỜ đặt 1 — kể cả sau khi
// UpgradeQuality lên bậc 12 (`Hero.QUALITY_JUEXING = 12`, baseModel/Hero.js:1076).
//
// LUẬT (không tự chế): ninja ĐÃ THỨC TỈNH khi `quality >= QUALITY_JUEXING = 12`. Nguồn thứ hai:
// client `modules/battle/MonsterUnitGenerater.js:14` — `quality >= Hero.QUALITY_JUEXING` ⇒ thức tỉnh.
// Nay cờ là giá trị DẪN XUẤT, tính ở MỘT chỗ `work/server/state.js` `awakeFlag(quality)`; mọi đường
// trả/đẩy ninja dùng chung hàm đó (GetHeros/Hero/Login push/thẻ đấu trường/NPC) ⇒ không cần migration.
//
// ĐỐI CHỨNG ÂM: ca B lưu DB quality 12 + has_awake 0 ⇒ code cũ trả 0 (đó chính là lỗi); code mới trả 1.
// Ca C lưu quality 11 + has_awake 1 ⇒ phải trả 0 (nếu chỉ chép giá trị lưu thì sẽ ra 1 → bắt được).
//
// Chạy: MOCK_PORT=48000 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j102,public" \
//       node work/tools/tests/t23_has_awake.js
const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn, execFileSync } = require("child_process");

const PORTS = require("../ports");
const WSC = require("../ws_client");

const PORT = PORTS.mockPort(33, "T23_MOCK_PORT");
const SERVER_DIR = path.join(__dirname, "../../server");
const ROOT = path.join(__dirname, "../..");
const SCHEMA = String(process.env.T23_SCHEMA || PORTS.schema("t23")).toLowerCase();
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const REPORT_DIR = path.join(__dirname, "../reports/T23");
const MOCK_LOG = path.join(REPORT_DIR, "t23_mock.log");

process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = PGOPTIONS;
process.env.PGAPPNAME = process.env.PGAPPNAME || "t23-test";

const { Client: Pg } = require(path.join(SERVER_DIR, "node_modules/pg"));
const dbcfg = require(path.join(SERVER_DIR, "db/config"));
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const section = (t) => console.log("\n--- " + t + " ---");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
function startMock() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const out = fs.openSync(MOCK_LOG, "a");
  const env = Object.assign({}, process.env, {
    MOCK_PORT: String(PORT), MOCK_TEST: "1", PGDATABASE: PORTS.testDatabase(),
    PGOPTIONS, MOCK_RESET: "0", PGAPPNAME: "t23-mock",
  });
  mock = spawn(process.execPath, ["index.js"], { cwd: SERVER_DIR, env, stdio: ["ignore", out, out] });
}
async function waitReady(ms) {
  const end = Date.now() + (ms || 30000);
  while (Date.now() < end) {
    if ((await httpCall("GET", "/__metrics")).code === 200) return true;
    await sleep(150);
  }
  return false;
}
async function stopMock() {
  await httpCall("GET", "/__shutdown");
  for (let i = 0; i < 120; i++) {
    if ((await httpCall("GET", "/__metrics")).code === 0) return true;
    await sleep(150);
  }
  return false;
}

function pgClient() {
  return new Pg({
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: PGOPTIONS,
  });
}
async function sql(text, params) {
  const c = pgClient();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

function connect() { return WSC.connect(PORT, { defaultTimeoutMs: 12000 }); }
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
const errOf = (r) => (r && r.error) || (r && r.timeout ? "timeout" : null);

// ---------- tài khoản + DB ----------
async function newAccount(tag) {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e5);
  const user = "t23_" + tag + "_" + stamp;
  const pw = "pw" + stamp;
  const up = await auth("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const accId = Number(up[0]);
  const cred = up; // [account_id, sessionKey] — Login nhận đúng cặp này (index.js authSignup)
  const c = await loginExisting(cred);
  // Hai ninja như người chơi thật: mở 2 rương hướng dẫn MIỄN PHÍ (BuyBox 1 và 2) — ca C cần ninja thứ hai.
  const h0 = Object.keys(D(await c.ask("GetHeros", [])).heros || {}).map(Number);
  if (h0.length < 2) { await c.ask("BuyBox", [1, 1]); await c.ask("BuyBox", [2, 1]); }
  const rows = await sql("select id from characters where account_id = $1", [accId]);
  if (!rows.length) throw new Error("không thấy dòng characters của tài khoản " + accId);
  return { c, accId, cred, cid: Number(rows[0].id) };
}
async function loginExisting(cred) {
  const c = await connect();
  const lg = await c.ask("Login", [cred[0], cred[1], 1]);
  if (errOf(lg)) throw new Error("Login lỗi: " + JSON.stringify(errOf(lg)));
  return c;
}
// Đóng socket rồi CHỜ persist ghi xong (online_at NULL) trước khi sửa DB.
async function offline(c, cid) {
  c.close();
  for (let i = 0; i < 120; i++) {
    const r = await sql("select online_at from characters where id = $1", [cid]);
    if (r.length && r[0].online_at === null) return true;
    await sleep(120);
  }
  return false;
}
async function heroesOf(c) {
  return D(await c.ask("GetHeros", [])).heros || {};
}
// Sửa bản ghi ninja trong DB đúng như dữ liệu cũ (jsonb || = gộp khoá mức 1).
async function patchHero(cid, heroId, patch) {
  return sql("update character_heroes set data = data || $2::jsonb where character_id = $1 and hero_id = $3 returning data",
    [cid, JSON.stringify(patch), heroId]);
}
async function dbHero(cid, heroId) {
  const r = await sql("select data from character_heroes where character_id = $1 and hero_id = $2", [cid, heroId]);
  return r.length ? r[0].data : null;
}
async function giveItem(cid, itemId, amount) {
  await sql("insert into character_items (character_id, item_id, amount) values ($1,$2,$3) " +
    "on conflict (character_id, item_id) do update set amount = excluded.amount", [cid, itemId, amount]);
}
// Vĩ thú (S.misc.beasts) — điều kiện tiến giai bậc 11 cần 9 con, con thứ 9 phải >= fruit_level.
async function setBeasts(cid, heroId, n, lv) {
  const ids = CONF.beast.filter((b) => Number(b.level) === 1).map((b) => Number(b.id)).sort((a, b) => a - b).slice(0, n);
  const list = ids.map((beast_id) => ({ beast_id, hero_id: Number(heroId), lv: Number(lv), exp: 0 }));
  const rec = {};
  rec[String(heroId)] = list;
  await sql("update characters set data = jsonb_set(data, '{misc,beasts}', $2::jsonb, true) where id = $1",
    [cid, JSON.stringify(rec)]);
}
// Push `Hero` server tự đẩy (Login push / sau lệnh đổi ninja).
function heroPushes(c) {
  return c.pushes.filter((p) => p.func_name === "Hero").map((p) => (p.data && p.data.hero) || {});
}

(async () => {
  console.log("== J82 #157 has_awake — mock=" + PORT + " schema=" + SCHEMA + " DB=" + PORTS.testDatabase() + " ==");

  // ---------- A. LUẬT Ở MỘT CHỖ + khớp hằng số client ----------
  section("A. Luật thức tỉnh: một chỗ phía server, khớp QUALITY_JUEXING của client");
  const heroSrc = fs.readFileSync(path.join(ROOT, "client/src/baseModel/Hero.js"), "utf8");
  const jx = Number((heroSrc.match(/Hero\.QUALITY_JUEXING\s*=\s*(\d+)/) || [])[1]);
  check(jx === 12, "A1 client Hero.js QUALITY_JUEXING = " + jx);
  const stateSrc = fs.readFileSync(path.join(SERVER_DIR, "state.js"), "utf8");
  check(/AWAKE_QUALITY\s*=\s*12/.test(stateSrc) && /function awakeFlag\(quality\)/.test(stateSrc)
    && /h\.has_awake = awakeFlag\(h\.quality\)/.test(stateSrc),
    "A2 state.js có MỘT hàm awakeFlag + refreshStats dùng nó (AWAKE_QUALITY == QUALITY_JUEXING)");
  // Không file server nào (ngoài node_modules) được ghi cứng cờ 0/1: nếu có, đường đó bỏ qua luật.
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.js$/.test(e.name) && !p.includes(path.join("battle", "vendor"))) files.push(p); // T45b: vendor = bản chép nguyên của client
    }
  })(SERVER_DIR);
  const hard = files.filter((p) => /has_awake\s*:\s*[01]\b/.test(fs.readFileSync(p, "utf8")));
  check(hard.length === 0, "A3 không file server nào ghi cứng `has_awake: 0/1` (" + files.length + " file quét)"
    + (hard.length ? " — CÒN: " + hard.map((p) => path.relative(ROOT, p)).join(", ") : ""));

  // ---------- hạ tầng: schema riêng + mock ----------
  if ((await httpCall("GET", "/__metrics")).code === 200) await stopMock(); // mock mồ côi lần trước
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER_DIR, "db/migrate.js")],
    { env: Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }), encoding: "utf8", timeout: 180000 });
  startMock();
  check(await waitReady(), "A4 mock khởi động trên cổng " + PORT + " (schema " + SCHEMA + ", DB " + PORTS.testDatabase() + ")");

  // ---------- B. quality 12 lưu has_awake 0 → đăng nhập lại phải ra 1 ----------
  section("B. Dữ liệu cũ: quality 12 + has_awake 0 trong DB (không migration)");
  const b = await newAccount("b");
  const bHeroes0 = await heroesOf(b.c);
  const bIds = Object.keys(bHeroes0).map(Number);
  check(bIds.length > 0, "B0 tài khoản mới có " + bIds.length + " ninja: " + bIds.join(","));
  const hero12 = bIds.find((id) => CONF.hero_quality.some((r) => Number(r.hero_id) === id && Number(r.quality) === 12));
  check(!!hero12, "B1 chọn ninja " + hero12 + " có dòng hero_quality bậc 12");
  await offline(b.c, b.cid);
  await patchHero(b.cid, hero12, { quality: 12, has_awake: 0 });
  const dbBefore = await dbHero(b.cid, hero12);
  check(Number(dbBefore.has_awake) === 0 && Number(dbBefore.quality) === 12,
    "B2 DB đang lưu quality " + dbBefore.quality + ", has_awake " + dbBefore.has_awake + " (đúng dữ liệu cũ)");
  const c2 = await loginExisting(b.cred);
  await sleep(250); // sendFullState đẩy state NGAY SAU gói Login (index.js:552)
  const loginPushes = heroPushes(c2).filter((h) => Number(h.hero_id) === hero12);
  check(loginPushes.length > 0 && Number(loginPushes[0].has_awake) === 1,
    "B3 Login push ninja " + hero12 + " có has_awake " + (loginPushes[0] && loginPushes[0].has_awake) + " (mong 1)");
  const bAfter = (await heroesOf(c2))[String(hero12)] || {};
  // ĐỐI CHỨNG ÂM: code cũ trả đúng giá trị lưu (0) ở đây.
  check(Number(bAfter.has_awake) === 1, "B4 GetHeros trả has_awake " + bAfter.has_awake + " trong khi DB vẫn lưu 0 ⇒ cờ là DẪN XUẤT, không cần migration");
  check(Number(bAfter.quality) === 12, "B5 bậc giữ nguyên 12 (không hạ bậc ai): quality " + bAfter.quality);
  check(Number((await dbHero(b.cid, hero12)).has_awake) === 0, "B6 DB KHÔNG bị ghi đè bởi lần đọc (vẫn 0)");
  c2.close();

  // ---------- C. quality 11 lưu has_awake 1 → phải ra 0 ----------
  section("C. Đối chứng âm: quality 11 + has_awake 1 trong DB phải ra 0");
  const c3 = await connect();
  const lg3 = await c3.ask("Login", [b.cred[0], b.cred[1], 1]);
  check(!errOf(lg3), "C0 đăng nhập lại được");
  const hero11 = Object.keys((await heroesOf(c3))).map(Number).find((id) => id !== hero12);
  await offline(c3, b.cid);
  await patchHero(b.cid, hero11, { quality: 11, has_awake: 1 });
  const c4 = await loginExisting(b.cred);
  const c4Hero = (await heroesOf(c4))[String(hero11)] || {};
  check(Number(c4Hero.quality) === 11 && Number(c4Hero.has_awake) === 0,
    "C1 ninja " + hero11 + " quality 11 (DB lưu has_awake 1) trả has_awake " + c4Hero.has_awake + " (mong 0)");
  c4.close();

  // ---------- D. UpgradeQuality 11 → 12 phải push Hero has_awake 1 NGAY ----------
  section("D. Nâng bậc 11 → 12: push Hero có has_awake 1 ngay");
  const d = await newAccount("d");
  const dHeroes = await heroesOf(d.c);
  const dIds = Object.keys(dHeroes).map(Number);
  const up = CONF.hero_quality_up.find((r) => Number(r.quality) === 11);
  check(!!up, "D0 hero_quality_up bậc 11: need_soul " + (up && up.need_soul) + ", need_fruit " + (up && up.need_fruit) + "/lv " + (up && up.fruit_level) + ", type " + (up && up.type));
  const upHero = dIds.find((id) => {
    const q11 = CONF.hero_quality.find((r) => Number(r.hero_id) === id && Number(r.quality) === 11);
    const q12 = CONF.hero_quality.find((r) => Number(r.hero_id) === id && Number(r.quality) === 12);
    return q11 && q12 && [1, 2, 3, 4, 5, 6].every((e) => Number(q11["equip_" + e]) > 0);
  });
  check(!!upHero, "D1 chọn ninja " + upHero + " có đủ bậc 11 + 12 và 6 ô nhẫn");
  const q11row = CONF.hero_quality.find((r) => Number(r.hero_id) === upHero && Number(r.quality) === 11);
  const lvBefore = Number(dHeroes[upHero].lv);
  const equips = {};
  for (let e = 1; e <= 6; e++) equips["equip_" + e] = Number(q11row["equip_" + e]);
  await offline(d.c, d.cid);
  await patchHero(d.cid, upHero, Object.assign({ quality: 11, has_awake: 0 }, equips));
  await giveItem(d.cid, upHero + 10000, Number(up.need_soul) || 0);
  await setBeasts(d.cid, upHero, Number(up.need_fruit) || 0, Number(up.fruit_level) || 1);
  const d2 = await loginExisting(d.cred);
  const dHeroBefore = (await heroesOf(d2))[String(upHero)] || {};
  check(Number(dHeroBefore.quality) === 11 && Number(dHeroBefore.has_awake) === 0,
    "D2 trước khi nâng: quality " + dHeroBefore.quality + ", has_awake " + dHeroBefore.has_awake);
  d2.pushes.length = 0;
  const r = await d2.ask("UpgradeQuality", [upHero]);
  await sleep(300);
  const upPush = heroPushes(d2).filter((h) => Number(h.hero_id) === upHero);
  check(!errOf(r), "D3 UpgradeQuality trả về không lỗi" + (errOf(r) ? ": " + JSON.stringify(errOf(r)) : ""));
  // ĐỐI CHỨNG ÂM: code cũ push has_awake 0 (giá trị lưu) ở đây.
  check(upPush.length > 0 && Number(upPush[0].has_awake) === 1,
    "D4 push Hero NGAY sau khi nâng: quality " + (upPush[0] && upPush[0].quality) + ", has_awake " + (upPush[0] && upPush[0].has_awake) + " (mong 1)");
  const dAfter = (await heroesOf(d2))[String(upHero)] || {};
  check(Number(dAfter.quality) === 12 && Number(dAfter.has_awake) === 1,
    "D5 GetHeros sau khi nâng: quality " + dAfter.quality + ", has_awake " + dAfter.has_awake);
  check(Number(dAfter.lv) === lvBefore, "D6 cấp ninja không đổi (" + lvBefore + " → " + dAfter.lv + ")");
  d2.close();

  console.log("");
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS (" + passes + " kiểm tra)");
  await stopMock();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL " + ((e && e.stack) || e));
  await stopMock();
  process.exit(1);
});
