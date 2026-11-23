// J379 — lớp chặn lạm dụng cho server game (MỘT chỗ): giới hạn tần suất theo khoá, khoá tạm khi sai mật khẩu
// nhiều lần, IP thật của người gọi (sau Caddy), hạn phiên /auth. Bật trên prod (NODE_ENV=production) hoặc
// SEC_FORCE=1 (test); tắt bằng SEC_OFF=1. Bộ test/mock cũ (không đặt NODE_ENV) chạy như trước.
const ON = process.env.SEC_OFF !== "1" && (process.env.NODE_ENV === "production" || process.env.SEC_FORCE === "1");

const LIMITS = {
  authIpPerMin: Number(process.env.SEC_AUTH_IP_PER_MIN) || 60,        // mọi lệnh /auth từ 1 IP / phút
  signupIpPerHour: Number(process.env.SEC_SIGNUP_IP_PER_HOUR) || 20,  // tạo tài khoản (đăng ký + khách mới) / IP / giờ
  failPerUser: Number(process.env.SEC_FAIL_PER_USER) || 10,           // sai mật khẩu / tài khoản trong cửa sổ khoá
  failWindowMs: 15 * 60 * 1000,
  wsMsgsPer10s: Number(process.env.SEC_WS_PER_10S) || 300,            // gói WS / socket / 10 giây
  // J382: phải > 2 × arena_replay MAX_RECORD (4 MB) — ArenaFightReport mang biên bản trận (p90 1,4 MB, max 4,1 MB
  // trên prod, thêm escape JSON). 1 MB của J379 cắt socket ~10% trận PK. Server vẫn bỏ biên bản > MAX_RECORD.
  wsMaxPayload: 8 * 1024 * 1024,                                      // 8 MB (thư viện ws mặc định 100 MB)
  authMaxBody: 16 * 1024,                                             // body /auth tối đa 16 KB
  sessionTtlMs: 7 * 24 * 3600 * 1000,                                 // phiên /auth sống 7 ngày
};

const buckets = new Map(); // key -> { t: đầu cửa sổ, n: số lần }
function hit(key, max, windowMs, now = Date.now()) {
  if (!ON) return true;
  let b = buckets.get(key);
  if (!b || now - b.t >= windowMs) { b = { t: now, n: 0, w: windowMs }; buckets.set(key, b); }
  b.n += 1;
  return b.n <= max;
}
function over(key, max, now = Date.now()) {
  if (!ON) return false;
  const b = buckets.get(key);
  return !!b && now - b.t < b.w && b.n >= max;
}
function clear(key) { buckets.delete(key); }
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now - b.t >= b.w) buckets.delete(k);
}, 5 * 60 * 1000);
if (sweep.unref) sweep.unref();

// IP người gọi: kết nối từ loopback = qua Caddy ⇒ tin X-Forwarded-For (phần tử đầu); còn lại = địa chỉ socket.
function clientIp(req) {
  const ra = String((req.socket && req.socket.remoteAddress) || "");
  if (/^(::ffff:)?127\.|^::1$/.test(ra)) {
    const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (xf) return xf;
  }
  return ra.replace(/^::ffff:/, "");
}
const isLoopback = (ip) => /^(127\.|::1$)/.test(String(ip));

module.exports = { ON, LIMITS, hit, over, clear, clientIp, isLoopback };
