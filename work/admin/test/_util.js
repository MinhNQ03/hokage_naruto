// Shared helpers for the T7a admin API tests: start/stop the console on a test port, a tiny HTTP
// client that keeps the session cookie, PASS/FAIL checks and fixtures created directly in the
// ninja_test database (each test removes exactly the rows it created).
const path = require("path");
const { spawn } = require("child_process");
const crypto = require("crypto");
const { pool } = require(path.join(__dirname, "../../server/db/config"));
const { hashPassword, normUsername } = require(path.join(__dirname, "../../server/db/accounts"));

// Cổng console của test suy ra từ MOCK_PORT của job (work/tools/ports.js): mỗi job chạy song song
// một cổng, không hard-code (trước đây 8893 đụng job khác).
const PORT = Number(process.env.ADMIN_PORT || require("../../tools/ports").adminPort(9));
const BASE = "http://127.0.0.1:" + PORT;
const DB = process.env.PGDATABASE || "ninja_test";

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log("PASS  " + name + (detail ? " — " + detail : ""));
  } else {
    fail += 1;
    failures.push(name + (detail ? " — " + detail : ""));
    console.log("FAIL  " + name + (detail ? " — " + detail : ""));
  }
  return !!cond;
}

function summary() {
  return { pass, fail, failures };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- service ----------
async function startService() {
  // Test ghi/đọc DB: tuyệt đối không chạy trên DB chính "ninja" (chỉ ninja_test hoặc DB test khác).
  if (DB === "ninja") {
    throw new Error("Từ chối chạy test trên DB chính \"ninja\" — đặt PGDATABASE=ninja_test");
  }
  const logs = [];
  const child = spawn(process.execPath, [path.join(__dirname, "../server.js")], {
    env: Object.assign({}, process.env, { ADMIN_PORT: String(PORT), PGDATABASE: DB }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 100; i += 1) {
    await sleep(100);
    try {
      const res = await fetch(BASE + "/api/me");
      if (res.status === 401) return { child, logs, port: PORT };
    } catch (e) { /* not up yet */ }
  }
  const out = logs.join("");
  child.kill("SIGKILL");
  throw new Error("Dịch vụ quản trị không khởi động được trên cổng " + PORT + ":\n" + out.slice(-800));
}

async function stopService(svc) {
  if (!svc || !svc.child) return;
  svc.child.kill("SIGTERM");
  await new Promise((r) => {
    const t = setTimeout(() => { svc.child.kill("SIGKILL"); r(); }, 3000);
    svc.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

// ---------- HTTP client with a session cookie ----------
class Client {
  constructor() { this.cookie = ""; }

  capture(res) {
    const list = res.setCookie || [];
    for (const c of list) {
      const first = String(c).split(";")[0];
      if (first.startsWith("ninja_admin_session=")) this.cookie = first;
    }
    return list;
  }

  async call(method, p, body, opts) {
    const o = opts || {};
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie && !o.noCookie) headers.Cookie = this.cookie;
    const res = await fetch(BASE + p, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, body: json, setCookie, headers: res.headers };
  }

  get(p) { return this.call("GET", p); }
  post(p, body) { return this.call("POST", p, body || {}); }

  async login(username, password) {
    const r = await this.call("POST", "/api/login", { username, password });
    this.capture(r);
    return r;
  }
}

// ---------- fixtures ----------
let seq = 0;
const stamp = () => Date.now().toString(36) + "_" + (seq += 1) + "_" + crypto.randomBytes(2).toString("hex");
const created = { accounts: [], admins: [], characters: [], errors: [] };

async function makeAccount(prefix) {
  // T14b/#130: mọi đường tạo tài khoản (kể cả fixture của script test) đi qua đúng một hàm chuẩn hoá tên
  // của game — tên có khoảng trắng hai đầu không được lọt vào bảng accounts.
  const username = normUsername(prefix + "_" + stamp());
  const password = "pw_" + crypto.randomBytes(6).toString("hex");
  const { salt, hash } = hashPassword(password);
  const { rows } = await pool.query(
    "INSERT INTO accounts (username, pass_hash) VALUES ($1, $2) RETURNING id",
    [username, salt + ":" + hash]
  );
  const id = Number(rows[0].id);
  created.accounts.push(id);
  return { id, username, password };
}

// Mặc định nhân vật "offline" (online_at NULL) để admin ghi thẳng DB; spec.online = true thì giả lập
// ĐANG có phiên chơi bằng đúng dấu hiệu game đặt lúc Login — `characters.online_at` (T12u: đó là nguồn
// duy nhất; last_seen_at KHÔNG còn dùng để đoán online). spec.onlineAt đặt mốc online_at cụ thể.
async function makeCharacter(accountId, serverId, spec) {
  const s = spec || {};
  const name = (s.name || "Test Nhẫn Giả") + " " + stamp();
  const { rows } = await pool.query(
    `INSERT INTO characters (account_id, server_id, name, level, vip_lv, gold, stone, sp, last_seen_at, online_at, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10::timestamptz, $11) RETURNING id`,
    [accountId, serverId, name, s.level === undefined ? 1 : s.level, s.vip === undefined ? 0 : s.vip,
      s.gold === undefined ? 1000 : s.gold, s.stone === undefined ? 100 : s.stone,
      s.sp === undefined ? 50 : s.sp,
      s.lastSeenAt || (s.online ? new Date() : new Date(Date.now() - 3 * 3600 * 1000)),
      s.onlineAt || (s.online ? new Date() : null),
      JSON.stringify(s.data || { guide: 3, misc: { fightProgress: { 1: { 40001: 3, 40002: 2 } } } })]
  );
  const id = Number(rows[0].id);
  created.characters.push(id);
  return { id, name };
}

async function addHero(characterId, heroId, data) {
  await pool.query(
    "INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3)",
    [characterId, heroId, JSON.stringify(data || { lv: 3, quality: 2, exp: 0 })]
  );
}

async function addItem(characterId, itemId, amount) {
  await pool.query(
    "INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, $3)",
    [characterId, itemId, amount]
  );
}

async function makeAdmin(prefix, role) {
  const username = prefix + "_" + stamp();
  const password = "apw_" + crypto.randomBytes(6).toString("hex");
  const { salt, hash } = hashPassword(password);
  const { rows } = await pool.query(
    "INSERT INTO admin_users (username, pass_hash, role) VALUES ($1, $2, $3) RETURNING id",
    [username, salt + ":" + hash, role || "viewer"]
  );
  const id = Number(rows[0].id);
  created.admins.push(id);
  return { id, username, password };
}

// Đặt trạng thái online ĐÚNG như game server: T12u — chỉ `online_at` quyết định (khác NULL = có socket);
// `last_seen_at` chỉ là số liệu hiển thị, đặt cố ý cũ/mới để chứng minh admin không đoán theo nó.
async function touchSeen(characterId, minutesAgo, onlineCol) {
  await pool.query(
    "UPDATE characters SET last_seen_at = now() - ($2 || ' minutes')::interval, online_at = $3::timestamptz WHERE id = $1",
    [characterId, String(minutesAgo), onlineCol || null]
  );
}

// LISTEN một kênh NOTIFY bằng một kết nối riêng (để kiểm payload hợp đồng với game server).
// Tên kênh theo SCHEMA (server/admin_channel.js): mặc định chính là kênh admin của DB/schema đang
// dùng, nên console chạy cùng PGOPTIONS sẽ NOTIFY đúng kênh mình đang nghe (trước đây tên cố định
// `ninja_admin` làm job song song nhận sự kiện của nhau).
async function listenChannel(channel) {
  const dbcfg = require(path.join(__dirname, "../../server/db/config"));
  const AC = require(path.join(__dirname, "../../server/admin_channel"));
  const { Client } = require(path.join(__dirname, "../../server/node_modules/pg"));
  const client = new Client({
    host: dbcfg.cfg.PGHOST || "127.0.0.1",
    port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: dbcfg.cfg.PGDATABASE,
    user: dbcfg.cfg.PGUSER,
    password: dbcfg.cfg.PGPASSWORD,
    options: process.env.PGOPTIONS || undefined,
  });
  await client.connect();
  const events = [];
  client.on("notification", (m) => {
    try { events.push(JSON.parse(m.payload)); } catch (e) { /* payload lạ */ }
  });
  const want = String(channel || AC.BASE);
  await client.query(AC.listenSql(want === AC.BASE ? await AC.channelOf(client) : want));
  return {
    events,
    waitFor(pred, ms) {
      return new Promise((resolve, reject) => {
        const end = Date.now() + (ms || 5000);
        const tick = () => {
          const hit = events.find(pred);
          if (hit) return resolve(hit);
          if (Date.now() > end) return reject(new Error("không nhận được NOTIFY khớp trong " + (ms || 5000) + "ms"));
          setTimeout(tick, 60);
        };
        tick();
      });
    },
    close: () => client.end().catch(() => {}),
  };
}

async function addErrorLog(characterId, cmd, message) {
  const { rows } = await pool.query(
    "INSERT INTO error_log (character_id, cmd, params, message, stack) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [characterId, cmd, JSON.stringify([1, 2]), message, "Error: " + message + "\n    at handler (test.js:1:1)"]
  );
  created.errors.push(Number(rows[0].id));
  return Number(rows[0].id);
}

// Removes only what this test run created: characters and accounts cascade to heroes/items/ledger
// rows, admin rows cascade to their audit rows, error_log rows are deleted by id.
async function cleanup() {
  try {
    if (created.errors.length) await pool.query("DELETE FROM error_log WHERE id = ANY($1::bigint[])", [created.errors]);
    if (created.characters.length) await pool.query("DELETE FROM characters WHERE id = ANY($1::bigint[])", [created.characters]);
    if (created.accounts.length) await pool.query("DELETE FROM accounts WHERE id = ANY($1::bigint[])", [created.accounts]);
    if (created.admins.length) await pool.query("DELETE FROM admin_users WHERE id = ANY($1::bigint[])", [created.admins]);
  } finally {
    created.errors = [];
    created.characters = [];
    created.accounts = [];
    created.admins = [];
  }
}

module.exports = {
  BASE, PORT, DB, check, summary, startService, stopService, Client,
  makeAccount, makeCharacter, addHero, addItem, makeAdmin, addErrorLog, touchSeen, listenChannel,
  cleanup, pool, created,
};
