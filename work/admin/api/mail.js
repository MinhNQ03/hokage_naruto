// "Hộp thư & Vật phẩm" (T7b): send a GM mail with attachments to ONE character or to a whole server.
//
// Contract with the game (work/tools/reports/T7a.md "Hợp đồng với game server", mở rộng ở T7b):
//   * the `mail` table is written by the CONSOLE only; the game only reads it and marks
//     read_at/claimed_at when the player claims — so a GM mail never races the per-command persistence
//     of T5b and an offline player still gets it at next Login;
//   * a server-wide send is one row per character (the game queries by character_id), all sharing one
//     batch_id so the console can show/count the batch;
//   * after the transaction, `pg_notify('ninja_admin')` tells the game which ONLINE characters must
//     reload their mailbox and push MessageInfo (red dot) — offline players load it on Login.
const crypto = require("crypto");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyText, bodyInt } = require("../lib/http");
const { normalize, describe } = require("../lib/rewards");
const { isOnline } = require("../lib/online");
const { nameOfItem, nameOfEquip, nameOfTool, query, itemTypes, KIND_LABEL, PAGE_SIZE } = require("../lib/catalog");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được ở MỌI danh sách của console.
const accountName = require("../lib/account-name");

const TITLE_MAX = 120;
const BODY_MAX = 2000;
const MAX_RECIPIENTS = 5000;
const DAY = 86400 * 1000;   // ms: để tính hạn bằng Date.now() + days*DAY

const nameOfReward = (r) => {
  switch (Number(r.type)) {
    case 1: return nameOfItem(r.item_id);
    case 2: return nameOfEquip(r.item_id);
    case 12: return nameOfTool(r.item_id);
    default: return null;
  }
};
const viewReward = (r) => Object.assign({}, r, { name: nameOfReward(r) });

// Danh sách thư GM đã gửi (mới nhất trước) + trạng thái nhận của từng nhân vật.
async function list(ctx) {
  const q = qText(ctx.query, "q").slice(0, 80);
  const serverId = qInt(ctx.query, "server_id", 0);
  const status = qText(ctx.query, "status").slice(0, 12);        // '' | 'unread' | 'claimed'
  const batch = qText(ctx.query, "batch_id").slice(0, 40);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 50), 1), 200);
  const offset = Math.max(qInt(ctx.query, "offset", 0), 0);
  const params = [q, "%" + q + "%", serverId, status, batch, limit, offset];
  const where =
    `WHERE ($1 = '' OR c.name ILIKE $2 OR a.username::text COLLATE "default" ILIKE $2 OR m.title ILIKE $2 OR m.id::text = $1)
       AND ($3 = 0 OR c.server_id = $3)
       AND ($4 = '' OR ($4 = 'unread' AND m.claimed_at IS NULL) OR ($4 = 'claimed' AND m.claimed_at IS NOT NULL))
       AND ($5 = '' OR m.batch_id::text = $5)`;
  const [rows, total] = await Promise.all([
    pool.query(
      `SELECT m.id, m.batch_id, m.title, m.body, m.attachments, m.created_at, m.read_at, m.claimed_at,
              m.expires_at, m.source, c.id AS character_id, c.name AS character_name, c.server_id,
              s.name AS server_name, a.username, u.username AS admin_username
         FROM mail m
         JOIN characters c ON c.id = m.character_id
         JOIN servers s ON s.id = c.server_id
         JOIN accounts a ON a.id = c.account_id
         LEFT JOIN admin_users u ON u.id = m.admin_id
         ${where}
        ORDER BY m.id DESC
        LIMIT $6 OFFSET $7`,
      params
    ),
    pool.query(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE m.claimed_at IS NOT NULL)::int AS claimed
         FROM mail m
         JOIN characters c ON c.id = m.character_id
         JOIN accounts a ON a.id = c.account_id
         ${where}`,
      params.slice(0, 5)
    ),
  ]);
  return {
    total: total.rows[0].n,
    claimed: total.rows[0].claimed,
    rows: rows.rows.map((r) => ({
      id: Number(r.id),
      batch_id: r.batch_id,
      title: r.title,
      body: r.body,
      rewards: (r.attachments || []).map(viewReward),
      summary: describe(r.attachments || []),
      created_at: r.created_at, read_at: r.read_at, claimed_at: r.claimed_at, expires_at: r.expires_at,
      character_id: Number(r.character_id), character_name: r.character_name,
      server_id: Number(r.server_id), server_name: r.server_name, username: r.username,
      username_display: accountName.display(r.username),
      admin_username: r.admin_username,
    })),
  };
}

// Người nhận: một nhân vật (character_id) hoặc cả server (server_id, 0 = mọi server).
async function recipients(client, body) {
  const characterId = bodyInt(body, "character_id", 1e15);
  const serverId = bodyInt(body, "server_id", 1e6);
  if (characterId > 0) {
    const { rows } = await client.query(
      `SELECT c.id, c.server_id, c.name, a.username, c.online_at
         FROM characters c JOIN accounts a ON a.id = c.account_id WHERE c.id = $1`,
      [characterId]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    return { rows, scope: "character", serverId: Number(rows[0].server_id) };
  }
  const sid = serverId > 0 ? serverId : 0;
  if (sid) {
    const sv = await client.query("SELECT id FROM servers WHERE id = $1", [sid]);
    if (!sv.rows.length) throw httpError(404, "Không tìm thấy server");
  }
  const { rows } = await client.query(
    `SELECT c.id, c.server_id, c.name, a.username, c.online_at
       FROM characters c JOIN accounts a ON a.id = c.account_id
      WHERE ($1 = 0 OR c.server_id = $1)
      ORDER BY c.server_id, c.id`,
    [sid]
  );
  if (!rows.length) throw httpError(400, "Server này chưa có nhân vật nào để nhận thư");
  if (rows.length > MAX_RECIPIENTS) {
    throw httpError(400, "Quá " + MAX_RECIPIENTS + " nhân vật (" + rows.length + ") — gửi theo từng server");
  }
  return { rows, scope: "server", serverId: sid };
}

async function send(ctx) {
  const title = bodyText(ctx.body, "title", TITLE_MAX);
  const body = bodyText(ctx.body, "body", BODY_MAX);
  const reason = bodyText(ctx.body, "reason", 300);
  const days = bodyInt(ctx.body, "days", 3650);
  if (title.length < 3) throw httpError(400, "Tiêu đề thư phải có ít nhất 3 ký tự");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  if (days < 0 || days > 3650) throw httpError(400, "Số ngày hiệu lực phải trong 0..3650 (0 = không hết hạn)");
  // Thư chỉ có chữ (không kèm gì) vẫn hợp lệ — đó là "thông báo riêng" cho một nhân vật.
  const norm = normalize(ctx.body.rewards, { allowEmpty: true });
  if (norm.error) throw httpError(400, norm.error);
  const rewards = norm.rewards;
  const messageType = Math.min(Math.max(bodyInt(ctx.body, "message_type", 22) || 3, 1), 22);

  const batchId = crypto.randomUUID();
  return tx(async (client) => {
    const rec = await recipients(client, ctx.body);
    const ids = rec.rows.map((r) => Number(r.id));
    const expires = days > 0 ? new Date(Date.now() + days * DAY) : null;
    const { rows } = await client.query(
      `INSERT INTO mail (character_id, title, body, attachments, expires_at, source, message_type,
                         send_name, admin_id, batch_id)
       SELECT unnest($1::bigint[]), $2, $3, $4::jsonb, $5::timestamptz, 'admin', $6, 'Ban quản trị', $7, $8
       RETURNING id, character_id`,
      [ids, title, body, JSON.stringify(rewards), expires, messageType, ctx.admin.id, batchId]
    );
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "mail_send",
      targetType: rec.scope === "character" ? "character" : "server",
      targetId: rec.scope === "character" ? ids[0] : (rec.serverId || null),
      before: null,
      after: {
        batch_id: batchId, title, body, days, recipients: ids.length,
        scope: rec.scope, server_id: rec.serverId || null,
        rewards: rewards.map((r) => Object.assign({}, r, { name: nameOfReward(r) })),
      },
      reason,
    });
    // Chỉ báo cho nhân vật ĐANG online (cùng MỘT luật với mọi route: có socket ⇔ online_at khác NULL,
    // xem lib/online.js); offline thì Login nạp (mail_store.refresh).
    const online = rec.rows.filter((r) => isOnline(r)).map((r) => Number(r.id));
    for (const id of online) await notify(client, { type: "mail_new", character_id: id, audit_id: audit.id });
    return {
      batch_id: batchId, audit, scope: rec.scope, server_id: rec.serverId || null,
      sent: rows.length, online: online.length,
      summary: describe(rewards),
      rewards: rewards.map(viewReward),
      recipients: rec.rows.slice(0, 50).map((r) => ({
        character_id: Number(r.id), name: r.name, username: r.username,
        username_display: accountName.display(r.username), server_id: Number(r.server_id),
      })),
    };
  });
}

// Ô chọn vật phẩm/trang bị/bí kíp của form (id + tên tiếng Việt từ ConfigData) — dùng CHUNG luật với
// ô chọn ở trang Tài khoản (work/admin/lib/catalog.js): tìm không dấu + hoa/thường, trả theo trang
// (offset/limit/total) để GM tải hết cả bảng, mỗi dòng có nhãn loại.
const KIND_BY_TYPE = { 1: "item", 2: "equip", 12: "tool" };
async function catalog(ctx) {
  const type = qInt(ctx.query, "type", 1);
  const kind = KIND_BY_TYPE[type];
  if (!kind) throw httpError(400, "Loại phần thưởng này không có ô chọn (dùng 1, 2 hoặc 12)");
  const out = query(kind, {
    q: qText(ctx.query, "q"),
    type: qText(ctx.query, "item_type"),
    offset: qInt(ctx.query, "offset", 0),
    limit: qInt(ctx.query, "limit", PAGE_SIZE),
    // J78: phần thưởng type 2 (trang bị) ở đây trao bằng `state.grantEquip` — với bí kíp (`equip.type
    // = 2`) hàm đó vào `misc.secrets` nên vẫn đúng; vì vậy ô chọn thư/giftcode giữ CẢ 186 dòng equip
    // (ô "Trang bị" của form Thêm/bớt đồ mới bỏ type 2, xem lib/catalog.js `query`).
    allEquip: kind === "equip",
  });
  return {
    type, kind, label: KIND_LABEL[kind], rows: out.rows, total: out.total, offset: out.offset,
    limit: out.limit, hasMore: out.hasMore,
    types: kind === "item" ? itemTypes : [],
  };
}

module.exports = { list, send, catalog };
