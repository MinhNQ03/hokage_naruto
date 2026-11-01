// T12c — CHAT: hai người chơi nói chuyện thật qua WS (người thứ hai = "Chrome thứ hai" theo đúng
// cho phép của job: 2 Chrome HOẶC 1 Chrome + 1 WS), kiểm HỢP ĐỒNG mà client đọc:
//
//  · ChatWorldView.js:84-88  đọc `data.chats` của ChatMessage và vẽ dòng 0 ở TRÊN CÙNG.
//  · ChatWorldView.js:104    chỉ nhận tin `send_to == 0` cho tab Thế giới; :108 `unshift` tin mới.
//  · ChatPrivateView.js:124  bỏ tin `send_to == 0/-1`; :130 bỏ tin do chính mình gửi.
//  · ChatView.js:157-162     tab Bang khi chưa có bang -> câu "chưa gia nhập Guild" (client chặn trước).
//  · ChatLsvView (ChatWorldView.js:258+) đọc `LsvChatHistory.chats` — KHÔNG được lẫn tin thế giới.
//  · SendLatern -> push `Lantern` cho cả server (chữ chạy; ChatShoutView chỉ cho VIP 12 theo
//    goods2[11001].need_vip_lv).
//
// Ba lỗi hiển thị đã sửa ở client (PkRankView cùng đợt): (1) nhãn ô nhập tab Riêng bị ô nhập đè
// (ChatPrivateView.js:39-40), (2) mở tab Thế giới KHÔNG nạp lịch sử vì chỉ ChatView.getChatViewData()
// theo `_isChangeTablt` gửi ChatMessage (ChatWorldView.js:81-84), (3) câu "VIP1 trở lên" trái với
// điều kiện thật VIP 12 (ChatShoutView.js:46). Phép kiểm tĩnh ở cuối giữ cả ba.
// Chạy: MOCK_PORT=8974 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j74,public" \
//       node work/tools/tests/t12c_chat.js
const fs = require("fs");
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const SERVER = Number(process.env.T12C_SERVER || 1);
const CHAT_DIR = path.join(__dirname, "../../client/src/modules/chat");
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

// Push mà client nhận: Chat (tin mới), Lantern (chữ chạy). Pk/state push bỏ qua.
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect(name) {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  const api = { ws, name, pushes: [] };
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    // `Chat` vừa là reply vừa là push: frame ĐẦU là reply của lệnh đang chờ, các frame sau là push.
    if (pending) { const f = pending; pending = null; f(pkg); return; }
    if (pkg.func_name === "Chat" || pkg.func_name === "Lantern") api.pushes.push(pkg);
  });
  api.ask = (fn, params) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 6000);
    pending = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  return new Promise((res) => ws.on("open", () => res(api)));
}
const D = (r) => (r && r.data) || {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPlayer(tag) {
  const stamp = Date.now() + "_" + tag;
  const up = await auth("signup", ["t12c_c" + tag + String(Date.now()).slice(-5), "pw" + stamp.slice(-4)]);
  const si = await auth("signin", [up && up[0], null]); // signin cần mật khẩu: dùng token vừa cấp
  const s = await connect(tag);
  const lg = await s.ask("Login", [up[0], up[1], SERVER]);
  const pid = Number(D(lg).player_id) || 0;
  const nm = "T12C" + tag + String(Date.now()).slice(-4);
  await s.ask("CreateRole", [nm, ""]);
  // Như client thật: sau Login phải gửi PlayerInfo (index.js:412 bật cờ `_ready` — cờ này quyết định
  // socket có nhận được push `Chat`/`Lantern` của người khác hay không).
  await s.ask("PlayerInfo", []);
  s.me = pid;
  s.nm = nm;
  return s;
}

(async () => {
  console.log("== mock=" + PORT + " server=" + SERVER + " ==");
  const A = await newPlayer("a");
  const B = await newPlayer("b");
  check(A.me > 0 && B.me > 0 && A.me !== B.me, "hai người chơi thật khác id: " + A.me + " / " + B.me);

  // ---------- 1. Tab Thế giới: gửi -> người kia nhận NGAY (push Chat), mới nhất ở ĐẦU ----------
  const r1 = await A.ask("Chat", [0, "", "", "xin chao the gioi", 0]);
  check(!r1.error && (D(r1).chat || {}).msg === "xin chao the gioi" && D(r1).chat.send_to === 0,
    "A gửi tab Thế giới: reply `chat.send_to = 0` (ChatWorldView.js:104 nhận)");
  await wait(300);
  const bPush = B.pushes.filter((p) => p.func_name === "Chat").map((p) => p.data.chat);
  check(bPush.length === 1 && bPush[0].msg === "xin chao the gioi" && bPush[0].player_id === A.me,
    "B thấy tin của A NGAY qua push `Chat` (không cần mở lại tab): " + JSON.stringify(bPush.map((c) => c.msg)));
  const r2 = await A.ask("Chat", [0, "", "", "tin thu hai", 0]);
  check(!r2.error, "A gửi tin thứ hai");
  const hB = ((D(await B.ask("ChatMessage", [0]))).chats || []);
  check(hB.length >= 2 && hB[0].msg === "tin thu hai",
    "ChatMessage[0] trả MỚI NHẤT TRƯỚC (client vẽ phần tử 0 ở trên): " + JSON.stringify(hB.slice(0, 3).map((c) => c.msg)));

  // ---------- 2. Tab Bang khi chưa có bang: lỗi ĐÚNG LÝ DO, không lọt vào kênh thế giới ----------
  const g = await A.ask("Chat", [-1, "", "", "tin bang", 0]);
  check(!!g.error && /bang/i.test((g.error || {}).msg || ""),
    "chưa có bang -> Chat type -1 trả lỗi nêu đúng lý do (mã " + ((g.error || {}).code) + "): " + ((g.error || {}).msg || ""));
  const hW = ((D(await A.ask("ChatMessage", [0]))).chats || []);
  check(!hW.some((c) => c.msg === "tin bang"), "tin Bang KHÔNG lọt vào kênh Thế giới");
  const hG = ((D(await A.ask("ChatMessage", [-1]))).chats || []);
  check(hG.length === 0, "ChatMessage[-1] của người chưa có bang = rỗng: " + hG.length);

  // ---------- 3. Tab Riêng: tên -> id, chỉ hai người thấy ----------
  const idr = await A.ask("GetPlayerId", [B.nm]);
  check(Number(D(idr).playerId) === B.me, "GetPlayerId tên B -> đúng id (" + D(idr).playerId + ")");
  const pr = await A.ask("Chat", [-2, B.nm, B.me, "tin rieng", 0]);
  check(!pr.error && D(pr).chat.send_to === B.me, "A nhắn riêng cho B: `send_to` = id B");
  await wait(300);
  const privPush = B.pushes.filter((p) => p.func_name === "Chat" && p.data.chat.send_to > 0).map((p) => p.data.chat);
  check(privPush.length === 1 && privPush[0].msg === "tin rieng",
    "B nhận push tin riêng (ChatPrivateView.js:124 nhận `send_to > 0`)");
  const hP = ((D(await A.ask("ChatMessage", [-2]))).chats || []);
  check(hP.length === 1 && hP[0].msg === "tin rieng", "lịch sử tab Riêng của A có đúng tin riêng");
  const hW2 = ((D(await A.ask("ChatMessage", [0]))).chats || []);
  check(!hW2.some((c) => c.msg === "tin rieng"), "tin Riêng KHÔNG lọt vào kênh Thế giới");

  // ---------- 4. Liên SV: kênh riêng, không lẫn tin thế giới ----------
  const l1 = await A.ask("LsvChatSend", ["tin lien server"]);
  check(!l1.error, "A gửi kênh Liên SV");
  const lsv = ((D(await A.ask("LsvChatHistory"))).chats || []);
  // Kênh Liên SV là kênh CHUNG của mọi server (chat_store LSV_STORE = 0) nên có thể đã có tin của lần
  // chạy trước / của người khác; điều phải đúng là tin của mình CÓ mặt và tin thế giới KHÔNG có mặt.
  check(lsv.some((c) => c.msg === "tin lien server") && !lsv.some((c) => c.msg === "xin chao the gioi"),
    "LsvChatHistory có tin Liên SV của mình và KHÔNG có tin thế giới: " + JSON.stringify(lsv.map((c) => c.msg).slice(0, 4)));
  const hW3 = ((D(await A.ask("ChatMessage", [0]))).chats || []);
  check(!hW3.some((c) => c.msg === "tin lien server"), "tin Liên SV KHÔNG lẫn vào tab Thế giới");

  // ---------- 5. Hô to: chữ chạy cho cả server (push Lantern), nội dung rỗng bị từ chối ----------
  const empty = await A.ask("SendLatern", [""]);
  check(!!empty.error, "hô to nội dung rỗng -> lỗi tiếng Việt: " + ((empty.error || {}).msg || ""));
  const sh = await A.ask("SendLatern", ["ho to toan server"]);
  check(!sh.error, "A hô to (SendLatern)");
  await wait(300);
  const lant = B.pushes.filter((p) => p.func_name === "Lantern").map((p) => p.data.lantern);
  check(lant.length === 1 && /ho to toan server/.test(JSON.stringify(lant[0])),
    "B nhận chữ chạy `Lantern` có nội dung hô to (MainScene marquee đọc `msg`): " + JSON.stringify(lant[0] || {}).slice(0, 120));

  // ---------- 6. Chặn tái phát ở client (3 lỗi hiển thị đã sửa) ----------
  const src = (f) => fs.readFileSync(path.join(CHAT_DIR, f), "utf8");
  const priv = src("ChatPrivateView.js");
  check(/ChatPrivateView_name, null, cc\.color\.WHITE, null, 160, 40, 0\)/.test(priv) &&
    /_inputNameTxt\.width = 300/.test(priv),
    "ChatPrivateView.js: nhãn có width/anchor trái và ô nhập hẹp lại (nhãn không bị ô nhập đè)");
  const world = src("ChatWorldView.js");
  check(/init_bg[\s\S]*this\.getChatWorldData\(\);/.test(world) && /if \(this\._asked\) return;/.test(world),
    "ChatWorldView.js: khung chat TỰ nạp lịch sử khi dựng (không phụ thuộc `_isChangeTablt`)");
  const shout = src("ChatShoutView.js");
  check(/need_vip_lv/.test(shout) && !/LANSTR\.ChatPrivateView_vip1\)\;/.test(shout.split("\n").filter((l) => /initLabel\(0, 0/.test(l)).join("")),
    "ChatShoutView.js: mốc VIP lấy từ config goods2[11001].need_vip_lv, không dùng câu \"VIP1 trở lên\"");

  A.ws.close(); B.ws.close();
  console.log("\n== t12c_chat: " + passes + " PASS, " + fails + " FAIL ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("t12c_chat lỗi: " + (e && e.stack || e)); process.exit(1); });
