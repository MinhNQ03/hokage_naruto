// Cổng + tên schema cho test/tool TỰ DỰNG tiến trình (mock, console admin, Chrome), suy ra từ
// `MOCK_PORT` của regress — KHÔNG hard-code, vì nhiều job chạy song song trên cùng một máy:
//   mock    = MOCK_PORT + 100 + k
//   console = MOCK_PORT + 200 + k
//   schema  = t<MOCK_PORT>_<tên>
// Với MOCK_PORT mặc định 8899: mock 8999+k, console 9099+k, schema `t8899_*` — không đụng 8899/8890/
// 8080 của người dùng và không đụng job khác (mỗi job một MOCK_PORT).
//
// Vẫn nhận biến môi trường riêng của từng bộ test (T7B_MOCK_PORT/T7B_ADMIN_PORT, T7A_*,
// TEST_MOCK_PORT/TEST_ADMIN_PORT/TEST_SCHEMA_PREFIX) để chạy tay khi cần.
const BASE = Number(process.env.MOCK_PORT || 8899);
// 23/11: regress_par đặt các mảnh cách nhau 300 cổng, mỗi mảnh dùng gốc+100..199 (mock) và +200..299 (console)
// ⇒ k PHẢI < 100. Nhiều test dùng k = số việc (121…371) ⇒ mock lấn sang console/mock mảnh khác (EADDRINUSE chỉ khi
// chạy song song: t233_tb_rules/t23_has_awake cổng 39394). Kẹp k về 0..99; trùng k%100 trong CÙNG mảnh vẫn an toàn
// vì test chạy lần lượt và phải tự tắt tiến trình của mình.
const slotOf = (k) => ((Math.floor(Number(k) || 0) % 100) + 100) % 100;

function mockPort(k, envName) {
  const fromEnv = Number((envName && process.env[envName]) || process.env.TEST_MOCK_PORT || 0);
  return fromEnv || BASE + 100 + slotOf(k);
}

function adminPort(k, envName) {
  const fromEnv = Number((envName && process.env[envName]) || process.env.TEST_ADMIN_PORT || 0);
  return fromEnv || BASE + 200 + slotOf(k);
}

// Tên schema riêng của lần chạy: t<MOCK_PORT>_<tên> (chữ thường, chỉ [a-z0-9_]).
function schema(name, envValue) {
  if (envValue) return envValue;
  const prefix = process.env.TEST_SCHEMA_PREFIX || "t" + BASE;
  return (prefix + "_" + String(name || "t")).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 60);
}

// Database cho test/tool TỰ KẾT NỐI Postgres (tạo schema, UPDATE/INSERT fixture). Cùng luật với cổng:
// mặc định `ninja_test` và TỪ CHỐI mọi DB không kết thúc bằng `_test`. Không đọc db.env (giá trị mặc
// định ở đó là `ninja` = DB NGƯỜI DÙNG) — 12h 1/11: t11i_beast tự kết nối bằng db.env nên đã DROP/CREATE
// schema và UPDATE/INSERT nhầm vào DB `ninja` (xem reports/T12a.md mục "Sự cố").
function testDatabase(envValue) {
  const db = String(envValue || process.env.PGDATABASE || "ninja_test");
  if (!/_test$/.test(db)) {
    throw new Error("test/tool chỉ được dùng DB *_test (PGDATABASE=" + db + "); đặt PGDATABASE=ninja_test");
  }
  return db;
}

module.exports = { BASE, mockPort, adminPort, schema, testDatabase };
