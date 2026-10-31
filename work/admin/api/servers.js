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
    `SELECT s.id, s.name, s.status, s.notice, s.open_at, s.status_at, u.username AS status_by,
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
      client_code: CLIENT_CODE[r.status] || 1,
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

module.exports = { list, setStatus, STATUS, CLIENT_CODE };
