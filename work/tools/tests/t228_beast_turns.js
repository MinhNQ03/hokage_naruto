// J228 — beast chapter turns, through the same WebSocket client as the game tools.
// Run: PGDATABASE=ninja_test MOCK_PORT=53768 node work/tools/tests/t228_beast_turns.js
// --base-only runs the assertions against pinned 9d6cdf23 and MUST exit 1 (negative control).
// Only child mocks are started/stopped; each run owns a PORTS.schema and a *_test database, and builds
// its own mock on PORTS.mockPort(228) — MOCK_PORT belongs to the regress mock, so using it here clashed
// (EADDRINUSE) whenever the whole regress ran.
// Sources: TrainChooseView.js:54-69,95-99,180,220-227 (family count, multiplier, VIP 11 CD bypass);
// ConfigData.chapter difficult=8 (5505..5509, seven levels, 2/day and 600s).
// UNCONFIRMED RULE: losing consumes a turn and starts CD. Preserve current server behavior;
// the client/config do not independently establish the lose policy. No stamina rule is invented.
// The test-only preload supplies a controllable Date clock, then /__tick runs normal due jobs.
// Base modules come verbatim from git show into that preload; production files stay untouched.
"use strict";
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { spawn, execFileSync } = require("child_process");
const PORTS = require("../ports");
const WSC = require("../ws_client");
const { Client } = require("../../server/node_modules/pg");
const { cfg } = require("../../server/db/config");
const CONFIG = require("../../decoded/res_vn/res/ConfigData.json");
const REPO = path.resolve(__dirname, "../../..");
const SERVER = path.join(REPO, "work/server");
const BASE = "9d6cdf23";
const PORT = PORTS.mockPort(228, "T228_MOCK_PORT");
const DB = PORTS.testDatabase();
const FAMILIES = [5505, 5506, 5507, 5508, 5509];
const START = Math.floor(Date.parse("2030-01-06T05:00:00Z") / 1000); // Sunday noon VN, all families open.
const BASE_FILES = ["special_fight.js", "chapter_count.js", "handlers/z_seed_fight.js",
  "handlers/zzz_fight_count.js", "handlers/zz_events.js", "handlers/g2.js"];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const D = (r) => r && r.data || {};
const code = (r) => Number(r && r.error && r.error.code) || 0;
const chapter = (id) => CONFIG.chapter.find((r) => Number(r.id) === id);
const stages = (family) => CONFIG.chapter.filter((r) => Number(r.difficult) === 8 && Math.floor(Number(r.id) / 10) === family)
  .sort((a, b) => Number(a.id) - Number(b.id));

async function freePort() {
  await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(PORT, "127.0.0.1", () => s.close(resolve));
  });
}
async function sql(schema, text, params) {
  const c = new Client({ host: cfg.PGHOST || "127.0.0.1", port: Number(cfg.PGPORT) || 5432,
    user: cfg.PGUSER, password: cfg.PGPASSWORD, database: DB,
    options: "-c search_path=" + schema + ",public" });
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
function preload(root, old) {
  const sources = {};
  if (old) for (const rel of BASE_FILES) {
    sources[path.join(SERVER, rel)] = execFileSync("git", ["show", BASE + ":work/server/" + rel],
      { cwd: REPO, encoding: "utf8" });
  }
  const clock = path.join(root, "clock");
  fs.writeFileSync(clock, String(START));
  const filename = path.join(root, "preload.cjs");
  fs.writeFileSync(filename, `"use strict";
const fs = require("fs"), Module = require("module");
const RealDate = Date;
const now = () => Number(fs.readFileSync(${JSON.stringify(clock)}, "utf8")) * 1000;
class TestDate extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now()])); }
  static now() { return now(); }
}
global.Date = TestDate;
const sources = ${JSON.stringify(sources)};
const loadJS = Module._extensions[".js"];
Module._extensions[".js"] = function(mod, file) {
  if (Object.prototype.hasOwnProperty.call(sources, file)) return mod._compile(sources[file], file);
  return loadJS(mod, file);
};
`);
  return { filename, clock };
}
// Execute the real view methods with small Cocos boundary stubs: this is a behavior check,
// not a second implementation of the counter/rendering logic, and requires no browser.
function clientChecks(old, check) {
  const rel = "work/client/src/modules/train/TrainChooseView.js";
  const source = old ? execFileSync("git", ["show", BASE + ":" + rel], { cwd: REPO, encoding: "utf8" })
    : fs.readFileSync(path.join(REPO, rel), "utf8");
  let clock = START, built = 0, opened = 0;
  const nodes = [], scheduled = new Set();
  const node = () => ({ visible: true, removed: false, width: 140, children: [],
    setString(s) { this.text = s; }, setVisible(v) { this.visible = v; },
    removeFromParent() { this.removed = true; }, addChild(n) { this.children.push(n); },
    setAnchorPoint() {}, setDirection() {}, setSize() {}, setInnerContainerSize() {}, setPosition() {} });
  const context = { BaseLayer: { extend: (methods) => methods },
    cc: { formatStr: (s, n) => s.replace("%d", n), p: () => ({}), size: () => ({}) },
    ccui: { ScrollView: { create: node, DIR_VERTICAL: 1 } }, WINSIZE: { width: 960, height: 640 },
    gamePlayer: { vip_lv: 0, team_lv: 125 }, Cache: { getServerTime: () => clock * 1000 },
    Config: { chapter: Object.fromEntries(stages(5505).map((r) => [r.id, r])) },
    LANSTR: { TrainChooseView_shengyu: "remaining %d", TrainChooseView_next: "next ",
      TrainChooseView_countyiyongwan: "used up", TrainChooseView_cdtime: "cooldown" },
    NumUnit: { initLabel: (...args) => { const n = node(); n.text = args[4]; nodes.push(n); return n; }, prompts() {} },
    TrainChooseItem: function () { built++; return node(); }, FightGoView: function () { opened++; return node(); } };
  require("vm").runInNewContext(source, context, { filename: rel });
  const view = Object.assign(Object.create(context.TrainChooseView), { _size: { width: 960, height: 640 },
    _bg: { width: 800 }, _id: 55051, _train_id: 55050, _count: 1, _multiple: 1,
    _justTime: START - 10, _time: 10, addChild() {},
    schedule(fn) { scheduled.add(fn); }, unschedule(fn) { scheduled.delete(fn); } });
  for (let i = 0; i < 3; i++) view.init_bg();
  check(built === 7, "client repeated init_bg keeps exactly seven chapter buttons", "built=" + built);
  check(nodes.filter((n) => !n.removed).length === 2 && scheduled.size === 1,
    "client refresh keeps one prompt, one cooldown label and one timer");
  check(view._per_day_count === 1, "client renders remaining count from family state");
  clock = view._justTime + Number(chapter(55051).cd_time);
  view.onCountdown();
  check(view._gap_time === 0 && !view._timeTxt.visible && scheduled.size === 0,
    "client cooldown hides and unschedules exactly at expiry");
  view.toTrainFightGo(55051);
  check(opened === 1, "client expired cooldown permits chapter entry");
  context.gamePlayer.vip_lv = 11;
  view._time = 0;
  view.init_bg();
  check(view._gap_time === 0 && !view._timeTxt && scheduled.size === 0,
    "client VIP 11 refresh clears old cooldown display and gate");
  view._count = 2;
  view.init_bg();
  check(view._per_day_count === 0 && view._prompt.text === "used up", "client exhausted counter renders used-up message");
}

async function runSuite(old) {
  const label = old ? "base " + BASE : "current";
  const schema = PORTS.schema("t228_" + (old ? "base" : "current") + "_" + process.pid);
  assert(/^[a-z_][a-z0-9_]*$/.test(schema), "safe isolated schema");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "t228-beast-"));
  const hook = preload(root, old);
  const url = "http://127.0.0.1:" + PORT;
  const env = Object.assign({}, process.env, { PGDATABASE: DB, PGOPTIONS: "-c search_path=" + schema + ",public",
    MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "", MOCK_ADMIN: "", TZ: "Asia/Ho_Chi_Minh" });
  const failures = [];
  let checks = 0, child = null, now = START, closed = false;
  const sockets = new Set();
  let logs = "";
  const check = (ok, name, detail) => {
    checks++;
    if (!ok) { failures.push(name); console.log("FAIL [" + label + "] " + name + (detail ? " — " + detail : "")); }
  };
  const ask = async (c, fn, params) => {
    const r = await c.ask(fn, params || []);
    if (r.timeout) throw new Error("RPC timeout: " + fn);
    return r;
  };
  const daily = async (c) => {
    const r = await ask(c, "DailyInfo");
    check(!r.error && D(r).dailyCount && typeof D(r).dailyCount === "object", "DailyInfo readable");
    return D(r).dailyCount || {};
  };
  const multi = async (c) => {
    const r = await ask(c, "GetChapterPerDayCountMulti", [8]);
    check(!r.error && D(r).multi === 0, "GetChapterPerDayCountMulti([8]) = 0", JSON.stringify(r));
    return Number(D(r).multi) || 0;
  };
  const count = async (c, id) => {
    const r = await ask(c, "ChapterCountInfo", [id, 8]);
    check(!r.error && Number.isFinite(D(r).todayCount), "ChapterCountInfo readable " + id);
    return D(r).todayCount;
  };
  const tick = async (seconds) => {
    now += seconds;
    fs.writeFileSync(hook.clock, String(now));
    const r = await fetch(url + "/__tick?now=" + now);
    assert(r.ok, "/__tick HTTP " + r.status);
    assert.strictEqual((await r.json()).now, now);
  };
  const pair = (d, f) => [d["CHAPTER_DIFFICULT_" + f], d["SPECIAL_CHAPTER_TIME_" + f]];
  const before = (c, id) => ask(c, "BeforeSpecialFight", [id, 8, "10070"]);
  const finish = (c, sign, win) => ask(c, "AfterSpecialFight", [sign, win ? 1 : 0, win ? 3 : 0]);
  const offline = async (a) => {
    if (!a.c) return;
    a.c.close(); sockets.delete(a.c); a.c = null;
    for (let i = 0; i < 100; i++) {
      const rows = await sql(schema, "SELECT online_at FROM characters WHERE id=$1", [a.id]);
      if (rows[0] && rows[0].online_at === null) return;
      await sleep(50);
    }
    throw new Error("character did not go offline: " + a.id);
  };
  const login = async (a) => {
    a.c = await WSC.connect(PORT); sockets.add(a.c);
    const r = await ask(a.c, "Login", [a.account, a.key, 1]);
    assert(!r.error && Number(D(r).player_id) > 0, "Login: " + JSON.stringify(r));
    a.id = Number(D(r).player_id);
    await ask(a.c, "PlayerInfo");
    return a;
  };
  const account = async (tag, vip, special, legacy) => {
    const user = "t228_" + tag + "_" + process.pid + "_" + Math.random().toString(36).slice(2, 7);
    const reg = await (await fetch(url + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, "t228_password"]) })).json();
    assert(reg && reg[0], "signup: " + JSON.stringify(reg));
    const a = await login({ account: Number(reg[0]), key: reg[1] });
    await offline(a);
    // Offline fixtures retain all other persisted state (including initialized daily reset marker).
    const rows = await sql(schema, "SELECT data FROM characters WHERE id=$1", [a.id]);
    const data = rows[0].data;
    data.misc = data.misc || {};
    data.misc.specialFight = special || {};
    if (legacy) data.misc.chapterCount = legacy;
    else delete data.misc.chapterCount;
    await sql(schema, "UPDATE characters SET level=125, vip_lv=$2, sp=100000, data=$3::jsonb WHERE id=$1",
      [a.id, vip || 0, JSON.stringify(data)]);
    return login(a);
  };
  try {
    await freePort();
    await sql(schema, "CREATE SCHEMA " + schema);
    execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env, encoding: "utf8", timeout: 180000 });
    child = spawn(process.execPath, ["--require", hook.filename, path.join(SERVER, "index.js")],
      { cwd: SERVER, env, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.on("data", (s) => { logs = (logs + s).slice(-12000); });
    child.stderr.on("data", (s) => { logs = (logs + s).slice(-12000); });
    child.once("exit", () => { closed = true; });
    for (let i = 0; i < 200; i++) {
      if (closed) throw new Error("mock exited before ready: " + logs);
      try {
        const r = await fetch(url + "/auth?api=get_server_list", { method: "POST", body: "[]" });
        if (r.ok) break;
      } catch (e) { if (i === 199) throw new Error("mock startup: " + logs); }
      await sleep(100);
    }
    console.log("RUN [" + label + "] port=" + PORT + " db=" + DB + " schema=" + schema);
    clientChecks(old, check);
    for (const f of FAMILIES) check(stages(f).length === 7, "config family " + f + " has seven levels");

    // Fixed repro: read both client inputs before, during and after loss + win of chapter 55051.
    const a = await account("settle", 0);
    let d = await daily(a.c);
    for (const f of FAMILIES) check(pair(d, f).every((n) => n === 0), "fresh family keys " + f, JSON.stringify(pair(d, f)));
    await multi(a.c);
    for (const win of [false, true]) {
      const used = 0; // T229: thua KHÔNG mất lượt ⇒ trước trận thắng vẫn 0
      const inc = win ? 1 : 0;
      const d0 = await daily(a.c), m0 = await multi(a.c);
      const b = await before(a.c, 55051);
      check(!b.error && !!D(b).sign, "55051 " + (win ? "win" : "lose") + " BeforeSpecialFight", JSON.stringify(b.error));
      const during = await daily(a.c);
      check(JSON.stringify(pair(during, 5505)) === JSON.stringify(pair(d0, 5505)), "BeforeSpecialFight does not charge");
      const began = now;
      await tick(17);
      if (D(b).sign) {
        // Beast view settles via AfterFight (FightScene.js:818); other cases retain alias coverage.
        const r = await ask(a.c, "AfterFight", [D(b).sign, win ? 1 : 0, win ? 3 : 0]);
        check(!r.error, "55051 " + (win ? "win" : "lose") + " settles via AfterFight", JSON.stringify(r.error));
      }
      d = await daily(a.c);
      const m1 = await multi(a.c);
      check(d.CHAPTER_DIFFICULT_5505 === used + inc, "55051 " + (win ? "win: daily count +1" : "lose (T229): daily count unchanged"),
        JSON.stringify(pair(d, 5505)));
      check(win ? (d.SPECIAL_CHAPTER_TIME_5505 === now && d.SPECIAL_CHAPTER_TIME_5505 > began) : d.SPECIAL_CHAPTER_TIME_5505 === d0.SPECIAL_CHAPTER_TIME_5505,
        "55051 timestamp is fight end, not Before", "got=" + d.SPECIAL_CHAPTER_TIME_5505 + " end=" + now);
      const limit = Number(chapter(55051).per_day_count) * (m1 + 1);
      check(m0 === m1 && limit - d.CHAPTER_DIFFICULT_5505 === limit - used - inc,
        "55051 remaining client turns " + (limit - used) + " -> " + (limit - used - inc));
      check(await count(a.c, 55057) === used + inc, "ChapterCountInfo shares 55051 count across levels");
      const frozen = JSON.stringify(pair(d, 5505));
      await tick(23);
      for (let i = 0; i < 3; i++) {
        check(JSON.stringify(pair(await daily(a.c), 5505)) === frozen, "repeated DailyInfo preserves count and timestamp");
        await multi(a.c);
      }
      if (!win) {
        const blocked = await before(a.c, 55052);
        check(!blocked.error && !!D(blocked).sign, "T229: loss does NOT start cooldown (55052 vào được ngay)", JSON.stringify(blocked.error));
        await tick(Number(chapter(55051).cd_time) - 23);
      }
    }
    await offline(a);
    await login(a);
    d = await daily(a.c);
    check(d.CHAPTER_DIFFICULT_5505 === 1 && await count(a.c, 55051) === 1, "settled turns survive relogin (thua không tính ⇒ 1)");
    await offline(a);

    // Every level reads one family count and is subject to the same CD and daily limit.
    for (const f of FAMILIES) {
      const c = await account("f" + f, 0, { [f]: { count: 1, at: now } });
      const ids = stages(f).map((r) => Number(r.id));
      let allCounts = true, allCd = true;
      for (const id of ids) {
        if (await count(c.c, id) !== 1) allCounts = false;
        if (code(await before(c.c, id)) !== 17002) allCd = false;
      }
      check(allCounts, "family " + f + " all seven ChapterCountInfo share count=1");
      check(allCd, "family " + f + " all seven levels share 600s cooldown");
      d = await daily(c.c);
      check(FAMILIES.filter((x) => x !== f).every((x) => pair(d, x).every((n) => n === 0)), "family " + f + " leaves other families untouched");
      await tick(599);
      check(code(await before(c.c, ids[6])) === 17002, "family " + f + " cooldown still blocks at 599s");
      await tick(1);
      let firstSign = null, expiry = true;
      for (const id of ids) {
        const r = await before(c.c, id);
        if (r.error || !D(r).sign) expiry = false;
        if (D(r).sign) firstSign = D(r).sign; // each Before replaces the previous player's sign
      }
      check(expiry, "family " + f + " all seven levels enter at 600s");
      if (firstSign) check(!(await finish(c.c, firstSign, true)).error, "family " + f + " second turn settles");
      d = await daily(c.c);
      check(d["CHAPTER_DIFFICULT_" + f] === 2 && d["SPECIAL_CHAPTER_TIME_" + f] === now, "family " + f + " charges same counter and end timestamp");
      let limited = true;
      for (const id of ids) if (code(await before(c.c, id)) !== 17000 || await count(c.c, id) !== 2) limited = false;
      check(limited, "family " + f + " daily limit blocks all seven levels");
      await offline(c);
    }

    // VIP 10 remains subject to CD; VIP 11 bypasses CD while still respecting daily turns.
    for (const vip of [10, 11]) {
      const v = await account("vip" + vip, vip, { 5505: { count: 1, at: now } });
      const b = await before(v.c, 55057);
      check(vip === 10 ? code(b) === 17002 : !b.error && !!D(b).sign, "VIP " + vip + (vip === 10 ? " obeys CD" : " bypasses CD"));
      if (vip === 11 && D(b).sign) {
        await finish(v.c, D(b).sign, true);
        check(code(await before(v.c, 55051)) === 17000, "VIP 11 still respects family daily limit");
      }
      await offline(v);
    }

    // Old/malformed family records: missing count or timestamp stays numeric and does not crash.
    const l = await account("missing", 0, { 5505: {}, 5506: { count: 1 }, 5507: { at: now } });
    d = await daily(l.c);
    check(JSON.stringify(pair(d, 5505)) === "[0,0]" && JSON.stringify(pair(d, 5506)) === "[1,0]"
      && JSON.stringify(pair(d, 5507)) === JSON.stringify([0, now]), "legacy missing count/at normalized without crash");
    const lb = await before(l.c, 55051);
    check(!lb.error && !!D(lb).sign, "legacy empty family can start");
    if (D(lb).sign) await finish(l.c, D(lb).sign, true);
    d = await daily(l.c);
    check(d.CHAPTER_DIFFICULT_5505 === 1 && d.SPECIAL_CHAPTER_TIME_5505 === now, "legacy empty family can settle");
    await offline(l);

    // Legacy per-chapter rows migrate by SUM(today) and MAX(last), only when family is absent.
    const day = new Date((now + 7 * 3600 - 5 * 3600) * 1000).toISOString().slice(0, 10);
    const legacy = { day, rows: { "55051:8": { today: 1, reset: 0, last: now - 100 },
      "55057:8": { today: 1, reset: 0, last: now - 25 }, "55061:8": { today: 1, reset: 0, last: now - 10 } } };
    const m = await account("migration", 0, { 5506: { count: 1, at: now - 500 } }, legacy);
    for (let i = 0; i < 3; i++) {
      d = await daily(m.c);
      check(d.CHAPTER_DIFFICULT_5505 === 2 && d.SPECIAL_CHAPTER_TIME_5505 === now - 25,
        "legacy rows migrate sum today / max last once", JSON.stringify(pair(d, 5505)));
      check(d.CHAPTER_DIFFICULT_5506 === 1 && d.SPECIAL_CHAPTER_TIME_5506 === now - 500,
        "existing family takes precedence over legacy rows");
      check(await count(m.c, 55054) === 2, "migrated family shared by ChapterCountInfo");
    }
    check(code(await before(m.c, 55055)) === 17000, "migrated turns enforce daily cap");
    await offline(m);
    await login(m);
    d = await daily(m.c);
    check(d.CHAPTER_DIFFICULT_5505 === 2 && d.SPECIAL_CHAPTER_TIME_5505 === now - 25,
      "legacy migration remains stable after relogin");
    await offline(m);
  } finally {
    for (const c of sockets) c.close();
    if (child && !closed) {
      // Only this successfully spawned mock owns the port; no global node kill or shared restart.
      try { await fetch(url + "/__shutdown"); } catch (e) { /* child may already be exiting */ }
      if (!closed) await new Promise((resolve) => {
        const timer = setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 5000);
        child.once("exit", () => { clearTimeout(timer); resolve(); });
      });
    }
    await sql(schema, "DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    fs.rmSync(root, { recursive: true, force: true });
    if (/\[persist\].*(?:fail|error)|\[rpc\].*(?:TypeError|ReferenceError)/i.test(logs)) {
      check(false, "server has no persistence or RPC exception", logs.slice(-1200));
    }
  }
  console.log("RESULT [" + label + "] " + (checks - failures.length) + " PASS / " + failures.length + " FAIL");
  return { checks, failures };
}

(async () => {
  const negative = await runSuite(true);
  if (process.argv.includes("--base-only")) { process.exitCode = negative.failures.length ? 1 : 0; return; }
  assert(negative.failures.includes("55051 win: daily count +1"), "pinned base must reproduce missing beast family count");
  assert(negative.failures.includes("55051 timestamp is fight end, not Before"), "pinned base must reproduce missing beast timestamp");
  console.log("PASS negative control pinned " + BASE + " reproduces missing beast family counter/timestamp");
  const current = await runSuite(false);
  console.log("RULE UNCONFIRMED: loss consumes a turn and starts cooldown (existing behavior preserved).");
  process.exitCode = current.failures.length ? 1 : 0;
})().catch((e) => { console.error("FAIL t228_beast_turns: " + (e.stack || e)); process.exitCode = 1; });
