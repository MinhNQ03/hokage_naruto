// "Tiền & Thể lực": add/subtract gold, diamond, stamina, VIP level and character level.
// Every change is a delta typed by the GM, kept as one transaction: characters row + one ledger row
// per changed field (source='admin') + admin_audit_log (before/after + the mandatory reason) +
// pg_notify so an online player gets PlayerAttr pushed right away.
const { pool, tx } = require("../lib/db");
const { writeAudit, writeLedger, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyInt, bodyText } = require("../lib/http");
const { characterView } = require("../lib/character-view");
const { LEVEL_MAX, VIP_MAX, SP_MAX, findRef, query, itemTypes, KIND_LABEL, PAGE_SIZE } = require("../lib/catalog");
const { isOnline, ONLINE_WINDOW_MIN } = require("../lib/online");

const AMOUNT_MAX = 1e12; // sentinel against a typo (a trillion gold), not a game rule

// column in characters | ledger kind | label used in messages and the audit diff
const FIELDS = [
  { key: "gold", column: "gold", kind: "gold", label: "Vàng", min: 0, max: AMOUNT_MAX },
  { key: "stone", column: "stone", kind: "stone", label: "Kim cương", min: 0, max: AMOUNT_MAX },
  { key: "sp", column: "sp", kind: "sp", label: "Thể lực", min: 0, max: SP_MAX },
  { key: "vip", column: "vip_lv", kind: "vip_lv", label: "VIP", min: 0, max: VIP_MAX },
  { key: "level", column: "level", kind: "team_lv", label: "Cấp", min: 1, max: LEVEL_MAX },
];

async function search(ctx) {
  const q = qText(ctx.query, "q").slice(0, 80);
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 20), 1), 100);
  const { rows } = await pool.query(
    `SELECT c.id, c.account_id, c.server_id, s.name AS server_name, c.name, c.level, c.vip_lv,
            c.gold, c.stone, c.sp, c.last_seen_at, a.username
       FROM characters c
       JOIN servers s ON s.id = c.server_id
       JOIN accounts a ON a.id = c.account_id
      WHERE ($1 = '' OR c.name ILIKE $2 OR c.id::text = $1 OR a.username::text COLLATE "default" ILIKE $2)
        AND ($3 = 0 OR c.server_id = $3)
      ORDER BY c.id DESC
      LIMIT $4`,
    [q, "%" + q + "%", serverId, limit]
  );
  return {
    query: q,
    characters: rows.map((r) => ({
      id: Number(r.id), account_id: Number(r.account_id), username: r.username,
      server_id: Number(r.server_id), server_name: r.server_name, name: r.name,
      level: Number(r.level), vip_lv: Number(r.vip_lv),
      gold: Number(r.gold), stone: Number(r.stone), sp: Number(r.sp), last_seen_at: r.last_seen_at,
    })),
  };
}

async function detail(ctx) {
  const id = Number(ctx.params[0]);
  const view = await characterView(pool, id);
  if (!view) throw httpError(404, "Không tìm thấy nhân vật");
  // Trạng thái online quyết định admin ghi thẳng DB hay xếp hàng đợi (xem adjust()).
  const { rows } = await pool.query("SELECT online_at, last_seen_at FROM characters WHERE id = $1", [id]);
  const online = isOnline(rows[0]);
  return {
    character: Object.assign({ online }, view),
    limits: { level: LEVEL_MAX, vip: VIP_MAX, sp: SP_MAX },
    online_window_min: ONLINE_WINDOW_MIN,
  };
}

async function adjust(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  const deltas = {};
  for (const f of FIELDS) deltas[f.key] = bodyInt(ctx.body, f.key, AMOUNT_MAX);
  if (!FIELDS.some((f) => deltas[f.key] !== 0)) throw httpError(400, "Chưa nhập thay đổi nào");

  return tx(async (client) => {
    // Khoá dòng TRƯỚC khi đọc số dư: mọi phép trừ đều kiểm "không được âm" trên giá trị đã khoá,
    // trong cùng transaction với UPDATE + ledger + audit.
    const { rows } = await client.query(
      `SELECT id, account_id, server_id, name, level, vip_lv, gold, stone, sp, online_at, last_seen_at
         FROM characters WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const cur = rows[0];
    // Nhân vật còn phiên chơi thì KHÔNG được ghi thẳng bảng characters: lệnh kế tiếp của người chơi
    // (T5b ghi state RAM xuống DB) sẽ ghi đè. Xem "Hợp đồng với game server" trong báo cáo T7a.
    const online = isOnline(cur);
    const before = {};
    const after = {};
    const changes = [];
    for (const f of FIELDS) {
      const was = Number(cur[f.column]);
      before[f.key] = was;
      const now = was + deltas[f.key];
      if (deltas[f.key] !== 0) {
        if (now < f.min) throw httpError(400, f.label + " sau khi trừ không được nhỏ hơn " + f.min + " (hiện " + was + ")");
        if (now > f.max) throw httpError(400, f.label + " sau khi cộng vượt mức tối đa " + f.max + " (hiện " + was + ")");
      }
      after[f.key] = now;
      if (now !== was) changes.push({ key: f.key, kind: f.kind, label: f.label, delta: deltas[f.key], before: was, after: now });
    }

    // Audit trước để lấy audit_id: cả ledger lẫn payload cho game đều mang id này để lần vết.
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "character_adjust", targetType: "character",
      targetId: id, before: pick(before, changes), after: pick(after, changes), reason,
    });

    if (!online) {
      // Offline: không có phiên nào trong RAM nên ghi thẳng DB + ledger (before/after lấy từ dòng
      // đã khoá ở trên, nên chắc chắn khớp).
      const cols = [];
      const vals = [];
      for (const ch of changes) {
        const f = FIELDS.find((x) => x.key === ch.key);
        cols.push(f.column + " = $" + (vals.length + 2));
        vals.push(ch.after);
      }
      await client.query(
        "UPDATE characters SET " + cols.join(", ") + " WHERE id = $1",
        [id].concat(vals)
      );
      for (const ch of changes) {
        const row = await writeLedger(client, {
          characterId: id, cmd: "admin_adjust", kind: ch.kind, delta: ch.delta,
          before: ch.before, after: ch.after, source: "admin", adminId: ctx.admin.id,
          params: { reason, field: ch.key, audit_id: audit.id, mode: "direct" },
        });
        ch.ledger_id = row.id;
      }
    } else {
      // Online: chỉ ghi hàng đợi. Game server áp delta vào state RAM, tự ghi DB + ledger
      // (source='admin', admin_id, params.audit_id) rồi đánh dấu dòng này applied/rejected —
      // nhờ vậy không có chuyện ghi đè lẫn nhau. Ledger ở đây do game ghi, admin không ghi.
      for (const ch of changes) {
        const row = await client.query(
          `INSERT INTO admin_pending_changes (character_id, kind, delta, reason, audit_id, admin_id)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [id, ch.kind, ch.delta, reason, audit.id, ctx.admin.id]
        );
        ch.pending_id = Number(row.rows[0].id);
      }
    }

    // Delta đầy đủ cho game server: ai đổi, đổi cái gì, bao nhiêu, vì sao, ứng với dòng audit nào.
    await notify(client, {
      type: "character_delta",
      character_id: id, account_id: Number(cur.account_id), server_id: Number(cur.server_id),
      mode: online ? "queued" : "direct",
      audit_id: audit.id, admin_id: ctx.admin.id, reason,
      changes: changes.map((c) => ({
        kind: c.kind, ref_id: null, delta: c.delta, pending_id: c.pending_id || null,
      })),
    });

    return {
      mode: online ? "queued" : "direct",
      online_window_min: ONLINE_WINDOW_MIN,
      character: {
        id, name: cur.name, account_id: Number(cur.account_id), server_id: Number(cur.server_id),
        level: after.level, vip_lv: after.vip, gold: after.gold, stone: after.stone, sp: after.sp,
      },
      changes, audit,
    };
  });
}

// Thay đổi đã xếp hàng cho nhân vật đang online (bảng admin_pending_changes): admin xem được cái gì
// đang chờ game áp dụng / đã áp / bị từ chối, kèm dòng audit tương ứng.
async function pending(ctx) {
  const characterId = qInt(ctx.query, "character_id", 0);
  const status = qText(ctx.query, "status").slice(0, 12);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 50), 1), 200);
  const { rows } = await pool.query(
    `SELECT p.id, p.character_id, c.name AS character_name, a.username, c.server_id, p.kind, p.ref_id,
            p.delta, p.status, p.reason, p.audit_id, p.admin_id, u.username AS admin_username,
            p.created_at, p.applied_at, p.error
       FROM admin_pending_changes p
       JOIN characters c ON c.id = p.character_id
       LEFT JOIN accounts a ON a.id = c.account_id
       LEFT JOIN admin_users u ON u.id = p.admin_id
      WHERE ($1 = 0 OR p.character_id = $1)
        AND ($2 = '' OR p.status = $2)
      ORDER BY p.id DESC
      LIMIT $3`,
    [characterId, status, limit]
  );
  return {
    online_window_min: ONLINE_WINDOW_MIN,
    rows: rows.map((r) => ({
      id: Number(r.id), character_id: Number(r.character_id), character_name: r.character_name,
      username: r.username, server_id: Number(r.server_id), kind: r.kind, ref_id: r.ref_id,
      delta: Number(r.delta), status: r.status, reason: r.reason, audit_id: Number(r.audit_id),
      admin_id: r.admin_id === null ? null : Number(r.admin_id), admin_username: r.admin_username,
      created_at: r.created_at, applied_at: r.applied_at, error: r.error,
    })),
  };
}

// The audit diff only lists the fields that actually moved (no noise from untouched columns).
function pick(obj, changes) {
  const out = {};
  for (const ch of changes) out[ch.key] = obj[ch.key];
  return out;
}

// ---------- Thêm / bớt đồ & ninja (trang Tài khoản) ----------
// Luôn đi qua hàng đợi admin_pending_changes: game áp bằng đúng hàm của nó (túi, push, ledger) —
// online thì ngay (NOTIFY), offline thì lúc người chơi đăng nhập lần tới. Admin không tự ghi bảng đồ.
const BAG_KINDS = {
  item: { label: KIND_LABEL.item, max: 1e6 },
  equip: { label: KIND_LABEL.equip, max: 1e5 },
  tool: { label: KIND_LABEL.tool, max: 1e5 },
  hero: { label: KIND_LABEL.hero, max: 1 },
};

// Ô chọn của form "Thêm / bớt đồ & ninja" — cùng một luật với ô chọn ở Hộp thư/Giftcode/Chu kỳ
// (work/admin/lib/catalog.js): tìm không dấu + hoa/thường, trả theo TRANG (offset/limit/total) nên GM
// tải hết được cả 588 vật phẩm, lọc thêm theo item_type; mỗi dòng có nhãn loại.
function catalog(ctx) {
  const kind = qText(ctx.query, "kind") || "item";
  if (!BAG_KINDS[kind]) throw httpError(400, "Loại không hợp lệ");
  const out = query(kind, {
    q: qText(ctx.query, "q"),
    type: qText(ctx.query, "type"),
    offset: qInt(ctx.query, "offset", 0),
    limit: qInt(ctx.query, "limit", PAGE_SIZE),
  });
  return {
    kind, label: KIND_LABEL[kind], rows: out.rows, total: out.total, offset: out.offset,
    limit: out.limit, hasMore: out.hasMore,
    types: kind === "item" ? itemTypes : [],     // ô "Loại" chỉ có nghĩa với bảng item
  };
}

async function grantBag(ctx) {
  const id = Number(ctx.params[0]);
  const kind = bodyText(ctx.body, "kind", 10);
  const conf = BAG_KINDS[kind];
  if (!conf) throw httpError(400, "Loại không hợp lệ (item | equip | tool | hero)");
  const refId = bodyInt(ctx.body, "ref_id", 1e9);
  const ref = findRef(kind, refId);
  if (!ref) throw httpError(400, conf.label + " #" + refId + " không có trong config game");
  const delta = bodyInt(ctx.body, "delta", conf.max);
  if (!delta) throw httpError(400, "Chưa nhập số lượng");
  if (kind === "hero" && delta !== 1) throw httpError(400, "Ninja chỉ thêm được 1 (không bớt ninja — làm hỏng đội hình)");
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  return tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, account_id, server_id, name, online_at, last_seen_at FROM characters WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const cur = rows[0];
    const online = isOnline(cur);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "character_bag", targetType: "character", targetId: id,
      before: null, after: { kind, ref_id: refId, name: ref.name, delta }, reason,
    });
    const ins = await client.query(
      `INSERT INTO admin_pending_changes (character_id, kind, ref_id, delta, reason, audit_id, admin_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [id, kind, refId, delta, reason, audit.id, ctx.admin.id]);
    const pendingId = Number(ins.rows[0].id);
    await notify(client, {
      type: "character_delta", character_id: id, account_id: Number(cur.account_id), server_id: Number(cur.server_id),
      mode: online ? "queued" : "on-login", audit_id: audit.id, admin_id: ctx.admin.id, reason,
      changes: [{ kind, ref_id: refId, delta, pending_id: pendingId }],
    });
    return {
      mode: online ? "queued" : "on-login",
      character: { id, name: cur.name, online },
      change: { kind, label: conf.label, ref_id: refId, name: ref.name, delta, pending_id: pendingId },
      audit,
    };
  });
}

module.exports = { search, detail, adjust, pending, catalog, grantBag, FIELDS, AMOUNT_MAX, BAG_KINDS };
