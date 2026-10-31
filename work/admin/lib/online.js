// "Nhân vật này có đang chơi không?" — quyết định admin được ghi thẳng DB hay phải xếp hàng đợi.
//
// Game server (T5b/T7a) giữ `characters.online_at`: set = now() lúc Login, NULL khi socket cuối cùng
// đóng. Đó là nguồn đúng: online_at NULL nghĩa là KHÔNG có phiên nào (được ghi trực tiếp), kể cả khi
// last_seen_at vừa mới đổi (đăng nhập rồi thoát ngay) — nếu vẫn coi là online thì admin phải xếp
// hàng vô ích trong 5 phút.
//
// Ngoại lệ duy nhất: ngay sau Login, `online_at` có thể chưa kịp ghi (index.js ghi bất đồng bộ) nên
// nếu online_at còn NULL mà last_seen_at mới trong LOGIN_RACE_MS thì vẫn coi là online (đoán nhầm
// theo hướng an toàn: chỉ xếp hàng, không ghi đè).
const ONLINE_WINDOW_MIN = Number(process.env.ADMIN_ONLINE_WINDOW_MIN) || 5;
const WINDOW_MS = ONLINE_WINDOW_MIN * 60 * 1000;
const LOGIN_RACE_MS = (Number(process.env.ADMIN_LOGIN_RACE_SEC) || 60) * 1000;

function ms(v) {
  if (!v) return 0;
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
}

// row cần có online_at (có thể null) và last_seen_at.
function isOnline(row, now) {
  if (!row) return false;
  const t = now || Date.now();
  const at = ms(row.online_at);
  if (at) return t - at <= WINDOW_MS;       // còn phiên trong cửa sổ 5 phút
  const seen = ms(row.last_seen_at);        // online_at NULL: hoặc offline, hoặc vừa Login
  return seen > 0 && t - seen <= LOGIN_RACE_MS;
}

module.exports = { isOnline, ONLINE_WINDOW_MIN, WINDOW_MS, LOGIN_RACE_MS };
