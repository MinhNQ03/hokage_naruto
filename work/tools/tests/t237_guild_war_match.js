// J237 — real WebSocket guild registration, pairing, bye mail, restart and VN-day rollover.
// Run after server implementation is ready:
//   PGDATABASE=ninja_test node work/tools/tests/t237_guild_war_match.js
// Negative control (must exit 1 with assertion failures):
//   TEST_GUILD_BASE=5c4581f6 PGDATABASE=ninja_test node work/tools/tests/t237_guild_war_match.js
// Uses only owned child processes; git-show snapshots override child require, never the worktree.
// Sources: t11d_guild.js (schema/auth/shutdown); DeclareWarRuleView_01/02, WarConst.js
// (10 members, 5000 resource, 18/19/21); MailReward.js TYPE_GROUP_MATCH (gold/group_point);
// mail_store.sendSystem/view + zz_events.ReadMessage + state.giveRewards ActiveItem 3/9.
"use strict";
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { spawn, execFileSync } = require("child_process");
const PORTS = require("../ports");
const WSC = require("../ws_client");
const PORT = PORTS.mockPort(37);
const DB = PORTS.testDatabase();
const SCHEMA = PORTS.schema("t237_" + process.pid);
assert(/^[a-z_][a-z0-9_]*$/.test(SCHEMA), "safe isolated schema");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { cfg } = require("../../server/db/config");
const { Client } = require("../../server/node_modules/pg");
const REPO = path.resolve(__dirname, "../../..");
const SERVER = path.join(REPO, "work/server");
const BASE = process.env.TEST_GUILD_BASE || "";
const BASE_FILES = ["guild_store.js", "handlers/zz_guild.js", "handlers/zz_fix_lists.js"];
const URL = "http://127.0.0.1:" + PORT;
const at = (day, hour) => Date.parse("2030-01-" + String(day).padStart(2, "0") + "T" + String(hour).padStart(2, "0") + ":00:00+07:00");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const D = (r) => r.data;
let checks = 0, failures = 0, child = null, root = null, schemaCreated = false;
const sockets = new Set();
function check(ok, name, detail) {
  checks++;
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : ""));
}
async function sql(text, values) {
  const c = new Client({ host: cfg.PGHOST || "127.0.0.1", port: Number(cfg.PGPORT) || 5432,
    user: cfg.PGUSER || "ninja", password: cfg.PGPASSWORD, database: DB,
    options: process.env.PGOPTIONS });
  await c.connect();
  try { return (await c.query(text, values)).rows; } finally { await c.end(); }
}
async function until(fn, label) {
  for (let i = 0; i < 200; i++) { if (await fn()) return; await sleep(100); }
  throw new Error("timeout: " + label);
}
async function ask(p, fn, params) {
  const r = await p.c.ask(fn, params || []);
  assert(!r.timeout, "RPC timeout " + fn);
  assert(!r.error, fn + ": " + JSON.stringify(r.error));
  return D(r);
}
async function auth(api, params) {
  const r = await fetch(URL + "/auth?api=" + api, { method: "POST", body: JSON.stringify(params) });
  const d = await r.json();
  assert(Array.isArray(d) && d[0], api + ": " + JSON.stringify(d));
  return d;
}
async function login(p) {
  const session = await auth("signin", [p.user, "t237_password"]);
  p.c = await WSC.connect(PORT); sockets.add(p.c);
  p.id = Number((await ask(p, "Login", [session[0], session[1], 1])).player_id);
  assert(p.id > 0, "real character id");
  await ask(p, "PlayerInfo");
  return p;
}
async function offline(p) {
  if (!p.c) return;
  p.c.close(); sockets.delete(p.c); p.c = null;
  await until(async () => (await sql("SELECT online_at FROM characters WHERE id=$1", [p.id]))[0].online_at === null, "offline " + p.id);
}
async function start(env, preload) {
  const log = fs.openSync(path.join(root, "mock.log"), "a");
  child = spawn(process.execPath, ["--require", preload, path.join(SERVER, "index.js")],
    { cwd: SERVER, env, stdio: ["ignore", log, log] });
  fs.closeSync(log);
  child.on("error", () => {});
  await until(async () => {
    assert(child.exitCode === null && !child.signalCode, "child exited; see " + root + "/mock.log");
    try { return (await fetch(URL + "/auth?api=get_server_list", { method: "POST", body: "[]", signal: AbortSignal.timeout(1000) })).ok; }
    catch (_) { return false; }
  }, "mock startup");
}
async function stop() {
  if (!child) return;
  const owned = child;
  for (const c of sockets) c.close(); sockets.clear();
  if (owned.exitCode === null && !owned.signalCode) {
    const ended = new Promise((resolve) => {
      const timer = setTimeout(() => owned.kill("SIGKILL"), 10000);
      owned.once("exit", () => { clearTimeout(timer); resolve(); });
    });
    try { await fetch(URL + "/__shutdown", { signal: AbortSignal.timeout(8000) }); } catch (_) { /* wait on our child */ }
    await ended;
  }
  child = null;
}
async function mailRows() {
  return sql("SELECT id,character_id,attachments,params,claimed_at FROM mail WHERE message_type=12 ORDER BY character_id,id");
}
function verifyMail(rows, odd, groups, label) {
  const expected = new Set(odd ? odd.players.map((p) => p.id) : []);
  check(rows.length === 10, label + ": exactly ten bye letters", "count=" + rows.length);
  for (const p of groups.flatMap((g) => g.players)) {
    const mine = rows.filter((r) => Number(r.character_id) === p.id);
    check(mine.length === (expected.has(p.id) ? 1 : 0), label + ": member " + p.id + " mail count", String(mine.length));
  }
  for (const row of rows) {
    const items = row.attachments || [], params = row.params || {};
    const amounts = items.reduce((out, r) => { out[Number(r.type)] = (out[Number(r.type)] || 0) + Number(r.amount); return out; }, {});
    check(items.length === 2 && amounts[3] === 500000 && amounts[9] === 300,
      label + ": ActiveItem gold/group_point " + row.character_id, JSON.stringify(items));
    check(Number(params.gold) === 500000 && Number(params.group_point) === 300,
      label + ": client mail reward params " + row.character_id, JSON.stringify(params));
    check(typeof params.kind === "string" && params.kind.length > 0, label + ": durable mail kind " + row.character_id);
  }
}
(async () => {
  // Reserve/check before touching DB: an occupied port must never target somebody else's server.
  await new Promise((resolve, reject) => {
    const s = net.createServer(); s.once("error", reject);
    s.listen(PORT, "127.0.0.1", () => s.close(resolve));
  });
  root = fs.mkdtempSync(path.join(os.tmpdir(), "t237-guild-"));
  console.log("RUN " + (BASE || "current") + " port=" + PORT + " db=" + DB + " schema=" + SCHEMA + " logs=" + root);
  const clock = path.join(root, "clock");
  const setTime = (day, hour) => fs.writeFileSync(clock, String(at(day, hour)));
  setTime(6, 10);
  const sources = {};
  if (BASE) {
    assert(/^[a-f0-9]{7,40}$/i.test(BASE), "TEST_GUILD_BASE must be a pinned commit hash");
    for (const rel of BASE_FILES) sources[path.join(SERVER, rel)] = execFileSync("git", ["show", BASE + ":work/server/" + rel], { cwd: REPO, encoding: "utf8" });
  }
  const preload = path.join(root, "preload.cjs");
  fs.writeFileSync(preload, `const fs=require("fs"),Module=require("module"),RealDate=Date;
const now=()=>Number(fs.readFileSync(${JSON.stringify(clock)},"utf8"));
global.Date=class extends RealDate {constructor(...args){super(...(args.length?args:[now()]));}static now(){return now();}};
const sources=${JSON.stringify(sources)},load=Module._extensions[".js"];
Module._extensions[".js"]=function(mod,file){return Object.prototype.hasOwnProperty.call(sources,file)?mod._compile(sources[file],file):load(mod,file);};
`);
  // Keep writable event data private too. No clock endpoints or handler stubs are introduced.
  const events = path.join(root, "events.json");
  fs.copyFileSync(path.join(SERVER, "data/events.json"), events);
  const env = { ...process.env, MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "0", MOCK_ADMIN: "",
    MOCK_LOG_CMDS: "0", TRACE_LOGIN_MS: "0", TZ: "Asia/Ho_Chi_Minh", GAME_EVENTS_FILE: events };
  await sql("CREATE SCHEMA " + SCHEMA); schemaCreated = true;
  const migration = execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env, encoding: "utf8", timeout: 180000 });
  fs.writeFileSync(path.join(root, "migrate.log"), migration);
  await start(env, preload);
  const groups = [];
  for (let i = 0; i < 3; i++) {
    const g = { id: 2371 + i, name: "J237" + String.fromCharCode(65 + i), players: [] };
    for (let j = 0; j < 10; j++) {
      const user = "t237_" + process.pid + "_" + i + "_" + j;
      await auth("signup", [user, "t237_password"]);
      const p = await login({ user }); await offline(p); g.players.push(p);
    }
    groups.push(g);
  }
  await stop();
  const bag = { seq: 2374, guilds: {} };
  for (const g of groups) {
    const members = {};
    for (const [i, p] of g.players.entries()) members[p.id] = { role: i ? 4 : 1, name: p.user, level: 30, icon: 20806,
      joined_at: at(6, 9) / 1000, last_online: at(6, 9) / 1000 };
    bag.guilds[g.id] = { id: g.id, name: g.name, icon: 20806, members, resources: 5000, war_status: 0, war_at: 0 };
  }
  // Offline fixture only: registered users/characters are real; no handler mocks or production seeding.
  await sql("UPDATE characters SET level=30 WHERE id=ANY($1::bigint[])", [groups.flatMap((g) => g.players.map((p) => p.id))]);
  await sql("INSERT INTO server_state(server_id,name,data) VALUES(1,'guild',$1::jsonb) ON CONFLICT(server_id,name) DO UPDATE SET data=EXCLUDED.data", [JSON.stringify(bag)]);
  await start(env, preload);
  for (const g of groups) {
    const p = await login(g.players[0]);
    check((await ask(p, "GetGroupResource")).resource === 5000, g.name + ": starts with 5000 resources");
    check((await ask(p, "GroupFightStatus")).status === 1, g.name + ": 10h registration phase");
    await ask(p, "Registration");
    check((await ask(p, "GroupFightStatus")).status === 1, g.name + ": after Registration phase remains 1");
    check((await ask(p, "GroupStatus")).status === 1, g.name + ": registered status 1");
    check((await ask(p, "GetGroupResource")).resource === 0, g.name + ": registration consumes exactly 5000");
  }
  setTime(6, 18);
  const opponents = new Map();
  for (const g of groups) {
    check((await ask(g.players[0], "GroupFightStatus")).status === 3, g.name + ": 18h prepare");
    opponents.set(g.id, await ask(g.players[0], "OpponentInfo"));
  }
  const paired = groups.filter((g) => Number(((opponents.get(g.id) || {}).group || {}).id) > 0);
  const odd = groups.find((g) => !(Number(((opponents.get(g.id) || {}).group || {}).id) > 0));
  check(paired.length === 2 && !!odd, "three registered guilds produce one pair and one bye");
  for (const g of paired) {
    const d = opponents.get(g.id), other = groups.find((v) => v.id === Number((d.group || {}).id));
    check(!!other && other.id !== g.id && d.group.name === other.name && Number(d.group.server_id) === 1,
      g.name + ": real opponent group", JSON.stringify(d.group));
    check(!!other && Number(((opponents.get(other.id) || {}).group || {}).id) === g.id, g.name + ": reciprocal opponent");
    check(Array.isArray(d.opponent) && d.opponent.length === 0, g.name + ": opponent formation array remains empty");
    check(Number(d.group.level) === 1 && Number(d.group.member_count) === 10 &&
      typeof d.group.leader_name === "string" && Number.isFinite(d.group.power) && d.group.power >= 0,
      g.name + ": real group metadata", JSON.stringify(d.group));
  }
  if (odd) check(opponents.get(odd.id) === null, odd.name + ": bye OpponentInfo is null");
  await until(async () => (await mailRows()).length >= 10 || !odd, "bye mail persisted");
  const firstMail = await mailRows(); verifyMail(firstMail, odd, groups, "18h");
  for (let i = 0; i < 3; i++) for (const g of groups) {
    await ask(g.players[0], "GroupFightStatus"); await ask(g.players[0], "OpponentInfo");
  }
  await stop();
  const persistedWar = (await sql("SELECT data FROM server_state WHERE server_id=1 AND name='guild'"))[0].data;
  fs.writeFileSync(path.join(root, "before-restart.json"), JSON.stringify(persistedWar, null, 2));
  check(!!persistedWar.war_match_day, "matched VN day persisted before restart");
  await start(env, preload);
  for (const g of groups) {
    await login(g.players[0]);
    const d = await ask(g.players[0], "OpponentInfo");
    check(JSON.stringify(d) === JSON.stringify(opponents.get(g.id)), g.name + ": pairing survives restart");
    await ask(g.players[0], "GroupFightStatus");
  }
  const afterRestart = await mailRows();
  check(JSON.stringify(afterRestart.map((r) => r.id)) === JSON.stringify(firstMail.map((r) => r.id)), "repeat calls + restart retain exactly the same mail IDs");
  verifyMail(afterRestart, odd, groups, "restart");
  if (odd) {
    const p = await login(odd.players[1]); // Offline recipient: mailbox must load through the normal Login path.
    const messages = (await ask(p, "MessageInfo")).messages || [];
    const mail = messages.find((m) => Number(m.message_type) === 12);
    check(!!mail, "offline bye member sees mail through MessageInfo");
    if (mail) {
      const before = (await ask(p, "PlayerInfo")).player_attr;
      await ask(p, "ReadMessage", [mail.id]);
      const after = (await ask(p, "PlayerInfo")).player_attr;
      check(after.gold - before.gold === 500000 && after.group_point - before.group_point === 300, "ReadMessage gives exactly gold +500000 and group_point +300");
      const duplicate = await p.c.ask("ReadMessage", [mail.id]);
      check(!duplicate.timeout && !!duplicate.error, "duplicate mail claim rejected");
      const twice = (await ask(p, "PlayerInfo")).player_attr;
      check(twice.gold === after.gold && twice.group_point === after.group_point, "duplicate claim grants nothing");
      await until(async () => (await sql("SELECT claimed_at FROM mail WHERE id=$1", [mail.id]))[0].claimed_at, "claim persisted");
    }
  }
  for (const [hour, phase] of [[19, 4], [21, 5]]) {
    setTime(6, hour);
    for (const g of groups) check((await ask(g.players[0], "GroupFightStatus")).status === phase, g.name + ": " + hour + "h phase " + phase);
  }
  setTime(7, 0); // VN midnight is still Jan 6 UTC: catches use of UTC calendar day.
  for (const g of groups) {
    check((await ask(g.players[0], "GroupStatus")).status === 0, g.name + ": new VN day resets war_status");
    check((await ask(g.players[0], "GroupFightStatus")).status === 1, g.name + ": new VN day free phase");
    const d = await ask(g.players[0], "OpponentInfo");
    check(d === null, g.name + ": previous opponent cleared");
  }
  await stop();
  // Refill resource offline so re-registration proves day-reset behavior, independent of farming.
  const saved = (await sql("SELECT data FROM server_state WHERE server_id=1 AND name='guild'"))[0].data;
  for (const g of groups) saved.guilds[g.id].resources = 5000;
  await sql("UPDATE server_state SET data=$1::jsonb WHERE server_id=1 AND name='guild'", [JSON.stringify(saved)]);
  await start(env, preload);
  for (const g of groups) { await login(g.players[0]); await ask(g.players[0], "Registration"); check((await ask(g.players[0], "GroupStatus")).status === 1, g.name + ": can register again on new VN day"); }
  await stop();
  // Genuine pre-J237 record: only old war_status/war_at, no bag match_day or guild war_day/opponent_id.
  const legacy = JSON.parse(JSON.stringify(bag));
  for (const g of Object.values(legacy.guilds)) { g.war_status = 1; g.war_at = at(6, 10) / 1000; }
  await sql("UPDATE server_state SET data=$1::jsonb WHERE server_id=1 AND name='guild'", [JSON.stringify(legacy)]);
  setTime(7, 10); await start(env, preload);
  for (const g of groups) {
    await login(g.players[0]);
    check((await ask(g.players[0], "GroupStatus")).status === 0, g.name + ": legacy old war_at resets without new fields");
    await ask(g.players[0], "Registration");
    check((await ask(g.players[0], "GroupStatus")).status === 1, g.name + ": legacy can register again");
  }
})().catch((e) => { failures++; console.error("FAIL fatal: " + e.stack); }).finally(async () => {
  try { await stop(); } catch (e) { failures++; console.error("FAIL cleanup mock: " + e.message); }
  if (schemaCreated) try { await sql("DROP SCHEMA " + SCHEMA + " CASCADE"); } catch (e) { failures++; console.error("FAIL cleanup schema: " + e.message); }
  console.log("RESULT " + (BASE || "current") + ": " + checks + " checks, " + failures + " failures; logs=" + root);
  process.exitCode = failures ? 1 : 0;
});
