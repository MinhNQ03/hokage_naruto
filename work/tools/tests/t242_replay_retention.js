// J242: PGDATABASE=ninja_test MOCK_PORT=<job base> node work/tools/tests/t242_replay_retention.js
// --negative compiles the pinned master replay module; --related runs existing arena WS tests.
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");
const zlib = require("zlib");
const { execFileSync, spawn } = require("child_process");
const { performance } = require("perf_hooks");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
assert.strictEqual(process.env.PGDATABASE, "ninja_test");
const negative = process.argv.includes("--negative");
const related = process.argv.includes("--related");
const schema = PORTS.schema("t242" + (negative ? "_negative" : related ? "_related" : ""));
process.env.PGOPTIONS = "-c search_path=" + schema + ",public";
process.env.MOCK_RESET = "";
const { Harness, SERVER } = require("../t7b_harness");
const H = new Harness({ schema, mockPort: PORTS.mockPort(42) });
const db = require(path.join(SERVER, "db/config"));
const S = require(path.join(SERVER, "state"));
const STORE = require(path.join(SERVER, "server_store"));
const TUNE = require(path.join(SERVER, "tunables"));
const replayPath = path.join(SERVER, "arena_replay.js");
const BASE = "fdb9649d037805688b2c83ea569dd0c739f92234";
let R, failures = 0;
const check = (ok, label) => { console.log((ok ? "PASS " : "FAIL ") + label); if (!ok) failures++; };
function fresh() {
  STORE.forServer(1).arenaReplay = null;
  if (negative) {
    const Module = require("module");
    const m = new Module(replayPath, module);
    m.filename = replayPath; m.paths = Module._nodeModulePaths(SERVER);
    m._compile(execFileSync("git", ["show", BASE + ":work/server/arena_replay.js"], { encoding: "utf8" }), replayPath);
    R = m.exports;
  } else { delete require.cache[require.resolve(replayPath)]; R = require(replayPath); }
}
const row = (id) => ({ id, atk_id: 101, def_id: 202, create_time: Math.floor(Date.now() / 1000) });
const payload = JSON.stringify({ bm: crypto.randomBytes(33 * 1024).toString("base64"), result: true, seed: 1234, arena_protocol: 2, maxframetime: 160 });
const compressed = "Z1:" + zlib.deflateSync(Buffer.from(payload)).toString("base64");
const now = () => Math.floor(Date.now() / 1000);
const record = (id, at = now()) => ({ at, atk_id: 101, def_id: 202, row: row(id), data: compressed });
const tune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
const query = (sql, args) => db.pool.query(sql, args);
const putDB = (name, data) => query("INSERT INTO server_state (server_id,name,data,updated_at) VALUES (1,$1,$2,now()) ON CONFLICT (server_id,name) DO UPDATE SET data=EXCLUDED.data", [name, JSON.stringify(data)]);
async function restart() { await R.idle(); fresh(); await R.ensureLoaded(1); await R.idle(); }
async function clear() {
  if (R) await R.idle();
  await query("DELETE FROM server_state WHERE name=$1 OR name LIKE $2", ["arenaReplay", "arenaReplay:%"]);
  await tune({}); fresh(); await R.ensureLoaded(1); await R.idle();
}
async function fixtures() {
  check(Buffer.byteLength(compressed) >= 41 * 1024, "fixture nén >=41 KiB: " + Buffer.byteLength(compressed));
  S.setPlayerId(101); global.__server_id = 1;
  await clear();
  for (let i = 1; i <= 300; i++) assert.strictEqual(R.put(i, row(i), payload), true);
  const count = () => Array.from({ length: 300 }, (_, i) => i + 1).filter((id) => R.own(id) && R.ownData(id) === payload).length;
  check(count() === 300, "(a) đọc own/ownData 300/300: " + count());
  await restart();
  check(count() === 300, "(b) restart DB còn 300/300: " + count());
  if (negative) return;
  check((await query("SELECT count(*)::int AS n FROM server_state WHERE name LIKE 'arenaReplay:%'")).rows[0].n === 300, "300 dòng DB riêng");
  // Vẫn đọc được phía thủ; không cho người ngoài đọc bất kỳ API own nào.
  S.setPlayerId(202); check(!!R.own(1), "phía thủ đọc được");
  S.setPlayerId(303);
  check(!R.own(1) && !R.ownData(1) && !R.ownHistory(1), "(f) mine chặn người ngoài");
  S.setPlayerId(101);
  global.__server_id = 2; await R.ensureLoaded(2); R.put(999, row(999), payload); await R.idle();
  global.__server_id = 1; check(!R.own(999), "cách ly kho server");
  await clear();
  const legacy = { order: [], rows: {} };
  for (let i = 1; i <= 30; i++) { legacy.order.unshift(i); legacy.rows[i] = record(i); }
  legacy.rows[1].data = payload; // Cả dạng JSON thô lẫn Z1 cũ.
  await putDB("arenaReplay", legacy); await restart();
  check(legacy.order.every((id) => R.ownData(id) === payload), "(c) đọc 30 bản cũ JSON/Z1");
  R.put(31, row(31), payload); await restart();
  check(Array.from({ length: 31 }, (_, i) => i + 1).every((id) => R.ownData(id) === payload), "(c) put mới + restart không mất 30 bản cũ");
  const marker = (await query("SELECT data FROM server_state WHERE name='arenaReplay' AND server_id=1")).rows[0].data;
  check(marker.version === 2 && !marker.rows, "khối cũ chuyển transaction sang dòng riêng, marker không chứa data");
  await clear(); await putDB("arenaReplay", legacy);
  const realConnect = db.pool.connect;
  db.pool.connect = function (...args) {
    if (args.length) return realConnect.apply(this, args); // pool.query dùng callback, không phải migration.
    return Promise.reject(new Error("t242 injected migration failure"));
  };
  try { await restart(); } finally { db.pool.connect = realConnect; }
  R.put(31, row(31), payload); await R.idle();
  check(!!(await query("SELECT data FROM server_state WHERE server_id=1 AND name='arenaReplay'")).rows[0].data.rows, "migration lỗi: put sau vẫn giữ khối cũ");
  await restart();
  check(Array.from({ length: 31 }, (_, i) => i + 1).every((id) => R.ownData(id) === payload), "migration thử lại không mất 30 bản cũ hoặc bản mới");
  await clear();
  const old = now() - 15 * 86400;
  await putDB("arenaReplay:1", record(1, old));
  await putDB("arenaReplay:2", record(2, now() - 13 * 86400));
  await restart();
  check(!R.own(1) && !!R.own(2), "(d) prune tuổi khi nạp: 15 ngày mất, 13 ngày còn");
  check(!(await query("SELECT 1 FROM server_state WHERE name='arenaReplay:1' AND server_id=1")).rowCount, "prune tuổi xoá dòng DB");
  const realNow = Date.now;
  try { Date.now = () => realNow() + 15 * 86400000; R.put(3, row(3), payload); }
  finally { Date.now = realNow; }
  await R.idle(); check(!R.own(2) && !!R.own(3), "(d) prune tuổi khi put theo đồng hồ tăng");
  await clear(); await tune({ "replay.keep_max": 6 });
  for (let i = 1; i <= 8; i++) R.put(i, row(i), payload);
  await restart(); check(!R.own(1) && !R.own(2) && !!R.own(3) && !!R.own(8), "(d) trần số lượng bỏ cũ nhất + restart");
  await clear(); await tune({ "replay.keep_mb": 1 });
  for (let i = 1; i <= 30; i++) R.put(i, row(i), payload);
  await restart();
  const b = STORE.forServer(1).arenaReplay;
  const bytes = Object.values(b.rows).reduce((n, r) => n + Buffer.byteLength(r.data), 0);
  check(bytes <= 1024 * 1024 && !R.own(1) && !!R.own(30), "(d) trần MiB bỏ cũ nhất: " + bytes);
  await clear();
  for (const id of [500, 600]) for (let n = 1; n <= 3; n++) R.putRound(id, n, row(id), payload);
  await restart();
  check([500, 600].every((id) => [1, 2, 3].every((n) => R.roundData(id, n) === payload)), "(e) Lôi Đài 3 ván x 2 phía sau restart");
  S.setPlayerId(303);
  check(!R.roundRecord(500, 1) && !R.roundData(600, 3) && !R.ownData(500), "(f) mine chặn replay Lôi Đài");
  S.setPlayerId(101);
  // Chỉ một bản mới; cả 6 phải sống theo at mới nhất của trận.
  await query("UPDATE server_state SET data=jsonb_set(data,'{at}',to_jsonb($1::bigint)) WHERE server_id=1 AND name LIKE 'arenaReplay:%'", [old]);
  await query("UPDATE server_state SET data=jsonb_set(data,'{at}',to_jsonb($1::bigint)) WHERE server_id=1 AND name='arenaReplay:6003'", [now()]);
  await restart();
  check([500, 600].every((id) => [1, 2, 3].every((n) => !!R.roundRecord(id, n))), "(e) tuổi theo bản mới nhất của cả 6 replay");
  await tune({ "replay.keep_max": 6 }); R.put(7000, row(7000), payload); await restart();
  check([500, 600].every((id) => [1, 2, 3].every((n) => !R.roundRecord(id, n))) && !!R.own(7000), "(e) prune dung lượng bỏ nguyên cả trận, không sót ván");
  // Legacy Lôi Đài không có group vẫn gom cả hai phía.
  await clear();
  const darkLegacy = { order: [], rows: {} };
  for (const id of [500, 600]) for (let n = 1; n <= 3; n++) {
    const k = R.roundKey(id, n); darkLegacy.order.push(k); darkLegacy.rows[k] = record(id, old);
  }
  darkLegacy.rows[6003].at = now();
  await putDB("arenaReplay", darkLegacy); await restart();
  check([500, 600].every((id) => [1, 2, 3].every((n) => !!R.roundRecord(id, n))), "(c/e) nhóm Lôi Đài từ định dạng cũ");
  await clear();
  const round3 = payload.replace('"seed":1234', '"seed":5678');
  for (const id of [500, 600]) for (const n of [2, 3]) R.putRound(id, n, row(id), n === 2 ? payload : round3);
  await R.idle();
  await query("UPDATE server_state SET data=jsonb_set(data,'{at}',to_jsonb($1::bigint)) WHERE name LIKE 'arenaReplay:%'", [old]);
  await query("UPDATE server_state SET data=jsonb_set(data,'{at}',to_jsonb($1::bigint)) WHERE name='arenaReplay:6003'", [now()]);
  await restart();
  check([500, 600].every((id) => [2, 3].every((n) => !!R.roundRecord(id, n))), "Lôi Đài thiếu ván 1 vẫn gom hai phía theo tuổi mới nhất");
  const partial = { order: [], rows: {} };
  for (const id of [500, 600]) for (const n of [2, 3]) { const k = R.roundKey(id, n); partial.order.push(k); partial.rows[k] = { ...record(id, old), data: n === 2 ? payload : round3 }; }
  partial.rows[6003].at = now();
  await clear(); await putDB("arenaReplay", partial); await restart();
  check([500, 600].every((id) => [2, 3].every((n) => !!R.roundRecord(id, n))), "legacy thiếu ván 1 vẫn gom đủ hai phía");
  await performanceChecks();
}
async function performanceChecks() {
  await clear();
  // Dựng dữ liệu DB thật (~105 MiB), tránh đưa thời gian fixture vào số đo load.
  for (let start = 1; start <= 2000; start += 100) {
    const vals = Array.from({ length: 100 }, (_, i) => ({ name: "arenaReplay:" + (start + i), data: record(start + i) }));
    await query("INSERT INTO server_state(server_id,name,data,updated_at) SELECT 1,x.name,x.data,now() FROM jsonb_to_recordset($1::jsonb) AS x(name text,data jsonb)", [JSON.stringify(vals)]);
  }
  await restart();
  let written = 0, ownBytes = 0, calls = 0;
  const realQuery = db.pool.query;
  db.pool.query = function (sql, args) {
    if (/INSERT|UPDATE|DELETE/.test(sql)) {
      calls++;
      const n = (args || []).reduce((sum, x) => sum + Buffer.byteLength(typeof x === "string" ? x : JSON.stringify(x)), 0);
      written += n;
      if (args && args[1] === "arenaReplay:2001") ownBytes += Buffer.byteLength(args[2]);
    }
    return realQuery.apply(this, arguments);
  };
  const t = performance.now();
  try { R.put(2001, row(2001), payload); await R.idle(); }
  finally { db.pool.query = realQuery; }
  const ms = performance.now() - t;
  check(written - ownBytes < 10 * 1024 && calls === 2, "(g) put kho 2000: " + ms.toFixed(2) + " ms; ghi " + written + " B; ngoài bản ghi " + (written - ownBytes) + " B; " + calls + " SQL");
  for (let start = 2002; start <= 2400; start += 100) {
    const vals = Array.from({ length: Math.min(100, 2401 - start) }, (_, i) => ({ name: "arenaReplay:" + (start + i), data: record(start + i) }));
    await query("INSERT INTO server_state(server_id,name,data,updated_at) SELECT 1,x.name,x.data,now() FROM jsonb_to_recordset($1::jsonb) AS x(name text,data jsonb)", [JSON.stringify(vals)]);
  }
  fresh(); const tLoad = performance.now(); await R.ensureLoaded(1); const loadMs = performance.now() - tLoad;
  const count = STORE.forServer(1).arenaReplay.order.length;
  check(count === 2400 && loadMs < 3000, "load " + count + " replay: " + loadMs.toFixed(2) + " ms <3000 ms");
  check(R.ownData(1) === payload && R.ownData(2400) === payload, "2400 replay giữ được hai đầu kho");
}
async function relatedTests() {
  await H.prepare(); await H.startMock();
  const baseline = process.argv.includes("--baseline-related");
  const names = baseline ? ["t61_arena_client_truth", "t179_limited_history"] : ["t12i_arena_replay", "t15d_loi_dai_fight", "t45b_arena_server", "t45c_dark_server", "t45g_dark", "t60_arena_parity", "t61_arena_client_truth", "t179_limited_history", "t181_rule_vars"];
  const preload = path.join(os.tmpdir(), schema + "_baseline.cjs");
  if (baseline) {
    const source = execFileSync("git", ["show", BASE + ":work/server/arena_replay.js"], { encoding: "utf8" });
    fs.writeFileSync(preload, 'const M=require("module"), old=M._extensions[".js"]; M._extensions[".js"]=(m,f)=>f===' + JSON.stringify(replayPath) + '?m._compile(' + JSON.stringify(source) + ',f):old(m,f);');
  }
  for (const name of names) {
    const log = path.join(os.tmpdir(), schema + "_" + name + ".log");
    const out = fs.openSync(log, "w");
    const code = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(__dirname, name + ".js")], {
        env: H.env({ MOCK_PORT: String(H.mockPort), MOCK_RESET: "", BATTLE_SYNC_REPLY: "1", ...(baseline ? { NODE_OPTIONS: "--require=" + preload } : {}) }), stdio: ["ignore", out, out],
      });
      child.on("error", reject); child.on("exit", resolve);
    });
    fs.closeSync(out);
    const text = fs.readFileSync(log, "utf8");
    check(code === 0 && !/^FAIL/m.test(text), name + " exit=" + code + " " + text.trim().split("\n").slice(-1)[0] + " log=" + log);
  }
}
(async () => {
  try {
    if (related) await relatedTests();
    else {
      await query("CREATE SCHEMA IF NOT EXISTS " + schema);
      await query("CREATE TABLE IF NOT EXISTS server_state(server_id int NOT NULL,name text NOT NULL,data jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(server_id,name))");
      await fixtures();
    }
  } catch (e) { failures++; console.error("FAIL", e.stack); }
  finally {
    if (R) await R.idle();
    await H.stopMock();
    await query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    await db.pool.end();
  }
  console.log("T242 " + (negative ? "negative " + BASE : related ? "related" : "retention") + ": FAIL=" + failures);
  process.exitCode = failures ? 1 : 0;
})();
