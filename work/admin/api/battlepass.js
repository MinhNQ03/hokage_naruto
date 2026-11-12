// "Quà Battle Pass" (T7b): xem trạng thái Battle Pass của từng nhân vật và CẤP TAY (premium / XP) có lý do.
//
// Trạng thái Battle Pass của một nhân vật nằm trong `characters.data.misc.battlepass`
// (work/server/battlepass_state.js: {xp, premium, claims, season_end, xp_uses, xp_day, mission_day, mission_done}) — màn Battle Pass của
// client đọc nó qua lệnh `BattlePassInfo`. Hợp đồng một chủ ghi (T7a):
//   * nhân vật OFFLINE -> console ghi thẳng jsonb (jsonb_set) trong transaction + audit;
//   * nhân vật ĐANG ONLINE -> console chỉ ghi `admin_pending_changes` (kind battlepass_premium /
//     battlepass_xp) + NOTIFY; game áp vào state RAM qua persist.editOther rồi tự ghi DB. Ghi thẳng DB
//     lúc này sẽ bị lệnh kế tiếp của người chơi ghi đè.
// Battle Pass không phải tiền/vật phẩm nên loại này không sinh dòng `ledger` — `admin_audit_log` là bản
// ghi kiểm toán (trước/sau) của nó.
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyInt, bodyText } = require("../lib/http");
const { decide } = require("../lib/online");
const BP = require("../../server/battlepass_state");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được ở MỌI danh sách của console.
const accountName = require("../lib/account-name");

const XP_MAX = BP.XP_PER_LEVEL * BP.MAX_LEVEL;

async function list(ctx) {
  const q = qText(ctx.query, "q").slice(0, 80);
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 30), 1), 100);
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.account_id, c.server_id, s.name AS server_name, a.username,
            c.level, c.online_at, c.last_seen_at,
            c.data #> '{misc,battlepass}' AS bp
       FROM characters c
       JOIN servers s ON s.id = c.server_id
       JOIN accounts a ON a.id = c.account_id
      WHERE ($1 = '' OR c.name ILIKE $2 OR a.username::text COLLATE "default" ILIKE $2 OR c.id::text = $1)
        AND ($3 = 0 OR c.server_id = $3)
      ORDER BY c.last_seen_at DESC NULLS LAST, c.id DESC
      LIMIT $4`,
    [q, "%" + q + "%", serverId, limit]
  );
  return {
    limits: { xp_per_level: BP.XP_PER_LEVEL, max_level: BP.MAX_LEVEL, xp_max: XP_MAX },
    rows: rows.map((r) => {
      const bp = r.bp || BP.defaults();
      return {
        character_id: Number(r.id), name: r.name, username: r.username,
        username_display: accountName.display(r.username),
        server_id: Number(r.server_id), server_name: r.server_name, level: Number(r.level),
        online: decide(r).online,
        xp: Number(bp.xp) || 0, premium: Number(bp.premium) || 0,
        bp_level: BP.levelOf(bp), claims: Array.isArray(bp.claims) ? bp.claims.length : 0,
        // T150: lượt +500 EXP là 3/ngày (battlepass_state.js), mùa 30 ngày theo nhân vật.
        xp_uses: BP.xpLeft(bp, BP.dayKeyOf()),
        season_end: Number(bp.season_end) || 0,
        has_state: !!r.bp,
      };
    }),
  };
}

async function grant(ctx) {
  const characterId = bodyInt(ctx.body, "character_id", 1e15);
  const premium = !!ctx.body.premium;
  const xp = bodyInt(ctx.body, "xp", XP_MAX);
  const reason = bodyText(ctx.body, "reason", 300);
  if (!characterId) throw httpError(400, "Chưa chọn nhân vật");
  if (!premium && !xp) throw httpError(400, "Chưa nhập thay đổi nào (premium hoặc xp)");
  if (xp < 0) throw httpError(400, "XP phải là số dương");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  return tx(async (client) => {
    const cur = await client.query(
      `SELECT c.id, c.name, c.account_id, c.server_id, c.online_at, c.last_seen_at,
              c.data #> '{misc,battlepass}' AS bp
         FROM characters c WHERE c.id = $1 FOR UPDATE`,
      [characterId]
    );
    if (!cur.rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const row = cur.rows[0];
    const before = row.bp || BP.defaults();
    const { online } = decide(row);
    const changes = [];
    if (premium && Number(before.premium) !== 1) {
      changes.push({ kind: "battlepass_premium", delta: 1, before: Number(before.premium) || 0, after: 1 });
    }
    if (xp) {
      const was = Number(before.xp) || 0;
      const now = Math.min(XP_MAX, was + xp);
      if (now !== was) changes.push({ kind: "battlepass_xp", delta: now - was, before: was, after: now });
    }
    if (!changes.length) throw httpError(400, "Không có gì thay đổi (đã ở mức đó rồi)");

    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "battlepass_grant", targetType: "character",
      targetId: characterId,
      before: { xp: Number(before.xp) || 0, premium: Number(before.premium) || 0 },
      after: { xp: changes.find((c) => c.kind === "battlepass_xp") ? changes.find((c) => c.kind === "battlepass_xp").after : Number(before.xp) || 0,
        premium: changes.find((c) => c.kind === "battlepass_premium") ? 1 : Number(before.premium) || 0 },
      reason,
    });

    if (online) {
      // Hàng đợi: game áp vào state đang chạy rồi tự ghi DB (không ghi đè lẫn nhau).
      for (const ch of changes) {
        const ins = await client.query(
          `INSERT INTO admin_pending_changes (character_id, kind, delta, reason, audit_id, admin_id)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [characterId, ch.kind, ch.delta, reason, audit.id, ctx.admin.id]
        );
        ch.pending_id = Number(ins.rows[0].id);
      }
      await notify(client, {
        type: "character_delta",
        character_id: characterId, account_id: Number(row.account_id), server_id: Number(row.server_id),
        mode: "queued", audit_id: audit.id, admin_id: ctx.admin.id, reason,
        changes: changes.map((c) => ({ kind: c.kind, ref_id: null, delta: c.delta, pending_id: c.pending_id })),
      });
    } else {
      // Offline: ghi thẳng jsonb trong cùng transaction với audit.
      const bp = Object.assign({}, before);
      for (const ch of changes) {
        if (ch.kind === "battlepass_premium") {
          bp.premium = 1;
          // T150: cấp cao cấp tay cũng phải mở mùa 30 ngày, nếu không lần mở màn kế tiếp thấy mùa đã
          // hết hạn và xoá luôn premium vừa cấp (battlepass_state.normalize).
          bp.season_end = BP.NOW() + BP.SEASON_SECONDS;
        } else bp.xp = ch.after;
      }
      await client.query(
        `UPDATE characters SET data = jsonb_set(COALESCE(data, '{}'::jsonb), '{misc,battlepass}', $2::jsonb, true)
          WHERE id = $1`,
        [characterId, JSON.stringify(bp)]
      );
    }
    return {
      mode: online ? "queued" : "direct",
      character: { id: characterId, name: row.name, online },
      changes, audit,
      limits: { xp_per_level: BP.XP_PER_LEVEL, max_level: BP.MAX_LEVEL, xp_max: XP_MAX },
    };
  });
}

module.exports = { list, grant, XP_MAX };
