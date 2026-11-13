// T177 GIỜ VÀNG — x rơi đồ theo khung giờ (người dùng giao thiết kế 13/11: "nhiều mảnh nhưng tránh lạm phát").
// Luật (mọi số là tunable `golden_hour.*`, admin chỉnh không cần deploy):
//   · ải THƯỜNG (difficult 1) + ANH HÙNG (difficult 2): x`mul` lượt rơi trong khung w1 / w2 mỗi ngày;
//   · ANH HÙNG thêm cả ngày Thứ 7 + Chủ nhật (`elite_weekend`) — ải này vốn giới hạn lượt/ngày;
//   · TRANH BÁ: rương mỗi đợt (mở rương + càn quét) x`mul` cả ngày Chủ nhật (`ninja_sunday`);
//   · chỉ nhân LƯỢT RƠI (bốc thêm một lần độc lập từ đúng bảng rơi của ải), KHÔNG nhân vàng/exp;
//   · trần `daily_cap` lượt ải được nhân mỗi ngày/nhân vật (thường + anh hùng cộng chung; Tranh Bá không tính).
// Thông báo: chữ chạy (LanternInfo) lúc bắt đầu + 10 phút trước khi hết — xem lanterns() và admin_notify tick.
require("./vn_time");
const TUNE = require("./tunables");
const S = require("./state");

const KIND = { STAGE: "stage", ELITE: "elite", NINJA: "ninja" };
const WARN_MIN = 10;              // báo "sắp hết" trước 10 phút
const LANTERN_ID_BASE = 970000000; // id chữ chạy riêng, không đụng id thông báo admin (bảng announcements)

const num = (k) => Number(TUNE.get(k)) || 0;
function cfg() {
  return {
    on: num("golden_hour.enabled") > 0,
    mul: Math.max(1, num("golden_hour.mul") || 1),
    windows: [[num("golden_hour.w1_start"), num("golden_hour.w1_end")], [num("golden_hour.w2_start"), num("golden_hour.w2_end")]]
      .filter(([a, b]) => b > a),
    eliteWeekend: num("golden_hour.elite_weekend") > 0,
    ninjaSunday: num("golden_hour.ninja_sunday") > 0,
    cap: Math.max(0, Math.floor(num("golden_hour.daily_cap"))),
  };
}
const dayKey = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const at = (d, h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0, 0, 0);
const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;

// Khung giờ đang chạy (theo ngày của `d`) ⇒ {start, end} (Date) hoặc null.
function windowAt(d, c) {
  const h = d.getHours() + d.getMinutes() / 60;
  for (const [a, b] of (c || cfg()).windows) if (h >= a && h < b) return { start: at(d, a), end: at(d, b) };
  return null;
}
function activeFor(kind, d) {
  const now = d || new Date();
  const c = cfg();
  if (!c.on || c.mul <= 1) return false;
  if (kind === KIND.NINJA) return c.ninjaSunday && now.getDay() === 0;
  if (kind === KIND.ELITE && c.eliteWeekend && isWeekend(now)) return true;
  if (kind === KIND.STAGE || kind === KIND.ELITE) return !!windowAt(now, c);
  return false;
}
const kindOfDifficult = (difficult) => (Number(difficult) === 2 ? KIND.ELITE : Number(difficult) === 1 ? KIND.STAGE : null);

// Số lần bốc THÊM cho một lượt: mul 2 ⇒ 1; mul 1,5 ⇒ 1 với xác suất 50%; mul 3 ⇒ 2.
function extraRolls(mul) {
  const whole = Math.floor(mul - 1);
  return whole + (Math.random() < (mul - 1 - whole) ? 1 : 0);
}
// Trả mảng (độ dài `runs`) các danh sách đồ THÊM cho từng lượt; `draw()` bốc một lần từ bảng rơi gốc.
// Trừ trần ngày cho ải (Tranh Bá không trừ). Ngoài giờ / tắt ⇒ toàn mảng rỗng.
function bonusDrops(kind, runs, draw) {
  const n = Math.max(0, Number(runs) || 0);
  const out = Array.from({ length: n }, () => []);
  if (!n || !kind || !activeFor(kind)) return out;
  const c = cfg();
  let allowed = n;
  if (kind !== KIND.NINJA && c.cap > 0) {
    const today = dayKey(new Date());
    const g = S.miscGet("goldHour", () => ({ day: today, runs: 0 }));
    if (g.day !== today) { g.day = today; g.runs = 0; }
    allowed = Math.min(n, Math.max(0, c.cap - g.runs));
    g.runs += allowed;
  }
  for (let i = 0; i < allowed; i++) {
    for (let k = extraRolls(c.mul); k > 0; k--) out[i] = out[i].concat(draw() || []);
  }
  return out;
}

// ---- Thông báo ----
const hhmm = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
const mulText = (m) => "x" + String(m).replace(".", ",");
// Chữ chạy của Giờ Vàng ĐANG diễn ra (client gốc hẹn giờ chữ chạy tương lai sai đơn vị — scheduleOnce nhận
// GIÂY mà MainScene.js truyền mili-giây — nên chỉ gửi mục đã bắt đầu; mốc bắt đầu/sắp hết do server ĐẨY).
// interval là PHÚT (MainScene.js lặp 60 × interval giây).
function lanterns(d) {
  const now = d || new Date();
  const c = cfg();
  if (!c.on || c.mul <= 1) return [];
  const out = [];
  const w = windowAt(now, c);
  const from = Math.floor(now.getTime() / 1000) - 5;
  if (w) {
    const ending = w.end.getTime() - now.getTime() <= WARN_MIN * 60000;
    const elite = c.eliteWeekend && isWeekend(now) ? " Hôm nay Ải Anh Hùng " + mulText(c.mul) + " cả ngày." : "";
    out.push({
      id: LANTERN_ID_BASE + dayKey(now) % 1000000 * 10 + (ending ? 2 : 1),
      from, to: Math.floor(w.end.getTime() / 1000), interval: ending ? 3 : 10,
      msg: ending
        ? "[GIỜ VÀNG] sắp kết thúc lúc " + hhmm(w.end) + "! Tranh thủ đánh/quét ải để nhận " + mulText(c.mul) + " rơi đồ."
        : "[GIỜ VÀNG] Đang diễn ra tới " + hhmm(w.end) + ": " + mulText(c.mul) + " rơi đồ ải Thường + Anh Hùng (tối đa " + (c.cap || "∞") + " lượt/ngày)." + elite,
    });
  } else if (c.eliteWeekend && isWeekend(now)) {
    out.push({
      id: LANTERN_ID_BASE + dayKey(now) % 1000000 * 10 + 3, from, to: Math.floor(at(now, 24).getTime() / 1000), interval: 30,
      msg: "[GIỜ VÀNG] Cuối tuần: Ải Anh Hùng " + mulText(c.mul) + " rơi đồ cả ngày!" + (c.ninjaSunday && now.getDay() === 0 ? " Rương Tranh Bá cũng " + mulText(c.mul) + "!" : ""),
    });
  } else if (c.ninjaSunday && now.getDay() === 0) {
    out.push({
      id: LANTERN_ID_BASE + dayKey(now) % 1000000 * 10 + 4, from, to: Math.floor(at(now, 24).getTime() / 1000), interval: 30,
      msg: "[GIỜ VÀNG] Chủ nhật: rương Tranh Bá " + mulText(c.mul) + " cả ngày!",
    });
  }
  return out;
}
// Mốc thay đổi trạng thái thông báo (đổi giá trị ⇒ admin_notify đẩy LanternInfo cho mọi người online).
function phase(d) {
  const ls = lanterns(d);
  return ls.map((l) => l.id).join(",");
}

module.exports = { KIND, cfg, activeFor, windowAt, kindOfDifficult, bonusDrops, extraRolls, lanterns, phase };
