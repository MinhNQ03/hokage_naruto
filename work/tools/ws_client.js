// MỘT client WebSocket dùng chung cho mọi test/tool trong regress.
//
// LOẠI LỖI đã sinh ra file này (T3q5 "báo lỗi sai", chỉ đỏ khi máy tải nặng): mỗi test tự viết một
// biến slot duy nhất cho lệnh đang chờ rồi gán hàm callback nhận "gói kế tiếp" — tức là khớp reply
// theo THỨ TỰ, chỉ một slot. Khi máy tải, reply của lệnh TRƯỚC tới muộn (sau timeout) và bị lệnh SAU
// nhận nhầm: test `t3q5_error_text` thấy `CrossArenaFight` trả "Không đủ kim cương (cần 200)" của
// `BuyBox`, và `AfterFight` "thành công" bằng reply của lệnh khác. Nay:
//   - reply khớp theo `func_name` (server luôn trả `{func_name, data|error}`), mỗi tên một hàng đợi
//     FIFO ⇒ hai lệnh cùng tên đang bay không đè nhau;
//   - gói KHÔNG có ai chờ (push PlayerAttr/Item/… hoặc reply muộn) bị BỎ QUA, không bao giờ giao cho
//     lệnh khác;
//   - timeout trả `{timeout:true, func_name}` rõ ràng; reply muộn của lệnh đã timeout bị LOẠI (đánh
//     dấu "mồ" theo tên, hết hạn sau LATE_TTL_MS) để nó không rơi vào lệnh cùng tên gửi sau đó;
//   - `packets` giữ mọi gói nhận được (test cần đọc push), `pushes` chỉ gói không khớp ai.
//
// Dùng:
//   const WSC = require("../ws_client");            // từ work/tools/tests/… (thêm ../ nếu sâu hơn)
//   const c = await WSC.connect();                  // mặc định ws://127.0.0.1:$MOCK_PORT/rpc
//   const r = await c.ask("Login", [u, p, 1]);      // r = {func_name, data} | {timeout:true}
//   const r2 = await c.ask("BuyBox", [1, 1], 8000); // ms tuỳ chọn
//   c.close();
// Test/tool KHÔNG được tự viết lại mẫu pending-theo-thứ tự: bước regress `ws_client_audit` sẽ FAIL.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));

// Reply muộn của một lệnh đã timeout chỉ bị "mồ" trong khoảng này; quá hạn thì thôi (để một lệnh
// cùng tên gửi sau không bị ăn nhầm reply của chính nó mãi mãi).
const LATE_TTL_MS = 60000;
const DEFAULT_TIMEOUT_MS = 10000;

function urlOf(target) {
  if (typeof target === "string" && target) {
    return /^wss?:\/\//.test(target) ? target : "ws://127.0.0.1:" + target + "/rpc";
  }
  const port = Number(target || process.env.MOCK_PORT || 8899);
  return "ws://127.0.0.1:" + port + "/rpc";
}

// Nối tới mock; trả client đã sẵn sàng (Promise resolve khi socket mở).
//   connect()                     — MOCK_PORT
//   connect(8971)                 — cổng
//   connect("ws://host:port/rpc") — URL đầy đủ
//   connect(port, { defaultTimeoutMs, onPush(name, pkg) })
function connect(target, opts) {
  const options = opts || {};
  const ws = new WebSocket(urlOf(target));
  const waiters = new Map();   // func_name -> [{resolve, timer}]
  const late = new Map();      // func_name -> {n, at} reply muộn phải bỏ
  const packets = [];          // mọi gói đã nhận, đúng thứ tự
  const pushes = [];           // gói không có ai chờ (push thật / reply muộn)
  const pushSubs = new Map();  // func_name -> [cb]
  const stats = { replies: 0, pushes: 0, lateDropped: 0, timeouts: 0 };

  function expireLate(name) {
    const t = late.get(name);
    if (t && Date.now() - t.at > LATE_TTL_MS) late.delete(name);
  }

  ws.on("message", (raw) => {
    let pkg;
    try { pkg = JSON.parse(raw.toString()); } catch (e) { return; }
    packets.push(pkg);
    const name = pkg.func_name;
    const q = waiters.get(name);
    if (q && q.length) {
      expireLate(name);
      const tomb = late.get(name);
      if (tomb && tomb.n > 0) {
        // Reply muộn của lượt đã timeout: LOẠI, không giao cho lệnh đang chờ (cùng tên).
        tomb.n -= 1;
        stats.lateDropped += 1;
        if (!tomb.n) late.delete(name);
        return;
      }
      const w = q.shift();
      if (!q.length) waiters.delete(name);
      clearTimeout(w.timer);
      stats.replies += 1;
      w.resolve(pkg);
      return;
    }
    // Không ai chờ tên này: push của server hoặc reply muộn không có chỗ nhận.
    stats.pushes += 1;
    pushes.push(pkg);
    const subs = pushSubs.get(name);
    if (subs) for (const cb of subs.slice()) { try { cb(pkg); } catch (e) { /* test tự lo */ } }
  });
  ws.on("error", () => {});

  const client = {
    ws, packets, pushes, stats,
    // Đăng ký nghe push theo tên (không ảnh hưởng ask()).
    onPush(name, cb) {
      if (!pushSubs.has(name)) pushSubs.set(name, []);
      pushSubs.get(name).push(cb);
      return client;
    },
    // Gửi một lệnh; resolve bằng ĐÚNG gói có func_name đó (không phải "gói kế tiếp").
    ask(fn, params, ms) {
      return new Promise((resolve) => {
        const q = waiters.get(fn) || [];
        waiters.set(fn, q);
        const entry = { resolve: null, timer: null };
        entry.timer = setTimeout(() => {
          const cur = waiters.get(fn) || [];
          const i = cur.indexOf(entry);
          if (i >= 0) cur.splice(i, 1);
          if (!cur.length) waiters.delete(fn);
          stats.timeouts += 1;
          expireLate(fn);
          const t = late.get(fn) || { n: 0, at: 0 };
          late.set(fn, { n: t.n + 1, at: Date.now() });
          resolve({ timeout: true, func_name: fn });
        }, ms || options.defaultTimeoutMs || DEFAULT_TIMEOUT_MS);
        entry.resolve = (pkg) => resolve(pkg);
        q.push(entry);
        ws.send(JSON.stringify({ func_name: fn, params: params === undefined ? [] : params }));
      });
    },
    close() {
      try { ws.close(); } catch (e) { /* đã đóng */ }
    },
    // Chờ một push có tên cụ thể (test cần đọc gói server tự đẩy).
    waitPush(name, ms) {
      return new Promise((resolve) => {
        const t = setTimeout(() => resolve(null), ms || 3000);
        client.onPush(name, (pkg) => { clearTimeout(t); resolve(pkg); });
      });
    },
  };
  return new Promise((resolve, reject) => {
    ws.on("open", () => resolve(client));
    ws.on("error", reject);
  });
}

module.exports = { connect, urlOf, DEFAULT_TIMEOUT_MS, LATE_TTL_MS };
