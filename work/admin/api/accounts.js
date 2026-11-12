// Account page: search by username / character name / id, per-server character detail, ban & unban
// with a reason and a duration, password reset, and (T12m) delete / restore / permanent delete.
// Every write goes through db.tx() and records admin_audit_log (never the new password) plus a notify
// for the game server.
const path = require("path");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyText } = require("../lib/http");
const { characterView, characterSummaries } = require("../lib/character-view");
const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));
const { validatePassword } = require("../lib/auth");
// J50/#130: tên còn ký tự vô hình (khoảng trắng/xuống dòng) hiển thị được + cờ cảnh báo cho giao diện.
const accountName = require("../lib/account-name");
// T12m: luật gỡ nhân vật khỏi state CHUNG của server (bảng hạng Đấu trường, bang hội, chat, danh bạ
// tên) nằm ở server/account_delete.js — cùng hàm mà tiến trình game dùng, không có bản thứ hai.
const accountDelete = require(path.join(__dirname, "../../server/account_delete"));
const ADMIN_USERS_GUARD = "Tài khoản này là tài khoản quản trị (admin_users) nên không được xoá";

const n = (v) => Number(v || 0);

// Số ngày còn khôi phục được sau khi xoá mềm (luật của job: 30 ngày). T12n: hết đúng số ngày này thì
// tiến trình hằng ngày (work/admin/purge.js, timer ninja-purge.timer) TỰ XOÁ VĨNH VIỄN — cùng một mốc.
const RESTORE_DAYS = 30;

function accountRow(r) {
  const deletedAt = r.deleted_at || null;
  const purgeAfter = deletedAt ? new Date(new Date(deletedAt).getTime() + RESTORE_DAYS * 86400000) : null;
  return {
    id: n(r.id),
    username: r.username,
    // T14b/#130: tên còn khoảng trắng/xuống dòng (bản ghi cũ mà migration 011 không dọn được vì tên
    // sạch đã thuộc tài khoản khác) in được dạng đọc (\n, \r, \t, \uNNNN) + cờ để giao diện gắn nhãn:
    // "apk01test" và "apk01test\n" không được trông y hệt nhau trong danh sách.
    username_display: accountName.display(r.username),
    username_odd: accountName.isOdd(r.username),
    // T153: tài khoản TESTER được vào server đóng/bảo trì/ẩn; trang tài khoản hiện nút bật/tắt.
    is_tester: !!r.is_tester,
    created_at: r.created_at,
    last_login_at: r.last_login_at,
    last_ip: r.last_ip,
    banned_until: r.banned_until,
    ban_reason: r.ban_reason,
    banned: !!(r.banned_until && new Date(r.banned_until).getTime() > Date.now()),
    deleted_at: deletedAt,
    deleted_by: r.deleted_by === undefined ? null : r.deleted_by,
    delete_reason: r.delete_reason || null,
    deleted: !!deletedAt,
    // Hạn cuối còn khôi phục được (xoá mềm + 30 ngày); quá hạn thì chỉ còn xoá vĩnh viễn.
    restore_until: purgeAfter,
    // T12n: ngày hệ thống SẼ tự xoá vĩnh viễn (đúng bằng hạn khôi phục) — trang Tài khoản hiện cho GM.
    purge_at: purgeAfter,
    restorable: !!deletedAt && purgeAfter.getTime() > Date.now(),
    restore_days: RESTORE_DAYS,
  };
}

async function search(ctx) {
  const q = qText(ctx.query, "q").slice(0, 80);
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 20), 1), 100);
  const like = "%" + q + "%";
  // J86 #161: chỉ MỘT loại ID hiện cho người dùng admin là ID NHÂN VẬT (characters.id). Số gõ vào so
  // với characters.id ($3, so dạng chuỗi để không lỗi khi gõ chữ) — KHÔNG so a.id nữa. Một tài khoản
  // chỉ hiện khi có nhân vật đúng id đó, nên "7" không còn kéo ra tài khoản có accounts.id = 7 nếu
  // nhân vật của nó mang id khác. $4 = server đang chọn (0 = mọi server).
  const where =
    `($4 = 0 OR EXISTS (SELECT 1 FROM characters sc WHERE sc.account_id = a.id AND sc.server_id = $4))
     AND (a.username::text COLLATE "default" ILIKE $1
          OR EXISTS (SELECT 1 FROM characters c WHERE c.account_id = a.id
                      AND (c.name ILIKE $1 OR c.id::text = $3)))`;
  const { rows } = await pool.query(
    `SELECT a.id, a.username, a.created_at, a.last_login_at, a.last_ip, a.banned_until, a.ban_reason,
            a.deleted_at, a.deleted_by, a.delete_reason, a.is_tester
       FROM accounts a
      WHERE ${where}
      ORDER BY a.id DESC
      LIMIT $2`,
    [like, limit, q, serverId]
  );
  const accounts = rows.map(accountRow);
  const chars = await characterSummaries(pool, accounts.map((a) => a.id));
  for (const a of accounts) a.characters = chars.get(a.id) || [];
  return { query: q, server_id: serverId, accounts, restore_days: RESTORE_DAYS };
}

async function detail(ctx) {
  const id = Number(ctx.params[0]);
  const { rows } = await pool.query(
    `SELECT id, username, created_at, last_login_at, last_ip, banned_until, ban_reason,
            deleted_at, deleted_by, delete_reason, is_tester
       FROM accounts WHERE id = $1`,
    [id]
  );
  if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
  const account = accountRow(rows[0]);
  const { rows: chars } = await pool.query(
    "SELECT id FROM characters WHERE account_id = $1 ORDER BY server_id",
    [id]
  );
  account.characters = [];
  for (const c of chars) account.characters.push(await characterView(pool, c.id));
  return { account };
}

const MAX_BAN_DAYS = 36500; // ~100 years: how a permanent ban is expressed (banned_until far future)

async function ban(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  const days = Number(ctx.body.days);
  if (reason.length < 3) throw httpError(400, "Phải nhập lý do khoá tài khoản (ít nhất 3 ký tự)");
  if (!Number.isInteger(days) || days < 1 || days > MAX_BAN_DAYS) {
    throw httpError(400, "Thời hạn khoá phải là số ngày từ 1 đến " + MAX_BAN_DAYS);
  }
  const out = await tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, username, banned_until, ban_reason FROM accounts WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    const before = { banned_until: rows[0].banned_until, ban_reason: rows[0].ban_reason };
    const upd = await client.query(
      "UPDATE accounts SET banned_until = now() + ($2 || ' days')::interval, ban_reason = $3 WHERE id = $1 RETURNING banned_until, ban_reason",
      [id, String(days), reason]
    );
    const after = { banned_until: upd.rows[0].banned_until, ban_reason: upd.rows[0].ban_reason };
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_ban", targetType: "account", targetId: id,
      before, after, reason,
    });
    // A ban must also drop the player's game sessions: notify the game server so it can kick.
    await notify(client, { type: "account_ban", account: id, until: after.banned_until, days });
    return { audit, account: { id, username: rows[0].username, ...after, days } };
  });
  return out;
}

async function unban(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Phải nhập lý do mở khoá (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, username, banned_until, ban_reason FROM accounts WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    const before = { banned_until: rows[0].banned_until, ban_reason: rows[0].ban_reason };
    await client.query("UPDATE accounts SET banned_until = NULL, ban_reason = NULL WHERE id = $1", [id]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_unban", targetType: "account", targetId: id,
      before, after: { banned_until: null, ban_reason: null }, reason,
    });
    await notify(client, { type: "account_unban", account: id });
    return { audit, account: { id, username: rows[0].username, banned_until: null, ban_reason: null } };
  });
}

// T153: bật/tắt cờ TESTER (vai trò gm). value phải là boolean thật, lý do ≥ 3 ký tự, ghi nhật ký GM.
// Chỉ đổi cờ trong DB: phiên đang online nhận cờ ở lần Login kế tiếp (index.js) — không ngắt ai.
async function tester(ctx) {
  const id = Number(ctx.params[0]);
  const value = ctx.body && ctx.body.value;
  if (typeof value !== "boolean") throw httpError(400, "value phải là true hoặc false");
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Phải nhập lý do bật/tắt tester (ít nhất 3 ký tự)");
  return tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, username, is_tester FROM accounts WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    const before = { is_tester: !!rows[0].is_tester };
    const upd = await client.query(
      "UPDATE accounts SET is_tester = $2 WHERE id = $1 RETURNING is_tester", [id, value]);
    const after = { is_tester: !!upd.rows[0].is_tester };
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_tester", targetType: "account", targetId: id,
      before, after, reason,
    });
    return { audit, account: { id, username: rows[0].username, is_tester: after.is_tester } };
  });
}

async function resetPassword(ctx) {
  const id = Number(ctx.params[0]);
  const password = String(ctx.body.password || "");
  const bad = validatePassword(password);
  if (bad) throw httpError(400, bad);
  const { salt, hash } = hashPassword(password);
  return tx(async (client) => {
    const { rows } = await client.query("SELECT id, username FROM accounts WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    await client.query("UPDATE accounts SET pass_hash = $1 WHERE id = $2", [salt + ":" + hash, id]);
    // The audit row records THAT the password changed, never the new password itself.
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_reset_password", targetType: "account",
      targetId: id, before: null, after: { password_reset: true },
      reason: bodyText(ctx.body, "reason", 300) || "Đặt lại mật khẩu qua trang quản trị",
    });
    await notify(client, { type: "account_password_reset", account: id });
    return { audit, account: { id, username: rows[0].username } };
  });
}

// ---------------------------------------------------------------- T12m: XOÁ TÀI KHOẢN
// Hai mức, hai vai trò:
//   · XOÁ (xoá mềm, vai trò gm): accounts.deleted_at + deleted_by + delete_reason; Login từ chối; mọi
//     nhân vật biến khỏi game (bảng hạng Đấu trường trả hạng về NPC + xoá thẻ, rời bang/nhường ngôi/
//     giải tán, gỡ khỏi mọi kênh chat, tên được giải phóng). Dữ liệu vẫn còn → KHÔI PHỤC được trong 30
//     ngày. Không đặt banned_until: khoá và xoá là hai việc khác nhau.
//   · XOÁ VĨNH VIỄN (chỉ owner, chỉ với tài khoản ĐÃ xoá mềm): DELETE accounts (FK CASCADE dọn
//     characters + character_* + ledger + mail + gift_code_uses + admin_pending_changes +
//     recharge_orders), kiểm ngay trong transaction rằng không bảng nào còn dòng trỏ tới.
// Cả hai bắt buộc LÝ DO và GÕ LẠI ĐÚNG TÊN ĐĂNG NHẬP; mọi thao tác ghi admin_audit_log (before/after
// tóm tắt) và NOTIFY cho game server (game là chủ state của server nên nó gỡ lần cuối trong RAM).
// Tài khoản có tên trùng một tài khoản quản trị (admin_users) thì KHÔNG xoá được.

function needReason(ctx, what) {
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Phải nhập lý do " + what + " (ít nhất 3 ký tự)");
  return reason;
}

// Gõ lại đúng tên đăng nhập. Không phân biệt hoa/thường vì username là kiểu citext.
// T12n tách phần so khớp ra khỏi `ctx` để lõi hardDeleteAccount dùng được cả khi gọi từ tiến trình
// tự động (actor='system' thì KHÔNG cần xác nhận — không ai gõ, và cũng không ai bấm nhầm).
function confirmText(got, username, what) {
  const s = String(got === undefined || got === null ? "" : got).trim();
  if (!s) throw httpError(400, "Phải gõ lại đúng tên đăng nhập để xác nhận " + what);
  if (s.toLowerCase() !== String(username || "").trim().toLowerCase()) {
    throw httpError(400, "Tên đăng nhập xác nhận không khớp — phải gõ đúng \"" + username + "\"");
  }
}
function needConfirm(ctx, username, what) {
  confirmText(ctx.body.confirm, username, what);
}

async function adminUserOf(client, username) {
  const r = await client.query("SELECT id FROM admin_users WHERE username = $1", [username]);
  return r.rows.length ? Number(r.rows[0].id) : 0;
}

// Mọi bảng có khoá ngoại trỏ tới characters/accounts — dùng để KIỂM sau khi xoá vĩnh viễn (0 dòng còn
// lại). Bảng nào không có khoá ngoại thì không xuất hiện ở đây, nên câu kiểm cố định bên dưới còn xét
// thêm `server_state` (state chung: bang/hạng/chat) và `admin_audit_log` (lịch sử — cố ý giữ).
async function fkReferences(q) {
  const { rows } = await q(
    `SELECT c.relname AS tbl, a.attname AS col, cf.relname AS target
       FROM pg_constraint k
       JOIN pg_class c ON c.oid = k.conrelid
       JOIN pg_class cf ON cf.oid = k.confrelid
       JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
      WHERE k.contype = 'f' AND k.confrelid IN ('characters'::regclass, 'accounts'::regclass)
      ORDER BY 1, 2`
  );
  return rows.map((r) => ({ table: r.tbl, column: r.col, target: r.target }));
}

async function leftovers(client, characterIds, accountId) {
  const refs = await fkReferences(client.query.bind(client));
  const out = [];
  for (const ref of refs) {
    const values = ref.target === "accounts" ? [accountId] : characterIds;
    if (!values.length) continue;
    const r = await client.query(
      `SELECT count(*)::int AS c FROM "${ref.table}" WHERE "${ref.column}" = ANY($1::bigint[])`, [values]);
    if (Number(r.rows[0].c) > 0) out.push({ table: ref.table, column: ref.column, rows: Number(r.rows[0].c) });
  }
  return out;
}

async function softDelete(ctx) {
  const id = Number(ctx.params[0]);
  const reason = needReason(ctx, "xoá tài khoản");
  const out = await tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, username, deleted_at FROM accounts WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    const acc = rows[0];
    if (acc.deleted_at) throw httpError(400, "Tài khoản này đã bị xoá rồi (dùng Khôi phục nếu muốn mở lại)");
    needConfirm(ctx, acc.username, "xoá tài khoản");
    if (await adminUserOf(client, acc.username)) throw httpError(400, ADMIN_USERS_GUARD);
    const { rows: chars } = await client.query(
      "SELECT id, server_id, name FROM characters WHERE account_id = $1 ORDER BY server_id", [id]);
    // 1. Chặn Login NGAY (Login đọc cột này) + đánh dấu ai xoá, vì sao.
    await client.query(
      "UPDATE accounts SET deleted_at = now(), deleted_by = $2, delete_reason = $3 WHERE id = $1",
      [id, ctx.admin.id, reason]);
    // 2. Giải phóng tên: characters.name về '' (unique index một phần nhả tên ra), tên cũ giữ ở
    //    deleted_name để khôi phục nếu còn trống.
    await client.query(
      "UPDATE characters SET deleted_name = name, name = '' WHERE account_id = $1 AND name <> ''", [id]);
    // 3. Gỡ khỏi state CHUNG của từng server (xem server/account_delete.js): hạng Đấu trường, bang hội,
    //    chat. Cùng transaction với bước 1-2 nên không có lúc nào "tài khoản đã xoá mà vẫn nằm trong BXH".
    const purged = await accountDelete.purgeInDb(
      client.query.bind(client), chars.map((c) => ({ id: n(c.id), server_id: n(c.server_id) })));
    const after = await client.query("SELECT deleted_at FROM accounts WHERE id = $1", [id]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_soft_delete", targetType: "account", targetId: id,
      before: { deleted_at: null, characters: chars.map((c) => ({ id: n(c.id), server_id: n(c.server_id), name: c.name })) },
      after: {
        deleted_at: after.rows[0].deleted_at, deleted_by: ctx.admin.id, delete_reason: reason,
        names_released: chars.map((c) => c.name).filter(Boolean), purged,
      },
      reason,
    });
    // 4. Game server ngắt socket + gỡ LẠI lần nữa trong RAM (idempotent) rồi tự lưu.
    await notify(client, {
      type: "account_delete", account: id, audit_id: audit.id, admin_id: ctx.admin.id, reason,
      characters: chars.map((c) => ({ id: n(c.id), server_id: n(c.server_id), name: c.name })),
    });
    return { audit, purged, account: { id, username: acc.username, ...accountRow(Object.assign({}, acc, {
      deleted_at: after.rows[0].deleted_at, delete_reason: reason, deleted_by: ctx.admin.id })) } };
  });
  return out;
}

async function restore(ctx) {
  const id = Number(ctx.params[0]);
  const reason = needReason(ctx, "khôi phục tài khoản");
  return tx(async (client) => {
    const { rows } = await client.query(
      "SELECT id, username, deleted_at FROM accounts WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
    const acc = rows[0];
    if (!acc.deleted_at) throw httpError(400, "Tài khoản này không bị xoá nên không cần khôi phục");
    const days = (Date.now() - new Date(acc.deleted_at).getTime()) / 86400000;
    if (days > RESTORE_DAYS) {
      throw httpError(400, "Đã quá " + RESTORE_DAYS + " ngày kể từ khi xoá nên không khôi phục được (chỉ còn xoá vĩnh viễn)");
    }
    const { rows: chars } = await client.query(
      "SELECT id, server_id, name, deleted_name FROM characters WHERE account_id = $1 ORDER BY server_id", [id]);
    // Tên: trả lại nếu còn trống; người khác đã lấy thì để '' (người chơi đặt tên mới như tài khoản mới).
    // Hạng Đấu trường KHÔNG khôi phục — lần vào Đấu trường kế tiếp cấp hạng như người mới (ensureRank);
    // bang hội cũng không tự vào lại (họ đã rời bang khi bị xoá).
    const renamed = [];
    const nameTaken = [];
    for (const c of chars) {
      const nm = String(c.deleted_name || "").trim();
      if (nm) {
        const t = await client.query(
          "SELECT 1 FROM characters WHERE server_id = $1 AND lower(name) = lower($2) AND id <> $3 LIMIT 1",
          [c.server_id, nm, c.id]);
        if (!t.rows.length) renamed.push({ id: n(c.id), server_id: n(c.server_id), name: nm });
        else nameTaken.push({ id: n(c.id), server_id: n(c.server_id), name: nm });
      }
      await client.query("UPDATE characters SET deleted_name = NULL WHERE id = $1", [c.id]);
    }
    for (const r of renamed) {
      await client.query("UPDATE characters SET name = $2 WHERE id = $1", [r.id, r.name]);
    }
    await client.query(
      "UPDATE accounts SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL WHERE id = $1", [id]);
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "account_restore", targetType: "account", targetId: id,
      before: {
        deleted_at: acc.deleted_at,
        characters: chars.map((c) => ({ id: n(c.id), server_id: n(c.server_id), deleted_name: c.deleted_name || "" })),
      },
      after: { deleted_at: null, names_restored: renamed.map((r) => r.name), names_taken_by_others: nameTaken.map((r) => r.name) },
      reason,
    });
    await notify(client, {
      type: "account_restore", account: id, audit_id: audit.id, admin_id: ctx.admin.id,
      // Chỉ nhân vật lấy lại được tên mới cần giữ tên trong danh bạ của tiến trình game.
      characters: renamed,
    });
    return { audit, account: { id, username: acc.username, deleted_at: null }, restored: renamed, name_taken: nameTaken };
  });
}

// LÕI xoá vĩnh viễn — MỘT đường xoá duy nhất, dùng cho CẢ hai người gọi:
//   · web admin, nút "Xoá vĩnh viễn" (owner)  → hardDelete() bên dưới (actor='admin', cần xác nhận tên);
//   · tiến trình tự động hằng ngày (T12n)      → work/admin/purge.js (actor='system', không ai bấm).
// `opts`: { id, reason, confirm?, adminId?, actor?, ip?, expiredBefore? }
//   expiredBefore: mốc cắt (Date). Có thì CHỈ xoá khi deleted_at < mốc — tiến trình tự động dùng mốc
//   now() - 30 ngày, nên tài khoản vừa được khôi phục/đang trong hạn không bị xoá nhầm dù lọt danh sách.
async function hardDeleteAccount(client, opts) {
  const id = Number(opts.id);
  const reason = String(opts.reason === undefined || opts.reason === null ? "" : opts.reason).trim();
  if (reason.length < 3) throw httpError(400, "Phải nhập lý do xoá vĩnh viễn (ít nhất 3 ký tự)");
  const { rows } = await client.query(
    "SELECT id, username, deleted_at FROM accounts WHERE id = $1 FOR UPDATE", [id]);
  if (!rows.length) throw httpError(404, "Không tìm thấy tài khoản");
  const acc = rows[0];
  if (!acc.deleted_at) throw httpError(400, "Chỉ xoá vĩnh viễn được tài khoản ĐÃ xoá mềm (xoá mềm trước)");
  if (opts.expiredBefore && !(new Date(acc.deleted_at).getTime() < new Date(opts.expiredBefore).getTime())) {
    throw httpError(409, "Tài khoản chưa quá hạn tự xoá (deleted_at chưa cũ hơn mốc) — không xoá");
  }
  if (opts.actor !== "system") confirmText(opts.confirm, acc.username, "xoá vĩnh viễn");
  if (await adminUserOf(client, acc.username)) throw httpError(400, ADMIN_USERS_GUARD);
  const { rows: chars } = await client.query(
    "SELECT id, server_id, name, deleted_name FROM characters WHERE account_id = $1 ORDER BY server_id", [id]);
  const ids = chars.map((c) => n(c.id));
  // Gỡ state chung lần nữa (idempotent): phòng khi lúc xoá mềm game/web admin không gỡ được.
  await accountDelete.purgeInDb(client.query.bind(client), chars.map((c) => ({ id: n(c.id), server_id: n(c.server_id) })));
  const before = {
    username: acc.username, deleted_at: acc.deleted_at,
    characters: chars.map((c) => ({ id: n(c.id), server_id: n(c.server_id), deleted_name: c.deleted_name || c.name || "" })),
  };
  // XOÁ THẬT trong MỘT transaction. characters + mọi bảng con đi theo FK CASCADE; bảng nào không có
  // khoá ngoại thì phải xoá tường minh — hiện KHÔNG có bảng nào như vậy cho nhân vật/tài khoản (đã
  // kiểm bằng information_schema, xem work/tools/reports/T12m.md), riêng `server_state` (state chung
  // dạng JSON) đã được gỡ ở bước trên. Câu DELETE dưới đây không đụng admin_users/admin_audit_log.
  await client.query("DELETE FROM accounts WHERE id = $1", [id]);
  // Kiểm ngay trong transaction: không bảng nào còn dòng trỏ tới tài khoản/nhân vật vừa xoá.
  const left = await leftovers(client, ids, id);
  if (left.length) {
    throw httpError(500, "Xoá vĩnh viễn chưa sạch, đã huỷ thao tác: " + left.map((x) => x.table + "." + x.column + "=" + x.rows).join(", "));
  }
  const after = await client.query("SELECT 1 FROM accounts WHERE id = $1", [id]);
  const automatic = opts.actor === "system";
  const adminId = opts.adminId === undefined ? null : opts.adminId;
  const audit = await writeAudit(client, {
    adminId, actor: automatic ? "system" : "admin", ip: opts.ip || null,
    action: "account_hard_delete", targetType: "account", targetId: id,
    before, after: {
      deleted: true, automatic, account_rows_left: after.rows.length, character_ids: ids, leftovers: left,
    },
    reason,
  });
  await notify(client, { type: "account_purge", account: id, audit_id: audit.id, admin_id: adminId,
    characters: chars.map((c) => ({ id: n(c.id), server_id: n(c.server_id), name: c.deleted_name || c.name || "" })) });
  return { audit, account: { id, username: acc.username, deleted: true }, character_ids: ids, leftovers: left };
}

async function hardDelete(ctx) {
  const id = Number(ctx.params[0]);
  const reason = needReason(ctx, "xoá vĩnh viễn");
  return tx((client) => hardDeleteAccount(client, {
    id, reason, confirm: ctx.body.confirm, adminId: ctx.admin.id, ip: ctx.ip, actor: "admin",
  }));
}

module.exports = {
  search, detail, ban, unban, tester, resetPassword, softDelete, restore, hardDelete, hardDeleteAccount,
  accountRow, MAX_BAN_DAYS, RESTORE_DAYS,
};
