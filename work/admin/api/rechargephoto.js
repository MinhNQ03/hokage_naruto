// J135 — "Nạp qua ảnh CK": GM dán ảnh chụp chuyển khoản + nội dung CK + số tiền VND, console cộng
// $ vào ví người chơi.
//
// Luật (người dùng chốt 10/11):
//   · 1.000 VND = 4$ ví  →  usd_cents = amount_vnd × 400 / 1000.
//   · nội dung CK phải khớp ĐÚNG MỘT nhân vật: "NR<character_id> <tên đăng nhập> S<server_id>".
//     Sai id / sai tên / sai server ⇒ TỪ CHỐI, không cộng đồng nào.
//   · chống nạp lại: cùng sha256 ẢNH hoặc cùng (nội dung + số tiền) ⇒ TỪ CHỐI (khoá UNIQUE ở
//     migration 014 chặn cả hai request song song).
//   · ghi ví theo ĐÚNG một chủ ghi: nhân vật online → hàng đợi admin_pending_changes kind 'wallet'
//     (game áp vào state RAM rồi tự ghi DB/ledger, xem server/admin_notify.js); offline → ghi thẳng
//     characters.data như admin/api/adjust.js.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText, bodyInt, qText, qInt } = require("../lib/http");
const { decide } = require("../lib/online");
// Dùng CHUNG hằng số/đơn vị với game: giá VND→$, tên kho cấu hình, ngân hàng mặc định.
const W = require("../../server/wallet");

const RATE_VND = W.RATE_VND;
const RATE_USD = W.RATE_USD;
const IMAGE_MAX = 1024 * 1024; // 1 MB cho một ảnh chụp màn hình
const IMAGES = path.join(__dirname, "..", "data", "recharge_photos");

const MIME_EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

// "NR12 ten_dang_nhap S1" — không phân biệt hoa/thường, cho phép khoảng trắng thừa hai đầu.
const CONTENT_RE = /^\s*NR(\d+)\s+(.+?)\s+S(\d+)\s*$/i;

function parseContent(text) {
  const m = CONTENT_RE.exec(String(text || ""));
  if (!m) return null;
  return { character_id: Number(m[1]), username: String(m[2]).trim(), server_id: Number(m[3]) };
}

const centsOfVnd = (vnd) => Math.round((Number(vnd) * RATE_USD * 100) / RATE_VND);

// ---------- cấu hình nhận chuyển khoản (server_state, không ghi cứng) ----------
async function getConfig() {
  const cur = await W.readCfg();
  return { bank: cur.bank || "", account: cur.account || "", account_name: cur.account_name || "",
    default_bank: W.DEFAULT_BANK, configured: !!(cur.bank && cur.account) };
}

async function saveConfig(ctx) {
  const reason = bodyText(ctx.body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do");
  const bank = bodyText(ctx.body, "bank", 20).toUpperCase();
  const account = bodyText(ctx.body, "account", 40).replace(/\s+/g, "");
  const accountName = bodyText(ctx.body, "account_name", 80);
  if (!bank) throw httpError(400, "Bắt buộc nhập mã ngân hàng");
  if (!/^[A-Z0-9]{2,20}$/.test(bank)) throw httpError(400, "Mã ngân hàng chỉ gồm chữ/số, 2-20 ký tự");
  if (!/^[0-9]{4,30}$/.test(account)) throw httpError(400, "Số tài khoản phải là 4-30 chữ số");
  const before = await getConfig();
  await tx(async (client) => {
    await client.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()`,
      [W.STATE_SERVER, W.STATE_NAME, JSON.stringify({ bank, account, account_name: accountName })]
    );
    await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "wallet_cfg", targetType: "server_state",
      targetId: W.STATE_SERVER, before: { bank: before.bank, account: before.account, account_name: before.account_name },
      after: { bank, account, account_name: accountName }, reason,
    });
    await notify(client, { type: "wallet_cfg" });
  });
  await W.loadCfg(true); // cache của game/console dùng ngay, không chờ 5 s
  return { cfg: await getConfig() };
}

// ---------- nạp bằng ảnh ----------
function decodeImage(body) {
  const raw = String(body.image_base64 || "").trim();
  if (!raw) throw httpError(400, "Bắt buộc chọn ảnh chuyển khoản");
  const m = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  const mime = m ? m[1].toLowerCase() : "image/png";
  const b64 = (m ? m[2] : raw).replace(/\s+/g, "");
  const buf = Buffer.from(b64, "base64");
  if (!buf.length) throw httpError(400, "Ảnh không đọc được");
  if (buf.length > IMAGE_MAX) throw httpError(400, "Ảnh quá lớn (tối đa 1 MB)");
  const ext = MIME_EXT[mime];
  if (!ext) throw httpError(400, "Chỉ nhận ảnh PNG/JPEG/WEBP");
  // Chữ ký file phải khớp đuôi: đổi đuôi một file lạ thành .png là không lọt.
  const sig = buf.subarray(0, 4).toString("hex");
  const okPng = sig === "89504e47", okJpg = sig.slice(0, 6) === "ffd8ff", okWebp = buf.subarray(0, 4).toString() === "RIFF";
  if ((ext === "png" && !okPng) || (ext === "jpg" && !okJpg) || (ext === "webp" && !okWebp)) {
    throw httpError(400, "Nội dung file không phải ảnh " + ext.toUpperCase());
  }
  return { buf, mime, ext, sha256: crypto.createHash("sha256").update(buf).digest("hex") };
}

async function upload(ctx) {
  const reason = bodyText(ctx.body, "reason", 500);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do");
  const content = bodyText(ctx.body, "content", 200).replace(/\s+/g, " ").trim();
  const amountVnd = bodyInt(ctx.body, "amount_vnd", 1e9);
  if (amountVnd <= 0) throw httpError(400, "Số tiền chuyển khoản phải lớn hơn 0");
  const parsed = parseContent(content);
  if (!parsed) throw httpError(400, 'Nội dung CK không đúng cú pháp "NR<id> <tên đăng nhập> S<server>"');
  const img = decodeImage(ctx.body);
  const usdCents = centsOfVnd(amountVnd);
  if (usdCents <= 0) throw httpError(400, "Số tiền quá nhỏ để quy đổi ra $");

  const dup = await pool.query(
    "SELECT id FROM recharge_photos WHERE sha256 = $1 LIMIT 1",
    [img.sha256]
  );
  if (dup.rowCount) throw httpError(409, "Ảnh này đã được nạp rồi (đơn #" + dup.rows[0].id + ")");

  const out = await tx(async (client) => {
    const { rows } = await client.query(
      `SELECT c.id, c.name, c.server_id, c.account_id, c.online_at, c.data, a.username
         FROM characters c JOIN accounts a ON a.id = c.account_id
        WHERE c.id = $1 FOR UPDATE OF c`,
      [parsed.character_id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy nhân vật NR" + parsed.character_id);
    const ch = rows[0];
    // PHẢI khớp đúng một nhân vật: id + tên đăng nhập + server.
    if (String(ch.username || "").trim().toLowerCase() !== parsed.username.toLowerCase()) {
      throw httpError(400, "Tên đăng nhập trong nội dung CK không khớp nhân vật NR" + parsed.character_id);
    }
    if (Number(ch.server_id) !== parsed.server_id) {
      throw httpError(400, "Server trong nội dung CK (" + parsed.server_id + ") không khớp server của nhân vật (" + ch.server_id + ")");
    }
    const { online } = decide(ch);
    const beforeCents = Math.round((Number(ch.data && ch.data.misc && ch.data.misc.wallet && ch.data.misc.wallet.balance) || 0) * 100);
    const afterCents = beforeCents + usdCents;
    const at = Math.floor(Date.now() / 1000);
    const usd = usdCents / 100;

    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "recharge_photo", targetType: "character",
      targetId: Number(ch.id),
      before: { balance_cents: beforeCents },
      after: { balance_cents: afterCents, amount_vnd: amountVnd, usd_cents: usdCents, sha256: img.sha256, content },
      reason,
    });

    let pendingId = null;
    if (online) {
      const ins = await client.query(
        `INSERT INTO admin_pending_changes (character_id, kind, ref_id, delta, reason, audit_id, admin_id)
         VALUES ($1, 'wallet', NULL, $2, $3, $4, $5) RETURNING id`,
        [Number(ch.id), usdCents, reason, audit.id, ctx.admin.id]
      );
      pendingId = Number(ins.rows[0].id);
    } else {
      const data = JSON.parse(JSON.stringify(ch.data || {}));
      data.misc = data.misc || {};
      const w = data.misc.wallet && typeof data.misc.wallet === "object" ? data.misc.wallet : {};
      const log = Array.isArray(w.log) ? w.log.slice(-199) : [];
      log.push({ t: at, usd, vnd: amountVnd, kind: "admin", balance: afterCents / 100 });
      data.misc.wallet = { balance: afterCents / 100, log };
      await client.query("UPDATE characters SET data = $2::jsonb WHERE id = $1", [Number(ch.id), JSON.stringify(data)]);
    }

    fs.mkdirSync(IMAGES, { recursive: true });
    const file = img.sha256 + "." + img.ext;
    const full = path.join(IMAGES, file);
    if (!fs.existsSync(full)) fs.writeFileSync(full, img.buf);
    let ins;
    try {
      ins = await client.query(
        `INSERT INTO recharge_photos (admin_id, account_id, character_id, server_id, content, amount_vnd,
                                      usd_cents, sha256, image_path, image_bytes, image_type, reason, mode, pending_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id, created_at`,
        [ctx.admin.id, Number(ch.account_id), Number(ch.id), Number(ch.server_id), content, amountVnd,
          usdCents, img.sha256, file, img.buf.length, img.mime, reason, online ? "queued" : "direct", pendingId]
      );
    } catch (e) {
      if (e && e.code === "23505") throw httpError(409, "Ảnh này đã được nạp rồi");
      throw e;
    }

    await notify(client, {
      type: "character_delta", character_id: Number(ch.id), account_id: Number(ch.account_id),
      server_id: Number(ch.server_id), mode: online ? "queued" : "direct",
      audit_id: audit.id, admin_id: ctx.admin.id, reason,
      changes: online ? [{ kind: "wallet", ref_id: null, delta: usdCents, usd, vnd: amountVnd, at, pending_id: pendingId }] : [],
    });

    return {
      id: Number(ins.rows[0].id), created_at: ins.rows[0].created_at,
      character: { id: Number(ch.id), name: ch.name, username: ch.username, server_id: Number(ch.server_id), online },
      amount_vnd: amountVnd, usd, balance: afterCents / 100,
      mode: online ? "queued" : "direct", pending_id: pendingId,
      sha256: img.sha256, image: file, audit,
    };
  });
  return { item: out };
}

async function list(ctx) {
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 50), 1), 200);
  const offset = Math.max(qInt(ctx.query, "offset", 0), 0);
  const { rows } = await pool.query(
    `SELECT p.id, p.character_id, c.name AS character_name, a.username, p.server_id, p.content,
            p.amount_vnd, p.usd_cents, p.sha256, p.image_path, p.image_bytes, p.reason, p.mode,
            p.pending_id, p.created_at, u.username AS admin_username
       FROM recharge_photos p
       LEFT JOIN characters c ON c.id = p.character_id
       LEFT JOIN accounts a ON a.id = p.account_id
       LEFT JOIN admin_users u ON u.id = p.admin_id
      ORDER BY p.id DESC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  const total = await pool.query("SELECT count(*)::int AS n FROM recharge_photos");
  return {
    items: rows.map((r) => Object.assign({}, r, { usd: Number(r.usd_cents) / 100 })),
    total: total.rows[0].n,
    bank: (await getConfig()).bank || W.DEFAULT_BANK,
  };
}

// Tra nhân vật theo id để trang đối chiếu tên OCR với tài khoản thật (chỉ đọc, không khoá).
async function who(ctx) {
  const raw = qText(ctx.query, "id");
  if (!/^\d+$/.test(raw)) throw httpError(400, "Thiếu id nhân vật");
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.server_id, a.username
       FROM characters c JOIN accounts a ON a.id = c.account_id
      WHERE c.id = $1`,
    [Number(raw)]
  );
  if (!rows.length) throw httpError(404, "Không có nhân vật NR" + raw);
  const r = rows[0];
  return { id: Number(r.id), username: r.username, server_id: Number(r.server_id), name: r.name };
}

module.exports = { getConfig, saveConfig, upload, list, who, parseContent, centsOfVnd, IMAGES };
