// Tên kênh NOTIFY giữa web admin (work/admin) và tiến trình game — MỘT chỗ đặt tên.
//
// Kênh NOTIFY của Postgres là theo DATABASE, KHÔNG theo schema. `ninja_test` dùng chung cho mọi job /
// mọi phần của regress song song (mỗi phần một schema j…), nên một tên cố định `ninja_admin` làm mock
// của phần này nhận sự kiện admin của phần khác. Số hiệu nhân vật/tài khoản trùng nhau (mỗi schema
// đều bắt đầu từ 1), nên:
//   · `character_delta` của job khác áp vào nhân vật CỦA MÌNH ⇒ tiền/cấp nhảy, ledger mọc thêm dòng
//     (t5b_persist "lệnh trả lỗi không ghi gì vào ledger: 13 → 14 dòng");
//   · `account_ban` của job khác NGẮT SOCKET của mình giữa lượt ⇒ lệnh không có reply
//     (t12d_chat_channels "không nhận được reply Chat trong 8000ms").
// Vì vậy tên kênh mang SCHEMA đang dùng (search_path): chạy thật (search_path mặc định) vẫn là
// `ninja_admin` như trước, còn mỗi schema test có kênh riêng.
const BASE = "ninja_admin";

function nameFor(schema) {
  const s = String(schema || "").trim();
  if (!s || s === "public") return BASE;
  return BASE + "@" + s;
}

// Tên kênh của MỘT kết nối (pg Client/PoolClient) — theo `current_schema()` của chính nó, nên admin
// (console) và game (mock) tự khớp nhau mà không cần biến môi trường riêng.
function channelOf(client) {
  return client.query("SELECT current_schema() AS schema").then((r) => nameFor(r.rows[0] && r.rows[0].schema));
}

// LISTEN/UNLISTEN nhận ĐỊNH DANH chứ không nhận tham số: trích dẫn đúng luật Postgres (tên có '@').
function identSql(verb, channel) {
  return verb + ' "' + String(channel || BASE).replace(/"/g, '""') + '"';
}
const listenSql = (channel) => identSql("LISTEN", channel);
const unlistenSql = (channel) => identSql("UNLISTEN", channel);

module.exports = { BASE, nameFor, channelOf, listenSql, unlistenSql };
