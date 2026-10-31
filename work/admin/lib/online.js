// "Nhân vật này có đang chơi không?" — quyết định admin được ghi thẳng DB hay phải xếp hàng đợi.
//
// Game server (sau khi T5b merge) set `characters.online_at = now()` lúc Login và `NULL` khi ngắt
// kết nối; admin chỉ việc đọc cột đó. Nhánh T7a chưa có phần game đó nên còn dùng thêm
// `characters.last_seen_at` (T5a ghi mỗi lần đăng nhập) trong cửa sổ 5 phút để đoán "có thể đang
// online" — đoán nhầm theo hướng an toàn: coi là online thì chỉ xếp hàng, không ghi đè dữ liệu.
const ONLINE_WINDOW_MIN = Number(process.env.ADMIN_ONLINE_WINDOW_MIN) || 5;
const WINDOW_MS = ONLINE_WINDOW_MIN * 60 * 1000;

function ms(v) {
  if (!v) return 0;
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
}

// row cần có online_at (có thể null) và last_seen_at.
function isOnline(row, now) {
  if (!row) return false;
  const seen = Math.max(ms(row.online_at), ms(row.last_seen_at));
  return seen > 0 && (now || Date.now()) - seen <= WINDOW_MS;
}

module.exports = { isOnline, ONLINE_WINDOW_MIN, WINDOW_MS };
