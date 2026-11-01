// T5c hồi quy: ĐĂNG NHẬP ĐỒNG THỜI trên mock vừa khởi động (danh bạ tên còn "lạnh") không được treo.
//
// Lỗi gốc (đo được khi chạy tải T5c): db/characters.getOrCreate giữ MỘT kết nối pool trong lúc chờ
// NAME_INDEX.ensureLoaded() — mà ensureLoaded cũng cần một kết nối. 20 lượt Login cùng lúc (lúc ramp
// 150 người/server) giữ hết 20 kết nối và cùng chờ bản nạp danh bạ → pool cạn vĩnh viễn: mock không
// trả lời, hàng đợi persist dồn 2508 lượt, Postgres thì rảnh, không có lỗi nào trong log.
// Sửa: nạp danh bạ TRƯỚC khi giữ kết nối (db/characters.js).
//
// Test tự restart mock (MOCK_TEST=1) để danh bạ tên chắc chắn "lạnh", rồi mở N Login song song cùng
// lúc; phải xong trong hạn. In PASS/FAIL, exit code ≠ 0 nếu treo/thiếu.
const path = require("path");
const fs = require("fs");
const http = require("http");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { pool } = require(path.join(__dirname, "../../server/db/config"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const SERVER_DIR = path.join(__dirname, "../../server");
const REPORT_DIR = path.join(__dirname, "../reports/T5c");
const MOCK_LOG = path.join(REPORT_DIR, "t5c_login_pool_mock.log");
const PARALLEL = Number(process.env.T5C_PARALLEL || 40);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function httpCall(method, urlPath, body, timeoutMs = 20000) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: urlPath, method }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res({ code: r.statusCode, body: d }));
    });
    req.on("error", () => res({ code: 0, body: "" }));
    req.setTimeout(timeoutMs, () => { req.destroy(); res({ code: 0, body: "", timeout: true }); });
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const auth = async (api, args) => {
  const r = await httpCall("POST", "/auth?api=" + api, args);
  try { return JSON.parse(r.body); } catch (e) { return null; }
};
const ready = async () => (await httpCall("GET", "/static/clientConfigData.json", undefined, 2000)).code === 200;

function startMock() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const out = fs.openSync(MOCK_LOG, "a");
  fs.writeSync(out, "\n=== restart " + new Date().toISOString() + " (danh bạ tên lạnh) ===\n");
  const env = Object.assign({}, process.env, { MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "1" });
  const child = spawn(process.execPath, ["index.js"], { cwd: SERVER_DIR, env, detached: true, stdio: ["ignore", out, out] });
  child.unref();
  return child;
}

function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
  let pending = null;
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].includes(pkg.func_name)) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  ws.on("error", () => {});
  const ask = (fn, params, ms = 25000) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res({ timeout: true }); }, ms);
    pending = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  return new Promise((r) => ws.on("open", () => r({ ws, ask })));
}

(async () => {
  // Test này TỰ restart mock (spawn `node index.js` thừa hưởng env) → phải chắc chắn đang trỏ DB test.
  // Nếu thiếu PGDATABASE, server sẽ rơi về db.env (DB thật "ninja"); MOCK_RESET=1 có chặn, nhưng báo
  // lỗi rõ ràng ở đây tốt hơn là để mock mới chết với EADDRINUSE khó hiểu.
  if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
    console.log("FAIL  cần PGDATABASE=..._test khi chạy test này (đang: " + (process.env.PGDATABASE || "(trống → db.env)") + ")");
    console.log("T5C LOGIN POOL: FAIL (1)");
    process.exit(2);
  }
  // Mock mới, DB sạch → danh bạ tên chưa được nạp (đúng lúc ramp của một server thật).
  await httpCall("GET", "/__shutdown");
  for (let i = 0; i < 60; i++) { if (!(await ready())) break; await sleep(100); }
  const child = startMock();
  // CHỜ mock sẵn sàng, đừng đoán bằng một con số: 400 ms đủ khi máy rảnh nhưng KHÔNG đủ khi regress
  // chạy 4 phần song song (migrate + nạp module chậm hơn) — lần chờ cứng cũ làm 2 kiểm tra dưới FAIL
  // dù mock vẫn lên, rồi cả bài kiểm "40 Login song song" không được chạy đúng.
  let up = false;
  for (let i = 0; i < 300 && !up; i += 1) { if (await ready()) up = true; else await sleep(100); }
  check(child.exitCode === null, "mock khởi động lại (MOCK_RESET=1)");
  check(up, "mock trả lời HTTP sau khi lên");

  const stamp = Date.now();
  const accounts = await Promise.all(
    Array.from({ length: PARALLEL }, (_, i) => auth("signup", ["t5cpool_" + stamp + "_" + i, "pw" + stamp]))
  );
  check(accounts.every((a) => Array.isArray(a) && a.length === 2), "tạo " + PARALLEL + " tài khoản");

  // Đúng điểm chết trước đây: N Login song song ngay khi danh bạ tên còn lạnh. Giữ khoá bảng
  // characters để mọi Login cùng dồn vào một lúc (giống ramp 150 người/server): mỗi Login đã giữ một
  // kết nối pool khi chờ khoá, nên nếu nó còn phải chờ nạp danh bạ (cũng cần kết nối) là cạn pool.
  const locker = await pool.connect();
  await locker.query("BEGIN");
  await locker.query("LOCK TABLE characters IN ACCESS EXCLUSIVE MODE");
  const t0 = Date.now();
  const socks = [];
  const jobs = accounts.map(async (a) => {
    const s = await connect();
    socks.push(s);
    const r = await s.ask("Login", [a[0], a[1], 1], 20000);
    let ok = !!(r.data && r.data.player_id);
    if (ok) {
      const info = await s.ask("PlayerInfo", [], 20000);
      ok = !!(info.data && info.data.player_attr);
    }
    s.ws.close();
    return ok;
  });
  await sleep(900);                                  // để các Login dồn hết vào hàng chờ khoá
  await locker.query("ROLLBACK");                    // thả khoá: ai đang giữ kết nối thì chạy tiếp
  locker.release();
  const results = await Promise.all(jobs);
  const ms = Date.now() - t0;
  const okN = results.filter(Boolean).length;
  check(okN === PARALLEL, PARALLEL + " Login song song xong trong " + ms + " ms (" + okN + "/" + PARALLEL + ")");

  // Và mock còn phục vụ bình thường sau đó (không kẹt hàng đợi): một lệnh ghi phải trả lời nhanh.
  const s = await connect();
  const acc2 = await auth("signup", ["t5cpool_after_" + stamp, "pw" + stamp]);
  const lg = await s.ask("Login", [acc2[0], acc2[1], 1]);
  const t1 = Date.now();
  const box = await s.ask("BuyBox", [1, 1]);
  check(!!lg.data && !!box.data && Date.now() - t1 < 5000, "sau khi tải: BuyBox trả lời trong " + (Date.now() - t1) + " ms");
  // Ghi xong có thể mất vài chục ms (ghi sau khi đã trả lời) — chờ hàng đợi rỗng, tối đa 5 s.
  let persist = null;
  for (let i = 0; i < 50; i++) {
    const met = await httpCall("GET", "/__metrics");
    try { persist = JSON.parse(met.body).persist; } catch (e) { persist = null; }
    if (persist && persist.queued === 0) break;
    await sleep(100);
  }
  check(!!persist && persist.queued === 0, "hàng đợi persist rỗng sau khi xong (" + (persist ? persist.queued : "?") + " chờ)");
  s.ws.close();

  console.log(fails ? "T5C LOGIN POOL: FAIL (" + fails + ")" : "T5C LOGIN POOL: PASS");
  await pool.end().catch(() => {});
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("CRASH " + (e && e.stack || e)); process.exit(2); });
