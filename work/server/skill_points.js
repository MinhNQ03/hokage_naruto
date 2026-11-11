// Điểm kỹ năng của nhân vật nằm trong `characters.data.misc.skillPts {left, last}` (không phải cột).
// Server dùng nó ở `handlers/zz_hero.js` (SkillUpgradeInfo / UpgradeSkill / addSkillPoints); GM sửa
// điểm ở console (#160) nên hình dạng mặc định + luật cộng/bớt nằm ở MỘT chỗ, hai bên không lệch nhau.
const S = require("./state");
// T31 #176: giây/điểm và trần hồi tự động đọc từ bảng thông số server (work/server/tunables.js) — mặc
// định vẫn đúng 60 s và công thức theo VIP như cũ; GM đổi được ở console, không cần restart.
const TUNE = require("./tunables");

const REGEN = 60; // giây mỗi điểm — MẶC ĐỊNH của tunable `skill_points.regen_seconds`
// Trần HỒI TỰ ĐỘNG theo VIP (client `SkillView.MAX_SKILL_POINT`). Đây KHÔNG phải trần số điểm: GM cấp
// vượt trần thì điểm vẫn hợp lệ, chỉ ngừng hồi thêm — không được kẹp về trần.
const maxFor = (vip) => ((Number(vip) || 0) >= 5 ? 50 + (Number(vip) || 0) - 5 : 10)
  + TUNE.get("skill_points.cap_bonus");
const maxPoints = () => maxFor(S.attr && S.attr.vip_lv);
// Sentinel chống gõ nhầm ở console (cùng mức với admin/api/adjust.js), không phải luật game.
const MAX_SENTINEL = 100000;

const pts = () => S.miscGet("skillPts", () => ({ left: maxPoints(), last: S.NOW() }));

// Hình dạng mặc định của `misc.skillPts` cho nhân vật CHƯA có (console ghi thẳng `characters.data` nên
// không dựng qua `pts()`): đúng giá trị của pts() — left = trần theo VIP hiện tại, last = bây giờ.
function defaultPts(attr, now) {
  const t = Number(now);
  return { left: maxFor(attr && attr.vip_lv), last: Number.isFinite(t) && t > 0 ? t : S.NOW() };
}

// Số điểm đang có trong `characters.data` của một nhân vật (chưa có ⇒ trả mặc định như pts()).
function leftOf(data, vip, now) {
  const p = data && data.misc && data.misc.skillPts;
  if (!p || !Number.isFinite(Number(p.left))) return defaultPts({ vip_lv: vip }, now).left;
  return Number(p.left);
}

// J135: KHO DỰ TRỮ điểm kỹ năng — cùng luật với thể lực (state.js staminaBankTick): phần thời gian
// điểm ĐÃ đạt trần (online lẫn offline) tích vào kho với tốc độ `skill_points.bank_rate` × tốc độ hồi,
// trần kho = `skill_points.bank_hours` giờ tích; mốc để ở `misc.skillBank = {t, sec}` (KHÔNG nhét vào
// misc.skillPts để hình dạng {left, last} của #160/console không đổi), tính từ mốc ĐÃ LƯU và dời mốc
// sau khi cộng ⇒ đăng nhập lại / restart không cộng hai lần.
function bankObj(t) {
  const m = S.miscGet("skillBank", () => ({ t: Number(t) || S.NOW(), sec: 0 }));
  return m;
}

function bankCfg() {
  const rate = Math.max(0, Number(TUNE.get("skill_points.bank_rate")) || 0);
  const hours = Math.max(0, Number(TUNE.get("skill_points.bank_hours")) || 0);
  return { rate, maxSec: hours * 3600 * rate };
}

// Hồi tới trần + tích kho tới `now`. Trả số GIÂY đang có trong kho, hoặc null khi tắt kho.
function bankTick(now, secPer, max) {
  const p = pts();
  const cfg = bankCfg();
  if (!(cfg.rate > 0)) { delete S.getState().misc.skillBank; return null; }
  const l0 = Number(p.last) || now;
  let left = Number(p.left) || 0;
  // Chỉ khoảng thời gian điểm ĐÚNG BẰNG trần mới tích (xem state.js staminaBankTick); điểm vượt trần
  // (GM cấp / #160) không tích thêm ⇒ #160 "vượt trần không bị kéo" vẫn nguyên.
  const wasFull = left === max;
  let fillAt = null;
  let lastShown = now;
  if (!wasFull) {
    const need = max - left;
    const use = Math.min(need, Math.max(0, Math.floor((now - l0) / secPer)));
    if (use > 0) left += use;
    if (use >= need) fillAt = l0 + need * secPer;
    else lastShown = l0 + use * secPer;
  }
  const b = bankObj(l0);
  let sec = Number(b.sec) || 0;
  const bFrom = Number(b.t) || 0;
  if (wasFull) sec += cfg.rate * Math.max(0, now - bFrom);
  else if (fillAt !== null) sec += cfg.rate * Math.max(0, now - Math.max(bFrom, fillAt));
  sec = Math.min(cfg.maxSec, Math.max(0, sec));
  p.left = left;
  p.last = left >= max ? now : lastShown;
  b.t = now;
  b.sec = sec;
  return sec;
}

// Hồi điểm theo thời gian — y như trước khi tách ra module (chỉ hồi tới trần, quá trần thì đóng dấu).
function regen() {
  const max = maxPoints();
  const secPer = Math.max(1, TUNE.get("skill_points.regen_seconds"));
  const now = S.NOW();
  if ((Number(TUNE.get("skill_points.bank_rate")) || 0) > 0) {
    const sec = bankTick(now, secPer, max);
    // ONLINE: dưới trần mà kho có điểm ⇒ chuyển kho vào pts().left (được vượt trần như lúc Login).
    if (sec !== null && Number(pts().left) < max && sec >= secPer) {
      const steps = Math.floor(sec / secPer);
      pts().left = Number(pts().left) + steps;
      const b = bankObj(now);
      b.t = now;
      b.sec = sec - steps * secPer;
      pts().last = now;
    }
    return;
  }
  if (pts().left >= max) { pts().last = S.NOW(); return; }
  const gained = Math.floor((S.NOW() - pts().last) / secPer);
  if (gained > 0) {
    pts().left = Math.min(max, pts().left + gained);
    pts().last += gained * secPer;
  }
}

// Cộng TOÀN BỘ kho điểm kỹ năng vào `pts().left` (được vượt trần) — gọi MỘT lần lúc Login. Trả số
// điểm đã cộng (0 = không có gì); dời mốc nên lần Login sau không cộng lại.
function bankClaim() {
  // Nhân vật CHƯA có `misc.skillPts` (tài khoản mới / #160 vừa xoá) coi như đầy tại `now`: không có gì
  // để cộng và cũng KHÔNG được tạo khoá này (console/admin dựa vào "chưa có" để biết là mặc định).
  if (!S.getState().misc.skillPts) return 0;
  const max = maxPoints();
  const secPer = Math.max(1, TUNE.get("skill_points.regen_seconds"));
  const now = S.NOW();
  const sec = bankTick(now, secPer, max);
  if (sec === null) return 0;
  const steps = Math.floor(sec / secPer);
  if (steps <= 0) return 0;
  const p = pts();
  p.left = Number(p.left) + steps;
  const b = bankObj(now);
  b.t = now;
  b.sec = sec - steps * secPer;
  p.last = now;
  return steps;
}

// Cộng/bớt điểm trên state đang là nhân vật hiện tại: bớt KHÔNG xuống dưới 0, cộng KHÔNG kẹp ở trần
// hồi tự động (điểm GM cấp vượt trần là hợp lệ, dùng được cho UpgradeSkill như điểm thường).
function addPoints(delta) {
  const p = pts();
  const next = Number(p.left || 0) + (Number(delta) || 0);
  if (next < 0) return { ok: false, left: Number(p.left || 0), max: maxPoints() };
  p.left = next;
  return { ok: true, left: p.left, max: maxPoints() };
}

module.exports = { REGEN, MAX_SENTINEL, maxFor, maxPoints, defaultPts, leftOf, pts, regen, addPoints, bankClaim, bankCfg };
