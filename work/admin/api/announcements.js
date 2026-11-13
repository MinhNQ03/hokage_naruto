// "Thông báo" (T7b): thông báo chữ chạy trong làng (marquee) và bảng thông báo ở màn đăng nhập.
//
// Hai chỗ client hiển thị, cả hai đều đã có sẵn trong game:
//   * kind = 'marquee' -> `LanternInfo` (lúc vào làng) và push `Lantern` (MainScene.initLantern);
//   * kind = 'notice'  -> HTTP `get_notifications` (ServerListView.initNotice) — nơi người chơi thấy
//     thông báo bảo trì trước khi vào.
// Bảng `announcements` do console ghi; game chỉ đọc (snapshot RAM, làm mới khi NOTIFY). server_id
// NULL = mọi server.
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyInt, bodyText } = require("../lib/http");

const KINDS = { marquee: "Chữ chạy trong làng", notice: "Bảng thông báo màn đăng nhập" };
const TEXT_MAX = 2000;   // bảng thông báo đăng nhập có ScrollView (ServerListView.js initNotice); cột DB là text
const TITLE_MAX = 120;

async function list(ctx) {
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 100), 1), 200);
  const { rows } = await pool.query(
    `SELECT a.id, a.server_id, s.name AS server_name, a.title, a.text, a.kind, a.interval_sec,
            a.starts_at, a.ends_at, a.enabled, a.created_at, u.username AS admin_username
       FROM announcements a
       LEFT JOIN servers s ON s.id = a.server_id
       LEFT JOIN admin_users u ON u.id = a.admin_id
      WHERE ($1 = 0 OR a.server_id IS NULL OR a.server_id = $1)
      ORDER BY a.id DESC
      LIMIT $2`,
    [serverId, limit]
  );
  const now = Date.now();
  return {
    kinds: KINDS,
    rows: rows.map((r) => ({
      id: Number(r.id),
      server_id: r.server_id === null ? null : Number(r.server_id), server_name: r.server_name,
      title: r.title, text: r.text, kind: r.kind, interval_sec: Number(r.interval_sec),
      starts_at: r.starts_at, ends_at: r.ends_at, enabled: r.enabled, created_at: r.created_at,
      admin_username: r.admin_username,
      // Trạng thái hiển thị thật (client lọc theo giờ của server, nên console tính cùng cách).
      live: !!r.enabled &&
        (!r.starts_at || new Date(r.starts_at).getTime() <= now) &&
        (!r.ends_at || new Date(r.ends_at).getTime() > now),
    })),
  };
}

async function create(ctx) {
  const kind = String(bodyText(ctx.body, "kind", 12) || "marquee");
  if (!KINDS[kind]) throw httpError(400, "Loại thông báo phải là marquee hoặc notice");
  const title = bodyText(ctx.body, "title", TITLE_MAX);
  const text = bodyText(ctx.body, "text", TEXT_MAX);
  const reason = bodyText(ctx.body, "reason", 300);
  const serverId = bodyInt(ctx.body, "server_id", 1e6);
  const interval = bodyInt(ctx.body, "interval_sec", 3600) || 30;
  const startsAt = bodyText(ctx.body, "starts_at", 40);
  const endsAt = bodyText(ctx.body, "ends_at", 40);
  if (kind === "notice" && title.length < 3) throw httpError(400, "Tiêu đề thông báo phải có ít nhất 3 ký tự");
  if (text.length < 3) throw httpError(400, "Nội dung thông báo phải có ít nhất 3 ký tự");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  if (interval < 1 || interval > 3600) throw httpError(400, "Chu kỳ lặp phải trong 1..3600 giây");
  const start = startsAt ? new Date(startsAt) : null;
  const end = endsAt ? new Date(endsAt) : null;
  if (start && Number.isNaN(start.getTime())) throw httpError(400, "Thời gian bắt đầu không hợp lệ");
  if (end && Number.isNaN(end.getTime())) throw httpError(400, "Thời gian kết thúc không hợp lệ");
  if (start && end && end.getTime() <= start.getTime()) throw httpError(400, "Kết thúc phải sau bắt đầu");

  return tx(async (client) => {
    if (serverId) {
      const sv = await client.query("SELECT id FROM servers WHERE id = $1", [serverId]);
      if (!sv.rows.length) throw httpError(404, "Không tìm thấy server");
    }
    const { rows } = await client.query(
      `INSERT INTO announcements (server_id, title, text, kind, interval_sec, starts_at, ends_at, enabled, admin_id)
       VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz, true, $8)
       RETURNING id, server_id, title, text, kind, interval_sec, starts_at, ends_at, enabled, created_at`,
      [serverId || null, title, text, kind, interval, start, end, ctx.admin.id]
    );
    const row = rows[0];
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "announcement_create",
      targetType: "announcement", targetId: Number(row.id),
      before: null,
      after: { kind, title, text, server_id: serverId || null, interval_sec: interval, starts_at: start, ends_at: end },
      reason,
    });
    // Game nạp lại danh sách rồi đẩy `Lantern` cho người chơi đang online của server đó.
    await notify(client, {
      type: "announcement", server_id: serverId || null,
      announcement: { id: Number(row.id), kind, text, enabled: true },
      audit_id: audit.id,
    });
    return { announcement: row, audit };
  });
}

async function setEnabled(ctx, enabled) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const cur = await client.query("SELECT id, enabled, kind, text FROM announcements WHERE id = $1 FOR UPDATE", [id]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy thông báo");
    if (cur.rows[0].enabled === enabled) throw httpError(400, enabled ? "Thông báo đang bật rồi" : "Thông báo đang tắt rồi");
    await client.query("UPDATE announcements SET enabled = $2 WHERE id = $1", [id, enabled]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip,
      action: enabled ? "announcement_enable" : "announcement_disable",
      targetType: "announcement", targetId: id,
      before: { enabled: cur.rows[0].enabled }, after: { enabled }, reason,
    });
    await notify(client, { type: "announcement", audit_id: audit.id });
    return { id, enabled, audit };
  });
}

const disable = (ctx) => setEnabled(ctx, false);
const enable = (ctx) => setEnabled(ctx, true);

// T178: XOÁ hẳn một thông báo (trước chỉ Tắt được ⇒ danh sách đầy thông báo cũ). Audit giữ bản chụp đầy đủ
// (before) để vẫn tra lại được nội dung đã xoá; NOTIFY ⇒ game nạp lại ngay, thông báo biến mất khỏi màn đăng nhập/làng.
async function remove(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const cur = await client.query(
      "SELECT id, server_id, kind, title, text, enabled, starts_at, ends_at FROM announcements WHERE id = $1 FOR UPDATE", [id]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy thông báo");
    await client.query("DELETE FROM announcements WHERE id = $1", [id]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "announcement_delete",
      targetType: "announcement", targetId: id, before: cur.rows[0], after: null, reason,
    });
    await notify(client, { type: "announcement", audit_id: audit.id });
    return { id, deleted: true, audit };
  });
}

module.exports = { list, create, disable, enable, remove, KINDS };
