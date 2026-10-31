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

function mockPort(k, envName) {
  const fromEnv = Number((envName && process.env[envName]) || process.env.TEST_MOCK_PORT || 0);
  return fromEnv || BASE + 100 + Number(k || 0);
}

function adminPort(k, envName) {
  const fromEnv = Number((envName && process.env[envName]) || process.env.TEST_ADMIN_PORT || 0);
  return fromEnv || BASE + 200 + Number(k || 0);
}

// Tên schema riêng của lần chạy: t<MOCK_PORT>_<tên> (chữ thường, chỉ [a-z0-9_]).
function schema(name, envValue) {
  if (envValue) return envValue;
  const prefix = process.env.TEST_SCHEMA_PREFIX || "t" + BASE;
  return (prefix + "_" + String(name || "t")).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 60);
}

module.exports = { BASE, mockPort, adminPort, schema };
