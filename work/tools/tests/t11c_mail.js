// T11C — thư tân thủ (#26). Đặc tả: work/docs/game_spec/account.md mục 4 + thu.md.
// Luật đang kiểm:
//  1. Tài khoản mới mở hòm thư là có ĐÚNG MỘT "Thư tân thủ" (message_type 3 = hệ thống), chưa đọc.
//  2. Thư KHÔNG mang quà (config không có bảng thư; gói khởi đầu là global_var.INIT_* + starter.json),
//     nên quà hiển thị sai numbering ActiveItem ("ninja id 0 ×1.000.000") không thể tái diễn.
//  3. Đăng nhập lại (kể cả lần thứ hai trong cùng phiên) KHÔNG sinh thư trùng — chống trùng ở DB
//     (`mail_kind_uniq` trên (character_id, params->>'kind')).
//  4. Nhân vật khác cũng có đúng 1 thư của chính mình (không lẫn thư của người khác).
// Chạy: MOCK_PORT=8943 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j43,public" \
//       node work/tools/tests/t11c_mail.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 5000);
      pending = (pkg) => { clearTimeout(t); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const D = (r) => (r && r.data) || {};
const mailList = async (s) => D(await s.ask("MessageInfo", [])).messages || [];
const paramsOf = (m) => { try { return JSON.parse(m.params || "{}"); } catch (e) { return {}; } };

async function login(user, pass, playerId) {
  const s = await connect();
  await s.ask("Login", [user, pass, playerId || 1]);
  await s.ask("PlayerInfo", []);
  return s;
}

(async () => {
  console.log("== mock=" + PORT + " ==");
  const stamp = Date.now();
  const up = await auth("signup", ["t11c_mail_" + stamp, "pw" + stamp]);
  const s = await login(up[0], up[1]);

  // ---- 1. tài khoản mới: đúng 1 thư tân thủ, chưa đọc, không quà ----
  const list = await mailList(s);
  check(list.length === 1, "tài khoản mới có " + list.length + " thư (kỳ vọng 1 = thư tân thủ)");
  const m = list[0] || {};
  const p = paramsOf(m);
  check(p.kind === "newbie", "thư tân thủ: params.kind = " + p.kind + " · tiêu đề/nội dung = " + String(p.intro || "").split("\n")[0]);
  check(Number(m.message_type) === 3, "message_type = " + m.message_type + " (3 = thư hệ thống, Mail.js:27-47)");
  check(Number(m.box_id) === 0 && !p.items, "thư không kèm rương/quà (box_id=" + m.box_id + ", items=" + JSON.stringify(p.items) + ") nên không thể hiện sai numbering");
  check(Number(m.has_read) === 0, "thư chưa đọc (has_read=" + m.has_read + ")");

  // ---- 2. đọc thư: không lỗi, thư biến mất khỏi danh sách ----
  const r = await s.ask("ReadMessage", [m.id]);
  check(!r.error, "ReadMessage[" + m.id + "] = " + (r.error ? r.error.msg : "ok"));
  // Thư hệ thống đọc rồi mà không có quà vẫn hiện "đã đọc" (MailView.js:59 — chỉ ẩn thư KHÔNG phải
  // TYPE_SYS hoặc thư đã có params.items), nên vẫn là 1 thư nhưng has_read = 1.
  const after = await mailList(s);
  check(after.length === 1 && Number(after[0].has_read) === 1,
    "sau khi nhận: " + after.length + " thư, has_read = " + (after[0] || {}).has_read + " (đúng luật ẩn thư của MailView.js:59)");
  const r2 = await s.ask("ReadMessage", [m.id]);
  check(!!r2.error, "đọc lại thư đã nhận = lỗi (không nhân đôi quà): " + ((r2.error || {}).msg || ""));

  // ---- 3. đăng nhập lại KHÔNG gửi trùng: vẫn đúng 1 dòng thư, cùng id ----
  const ids = (list) => list.map((x) => Number(x.id)).sort((a, b) => a - b).join(",");
  const s2 = await login(up[0], up[1]);
  const list2 = await mailList(s2);
  check(ids(list2) === String(m.id), "đăng nhập lại: id thư = [" + ids(list2) + "] (kỳ vọng [" + m.id + "] — không sinh thư trùng)");
  const s3 = await login(up[0], up[1]);
  const list3 = await mailList(s3);
  check(ids(list3) === String(m.id), "đăng nhập lần 3: id thư = [" + ids(list3) + "] (kỳ vọng [" + m.id + "])");

  // ---- 4. nhân vật khác: thư của chính mình, không lẫn ----
  const up2 = await auth("signup", ["t11c_mail_b_" + stamp, "pw" + stamp]);
  const sb = await login(up2[0], up2[1]);
  const lb = await mailList(sb);
  const pa = paramsOf(lb[0] || {});
  check(lb.length === 1 && pa.kind === "newbie", "tài khoản thứ hai: " + lb.length + " thư tân thủ của chính nó");
  check(!lb.some((x) => Number(x.id) === Number(m.id)), "id thư của hai tài khoản khác nhau (mỗi nhân vật một dòng)");

  s.close(); s2.close(); s3.close(); sb.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message); process.exit(1); });
