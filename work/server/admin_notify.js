// T7a — cầu nối từ web admin sang tiến trình game.
//
// Admin console ghi thẳng vào Postgres (transaction + ledger + admin_audit_log) rồi `pg_notify`
// kênh `ninja_admin`. Module này LISTEN kênh đó và, nếu nhân vật đang online ở tiến trình game này,
// cập nhật state trong RAM và đẩy `PlayerAttr` — người chơi thấy vàng/kim cương/thể lực/VIP/cấp đổi
// ngay, không phải đăng nhập lại. Khoá tài khoản thì đóng kết nối của nhân vật đó.
//
// Không ghi DB ở đây: DB đã được admin cập nhật trong một transaction duy nhất (việc lưu state sau
// mỗi lệnh là T5b), module này chỉ đồng bộ state RAM của kết nối đang mở.
const { pool } = require("./db/config");

// ledger kind (do admin gửi) -> tên field trong state.attr
const ATTR_FIELD = { gold: "gold", stone: "stone", sp: "sp", vip: "vip_lv", level: "team_lv" };
const CHANNEL = "ninja_admin";

const connections = new Set();
let listener = null;
let starting = null;

// index.js gọi sau khi Login nạp xong nhân vật cho kết nối này.
function track(ws) {
  connections.add(ws);
}

function untrack(ws) {
  connections.delete(ws);
}

function liveState(ws) {
  return ws && ws._state ? ws._state : null;
}

function pushAttr(ws, st) {
  try {
    ws.send(JSON.stringify({ func_name: "PlayerAttr", data: st.attr }));
  } catch (e) {
    // kết nối vừa đóng — không có gì phải làm
  }
}

function onCharacterAdjust(ev) {
  let touched = 0;
  for (const ws of connections) {
    const st = liveState(ws);
    if (!st || !st.player || Number(st.player.id) !== Number(ev.character_id)) continue;
    for (const ch of ev.changes || []) {
      const field = ATTR_FIELD[ch.kind];
      if (field && st.attr[field] !== undefined) st.attr[field] = ch.after;
    }
    pushAttr(ws, st);
    touched += 1;
  }
  return touched;
}

function onAccountBan(ev) {
  let kicked = 0;
  for (const ws of connections) {
    const st = liveState(ws);
    if (!st || !st.player || Number(st.player.user_id) !== Number(ev.account)) continue;
    try {
      ws.send(JSON.stringify({ func_name: "Login", error: { code: 4, msg: "Tài khoản đã bị khóa" }, data: {} }));
      setTimeout(() => { try { ws.close(); } catch (e) { /* đã đóng */ } }, 100);
    } catch (e) { /* kết nối đã đóng */ }
    kicked += 1;
  }
  return kicked;
}

function handle(payload) {
  let ev;
  try { ev = JSON.parse(payload); } catch (e) { return; }
  if (!ev || !ev.type) return;
  if (ev.type === "character_adjust") {
    const n = onCharacterAdjust(ev);
    if (n) console.log("[admin-notify] đẩy PlayerAttr cho nhân vật " + ev.character_id + " (" + n + " kết nối)");
  } else if (ev.type === "account_ban") {
    const n = onAccountBan(ev);
    if (n) console.log("[admin-notify] ngắt " + n + " kết nối của tài khoản bị khoá " + ev.account);
  }
}

function listen() {
  pool.connect().then((client) => {
    listener = client;
    client.on("notification", (msg) => { if (msg.channel === CHANNEL) handle(msg.payload); });
    client.on("error", (e) => {
      console.log("[admin-notify] mất kết nối LISTEN: " + e.message);
      listener = null;
      setTimeout(start, 5000);
    });
    return client.query("LISTEN " + CHANNEL).then(() => {
      console.log("[admin-notify] đang nghe kênh " + CHANNEL + " (thay đổi từ web admin)");
    });
  }).catch((e) => {
    console.log("[admin-notify] không LISTEN được: " + e.message);
    listener = null;
    setTimeout(start, 5000);
  });
}

function start() {
  if (starting) return starting;
  starting = Promise.resolve().then(listen);
  return starting;
}

module.exports = { start, track, untrack, handle, CHANNEL, ATTR_FIELD, connections };
