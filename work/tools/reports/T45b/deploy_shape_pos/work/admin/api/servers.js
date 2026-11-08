// "Đóng / mở server" (T7b): đổi `servers.status` (open | maintenance | closed).
//
// Người chơi thấy đúng thông báo ở hai chỗ, cả hai đã có sẵn trong client:
//   * danh sách server: `status` 5 = đóng ("Server này đã đóng"), 7 = bảo trì ("Server đang bảo trì")
//     (work/server/index.js clientStatus + ServerListView.toPlay);
//   * Login: game từ chối ngay với ĐÚNG mã đó (5/7) và kèm `servers.notice` — xem
//     work/server/index.js handleLogin.
// Vì vậy chỉ cần ghi cột status/notice; không phải sửa client.
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");

const STATUS = {
  open: "Mở",
  maintenance: "Bảo trì",
  closed: "Đóng",
};
// Mã trạng thái trong danh sách server của client (ServerListView: 5 đóng, 7 bảo trì).
const CLIENT_CODE = { open: 1, maintenance: 7, closed: 5 };

async function list() {
  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.status, s.notice, s.open_at, s.status_at, s.hidden, u.username AS status_by,
            (SELECT count(*) FROM characters c WHERE c.server_id = s.id)::int AS characters,
            (SELECT count(*) FROM characters c WHERE c.server_id = s.id AND c.online_at IS NOT NULL)::int AS online,
            (SELECT count(*) FROM accounts a
               JOIN characters c ON c.account_id = a.id WHERE c.server_id = s.id)::int AS accounts
       FROM servers s
       LEFT JOIN admin_users u ON u.id = s.status_by
      ORDER BY s.id`
  );
  return {
    statuses: STATUS,
    rows: rows.map((r) => ({
      id: Number(r.id), name: r.name, status: r.status, status_label: STATUS[r.status] || r.status,
      client_code: CLIENT_CODE[r.status] || 1, hidden: !!r.hidden,
      notice: r.notice, open_at: r.open_at, status_at: r.status_at, status_by: r.status_by,
      characters: Number(r.characters), online: Number(r.online), accounts: Number(r.accounts),
    })),
  };
}

async function setStatus(ctx) {
  const id = Number(ctx.params[0]);
  const status = String(bodyText(ctx.body, "status", 16));
  const notice = bodyText(ctx.body, "notice", 300);
  const reason = bodyText(ctx.body, "reason", 300);
  if (!STATUS[status]) throw httpError(400, "Trạng thái phải là open, maintenance hoặc closed");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  if (status !== "open" && notice.length < 3) {
    throw httpError(400, "Đóng/bảo trì phải nhập thông báo cho người chơi (ít nhất 3 ký tự)");
  }
  return tx(async (client) => {
    const cur = await client.query("SELECT id, name, status, notice FROM servers WHERE id = $1 FOR UPDATE", [id]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy server");
    const before = cur.rows[0];
    if (before.status === status) throw httpError(400, "Server đang ở trạng thái này rồi");
    const { rows } = await client.query(
      `UPDATE servers SET status = $2, notice = $3, status_at = now(), status_by = $4
        WHERE id = $1 RETURNING id, name, status, notice, status_at`,
      [id, status, status === "open" ? null : notice, ctx.admin.id]
    );
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "server_status", targetType: "server", targetId: id,
      before: { status: before.status, notice: before.notice },
      after: { status, notice: status === "open" ? null : notice },
      reason,
    });
    // Game biết để đẩy thông báo cho người chơi đang online (chữ chạy) — xem admin_notify.onAnnouncement.
    await notify(client, {
      type: "server_status", server_id: id, status, notice: status === "open" ? null : notice,
      audit_id: audit.id,
    });
    return {
      server: {
        id: Number(rows[0].id), name: rows[0].name, status: rows[0].status,
        status_label: STATUS[rows[0].status], client_code: CLIENT_CODE[rows[0].status],
        notice: rows[0].notice, status_at: rows[0].status_at,
      },
      audit,
    };
  });
}

// J71 #146 — Ẩn/HIỆN HÀNG LOẠT server khỏi màn chọn server (`servers.hidden`, migration 012).
//
// Khác "Đóng/Bảo trì": server đóng VẪN hiện trong danh sách (mã 5/7) và người chơi thấy lý do; server
// ẩn KHÔNG tồn tại với người chơi — index.js `serverList` không trả về nữa, còn Login vào thẳng server
// đó bị từ chối bằng ĐÚNG câu/mã của server đóng. Dữ liệu (nhân vật, bang, ledger) giữ nguyên; người
// đang online KHÔNG bị ngắt.
//
// CẢ LÔ trong MỘT transaction + MỘT dòng admin_audit_log cho MỖI server đổi trạng thái (before/after),
// để trang Nhật ký GM truy được từng server đã bị ẩn/hiện.
async function setHidden(ctx) {
  const body = ctx.body || {};
  const hidden = body.hidden === true || body.hidden === "true" || body.hidden === 1 || body.hidden === "1";
  const raw = Array.isArray(body.ids) ? body.ids : [];
  const ids = Array.from(new Set(raw.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
  const reason = bodyText(body, "reason", 300);
  if (!ids.length) throw httpError(400, "Chọn ít nhất một server");
  if (ids.length > 1000) throw httpError(400, "Mỗi lần chỉ ẩn/hiện tối đa 1000 server");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return tx(async (client) => {
    // Khoá đúng các dòng của lô (ORDER BY để hai lô chồng nhau không deadlock).
    const cur = await client.query(
      "SELECT id, name, status, hidden FROM servers WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE", [ids]);
    if (cur.rows.length !== ids.length) throw httpError(404, "Có server không tồn tại trong lô đã chọn");
    const changed = [];
    for (const row of cur.rows) {
      if (!!row.hidden === hidden) continue;
      await client.query("UPDATE servers SET hidden = $2 WHERE id = $1", [row.id, hidden]);
      const audit = await writeAudit(client, {
        adminId: ctx.admin.id, ip: ctx.ip, action: hidden ? "server_hide" : "server_show",
        targetType: "server", targetId: Number(row.id),
        before: { hidden: !!row.hidden }, after: { hidden }, reason,
      });
      changed.push({ id: Number(row.id), name: row.name, hidden, audit_id: audit.id });
    }
    return { hidden, changed, requested: ids.length };
  });
}

module.exports = { list, setStatus, setHidden, STATUS, CLIENT_CODE };
