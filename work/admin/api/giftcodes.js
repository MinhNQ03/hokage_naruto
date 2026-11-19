// "Giftcode" (T7b): create codes in bulk, with use limit, expiry and optional server scope; the player
// redeems one in the game (client command `UseGiftBagCode`, modules/aboard/ExchangeView.js).
//
// Contract with the game (report T7a "Hợp đồng với game server", mở rộng ở T7b):
//   * the console writes `gift_codes` (create / disable). It never writes `gift_code_uses`:
//     the game owns the use rows, exactly like it owns the character state;
//   * the game keeps a snapshot of the codes in memory (work/server/giftcode_store.js) reloaded on
//     startup, every 60 s and immediately on `pg_notify('ninja_admin')` {type:'gift_codes'} — so a code
//     created here works within a second without restarting the game;
//   * use limits (max_uses / per_account / server / window) are enforced by the game on its snapshot,
//     which is why the counts shown here come from `gift_code_uses` (a dashboard, not the guard).
const crypto = require("crypto");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyText, bodyInt } = require("../lib/http");
const { normalize, describe } = require("../lib/rewards");
const { nameOfItem, nameOfEquip, nameOfTool } = require("../lib/catalog");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được ở MỌI danh sách của console.
const accountName = require("../lib/account-name");

const MAX_BATCH = 200;
// Bỏ các ký tự dễ đọc nhầm khi người chơi gõ lại mã (0/O, 1/I/L).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
// T289: mã TỰ NHẬP (GM gõ chữ gì cũng được) — chữ/số có dấu tiếng Việt, khoảng trắng giữa, _ - . ;
// KHÔNG cho ký tự điều khiển/emoji vì người chơi không gõ lại được.
// Trần 19 = `ExchangeView.js:29 this._inputTxt.setMaxLength(19)` (ô nhập mã trong game); mã dài hơn thì
// người chơi KHÔNG gõ nổi ⇒ không bao giờ đổi được. Mã ngẫu nhiên cũng bị chặn ở đây (trước là 24).
const CODE_MAX = 19;
const CODE_RE = /^[A-Z0-9_-]{4,19}$/;
const CUSTOM_RE = /^[\p{L}\p{N} _.-]{1,19}$/u;

const nameOfReward = (r) => {
  switch (Number(r.type)) {
    case 1: return nameOfItem(r.item_id);
    case 2: return nameOfEquip(r.item_id);
    case 12: return nameOfTool(r.item_id);
    default: return null;
  }
};
const viewReward = (r) => Object.assign({}, r, { name: nameOfReward(r) });

function randomCode(prefix, length) {
  let out = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return prefix + out;
}

async function list(ctx) {
  const q = qText(ctx.query, "q").slice(0, 60).toUpperCase();
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 50), 1), 200);
  const { rows } = await pool.query(
    `SELECT g.code, g.rewards, g.max_uses, g.per_account, g.server_id, s.name AS server_name,
            g.starts_at, g.expires_at, g.created_at, g.created_by, g.note, g.enabled,
            COALESCE(u.uses, 0)::int AS used, COALESCE(u.players, 0)::int AS players,
            u.last_used_at
       FROM gift_codes g
       LEFT JOIN servers s ON s.id = g.server_id
       LEFT JOIN (SELECT code, SUM(uses)::int AS uses, count(*)::int AS players, max(last_used_at) AS last_used_at
                    FROM gift_code_uses GROUP BY code) u ON u.code = g.code
      WHERE ($1 = '' OR g.code ILIKE '%' || $1 || '%' OR g.note ILIKE '%' || $1 || '%')
        AND ($2 = 0 OR g.server_id IS NULL OR g.server_id = $2)
      ORDER BY g.created_at DESC, g.code
      LIMIT $3`,
    [q, serverId, limit]
  );
  return {
    rows: rows.map((r) => ({
      code: r.code,
      rewards: (r.rewards || []).map(viewReward),
      summary: describe(r.rewards || []),
      max_uses: Number(r.max_uses), per_account: Number(r.per_account),
      server_id: r.server_id === null ? null : Number(r.server_id), server_name: r.server_name,
      starts_at: r.starts_at, expires_at: r.expires_at, created_at: r.created_at,
      note: r.note, enabled: r.enabled,
      used: Number(r.used), players: Number(r.players), last_used_at: r.last_used_at,
    })),
  };
}

// Mã trên URL: đã encodeURIComponent ở trang (mã tự nhập có dấu cách / chữ có dấu).
function codeParam(ctx) {
  let raw = String(ctx.params[0] || "");
  try { raw = decodeURIComponent(raw); } catch (e) { throw httpError(400, "Mã trên đường dẫn không hợp lệ"); }
  return raw.trim().toUpperCase();
}

// Cài đặt chung của một mã (dùng cho Tạo và Sửa): giới hạn, server, thời gian, ghi chú, phần thưởng.
function readSettings(body) {
  const maxUses = bodyInt(body, "max_uses", 1e9);
  const perAccount = bodyInt(body, "per_account", 1000) || 1;
  const serverId = bodyInt(body, "server_id", 1e6);
  const note = bodyText(body, "note", 200);
  const startsAt = bodyText(body, "starts_at", 40);
  const expiresAt = bodyText(body, "expires_at", 40);
  if (maxUses < 0) throw httpError(400, "Giới hạn lượt dùng không được âm");
  if (perAccount < 1 || perAccount > 1000) throw httpError(400, "Số lần mỗi tài khoản phải trong 1..1000");
  if (maxUses > 0 && perAccount > maxUses) throw httpError(400, "Số lần mỗi tài khoản không được lớn hơn tổng lượt dùng");
  const norm = normalize(body.rewards);
  if (norm.error) throw httpError(400, norm.error);
  const start = startsAt ? new Date(startsAt) : null;
  const end = expiresAt ? new Date(expiresAt) : null;
  if (start && Number.isNaN(start.getTime())) throw httpError(400, "Thời gian bắt đầu không hợp lệ");
  if (end && Number.isNaN(end.getTime())) throw httpError(400, "Hạn dùng không hợp lệ");
  if (start && end && end.getTime() <= start.getTime()) throw httpError(400, "Hạn dùng phải sau thời gian bắt đầu");
  return { maxUses, perAccount, serverId, note, start, end, rewards: norm.rewards };
}

async function checkServer(client, serverId) {
  if (!serverId) return;
  const sv = await client.query("SELECT id FROM servers WHERE id = $1", [serverId]);
  if (!sv.rows.length) throw httpError(404, "Không tìm thấy server");
}

async function create(ctx) {
  const reason = bodyText(ctx.body, "reason", 300);
  const note = bodyText(ctx.body, "note", 200);
  const prefix = String(bodyText(ctx.body, "prefix", 12) || "SAGA").toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const length = bodyInt(ctx.body, "length", 24) || 8;
  // T289: mã GM TỰ GÕ (`codes`: mỗi dòng / ngăn bằng dấu phẩy, ";" — KHÔNG ngăn bằng khoảng trắng để
  // giữ được mã có dấu cách). Có danh sách tự nhập thì SỐ MÃ = số dòng, bỏ qua count/prefix/length.
  const manual = String(bodyText(ctx.body, "codes", 4000) || "")
    .split(/[\n,;]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  const count = manual.length ? manual.length : (bodyInt(ctx.body, "count", MAX_BATCH) || 1);
  const maxUses = bodyInt(ctx.body, "max_uses", 1e9);
  const perAccount = bodyInt(ctx.body, "per_account", 1000) || 1;
  const serverId = bodyInt(ctx.body, "server_id", 1e6);
  const startsAt = bodyText(ctx.body, "starts_at", 40);
  const expiresAt = bodyText(ctx.body, "expires_at", 40);
  if (count < 1 || count > MAX_BATCH) throw httpError(400, "Số mã mỗi lần phải trong 1.." + MAX_BATCH);
  if (!manual.length) {
    if (length < 4 || length > 20) throw httpError(400, "Độ dài phần ngẫu nhiên phải trong 4..20");
    if (prefix.length + length > CODE_MAX) throw httpError(400, "Tiền tố + phần ngẫu nhiên tối đa " + CODE_MAX + " ký tự (ô nhập mã trong game chỉ nhận " + CODE_MAX + ")");
  }
  if (maxUses < 0) throw httpError(400, "Giới hạn lượt dùng không được âm");
  if (perAccount < 1 || perAccount > 1000) throw httpError(400, "Số lần mỗi tài khoản phải trong 1..1000");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  if (maxUses > 0 && perAccount > maxUses) throw httpError(400, "Số lần mỗi tài khoản không được lớn hơn tổng lượt dùng");
  const norm = normalize(ctx.body.rewards);
  if (norm.error) throw httpError(400, norm.error);
  const rewards = norm.rewards;
  const start = startsAt ? new Date(startsAt) : null;
  const end = expiresAt ? new Date(expiresAt) : null;
  if (start && Number.isNaN(start.getTime())) throw httpError(400, "Thời gian bắt đầu không hợp lệ");
  if (end && Number.isNaN(end.getTime())) throw httpError(400, "Hạn dùng không hợp lệ");
  if (start && end && end.getTime() <= start.getTime()) throw httpError(400, "Hạn dùng phải sau thời gian bắt đầu");

  // Mã viết tay (nếu có) hoặc sinh tự động; kiểm định dạng trước khi vào transaction.
  if (manual.length) {
    const seen = new Set();
    for (const c of manual) {
      if (!CUSTOM_RE.test(c)) {
        throw httpError(400, "Mã \"" + c + "\" không hợp lệ: chỉ chữ (kể cả có dấu), số, khoảng trắng giữa, _ - . và tối đa " + CODE_MAX + " ký tự");
      }
      if (seen.has(c)) throw httpError(400, "Mã \"" + c + "\" bị lặp trong danh sách tự nhập");
      seen.add(c);
    }
  }

  return tx(async (client) => {
    if (serverId) {
      const sv = await client.query("SELECT id FROM servers WHERE id = $1", [serverId]);
      if (!sv.rows.length) throw httpError(404, "Không tìm thấy server");
    }
    const created = [];
    const clash = [];
    let guard = 0;
    while (created.length < count && guard < count * 20 + 50) {
      guard += 1;
      const code = manual.length ? manual[created.length + clash.length] : randomCode(prefix, length);
      if (!code) break;
      const ins = await client.query(
        `INSERT INTO gift_codes (code, rewards, max_uses, per_account, server_id, starts_at, expires_at,
                                 created_by, note, enabled, admin_id)
         VALUES ($1, $2::jsonb, $3, $4, $5, $6::timestamptz, $7::timestamptz, $8, $9, true, $8)
         ON CONFLICT (code) DO NOTHING
         RETURNING code`,
        [code, JSON.stringify(rewards), maxUses, perAccount, serverId || null, start, end,
          ctx.admin.id, note || null]
      );
      if (ins.rows.length) created.push(code);
      else { clash.push(code); if (manual.length) break; }
    }
    if (!created.length) throw httpError(409, "Không tạo được mã nào — mã đã tồn tại");
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "giftcode_create", targetType: "giftcode",
      targetId: null,
      before: null,
      after: {
        codes: created, count: created.length, max_uses: maxUses, per_account: perAccount,
        server_id: serverId || null, starts_at: start, expires_at: end, note: note || null,
        rewards: rewards.map((r) => Object.assign({}, r, { name: nameOfReward(r) })),
      },
      reason,
    });
    await notify(client, { type: "gift_codes", audit_id: audit.id, created: created.length });
    return {
      audit, count: created.length, codes: created,
      clash: manual.length ? clash : [],
      summary: describe(rewards), rewards: rewards.map(viewReward),
      max_uses: maxUses, per_account: perAccount, server_id: serverId || null,
      starts_at: start, expires_at: end, note: note || null,
    };
  });
}

// Bật/khoá một mã (không xoá: lịch sử dùng vẫn còn trong gift_code_uses + ledger).
async function setEnabled(ctx, enabled) {
  const code = codeParam(ctx);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const cur = await client.query("SELECT code, enabled, note FROM gift_codes WHERE code = $1 FOR UPDATE", [code]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy mã quà tặng");
    const before = cur.rows[0].enabled;
    if (before === enabled) throw httpError(400, enabled ? "Mã đang bật rồi" : "Mã đang bị khoá rồi");
    await client.query("UPDATE gift_codes SET enabled = $2 WHERE code = $1", [code, enabled]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip,
      action: enabled ? "giftcode_enable" : "giftcode_disable",
      targetType: "giftcode", targetId: null, before: { enabled }, after: { enabled, code }, reason,
    });
    await notify(client, { type: "gift_codes", audit_id: audit.id });
    return { code, enabled, audit };
  });
}

const disable = (ctx) => setEnabled(ctx, false);
const enable = (ctx) => setEnabled(ctx, true);

// Ai đã dùng mã này (đọc gift_code_uses — bảng do game ghi).
async function uses(ctx) {
  const code = codeParam(ctx);
  const { rows } = await pool.query(
    `SELECT u.character_id, c.name AS character_name, c.server_id, s.name AS server_name,
            a.username, u.uses, u.used_at, u.last_used_at
       FROM gift_code_uses u
       JOIN characters c ON c.id = u.character_id
       JOIN servers s ON s.id = c.server_id
       JOIN accounts a ON a.id = c.account_id
      WHERE u.code = $1
      ORDER BY u.last_used_at DESC NULLS LAST, u.used_at DESC
      LIMIT 200`,
    [code]
  );
  return {
    code,
    rows: rows.map((r) => ({
      character_id: Number(r.character_id), character_name: r.character_name,
      server_id: Number(r.server_id), server_name: r.server_name, username: r.username,
      username_display: accountName.display(r.username),
      uses: Number(r.uses), used_at: r.used_at, last_used_at: r.last_used_at,
    })),
  };
}

const ROW_COLS = "code, rewards, max_uses, per_account, server_id, starts_at, expires_at, note, enabled";

// Sửa cài đặt một mã (KHÔNG đổi tên mã: lượt dùng đã ghi gắn theo tên; muốn đổi tên ⇒ tạo mã mới + xoá mã cũ).
async function update(ctx) {
  const code = codeParam(ctx);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const v = readSettings(ctx.body);
  return tx(async (client) => {
    const cur = await client.query("SELECT " + ROW_COLS + " FROM gift_codes WHERE code = $1 FOR UPDATE", [code]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy mã quà tặng");
    await checkServer(client, v.serverId);
    await client.query(
      `UPDATE gift_codes SET rewards = $2::jsonb, max_uses = $3, per_account = $4, server_id = $5,
              starts_at = $6::timestamptz, expires_at = $7::timestamptz, note = $8
        WHERE code = $1`,
      [code, JSON.stringify(v.rewards), v.maxUses, v.perAccount, v.serverId || null, v.start, v.end, v.note || null]
    );
    const after = {
      code, max_uses: v.maxUses, per_account: v.perAccount, server_id: v.serverId || null,
      starts_at: v.start, expires_at: v.end, note: v.note || null,
      rewards: v.rewards.map(viewReward),
    };
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "giftcode_update", targetType: "giftcode",
      targetId: null, before: cur.rows[0], after, reason,
    });
    await notify(client, { type: "gift_codes", audit_id: audit.id });
    return Object.assign({ audit, summary: describe(v.rewards) }, after);
  });
}

// Xoá hẳn một mã. Lượt dùng (gift_code_uses) bị xoá theo (FK ON DELETE CASCADE); bản chụp mã + số lượt
// nằm lại trong nhật ký GM. Game bỏ mã khỏi bộ nhớ ngay khi nhận NOTIFY.
async function remove(ctx) {
  const code = codeParam(ctx);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const cur = await client.query("SELECT " + ROW_COLS + " FROM gift_codes WHERE code = $1 FOR UPDATE", [code]);
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy mã quà tặng");
    const u = await client.query(
      "SELECT COALESCE(SUM(uses), 0)::int AS uses, count(*)::int AS players FROM gift_code_uses WHERE code = $1", [code]);
    await client.query("DELETE FROM gift_code_uses WHERE code = $1", [code]);
    await client.query("DELETE FROM gift_codes WHERE code = $1", [code]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "giftcode_delete", targetType: "giftcode",
      targetId: null, before: Object.assign({}, cur.rows[0], u.rows[0]), after: null, reason,
    });
    await notify(client, { type: "gift_codes", audit_id: audit.id });
    return { code, deleted: true, uses: u.rows[0].uses, audit };
  });
}

module.exports = { list, create, update, remove, disable, enable, uses };
