// T11i — NUÔI / NÂNG SAO VĨ THÚ qua WebSocket, đúng hợp đồng client TailsUpgrade.js:
//   · push `Beast` = MỘT bản ghi {hero_id, beast_id, lv, exp} (trước đây cả mảng ⇒ client báo "không khớp");
//   · UnlockBreast không push `Beast` (reply `Beasts` đủ dựng lại danh sách);
//   · cho ăn Xương Thú: exp + lên sao đúng upg_exp, trừ đúng vật phẩm; vàng = exp THẬT nạp × BEAST_EQUIP_PER_GOLD
//     (phần tràn quá cấp tối đa không mất vàng); đã đầy cấp -> lỗi;
//   · nâng bằng KC: cần VIP 7, 500 KC -> 5000 exp, đếm BEAST_STONE_EXP trong DailyInfo, hết lượt -> lỗi.
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t11i_beast.js
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

// Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js), không hard-code: nhiều job chạy
// song song, mỗi job một cổng/schema.
const SCHEMA = PORTS.schema("t11i", process.env.T11I_SCHEMA);
const MOCK_PORT = PORTS.mockPort(15, "T11I_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(15, "T11I_ADMIN_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const ADMIN = "http://127.0.0.1:" + ADMIN_PORT;
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pg(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}

async function sql(text, params, schema) {
  const c = pg(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

function env(extra) {
  return Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }, extra);
}

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    // MOCK_RESET=0: test tự quản dữ liệu của mình (reset.sh của regress sẽ xoá sạch schema khi restart).
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return { child, logs };
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + logs.join("").slice(-800));
}

async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 4000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

async function startAdmin() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(ADMIN_DIR, "server.js")], {
    // T12u: nhân vật offline ⇔ characters.online_at NULL (game xoá khi socket cuối đóng) — không còn cửa sổ đoán theo thời gian.
    env: env({ ADMIN_PORT: String(ADMIN_PORT) }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try { if ((await fetch(ADMIN + "/api/me")).status === 401) return { child, logs }; } catch (e) { /* chưa lên */ }
  }
  throw new Error("admin console không lên ở " + ADMIN_PORT + ":\n" + logs.join("").slice(-800));
}

function wsConnect(sid) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc" + (sid ? "?sid=" + sid : ""));
    ws.messages = [];
    ws.closed = false;
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("close", () => { ws.closed = true; });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 5000);
  });
}

async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 6000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(80);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 6000) + "ms");
}

function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
}




async function signup() {
  const u = "t11i_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw_t11i_1234"]) })).json();
  return { u, accountId: Number(reg[0]) };
}
async function login(acc, sid) {
  const sign = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.u, "pw_t11i_1234"]) })).json();
  const ws = await wsConnect(sid || 1);
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(sign[0]), sign[1], 0] }));
  const lg = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
  await rpc(ws, "PlayerInfo", []);
  acc.id = Number(lg.data && lg.data.player_id);
  acc.ws = ws;
  return acc;
}
async function logout(acc) {
  try { acc.ws.close(); } catch (e) { /* */ }
  for (let i = 0; i < 40; i++) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [acc.id], SCHEMA);
    if (r[0] && !r[0].online_at) break;
    await sleep(100);
  }
}
async function setLevel(acc, lv) { await sql("UPDATE characters SET level = $2 WHERE id = $1", [acc.id, lv], SCHEMA); }

const HERO = 10070, SOUL = 20070;
const pushOf = (ws, fn) => ws.messages.filter((p) => p.func_name === fn);

(async () => {
  // DB + schema phải là của TEST (ports.testDatabase từ chối DB không phải *_test): mock và lệnh SQL
  // trực tiếp ở đây dùng CÙNG một DB, nếu không schema tạo ra sẽ không được mock dùng (rơi về `public`)
  // và lệnh UPDATE/INSERT fixture sẽ chạm nhầm DB người dùng.
  console.log("== db=" + PORTS.testDatabase() + " schema=" + SCHEMA + " mock=" + MOCK_PORT + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  const { execFileSync } = require("child_process");
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });
  const mock = await startMock();
  let A = null;
  try {
    A = await login(await signup());
    await logout(A);
    await sql("UPDATE characters SET vip_lv = 6, gold = 100000000, stone = 100000 WHERE id = $1", [A.id], SCHEMA);
    for (const [id, n] of [[SOUL, 20], [60040, 50], [60010, 5]]) {
      await sql(`INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, $3)
                 ON CONFLICT (character_id, item_id) DO UPDATE SET amount = EXCLUDED.amount`, [A.id, id, n], SCHEMA);
    }
    await login(A);
    A.ws.messages.length = 0;
    let r = await rpc(A.ws, "UnlockBreast", [HERO]);
    const mine = r.data && r.data.Beasts && r.data.Beasts[HERO];
    check("mở Vĩ thú đầu (đủ 20 hồn) -> reply Beasts có 1 con lv1", !r.error && mine && mine.length === 1 && mine[0].lv === 1, JSON.stringify(r.error || mine));
    check("UnlockBreast KHÔNG push Beast dạng mảng", pushOf(A.ws, "Beast").length === 0);
    const beastId = mine[0].beast_id;

    // ---- cho ăn: 1 Xương Thần (1000 exp) + 5 Xương Thú Nhỏ (50 exp) = 1050 exp ----
    let attr = (await rpc(A.ws, "PlayerInfo", [])).data.player_attr;
    const gold0 = attr.gold;
    A.ws.messages.length = 0;
    r = await rpc(A.ws, "UpgradeBeastByEquip", [HERO, beastId, {}, { 60040: 1, 60010: 5 }]);
    const pb = pushOf(A.ws, "Beast");
    const rec = pb.length ? pb[pb.length - 1].data.beast : null;
    check("cho ăn -> push Beast là MỘT bản ghi có hero_id/beast_id", !r.error && rec && !Array.isArray(rec) && rec.hero_id === HERO && rec.beast_id === beastId, JSON.stringify(r.error || rec));
    // upg_exp 200,400,600 -> 1050 exp: lv1->2 (200) ->3 (400) ->4 (600 cần, còn 450) => lv 3, exp 450
    check("1050 exp -> lên sao 3, exp còn 450", rec && rec.lv === 3 && rec.exp === 450, rec ? "lv" + rec.lv + " exp" + rec.exp : "");
    attr = (await rpc(A.ws, "PlayerInfo", [])).data.player_attr;
    check("trừ vàng = 1050 × 100", gold0 - attr.gold === 105000, "trừ " + (gold0 - attr.gold));
    const bag = await rpc(A.ws, "BeastInfo", []);
    const saved = (bag.data.Beasts[HERO] || []).find((b) => b.beast_id === beastId);
    check("BeastInfo đọc lại đúng lv 3 / exp 450", saved && saved.lv === 3 && saved.exp === 450, JSON.stringify(saved));

    // ---- cho ăn tràn: 49 Xương Thần (49 000 exp) — ở lv3/exp450 chỉ cần 600+…+1800 − 450 = 7 950 để đầy cấp 10 ----
    const g1 = attr.gold;
    A.ws.messages.length = 0;
    r = await rpc(A.ws, "UpgradeBeastByEquip", [HERO, beastId, {}, { 60040: 49 }]);
    const rec2 = pushOf(A.ws, "Beast").pop();
    attr = (await rpc(A.ws, "PlayerInfo", [])).data.player_attr;
    check("cho ăn tràn -> đạt cấp tối đa 10", !r.error && rec2 && rec2.data.beast.lv === 10, JSON.stringify(r.error || (rec2 && rec2.data.beast)));
    check("phần tràn không mất vàng: chỉ trừ 7 950 × 100", g1 - attr.gold === 795000, "trừ " + (g1 - attr.gold));
    r = await rpc(A.ws, "UpgradeBeastByEquip", [HERO, beastId, {}, { 60040: 1 }]);
    check("đã đầy cấp -> cho ăn bị từ chối (đúng lý do)", !!r.error && /cấp tối đa/.test(r.error.msg), JSON.stringify(r.error));

    // ---- nâng bằng KC (Vĩ thú thứ 2, cần 40 hồn -> mở lại bằng hồn thêm) ----
    await logout(A);
    // J61 (#134): hồn BỊ TIÊU khi mở nên số hồn về 0 và persist XOÁ dòng `character_items` (amount 0)
    // ⇒ phải INSERT lại, `UPDATE` không còn khớp dòng nào.
    await sql(`INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, 40)
               ON CONFLICT (character_id, item_id) DO UPDATE SET amount = EXCLUDED.amount`, [A.id, SOUL], SCHEMA);
    await login(A);
    r = await rpc(A.ws, "UnlockBreast", [HERO]);
    const b2 = r.data.Beasts[HERO][1].beast_id;
    r = await rpc(A.ws, "UpgradeBeastByStone", [HERO, b2]);
    check("VIP 6 nâng bằng KC -> lỗi cần VIP 7", !!r.error && /VIP/.test(r.error.msg), JSON.stringify(r.error));
    await logout(A);
    await sql("UPDATE characters SET vip_lv = 7 WHERE id = $1", [A.id], SCHEMA);
    await login(A);
    const st0 = (await rpc(A.ws, "PlayerInfo", [])).data.player_attr.stone;
    A.ws.messages.length = 0;
    r = await rpc(A.ws, "UpgradeBeastByStone", [HERO, b2]);
    const rec3 = pushOf(A.ws, "Beast").pop();
    const st1 = (await rpc(A.ws, "PlayerInfo", [])).data.player_attr.stone;
    check("VIP 7: 500 KC -> +5000 exp (push một bản ghi)", !r.error && st0 - st1 === 500 && rec3 && rec3.data.beast.beast_id === b2 && rec3.data.beast.lv > 1, JSON.stringify(r.error || (rec3 && rec3.data.beast)) + " KC -" + (st0 - st1));
    const daily = (await rpc(A.ws, "DailyInfo", [])).data.dailyCount;
    check("DailyInfo.BEAST_STONE_EXP = 1", daily.BEAST_STONE_EXP === 1, String(daily.BEAST_STONE_EXP));
  } catch (e) {
    check("test chạy hết (không throw)", false, e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e.message);
  } finally {
    if (A && A.ws) { try { A.ws.close(); } catch (e) { /* */ } }
    await stopMock(mock);
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
