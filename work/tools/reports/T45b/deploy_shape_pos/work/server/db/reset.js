// MOCK_RESET=1 (regress and session tests) wipes the test database's player data so every run starts
// from the same empty world. It refuses any database whose name does not end in _test: the real
// "ninja" database can never be wiped by starting the mock with a stray environment variable.
const config = require("./config");

async function reset() {
  const { pool, cfg } = config;
  const name = String(cfg.PGDATABASE || "");
  if (!/_test$/.test(name)) {
    throw new Error("MOCK_RESET chỉ dùng cho DB *_test (PGDATABASE=" + name + ")");
  }
  // server_state giữ state CHUNG của server (bang hội — guild_store.js, migration 008). Nó không có
  // khoá ngoại tới characters nên TRUNCATE ... CASCADE không xoá hộ: phải kể tên ở đây, nếu không
  // bang của lần chạy trước còn nguyên và tài khoản mới sẽ thấy bang lạ trong danh sách.
  await pool.query("TRUNCATE characters, accounts, server_state RESTART IDENTITY CASCADE");
  console.log("MOCK_RESET: đã xoá nhân vật/tài khoản/state server trong " + name);
}

module.exports = { reset };
