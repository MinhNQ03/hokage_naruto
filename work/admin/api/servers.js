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
const crossClean = require(require("path").join(__dirname, "../../server/cross_clean"));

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

// J146 — ĐỔI TÊN server (`servers.name`). 1–30 ký tự sau khi cắt khoảng trắng, không trùng tên server
// khác (so không phân biệt hoa/thường, vì người chơi đọc tên chứ không đọc id).
// Danh sách chọn server trong game đọc THẲNG bảng `servers` mỗi lần (server/index.js `serverList`
// SELECT id,name,status — không cache), nên tên mới hiện ngay ở lần mở danh sách sau, không cần khởi
// động lại tiến trình game.
async function rename(ctx) {
  const id = Number(ctx.params[0]);
  const name = String(bodyText(ctx.body, "name", 60)).replace(/\s+/g, " ").trim();
  if (name.length < 1) throw httpError(400, "Tên server không được để trống");
  if (name.length > 30) throw httpError(400, "Tên server tối đa 30 ký tự");
  return tx(async (client) => {
    const cur = await client.query("SELECT id, name FROM servers WHERE id = $1 FOR UPDATE", [id]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy server");
    const before = cur.rows[0];
    const dup = await client.query(
      "SELECT id FROM servers WHERE id <> $1 AND lower(name) = lower($2)", [id, name]);
    if (dup.rows.length) throw httpError(409, "Đã có server khác tên \"" + name + "\"");
    if (before.name === name) return { server: { id, name }, changed: false };
    const { rows } = await client.query(
      "UPDATE servers SET name = $2 WHERE id = $1 RETURNING id, name", [id, name]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "server_rename",
      targetType: "server", targetId: id,
      before: { name: before.name }, after: { name: rows[0].name },
    });
    return { server: { id: Number(rows[0].id), name: rows[0].name }, changed: true, audit };
  });
}

// Thêm server mới: id = id lớn nhất + 1, tạo ở trạng thái ĐÓNG + ẨN (GM chuẩn bị xong rồi Hiện + Mở).
// Game đọc thẳng bảng servers (work/server/index.js serverList), dữ liệu người chơi tách theo server_id
// ⇒ không cần khởi động lại server game.
async function create(ctx) {
  const name = String(bodyText(ctx.body, "name", 60)).replace(/\s+/g, " ").trim();
  if (name.length < 1) throw httpError(400, "Tên server không được để trống");
  if (name.length > 30) throw httpError(400, "Tên server tối đa 30 ký tự");
  return tx(async (client) => {
    await client.query("LOCK TABLE servers IN SHARE ROW EXCLUSIVE MODE");
    const dup = await client.query("SELECT id FROM servers WHERE lower(name) = lower($1)", [name]);
    if (dup.rows.length) throw httpError(409, "Đã có server tên \"" + name + "\"");
    const next = await client.query("SELECT COALESCE(MAX(id), 0) + 1 AS id FROM servers");
    const id = Number(next.rows[0].id);
    if (id > 32000) throw httpError(400, "Đã quá số server tối đa");
    const { rows } = await client.query(
      "INSERT INTO servers (id, name, status, hidden, open_at) VALUES ($1, $2, 'closed', true, now()) RETURNING id, name, status, hidden",
      [id, name]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "server_create",
      targetType: "server", targetId: id, before: null, after: rows[0],
    });
    return { server: { id, name: rows[0].name, status: rows[0].status, hidden: rows[0].hidden }, audit };
  });
}

// J146 — "Reset như mới mở" (chỉ owner): xoá TOÀN BỘ dữ liệu người chơi của MỘT server.
//
// Danh sách bảng lấy từ work/server/db/migrations — MỌI bảng có cột `server_id` hoặc `character_id`:
//   * theo character_id (con của characters): character_heroes, character_items, character_equips,
//     ledger, mail, gift_code_uses, admin_pending_changes, error_log, recharge_photos;
//   * theo server_id: server_state (bang hội, kênh chat, xếp hạng đấu trường, biên bản trận…),
//     characters (nhân vật = gốc).
// GIỮ (không phải dữ liệu người chơi): accounts (tài khoản đăng nhập), admin_users/admin_sessions/
// admin_audit_log (tài khoản GM + nhật ký), servers (tên/trạng thái), server_tunables (thông số GM đặt),
// announcements + gift_codes (cấu hình/phát của GM), recharge_packages + recharge_orders (đơn nạp gắn
// TÀI KHOẢN, không theo server), và mọi dòng server_state có server_id = 0 (kho dùng chung Liên server:
// chat Liên SV, bảng hạng Liên SV, cấu hình) — reset S1 KHÔNG được đụng dữ liệu của S2/S3 hay kho chung.
const RESET_TABLES = [
  ["character_heroes", "character_id"],
  ["character_items", "character_id"],
  ["character_equips", "character_id"],
  ["ledger", "character_id"],
  ["mail", "character_id"],
  ["gift_code_uses", "character_id"],
  ["admin_pending_changes", "character_id"],
  ["error_log", "character_id"],
  ["recharge_photos", "character_id"],
  ["server_state", "server_id"],
  ["characters", "server_id"],
];

// Chờ nhân vật của server rời `online_at` (index.js xoá khi socket cuối đóng + persist ghi xong).
async function waitOffline(serverId, ms) {
  const end = Date.now() + ms;
  for (;;) {
    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM characters WHERE server_id = $1 AND online_at IS NOT NULL",
      [serverId]);
    if (!rows[0].n || Date.now() >= end) return rows[0].n;
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function reset(ctx) {
  const id = Number(ctx.params[0]);
  const confirm = String(bodyText(ctx.body, "confirm", 60)).trim();
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const cur = await pool.query("SELECT id, name, status FROM servers WHERE id = $1", [id]);
  if (!cur.rows.length) throw httpError(404, "Không tìm thấy server");
  const srv = cur.rows[0];
  if (srv.status === "open") {
    throw httpError(409, "Server đang Mở — đóng server trước rồi mới reset");
  }
  if (confirm !== String(srv.name)) {
    throw httpError(400, "Phải gõ đúng tên server (\"" + srv.name + "\") để xác nhận");
  }

  // (d) Ngắt mọi kết nối đang ở server TRƯỚC khi xoá, chờ họ rời `online_at` (socket đóng + persist đã
  // ghi) để không có lượt ghi nào của người chơi rơi vào sau lần xoá. Chờ tối đa 8 giây; nếu tiến trình
  // game không chạy (dấu online_at mồ côi) thì vẫn xoá, và trả `restart_required` để console báo người
  // dùng khởi động lại tiến trình game.
  await tx(async (client) => {
    await notify(client, { type: "server_kick", server_id: id, notice: "Máy chủ đặt lại dữ liệu — vui lòng vào lại." });
  });
  const left = await waitOffline(id, 8000);
  if (!left) await new Promise((r) => setTimeout(r, 400)); // nhường persist ghi nốt

  return tx(async (client) => {
    const lock = await client.query("SELECT id, name, status, open_at FROM servers WHERE id = $1 FOR UPDATE", [id]);
    const before = lock.rows[0];
    if (before.status === "open") throw httpError(409, "Server đang Mở — đóng server trước rồi mới reset");
    if (String(before.name) !== confirm) {
      throw httpError(409, "Tên server vừa đổi — mở lại hộp xác nhận");
    }
    const deleted = {};
    // T191: id nhân vật của server TRƯỚC khi xoá — để gỡ chúng khỏi kho chung server_id = 0 (chat Liên SV,
    // BXH liên server, BXH boss ngày) trong cùng transaction. Cấu hình id 0 giữ nguyên.
    const dead = new Set((await client.query("SELECT id FROM characters WHERE server_id = $1", [id])).rows.map((r) => Number(r.id)));
    const cross = await crossClean.purgeInDb(client.query.bind(client), crossClean.makePred({ server: id, ids: dead }));
    deleted.cross_shared = Object.values(cross).reduce((a, b) => a + b, 0);
    for (const [table, col] of RESET_TABLES) {
      const sql = col === "server_id"
        ? `DELETE FROM ${table} WHERE server_id = $1`
        : `DELETE FROM ${table} WHERE character_id IN (SELECT id FROM characters WHERE server_id = $1)`;
      const r = await client.query(sql, [id]);
      deleted[table] = r.rowCount;
    }
    // (f) `open_at` = lúc reset: các mốc "ngày mở server" tính lại từ đầu.
    const upd = await client.query(
      "UPDATE servers SET open_at = now() WHERE id = $1 RETURNING open_at", [id]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "server_reset",
      targetType: "server", targetId: id,
      before: { name: before.name, open_at: before.open_at },
      after: { open_at: upd.rows[0].open_at, deleted, online_left: left },
      reason,
    });
    // Xoá dữ liệu trong BỘ NHỚ của tiến trình game (state/cache/xếp hạng) — xem admin_notify.js.
    await notify(client, { type: "server_reset", server_id: id, audit_id: audit.id, deleted });
    return { server: { id, name: before.name }, deleted, open_at: upd.rows[0].open_at,
      online_left: left, restart_required: !!left, audit_id: audit.id, audit };
  });
}

module.exports = { list, create, setStatus, setHidden, rename, reset, STATUS, CLIENT_CODE, RESET_TABLES };
