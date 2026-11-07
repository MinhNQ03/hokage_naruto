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

// Hồi điểm theo thời gian — y như trước khi tách ra module (chỉ hồi tới trần, quá trần thì đóng dấu).
function regen() {
  const max = maxPoints();
  if (pts().left >= max) { pts().last = S.NOW(); return; }
  const regen = Math.max(1, TUNE.get("skill_points.regen_seconds"));
  const gained = Math.floor((S.NOW() - pts().last) / regen);
  if (gained > 0) {
    pts().left = Math.min(max, pts().left + gained);
    pts().last += gained * regen;
  }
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

module.exports = { REGEN, MAX_SENTINEL, maxFor, maxPoints, defaultPts, leftOf, pts, regen, addPoints };
