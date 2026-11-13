// T181 — lệnh `RuleVars []`: client (mainCtrl/RuleText.js) hỏi lúc vào màn chính để chữ Quy tắc/Thể lệ
// khớp đúng số server đang chạy. Hàm thuần, đọc cache RAM ⇒ rẻ.
// Tự đẩy lại khi số đổi (admin chỉnh tunable/quà hạng/lịch sự kiện): nhịp 5 s CHỈ khi có socket mở,
// so sánh JSON của build() với lần trước và CHỈ gửi khi khác ⇒ không spam, không đụng tunables.js.
const RV = require("../rule_vars");

const TICK_MS = 5000;
let last = null;
let timer = null;

function tick() {
  let AN;
  try { AN = require("../admin_notify"); } catch (e) { return; }
  const socks = AN.sockets;
  if (!socks || !socks.size) return;
  let json;
  try { json = JSON.stringify(RV.build()); } catch (e) { return; }
  if (last === null) { last = json; return; }   // lần đầu chỉ ghi mốc (Login/mở màn tự hỏi)
  if (json === last) return;
  last = json;
  const msg = JSON.stringify({ func_name: "RuleVars", data: JSON.parse(json) });
  for (const [, set] of socks) {
    for (const ws of set) {
      try { if (ws._ready) ws.send(msg); } catch (e) { /* socket đã đóng */ }
    }
  }
}
if (!timer && process.env.RULE_VARS_WATCH !== "0") {
  timer = setInterval(tick, TICK_MS);
  if (timer.unref) timer.unref();
}

module.exports = {
  RuleVars: () => RV.build(),
};
