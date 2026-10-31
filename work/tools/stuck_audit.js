// T3q2 audit — "kẹt / đứng im" (stuck / frozen) bug class, checked for EVERY command at once.
// A screen freezes for one of three reasons; this file checks all three against the client source
// and the running mock:
//   1. the client sends a command the mock has no handler for (reply {} -> the listener returns
//      silently: button pressed, nothing happens);
//   2. a Before*/After* pair is incomplete (the battle is fought but its result command is missing
//      or the other half has no handler, so the fight never settles);
//   3. a request never answers, answers twice, or a listener adds the loading layer in a file that
//      can never remove it (the layer swallows touches -> hard freeze).
// Usage: node stuck_audit.js [--no-ws]   (exit 0 = PASS)
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const CLIENT = path.join(HERE, "../client/src");
const SERVER = path.join(HERE, "../server");

// Client commands with no handler on purpose. Each needs a reason (a self-selected list without a
// reason is how bugs get through — see work/tools/dsh/LESSONS.md).
const NO_HANDLER_OK = {
  Login: "index.js xử lý riêng (session -> nhân vật Postgres), không nằm trong bảng handler",
  LimitedArenaInfo: "màn Đấu trường giới hạn chỉ mở lại sau replay (MainScene.js:1416), không có lối vào từ UI",
  LimitedArenaOpponents: "như LimitedArenaInfo",
  LimitedArenaLineup: "như LimitedArenaInfo",
  LimitedArenaFight: "như LimitedArenaInfo",
  LimitedArenaBuyFights: "như LimitedArenaInfo",
  LimitedArenaClearCD: "như LimitedArenaInfo",
  LimitedArenaRank: "như LimitedArenaInfo",
  LimitedArenaHistory: "như LimitedArenaInfo",
  ArenaFightReport: "client chỉ báo kết quả (FightScene.js:887); server không giữ trạng thái, reply {} không chặn gì",
  LsvChatReplay: "phát lại đoạn chat = dữ liệu ghi âm, mock không có; client không chờ",
  SetCsGroupFightStatus: "đấu bang liên server đã đóng (CrossServerStatus enabled:false)",
  GMSendCrossGroupFightSeasonRankAward: "lệnh GM liên server, đã đóng",
};

function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");
}

function clientFiles() {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".js")) out.push(p);
    }
  })(CLIENT);
  return out;
}

const fails = [];
const fail = (msg) => { fails.push(msg); console.log("FAIL  " + msg); };

// ---------- 1 + 2: static parity, sent commands and Before*/After* pairs ----------
const cmdMap = {};
for (const line of fs.readFileSync(path.join(CLIENT, "mainCtrl/Command.js"), "utf8").split("\n")) {
  const m = line.match(/^\s*(\w+)\s*:\s*"(\w+)"/);
  if (m) cmdMap[m[1]] = m[2];
}
const files = clientFiles();
const sent = {};      // command -> [files]
const listen = {};    // command -> [files]
for (const p of files) {
  const src = stripComments(fs.readFileSync(p, "utf8"));
  const rel = path.relative(CLIENT, p);
  const add = (map, n) => { (map[n] = map[n] || []).push(rel); };
  for (const m of src.matchAll(/sendPackage\(\s*SVRCMD\.(\w+)/g)) if (cmdMap[m[1]]) add(sent, cmdMap[m[1]]);
  for (const m of src.matchAll(/sendPackage\(\s*"(\w+)"/g)) add(sent, m[1]);
  for (const m of src.matchAll(/\brequest\(\s*['"](\w+)['"]/g)) add(sent, m[1]);
  for (const m of src.matchAll(/addListener\(\s*SVRCMD\.(\w+)/g)) if (cmdMap[m[1]]) add(listen, cmdMap[m[1]]);
}

const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

const sentNames = Object.keys(sent).sort();
const missing = sentNames.filter((n) => !handlers[n]);
console.log("client sends " + sentNames.length + " lệnh; mock có " + Object.keys(handlers).length + " handler");
for (const n of missing) {
  if (NO_HANDLER_OK[n]) console.log("SKIP  " + n + " — " + NO_HANDLER_OK[n]);
  else fail(n + " — client gửi mà mock không có handler (" + sent[n].join(",") + ") -> reply {} = nút không ăn");
}
for (const n of Object.keys(NO_HANDLER_OK)) if (!missing.includes(n)) fail(n + " — có trong allowlist nhưng KHÔNG còn thiếu handler (dọn allowlist)");

// Before*/After* pairs the client actually uses: both halves must exist and be a real handler.
// The send can go through a variable (EmbattlePanel.js:536 svrcmd_str = SVRCMD.BeforeFight), so the
// constant name is enough to count as "the client starts this battle".
const named = {};   // constant name -> true, for every SVRCMD.<X> mentioned in the client
for (const p of files) {
  for (const m of stripComments(fs.readFileSync(p, "utf8")).matchAll(/SVRCMD\.(\w+)/g)) named[m[1]] = true;
}
// The After command the client really sends can differ from the Before name: a special chapter
// (trials 55001 / beast 55051) is opened with BeforeSpecialFight but settled with AfterFight, chosen
// by the view the fight came from (FightScene.js:761-811). tests/t3q2_fight_session.js checks that
// such a sign settles; the pair table below must know the alias so both halves are covered.
const PAIR_ALIAS = { BeforeSpecialFight: "AfterFight" };
const pairs = [];
for (const n of sentNames.concat(Object.keys(named).map((k) => cmdMap[k] || k))) {
  if (!/^Before/.test(n)) continue;
  const after = PAIR_ALIAS[n] || n.replace(/^Before/, "After");
  if (!listen[after] && !sent[after] && !named[after]) continue; // not a fight pair (e.g. BeforeMap is an engine hook)
  if (pairs.some((p) => p[0] === n)) continue;
  pairs.push([n, after]);
}
for (const [b, a] of pairs) {
  if (!handlers[b]) fail(b + " — thiếu handler Before (client gửi: " + sent[b].join(",") + ")");
  if (!handlers[a]) fail(a + " — thiếu handler After, trận không kết thúc được (" + (sent[b] || []).join(",") + ")");
}
console.log("cặp Before*/After* client dùng: " + pairs.map((p) => p[0].replace(/^Before/, "")).join(", "));

// Every Before* declared in the server must have its After* (an issued sign nobody settles = a
// battle scene that can never close).
const serverBefores = Object.keys(handlers).filter((n) => /^Before\w*Fight$/.test(n) || n === "BeforePlunderTreasure");
for (const b of serverBefores) {
  const a = b.replace(/^Before/, "After");
  if (!handlers[a]) fail(a + " — server ký phiên ở " + b + " nhưng không có lệnh kết thúc");
}

// ---------- 3: a file that adds the loading layer must be able to remove it ----------
// A file may hand the layer to another file (add before starting a flow whose reply clears it); the
// handoff is only accepted when the named remover exists and really calls Loading.remove.
const LOADING_HANDOFF = {
  "modules/guide/NewChapter.js": ["modules/login/LoginLogic.js", "bỏ qua phim mở đầu -> LoginLogic.initPlayerStart()"],
  "modules/guide/NewbieGuide.js": ["modules/login/LoginLogic.js", "hết đoạn phim hướng dẫn -> LoginLogic.initPlayerStart()"],
  "modules/treasureBox/TreasurePopup.js": ["modules/treasureBox/TreasureBoxView.js", "mua lại -> BuyBox, listener TreasureBoxView.js:179 xoá loading"],
};
let addOnly = 0;
for (const p of files) {
  const src = stripComments(fs.readFileSync(p, "utf8"));
  const adds = (src.match(/Loading\.add\(/g) || []).length;
  const rems = (src.match(/Loading\.remove\(/g) || []).length;
  if (!adds || rems) continue;
  const rel = path.relative(CLIENT, p);
  const hand = LOADING_HANDOFF[rel];
  if (!hand) { addOnly++; fail(rel + " — " + adds + " lần Loading.add, không có Loading.remove nào (lớp loading nuốt touch)"); continue; }
  const remover = path.join(CLIENT, hand[0]);
  if (!fs.existsSync(remover) || !/Loading\.remove\(/.test(fs.readFileSync(remover, "utf8"))) {
    addOnly++; fail(rel + " — chuyển loading cho " + hand[0] + " nhưng file đó không xoá loading (" + hand[1] + ")");
  } else {
    console.log("HANDOFF " + rel + " -> " + hand[0] + " (" + hand[1] + ")");
  }
}
for (const rel of Object.keys(LOADING_HANDOFF)) {
  const p = path.join(CLIENT, rel);
  const src = fs.existsSync(p) ? stripComments(fs.readFileSync(p, "utf8")) : "";
  if (/(Loading\.remove\()/.test(src)) fail(rel + " — đã có Loading.remove, bỏ khỏi LOADING_HANDOFF");
}
console.log("file có Loading.add mà không ai xoá loading: " + addOnly);

// ---------- 4: every command answers exactly once (runtime, needs the mock) ----------
if (!process.argv.includes("--no-ws")) {
  const WebSocket = require(path.join(SERVER, "node_modules/ws"));
  const URL = process.env.MOCK_URL || "ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc";
  const ws = new WebSocket(URL);
  let pending = null, extra = 0, lastReply = null;
  ws.on("message", (m) => {
    let pkg;
    try { pkg = JSON.parse(m.toString()); } catch (e) { return; }
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].includes(pkg.func_name)) return;
    if (pending) { const f = pending; pending = null; f(pkg); return; }
    // A reply with no request waiting is either a duplicate answer or an unsolicited push.
    if (lastReply && pkg.func_name === lastReply) extra++;
  });
  const ask = (fn, params) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 2500);
    pending = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params: params === undefined ? [] : params }));
  });
  ws.on("error", (e) => fail("không kết nối được mock: " + e.message));
  const ready = new Promise((res) => ws.on("open", () => res(true)));
  (async () => {
    if (!(await Promise.race([ready, new Promise((r) => setTimeout(() => r(false), 5000))]))) {
      fail("mock không phản hồi ở " + URL + " — bỏ phần kiểm reply (chạy với mock đang bật)");
    } else {
      let bad = 0;
      for (const n of sentNames) {
        const r = await ask(n, []);
        if (r && r.timeout) { bad++; fail(n + " — không có reply trong 2,5 s (client chờ mãi)"); continue; }
        lastReply = n;
        await new Promise((res) => setTimeout(res, 60));
      }
      console.log("reply đúng 1 lần: " + (sentNames.length - bad) + "/" + sentNames.length + " lệnh");
      if (extra) fail(extra + " reply trùng lặp (client nhận 2 lần cho 1 lệnh)");
      console.log("reply trùng lặp: " + extra);
      ws.close();
    }
    console.log("");
    console.log("stuck_audit: " + (fails.length ? fails.length + " vấn đề" : "PASS"));
    if (fails.length) console.log("FAIL chi tiết:\n- " + fails.join("\n- "));
    process.exit(fails.length ? 1 : 0);
  })().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
} else {
  console.log("");
  console.log("stuck_audit: " + (fails.length ? fails.length + " vấn đề" : "PASS"));
  if (fails.length) console.log("FAIL chi tiết:\n- " + fails.join("\n- "));
  process.exit(fails.length ? 1 : 0);
}
