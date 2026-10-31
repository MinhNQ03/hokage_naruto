// T5b regression: the character state lives in Postgres, survives a mock restart, and every change
// lands in the ledger.
//
// Checks:
//  1. three brand-new accounts on the same server start from the SAME state (only the character id
//     differs) and stay independent: what A plays never shows up in B or C.
//  2. after A plays the tutorial step + wins ải 1 + buys one gold box and one diamond box, a mock
//     restart (/__shutdown, new process) and a fresh Login give back the tutorial step, team level,
//     gold, diamonds and bag — the client sees no intro/tutorial again (GetLastGuide > 0).
//  3. the ledger has one row per moved value with before/after, the sum of deltas equals
//     final − initial, and a command that answered with an error writes nothing.
//
// Restarting the mock is part of the test: it stops the server regress started and spawns its own
// (first with MOCK_RESET=1 for a clean test DB, then without, so the data has to come from Postgres).
const fs = require("fs");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const SERVER_DIR = path.join(__dirname, "../../server");
// Evidence and the mock's own output live in the repo (never /tmp): work/tools/reports/T5b/.
const REPORT_DIR = path.join(__dirname, "../reports/T5b");
const MOCK_LOG = path.join(REPORT_DIR, "t5b_mock.log");
const { pool } = require(path.join(SERVER_DIR, "db/config"));
const persist = require(path.join(SERVER_DIR, "db/persist"));
const state = require(path.join(SERVER_DIR, "state"));
const characters = require(path.join(SERVER_DIR, "db/characters"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

// ---------- mock process control ----------
function httpCall(method, urlPath) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: urlPath, method }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res({ code: r.statusCode, body: d }));
    });
    req.on("error", () => res({ code: 0, body: "" }));
    req.end();
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitReady(timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const r = await httpCall("GET", "/static/clientConfigData.json");
    if (r.code === 200) return true;
    await sleep(200);
  }
  return false;
}

async function stopMock() {
  await httpCall("GET", "/__shutdown");
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    const r = await httpCall("GET", "/static/clientConfigData.json");
    if (r.code === 0) return true;
    await sleep(150);
  }
  return false;
}

function startMock(reset) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const env = Object.assign({}, process.env, {
    MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: reset ? "1" : "0",
  });
  const out = fs.openSync(MOCK_LOG, "a");
  fs.writeSync(out, "\n=== restart " + new Date().toISOString() + " MOCK_RESET=" + env.MOCK_RESET + " ===\n");
  const child = spawn(process.execPath, ["index.js"], { cwd: SERVER_DIR, env, detached: true, stdio: ["ignore", out, out] });
  child.unref();
  return child;
}

// A spawn that dies (EADDRINUSE: an older server still owns the port) must FAIL the test loudly:
// otherwise waitReady() would happily talk to the leftover process and the restart would be a fake.
async function restartMock(reset) {
  await stopMock();
  const child = startMock(reset);
  await sleep(400);
  if (child.exitCode !== null) {
    console.log("FAIL  tiến trình mock mới thoát ngay (exit " + child.exitCode + ") — xem " + MOCK_LOG);
    return false;
  }
  return waitReady();
}

// ---------- /auth + WS ----------
async function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}

function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const ask = (fn, params) => new Promise((res) => {
    const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 5000);
    pending = (pkg) => { clearTimeout(timer); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  return new Promise((r) => ws.on("open", () => r({ ws, ask })));
}

// ---------- Postgres reads ----------
async function charState(id) {
  const c = await pool.query("SELECT name, level, vip_lv, gold, stone, sp, data FROM characters WHERE id = $1", [id]);
  if (!c.rows.length) return null;
  const r = c.rows[0];
  const [items, equips, heroes] = await Promise.all([
    pool.query("SELECT item_id, amount FROM character_items WHERE character_id = $1 ORDER BY item_id", [id]),
    pool.query("SELECT equip_id, amount FROM character_equips WHERE character_id = $1 ORDER BY equip_id", [id]),
    pool.query("SELECT hero_id, data FROM character_heroes WHERE character_id = $1 ORDER BY hero_id", [id]),
  ]);
  return {
    name: r.name, level: r.level, vip_lv: r.vip_lv,
    gold: String(r.gold), stone: String(r.stone), sp: r.sp,
    data: r.data, items: items.rows, equips: equips.rows, heroes: heroes.rows,
  };
}

// What "same starting state" means: everything the player sees, without the id/timestamps.
// Trường nào khác giữa hai chữ ký (để lần FAIL tự nói nguyên nhân thay vì chỉ "khác").
function sigDiff(a, b) {
  const A = JSON.parse(a), B = JSON.parse(b), out = [];
  for (const k of Object.keys(A)) {
    if (k === "data" && A.data && B.data) {
      for (const dk of new Set([...Object.keys(A.data), ...Object.keys(B.data)]))
        if (JSON.stringify(A.data[dk]) !== JSON.stringify(B.data[dk]))
          out.push("data." + dk + ": " + JSON.stringify(A.data[dk]).slice(0, 120) + " -> " + JSON.stringify(B.data[dk]).slice(0, 120));
    } else if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) out.push(k);
  }
  return out.join(" | ");
}
function signature(s) {
  return JSON.stringify({
    name: s.name, level: s.level, vip_lv: s.vip_lv, gold: s.gold, stone: s.stone, sp: s.sp,
    data: s.data, items: s.items, equips: s.equips, heroes: s.heroes,
  });
}

async function ledgerRows(id) {
  const r = await pool.query(
    "SELECT cmd, kind, ref_id, delta, before, after FROM ledger WHERE character_id = $1 ORDER BY id", [id]);
  return r.rows;
}

// What a player SEES of their own character: the four replies that come from persisted state
// (attr, bag+equips+tools, heroes, tutorial step). Used to compare "what B saw live" with what B gets
// after a restart — the invariant behind "a change made by someone else must not be lost".
async function liveState(sock) {
  const info = (await sock.ask("PlayerInfo", [])).data;
  const bag = (await sock.ask("BagInfo", [])).data;
  const heros = (await sock.ask("GetHeros", [])).data;
  const guide = (await sock.ask("GetLastGuide", [])).data;
  return { attr: info && info.player_attr, bag, heros, guide };
}

// Where two "what the player sees" snapshots differ (first few paths, for a readable FAIL line).
function diffPaths(a, b, path, out) {
  const at = path || "";
  const list = out || [];
  if (list.length >= 5) return list;
  if (a === b) return list;
  const obj = (v) => v !== null && typeof v === "object";
  if (obj(a) && obj(b)) {
    for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) diffPaths(a[k], b[k], at + "." + k, list);
    return list;
  }
  list.push(at + ": " + JSON.stringify(a) + " -> " + JSON.stringify(b));
  return list;
}

// The writes of a command are asynchronous, so "read Postgres right after Login" can still see the state
// from BEFORE the Login write (the login counters land a few ms later). Snapshot too early and the same
// bytes look like "A's commands changed B" — a flaky FAIL that has nothing to do with the code under
// test. /__metrics is a test build endpoint and reports the persist queue depth.
async function waitPersistIdle(timeoutMs = 6000) {
  return waitFor(async () => {
    const r = await httpCall("GET", "/__metrics");
    if (r.code !== 200) return false;
    try {
      const j = JSON.parse(r.body);
      return Boolean(j.persist) && j.persist.queued === 0;
    } catch (e) { return false; }
  }, timeoutMs);
}

// Wait until the asynchronously persisted state matches `want` (the write is not awaited by the RPC).
async function waitFor(pred, timeoutMs = 6000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await pred()) return true;
    await sleep(100);
  }
  return false;
}

(async () => {
  // ---------- 1. clean DB, three accounts on the same server ----------
  check(await restartMock(true), "mock restarted với MOCK_RESET=1 (DB test sạch)");
  const stamp = Date.now();
  const pw = "pw" + stamp;
  const names = [0, 1, 2].map((i) => "t5b_" + stamp + "_" + i);
  const accs = [];
  for (const n of names) accs.push(await auth("signup", [n, pw]));
  check(accs.every((a) => a && a.length === 2), "tạo 3 tài khoản mới");

  const socks = await Promise.all(accs.map(() => connect()));
  const logins = await Promise.all(accs.map((a, i) => socks[i].ask("Login", [a[0], a[1], 1])));
  const ids = logins.map((l) => l.data && l.data.player_id);
  check(ids.every((id) => id > 0), "cả 3 đăng nhập song song, có id nhân vật (" + ids.join(", ") + ")");
  check(new Set(ids).size === 3, "3 tài khoản = 3 nhân vật khác nhau trên cùng server");

  const A = { sock: socks[0], id: ids[0] }, B = { sock: socks[1], id: ids[1] }, C = { sock: socks[2], id: ids[2] };
  // Login ghi bộ đếm sự kiện (evLogin/evCycle/shopSold) vào state của TỪNG nhân vật ở nền, sau khi đã
  // trả lời — chờ 3 nhân vật ổn định rồi mới chụp baseline, nếu không "B/C không đổi" sẽ bắt nhầm chính
  // lần đăng nhập của B/C (không phải A làm lây).
  const settled = async (list) => {
    let prev = null;
    for (let i = 0; i < 80; i++) {
      const cur = (await Promise.all(list.map(charState))).map(signature);
      if (prev && cur.every((v, k) => v === prev[k])) break;
      prev = cur;
      await sleep(100);
    }
    return Promise.all(list.map(charState));
  };
  const s0 = await settled([A.id, B.id, C.id]);
  check(s0[0] && s0[1] && s0[2], "nhân vật được ghi vào Postgres ngay khi tạo");
  const sig0 = s0.map(signature);
  check(sig0[0] === sig0[1] && sig0[1] === sig0[2],
    "3 tài khoản mới có CÙNG trạng thái khởi đầu (cấp/vàng/kim cương/túi/ninja)");
  check(s0[0].level === 1 && Number(s0[0].gold) > 0 && s0[0].items.length + s0[0].heroes.length > 0,
    "trạng thái khởi đầu = config INIT_* (cấp " + s0[0].level + ", vàng " + s0[0].gold + ", " +
    s0[0].heroes.length + " ninja, " + s0[0].items.length + " vật phẩm)");

  // ---------- 2. A plays; B and C must not move ----------
  const bLive0 = await liveState(B.sock);
  let r = await A.sock.ask("SetLastGuide", [6]);
  check(r.data && r.data.lastGuideId === 6, "A chơi tới bước hướng dẫn 6");
  let bf = await A.sock.ask("BeforeFight", [50011, 1, "10070"]);
  check(bf.data && bf.data.sign, "A mở trận ải 1 (BeforeFight)");
  let af = await A.sock.ask("AfterFight", [bf.data.sign, 1, 3]);
  check(af.data && af.data.isFirst3Star !== undefined, "A thắng ải 1 3 sao");
  r = await A.sock.ask("BuyBox", [1, 1]);   // first gold-box draw is the free starter box
  check(r.data && r.data.items, "A mở rương vàng đầu tiên (miễn phí)");
  r = await A.sock.ask("BuyBox", [1, 1]);   // second draw is paid in gold (box 50014: 10.000 vàng)
  check(r.data && r.data.items && !r.data.error, "A mua 1 rương vàng (10.000 vàng)");
  r = await A.sock.ask("BuyBox", [2, 1]);   // first diamond-box draw is free too
  check(r.data && r.data.items, "A mở rương kim cương đầu tiên (miễn phí)");
  r = await A.sock.ask("BuyBox", [2, 1]);   // second draw costs 200 kim cương
  check(r.data && r.data.items && !r.data.error, "A mua 1 rương kim cương (200 kim cương)");

  // Commands that touch state SHARED with other players (world chat, guild, arena, treasure) — the
  // classic way one player's command could reach another player's row. B is online the whole time.
  const shared = [
    ["LsvChatSend", ["xin chào thế giới"]],
    ["Chat", [0, "", 0, "chia sẻ trận đấu"]],
    ["AddBlack", [B.id, 10010, 1, "B"]],
    ["GuildDonate", ["gold"]],
    ["GuildSkillUpgrade", ["hp"]],
    ["DugTreasure", [1, "10070"]],
    ["ArenaFight", [1]],
    ["DarkArenaFight", [1]],
    ["CrossArenaFight", [1]],
  ];
  let answered = 0;
  for (const [cmd, params] of shared) {
    const p = await A.sock.ask(cmd, params);
    if (p && !p.timeout) answered += 1;
  }
  check(answered === shared.length,
    "A gửi " + shared.length + " lệnh chạm state chung server (chat/bang hội/đấu trường/kho báu), tất cả đều trả lời");

  const aInfo = (await A.sock.ask("PlayerInfo", [])).data;
  const aGold = Number(aInfo.player_attr.gold), aStone = Number(aInfo.player_attr.stone);
  const aSp = Number(aInfo.player_attr.sp), aLv = Number(aInfo.player_attr.team_lv);
  const aBag = (await A.sock.ask("BagInfo", [])).data;
  const aGuide = (await A.sock.ask("GetLastGuide", [])).data.lastGuideId;
  const aChapters = (await A.sock.ask("ChapterInfo", [])).data.chapters["1"] || [];
  const aStars = (aChapters.find((c) => c.chapter_id === 50011) || {}).star;
  check(aStars === 3, "ChapterInfo của A ghi ải 1 đã 3 sao");

  // the write is async: wait until Postgres has A's new numbers, then look at B and C
  const persisted = await waitFor(async () => {
    const s = await charState(A.id);
    return s && Number(s.gold) === aGold && Number(s.stone) === aStone;
  });
  check(persisted, "state của A đã ghi vào Postgres sau các lệnh (không chặn reply)");
  const s1 = await Promise.all([charState(B.id), charState(C.id)]);
  check(signature(s1[0]) === sig0[1] && signature(s1[1]) === sig0[2],
    "B và C giữ nguyên trạng thái khởi đầu (A chơi không lây)"
    + (signature(s1[0]) === sig0[1] && signature(s1[1]) === sig0[2] ? "" : " — B: " + sigDiff(sig0[1], signature(s1[0])) + " · C: " + sigDiff(sig0[2], signature(s1[1]))));
  const aState = await charState(A.id);
  check(signature(aState) !== sig0[0], "state của A khác lúc đầu (tiến độ đã đổi)");

  // A's commands must not touch B's live state (nobody else's character can be changed silently);
  // and whatever B sees live has to be exactly what B gets after the restart.
  const bLive1 = await liveState(B.sock);
  check(JSON.stringify(bLive1) === JSON.stringify(bLive0),
    "lệnh của A không đổi state của B (B online suốt, mọi thay đổi của B phải là của B)");

  // ---------- 3. restart the mock (real /__shutdown + new process), log in again ----------
  const aStateBefore = aState;
  const stopped = await stopMock();
  check(stopped, "mock dừng thật bằng GET /__shutdown trên cổng " + PORT + " (sau khi mọi reply đã trả)");
  startMock(false);   // no MOCK_RESET: the next login must read Postgres
  check(await waitReady(), "mock khởi động lại (tiến trình mới, DB không reset) trên cổng " + PORT);

  // A session lives in the server's RAM, so only a really new process rejects the old one: this is
  // the proof that the restart above is not a fake one inside the same process.
  const stale = await connect();
  const staleLogin = await stale.ask("Login", [accs[0][0], accs[0][1], 1]);
  check(staleLogin.error && staleLogin.error.code === 6, "session của tiến trình cũ bị từ chối → đúng là restart thật");
  stale.ws.close();

  const again = await auth("signin", [names[0], pw]);   // the client logs in through /auth again
  check(again && again.length === 2, "đăng nhập lại qua /auth (signin) như client thật");
  const a2 = await connect();
  const l2 = await a2.ask("Login", [again[0], again[1], 1]);
  check(l2.data && l2.data.player_id === A.id, "Login trả lại đúng nhân vật cũ (" + A.id + ")");

  const info2 = (await a2.ask("PlayerInfo", [])).data;
  check(Number(info2.player_attr.gold) === aGold && Number(info2.player_attr.stone) === aStone,
    "vàng/kim cương giữ nguyên sau restart (" + aGold + "/" + aStone + ")");
  check(Number(info2.player_attr.team_lv) === aLv && Number(info2.player_attr.sp) === aSp,
    "cấp đội/thể lực giữ nguyên sau restart (cấp " + aLv + ", thể lực " + aSp + ")");
  const bag2 = (await a2.ask("BagInfo", [])).data;
  check(JSON.stringify(bag2) === JSON.stringify(aBag), "túi giữ nguyên sau restart (vật phẩm + ninja tool)");
  const guide2 = (await a2.ask("GetLastGuide", [])).data.lastGuideId;
  check(guide2 === aGuide && guide2 === 6,
    "bước tutorial giữ nguyên sau restart (" + guide2 + ") → client không diễn lại intro/tutorial");
  const chapters2 = (await a2.ask("ChapterInfo", [])).data.chapters["1"] || [];
  const stars2 = (chapters2.find((c) => c.chapter_id === 50011) || {}).star;
  check(stars2 === 3, "tiến độ ải 1 (3 sao) giữ nguyên sau restart");
  const dbAfterRestart = await charState(A.id);
  check(signature(dbAfterRestart) === signature(aStateBefore), "DB của A không đổi qua restart");

  // B logs in again through /auth + Login: everything B saw live must still be there (this is the
  // check that catches a change made by ANOTHER player without persisting the receiving character).
  const againB = await auth("signin", [names[1], pw]);
  const b2 = await connect();
  const lb = await b2.ask("Login", [againB[0], againB[1], 1]);
  check(lb.data && lb.data.player_id === B.id, "B đăng nhập lại được đúng nhân vật sau restart");
  const bLive2 = await liveState(b2);
  const bDiff = diffPaths(bLive1, bLive2);
  check(bDiff.length === 0,
    "B thấy y nguyên sau restart (so với lúc đang online) — thay đổi của B không bị mất" +
    (bDiff.length ? " — khác: " + bDiff.join(" | ") : ""));

  // ---------- 4. ledger ----------
  const rows = await ledgerRows(A.id);
  const cmds = new Set(rows.map((x) => x.cmd));
  check(rows.length > 0, "ledger có dòng cho các lệnh đã đổi state (" + rows.length + " dòng)");
  check(cmds.has("SetLastGuide") && cmds.has("BuyBox") && !cmds.has("PlayerInfo") && !cmds.has("BagInfo"),
    "ledger chỉ ghi lệnh thay đổi (" + Array.from(cmds).join(", ") + ")");
  const goldRows = rows.filter((x) => x.kind === "gold");
  check(goldRows.some((x) => Number(x.delta) === -10000 && Number(x.after) === Number(x.before) - 10000),
    "ledger ghi đúng lần mua rương vàng (gold -10000, before/after khớp)");
  const stoneRows = rows.filter((x) => x.kind === "stone");
  check(stoneRows.some((x) => Number(x.delta) === -200), "ledger ghi đúng lần mua rương kim cương (stone -200)");
  check(rows.every((x) => Number(x.delta) === Number(x.after) - Number(x.before)),
    "mọi dòng ledger có delta = after - before");

  // sum of deltas per kind == final - initial, per kind that starts from a known value
  const init = s0[0];
  const finalState = dbAfterRestart;
  const byKind = {};
  for (const x of rows) byKind[x.kind] = (byKind[x.kind] || 0) + Number(x.delta);
  check(byKind.gold === Number(finalState.gold) - Number(init.gold),
    "tổng delta vàng = số dư cuối - đầu (" + byKind.gold + ")");
  check(byKind.stone === Number(finalState.stone) - Number(init.stone),
    "tổng delta kim cương = số dư cuối - đầu (" + byKind.stone + ")");
  const sums = Object.entries(byKind);
  check(sums.length > 0, "ledger có nhiều loại: " + sums.map(([k, v]) => k + "=" + v).join(", "));

  // a command that answers with an error writes nothing
  const before = rows.length;
  r = await a2.ask("BuyGoods2", [12001]);       // "chưa model" -> error, không mất kim cương
  check(r.error, "lệnh lỗi trả pkg.error (BuyGoods2 12001)");
  await sleep(600);
  const after = (await ledgerRows(A.id)).length;
  check(after === before, "lệnh trả lỗi không ghi gì vào ledger (" + before + " → " + after + " dòng)");

  // ---------- 5. two sockets of the same character are ONE state (no lost updates) ----------
  const againA = await auth("signin", [names[0], pw]);
  const dup = await connect();
  const ld = await dup.ask("Login", [againA[0], againA[1], 1]);
  check(ld.data && ld.data.player_id === A.id, "socket thứ hai của cùng tài khoản vào đúng nhân vật");
  const goldMain = Number((await a2.ask("PlayerInfo", [])).data.player_attr.gold);
  check(Number((await dup.ask("PlayerInfo", [])).data.player_attr.gold) === goldMain,
    "hai socket cùng nhân vật thấy cùng một state");
  await dup.ask("BuyBox", [1, 1]);
  const goldSeen = Number((await a2.ask("PlayerInfo", [])).data.player_attr.gold);
  check(goldSeen !== goldMain, "mua ở socket thứ hai thì socket thứ nhất thấy ngay (một nguồn state)");
  dup.ws.close();
  await sleep(300);

  // ---------- 6. long params stay valid jsonb (a truncated string would break the whole write) ----------
  const longJson = persist.paramsJson(["x".repeat(5000)], 1000);
  let parses = true;
  try { JSON.parse(longJson); } catch (e) { parses = false; }
  check(parses && longJson.length <= 1000,
    "params dài được cắt thành JSON hợp lệ (cột jsonb ledger/error_log không làm hỏng transaction)");
  check(persist.paramsJson([1, 2]) === "[1,2]" && persist.paramsJson(undefined) === "null",
    "params ngắn giữ nguyên, params undefined thành null");

  // ---------- 7. a change made by ANOTHER character is persisted (mail/gift/arena settlement) ----------
  // No handler writes another character's state today (see the report), so the mechanism the future
  // ones must use is tested directly: persist.editOther() changes the receiving character and writes
  // it — row + ledger — even though the command belongs to somebody else.
  const stB = (await characters.getOrCreate(accs[1][0], 1, names[1])).state;
  state.registerOnline(stB);
  persist.track(stB);
  const bGoldDb = Number((await charState(stB.player.id)).gold);
  const gift = persist.editOther(stB.player.id, "TestGift", { from: A.id }, (st) => {
    st.attr.gold += 1234;
    return st.attr.gold;
  });
  check(gift === bGoldDb + 1234, "editOther() đổi state của nhân vật nhận (B +1234 vàng)");
  await persist.idle();
  const bAfterGift = await charState(stB.player.id);
  check(Number(bAfterGift.gold) === bGoldDb + 1234, "editOther() ghi ngay vào Postgres cho B");
  const giftRows = (await ledgerRows(stB.player.id)).filter((x) => x.cmd === "TestGift");
  check(giftRows.length === 1 && giftRows[0].kind === "gold" && Number(giftRows[0].delta) === 1234 &&
    Number(giftRows[0].before) === bGoldDb && Number(giftRows[0].after) === bGoldDb + 1234,
    "ledger có dòng TestGift gold +1234 (before/after đúng) cho nhân vật nhận");
  check(persist.editOther(987654321, "TestGift", {}, () => 1) === null,
    "editOther() trả null khi nhân vật không online (không có state trong RAM để đổi)");

  // Two gifts in a row before the first write finished must not be counted twice in the ledger
  // (the "before" of the second one is the queued after-state, not the older saved one).
  const bGold2 = Number((await charState(stB.player.id)).gold);
  const rowsBefore = (await ledgerRows(stB.player.id)).length;
  state.registerOnline(stB);
  persist.track(stB);
  persist.editOther(stB.player.id, "TestGift", {}, (st) => { st.attr.gold += 10; return st.attr.gold; });
  persist.editOther(stB.player.id, "TestGift", {}, (st) => { st.attr.gold += 20; return st.attr.gold; });
  await persist.idle();
  const burstRows = (await ledgerRows(stB.player.id)).slice(rowsBefore).filter((x) => x.cmd === "TestGift");
  const burstSum = burstRows.reduce((a, x) => a + Number(x.delta), 0);
  const bGold3 = Number((await charState(stB.player.id)).gold);
  check(burstRows.length === 2 && burstSum === 30 && bGold3 === bGold2 + 30,
    "2 lần editOther dồn dập → 2 dòng ledger, tổng +30, số dư +30 (không ghi trùng)");
  state.releaseOnline(stB);
  persist.untrack(stB);
  state.releaseOnline(stB);
  persist.untrack(stB);

  // ---------- cleanup ----------
  a2.ws.close();
  socks.forEach((s) => s.ws.close());
  await pool.end();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
