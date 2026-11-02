// CLICK KIT — thư viện dùng chung cho fixture.js / open.js / act.js và các kịch bản.
//
// Nguyên tắc (skill ninja-playtest, mục "Verify mode"):
//   * DỰNG TRẠNG THÁI BẰNG SCRIPT: /auth signup → WS Login → console GM (work/admin/api/adjust.js, lõi)
//     → SetLastGuide. Không click qua đăng ký / hướng dẫn tân thủ.
//   * MỞ MÀN THẲNG bằng tên (open.js) — được phép trong Verify mode.
//   * HÀNH VI CẦN KIỂM thì phải là CLICK THẬT trên nút thật (/click ở toạ độ đọc từ /ui hoặc DOM).
//   * Một môi trường cho cả bộ kịch bản: `env.sh up <slot>` (mock/client/Chrome/schema theo slot).
const fs = require("fs");
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const DIR = __dirname;
const WORK = path.join(DIR, "..", "..");
const REPO = path.join(WORK, "..");
const DEFAULT_SLOT = Number(process.env.CLICK_SLOT || 1);

// Gói PUSH của server (không phải câu trả lời của một lệnh) — phải bỏ qua khi chờ reply.
const PUSH = new Set(["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "LanternInfo", "Lantern", "Mail"]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function portsOf(slot) {
  const s = Number(slot || DEFAULT_SLOT);
  return { slot: s, mock: 30000 + 100 * s, client: 30001 + 100 * s, player: 30002 + 100 * s, admin: 30003 + 100 * s, schema: "c" + s };
}

// Trạng thái môi trường do `env.sh up` ghi ra (work/tools/click/.env.<slot>).
function loadState(slot) {
  const s = Number(slot || DEFAULT_SLOT);
  const f = path.join(DIR, ".env." + s);
  if (!fs.existsSync(f)) {
    const p = portsOf(s);
    throw new Error("chưa có môi trường slot " + s + " — chạy trước: bash work/tools/click/env.sh up " + s +
      " (hoặc tạo " + f + ")");
  }
  const st = JSON.parse(fs.readFileSync(f, "utf8"));
  // Cổng + schema luôn suy ra từ slot (một nguồn duy nhất), state chỉ giữ thông tin phụ.
  return Object.assign({}, portsOf(s), st);
}

// Cấu hình dùng trong kịch bản: {slot} hoặc chính object state.
function cfg(slotOrState) {
  if (slotOrState && typeof slotOrState === "object") return Object.assign(portsOf(slotOrState.slot), slotOrState);
  return loadState(slotOrState);
}

async function getJson(url, timeoutMs) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs || 15000);
  try {
    const r = await fetch(url, { signal: ac.signal });
    const txt = await r.text();
    try { return JSON.parse(txt); } catch (e) { return { error: txt, status: r.status }; }
  } finally { clearTimeout(t); }
}

async function postJson(url, body, timeoutMs) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs || 15000);
  try {
    const r = await fetch(url, { method: "POST", body: JSON.stringify(body), signal: ac.signal });
    const txt = await r.text();
    try { return JSON.parse(txt); } catch (e) { return { error: txt, status: r.status }; }
  } finally { clearTimeout(t); }
}

// /auth của mock: {api: signup|login|...} + mảng tham số.
const auth = (c, api, args) => postJson("http://127.0.0.1:" + c.mock + "/auth?api=" + api, args || []);

// Một client WS khớp REPLY THEO TÊN LỆNH (bài học J48: khớp theo thứ tự sẽ nhận nhầm reply muộn).
function connect(c) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + c.mock);
    const waiters = new Map(); // func_name -> [resolve]
    const late = [];
    ws.on("message", (raw) => {
      let pkg;
      try { pkg = JSON.parse(raw.toString()); } catch (e) { return; }
      const name = pkg && pkg.func_name;
      if (!name || PUSH.has(name)) return;
      const list = waiters.get(name);
      if (list && list.length) { waiters.get(name).shift()(pkg); return; }
      late.push(name);
      if (late.length > 200) late.shift();
    });
    ws.on("error", reject);
    ws.on("open", () => resolve({
      ws,
      lateNames: () => late.slice(),
      ask(fn, params, ms) {
        const timeout = ms || 8000;
        return new Promise((res) => {
          const list = waiters.get(fn) || [];
          let done = false;
          const timer = setTimeout(() => { if (!done) { done = true; res({ timeout: true, func_name: fn }); } }, timeout);
          list.push((pkg) => { if (done) return; done = true; clearTimeout(timer); res(pkg); });
          waiters.set(fn, list);
          try { ws.send(JSON.stringify({ func_name: fn, params: params || [] })); } catch (e) { /* socket đóng */ }
        });
      },
      close() { try { ws.close(); } catch (e) { /* đã đóng */ } },
    }));
  });
}

// ---------- Chrome (player.js): chỉ /click, /ui, /shot, /log, /eval để ĐỌC ----------
function nav(c, opts) {
  const { makeNav } = require("../screen_nav");
  return makeNav(c.player, (opts && opts.shots) || path.join(DIR, "shots"));
}

// Nhãn đang hiện trên màn (cocos label) — dùng để kiểm "màn đã vẽ xong" và tìm nút theo chữ.
async function labels(c) {
  const r = await getJson("http://127.0.0.1:" + c.player + "/ui");
  return (r.nodes || []).filter((n) => n.type === "label").map((n) => n.text);
}

// Tìm node theo nhãn: khớp CHÍNH XÁC trước, rồi khớp chứa (không phân biệt hoa/thường).
async function findNodes(c, q) {
  const r = await getJson("http://127.0.0.1:" + c.player + "/ui?q=" + encodeURIComponent(q));
  return r.nodes || [];
}

async function waitFor(fn, label, timeoutMs, intervalMs) {
  const end = Date.now() + (timeoutMs || 15000);
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(intervalMs || 400);
  }
  return null;
}

// "Màn đã vẽ xong": có ít nhất một nhãn trong danh sách mốc VÀ số label ổn định giữa hai lần đọc.
async function waitDrawn(c, markers, timeoutMs) {
  const m = (markers || []).map((x) => String(x).toLowerCase());
  return waitFor(async () => {
    const l1 = await labels(c);
    if (!l1.length) return null;
    const hit = m.length === 0 ? true : l1.some((t) => m.some((k) => String(t || "").toLowerCase().indexOf(k) >= 0));
    if (!hit) return null;
    await sleep(300);
    const l2 = await labels(c);
    if (l2.length !== l1.length) return null;
    return l1;
  }, "vẽ xong", timeoutMs || 15000, 400);
}

// Ảnh: mỗi kịch bản một thư mục, tên file theo bước.
async function shot(c, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const r = await getJson("http://127.0.0.1:" + c.player + "/shot?path=" + encodeURIComponent(file));
  return r && r.ok ? file : null;
}

async function log(c) {
  return getJson("http://127.0.0.1:" + c.player + "/log");
}

function dbSql(c, sql, params) {
  // Chạy SQL trên DB test của slot bằng tiến trình con (env PGOPTIONS trỏ schema của slot).
  const { execFileSync } = require("child_process");
  const out = execFileSync(process.execPath, [path.join(DIR, "db.js"), "--slot", String(c.slot),
    "--sql", sql, ...(params ? ["--params", JSON.stringify(params)] : [])], {
    env: Object.assign({}, process.env, { PGDATABASE: c.db || "ninja_test" }), encoding: "utf8", timeout: 60000,
  });
  try { return JSON.parse(out); } catch (e) { return []; }
}

// ---------- kết quả kịch bản ----------
class Result {
  constructor(name) { this.name = name; this.pass = 0; this.fail = 0; this.items = []; this.t0 = Date.now(); this.images = []; }
  check(label, cond, detail) {
    if (cond) { this.pass += 1; console.log("PASS  " + label + (detail ? " — " + detail : "")); }
    else { this.fail += 1; console.log("FAIL  " + label + (detail ? " — " + detail : "")); }
    this.items.push({ label, ok: !!cond, detail: detail || "" });
    return !!cond;
  }
  image(file) { if (file) this.images.push(file); return file; }
  seconds() { return Math.round((Date.now() - this.t0) / 100) / 10; }
  summary() {
    console.log("\n" + (this.fail ? "FAIL" : "PASS") + "  kịch bản " + this.name + ": " + this.pass + " kiểm tra đạt, " +
      this.fail + " lỗi, " + this.seconds() + " s");
    if (this.images.length) console.log("Ảnh: " + this.images.join(", "));
    return { name: this.name, pass: this.pass, fail: this.fail, seconds: this.seconds(), items: this.items, images: this.images };
  }
}

// Đăng nhập Chrome bằng CLICK THẬT (ô nhập + nút Đăng nhập) rồi chờ vào làng.
async function loginBrowser(c, acc, opts) {
  const { loginToHome } = require("../screen_nav");
  const n = nav(c);
  const r = await loginToHome(n, Object.assign({ acc: acc.user, pass: acc.pass, server: acc.server || 1 }, opts || {}));
  return { ok: r.ok, why: r.why, nav: n };
}

module.exports = {
  DIR, WORK, REPO, DEFAULT_SLOT, PUSH, sleep, portsOf, loadState, cfg,
  getJson, postJson, auth, connect, nav, labels, findNodes, waitFor, waitDrawn, shot, log, dbSql,
  Result, loginBrowser,
};
