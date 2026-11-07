// T11h — ĐẤU TRƯỜNG: bảng xếp hạng CHUNG theo server (server/arena_ladder.js), nhiều người thật + restart.
//   · mốc mở cấp 10 do client chặn (MainScene.js:336); test đặt cấp 10 như người chơi thật;
//   · lần đầu vào (cấp 10): hạng ngẫu nhiên trong 2000–4000, hai người KHÔNG trùng hạng;
//   · MatchFighters: 5 đối thủ hạng cao hơn; NPC: 5 ninja, phẩm theo dải hạng, kỹ năng cấp 1,
//     hạng 1 = cấp 45 Jounin+1; ArenaRank top 50 không trùng hạng;
//   · thắng NPC (ArenaFightReport báo thắng) -> đổi chỗ, chỗ cũ thành NPC;
//   · B thắng A (người thật) -> đổi chỗ hai người, A thấy hạng mới; A OFFLINE vẫn bị khiêu chiến được;
//   · restart mock -> hạng giữ nguyên (Postgres server_state 'arena').
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t11h_arena.js
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

// Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js), không hard-code: nhiều job chạy
// song song, mỗi job một cổng/schema.
const SCHEMA = PORTS.schema("t11h", process.env.T11H_SCHEMA);
const MOCK_PORT = PORTS.mockPort(14, "T11H_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(14, "T11H_ADMIN_PORT");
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
  const u = "t11h_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw_t11h_1234"]) })).json();
  return { u, accountId: Number(reg[0]) };
}
async function login(acc, sid) {
  const sign = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.u, "pw_t11h_1234"]) })).json();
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
async function win(acc, foeId) {
  await rpc(acc.ws, "ClearArenaFightCD", []);
  // Đúng đường client: bấm đối thủ ⇒ PlayerArenaInfo (xem chi tiết/đội thủ) ⇒ màn đội hình ⇒ ArenaFight
  // (PkFoeItemRender.onPk). #116: ArenaFight chỉ nhận đối thủ ĐANG hiện.
  await rpc(acc.ws, "PlayerArenaInfo", [foeId]);
  const f = await rpc(acc.ws, "ArenaFight", [foeId, "FIGHT_SCENE", "", 2, 1, "WIN"]);
  if (f.error) return f;
  return rpc(acc.ws, "ArenaFightReport", [foeId, 1, 0]);
}
const rankOf = async (acc) => Number((await rpc(acc.ws, "ArenaInfo", [])).data.rank.rank);

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  const { execFileSync } = require("child_process");
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });
  let mock = await startMock();
  const accs = [];
  try {
    const A = await login(await signup()); accs.push(A);
    let r;
    await logout(A); await setLevel(A, 10); await login(A);
    const B = await login(await signup()); accs.push(B);
    await logout(B); await setLevel(B, 10); await login(B);

    const ra = await rankOf(A), rb = await rankOf(B);
    check("lần đầu vào: hạng A, B nằm trong 2000–4000", ra >= 2000 && ra <= 4000 && rb >= 2000 && rb <= 4000, "A=" + ra + " B=" + rb);
    check("A và B không trùng hạng", ra !== rb);
    check("vào lại không đổi hạng", (await rankOf(A)) === ra);

    const m = await rpc(A.ws, "MatchFighters", []);
    const foes = Object.keys(m.data || {}).map(Number);
    check("MatchFighters: 5 đối thủ, đều hạng cao hơn A", foes.length === 5 && foes.every((x) => x < ra), JSON.stringify(foes));
    const npcFoe = m.data[foes[0]];
    const pa = await rpc(A.ws, "PlayerArenaInfo", [npcFoe.fighter_id]);
    const recs = JSON.parse(pa.data.def_heros || "[]");
    const skillsLv1 = recs.every((h) => Object.keys(h).filter((k) => /^skill_\d+_lv$/.test(k) && h[k] > 0).every((k) => h[k] === 1));
    check("NPC: đội 5 ninja, kỹ năng đều cấp 1", recs.length === 5 && skillsLv1, recs.length + " ninja");
    check("NPC hạng >2000 là Chunin (phẩm 2)", foes[0] <= 2000 || recs.every((h) => h.quality === 2), "phẩm " + recs.map((h) => h.quality).join(","));

    const top = await rpc(A.ws, "ArenaRank", []);
    const ranks = (top.data.ranks || []).map((x) => x.rank);
    const first = top.data.ranks[0];
    check("ArenaRank: top 50 + mình, không trùng hạng", new Set(ranks).size === ranks.length && ranks[0] === 1 && ranks.length === 51, ranks.slice(0, 3).join(",") + "… (" + ranks.length + ")");
    check("hạng 1 là NPC cấp 45", first.player_lv === 45 && first.fighter_id === 900001, JSON.stringify({ lv: first.player_lv, id: first.fighter_id }));
    const pTop = await rpc(A.ws, "PlayerArenaInfo", [900001]);
    check("NPC hạng 1 = Jounin+1 (phẩm 5)", JSON.parse(pTop.data.def_heros).every((h) => h.quality === 5));

    // ---- thắng NPC: đổi chỗ ----
    const target = foes[0];
    r = await win(A, npcFoe.fighter_id);
    const ra2 = await rankOf(A);
    check("A thắng NPC hạng " + target + " -> A lên hạng đó", !r.error && ra2 === target, "A=" + ra2 + (r.error ? " lỗi " + JSON.stringify(r.error) : ""));
    const oldSpot = await rpc(B.ws, "PlayerArenaInfo", [900000 + ra]);
    check("chỗ cũ của A (" + ra + ") giờ là NPC đánh được", !oldSpot.error, JSON.stringify(oldSpot.error || "ok"));
    const gone = await rpc(B.ws, "PlayerArenaInfo", [npcFoe.fighter_id]);
    check("NPC cũ ở hạng " + target + " không còn (A giữ chỗ)", !!gone.error);

    // ---- B (thấp hơn) thắng A (người thật) ----
    const rbNow = await rankOf(B);
    if (rbNow > ra2) {
      r = await win(B, A.id);
      check("B thắng A -> B lên hạng của A", !r.error && (await rankOf(B)) === ra2, JSON.stringify(r.error || ""));
      check("A (online) xuống hạng cũ của B", (await rankOf(A)) === rbNow);
    } else {
      r = await win(A, B.id);
      check("A thắng B -> A lên hạng của B", !r.error && (await rankOf(A)) === rbNow, JSON.stringify(r.error || ""));
      check("B (online) xuống hạng cũ của A", (await rankOf(B)) === ra2);
    }
    // ---- người thật OFFLINE vẫn bị khiêu chiến được ----
    const hi = (await rankOf(A)) < (await rankOf(B)) ? A : B;
    const lo = hi === A ? B : A;
    const hiRank = await rankOf(hi), loRank = await rankOf(lo);
    await logout(hi);
    r = await rpc(lo.ws, "PlayerArenaInfo", [hi.id]);
    check("đối thủ OFFLINE: xem được đội thủ đã lưu", !r.error && JSON.parse(r.data.def_heros).length > 0, JSON.stringify(r.error || "ok"));
    r = await win(lo, hi.id);
    check("thắng đối thủ OFFLINE -> đổi chỗ", !r.error && (await rankOf(lo)) === hiRank, JSON.stringify(r.error || ""));

    // ---- restart: hạng giữ nguyên ----
    for (const a of accs) { try { a.ws.close(); } catch (e) { /* */ } }
    await stopMock(mock);
    mock = await startMock();
    await login(lo); await login(hi);
    check("restart mock: hạng hai người giữ nguyên", (await rankOf(lo)) === hiRank && (await rankOf(hi)) === loRank, "lo=" + hiRank + " hi=" + loRank);
  } catch (e) {
    check("test chạy hết (không throw)", false, e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e.message);
  } finally {
    for (const a of accs) { try { a.ws.close(); } catch (e) { /* */ } }
    await stopMock(mock);
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
