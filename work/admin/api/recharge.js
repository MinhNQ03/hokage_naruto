// "Nạp & các gói" (T7b): xem gói nạp (bảng `recharge_packages`, seed từ config `goods` + `goods_drop`
// của migration 005) và đơn nạp; cấp gói THỦ CÔNG có lý do (chưa có cổng thanh toán thật).
//
// Cấp tay = một transaction: `recharge_orders` (status='paid', admin_id, reason — bản ghi đơn) +
// một thư GM kèm quà của gói (`mail` + `pg_notify('ninja_admin')` mail_new). Quà đi qua thư để phần
// thưởng vào túi bằng ĐƯỜNG GHI CỦA GAME (ReadMessage -> T5b ghi túi + ledger) — đúng hợp đồng một
// chủ ghi, nhân vật online hay offline đều nhận được.
// T12h (#118): đây cũng là chỗ DUY NHẤT ghi nhận NẠP THÀNH CÔNG (bộ đếm `misc.recharge.count` của
// nhân vật, xem grant()) — quà nạp đầu chỉ mở khi bộ đếm này > 0.
//
// Chỉ gói "kim cương" (goods_drop type 5) được cấp tay: các gói còn lại trao thẻ tháng / box đặc biệt
// chưa model trong mock (xem work/docs/game_spec/vip_recharge.md), nên server trả lỗi rõ ràng thay vì
// trao sai — không giả thưởng.
const crypto = require("crypto");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyInt, bodyText } = require("../lib/http");
// Online hay không quyết định "ghi thẳng DB" hay "xếp hàng cho game ghi" (một chủ ghi, xem adjust.js).
const { decide } = require("../lib/online");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được ở MỌI danh sách của console.
const accountName = require("../lib/account-name");

const DAY = 86400;
const MAIL_DAYS = 30;
// Nhãn cho cột type của goods_drop (BOXDROPTYPE_* của client + các mã thẻ của bảng goods).
const DROP_LABEL = {
  1: "vật phẩm", 2: "trang bị", 3: "tướng", 4: "vàng", 5: "kim cương", 8: "điểm ninja",
  9: "điểm đấu trường", 10: "thể lực", 11: "thẻ tháng", 12: "thẻ tháng vàng", 13: "bí kíp",
  14: "thẻ trọn đời", 15: "hộp quà nạp", 16: "thẻ tuần vàng", 17: "thẻ tuần bạch kim",
};

function rewardsOf(pkg) {
  const drops = (pkg.rewards && pkg.rewards.drops) || [];
  return drops.map((d) => ({ type: Number(d.type), amount: Number(d.amount) || 0, first_buy_extra_stone: Number(d.first_buy_extra_stone) || 0 }));
}

// Gói cấp tay được: chỉ dòng trao kim cương trực tiếp (type 5) và không kèm loại khác.
function grantable(pkg) {
  const drops = rewardsOf(pkg);
  if (!drops.length) return { ok: false, why: "Gói không có dữ liệu quà trong goods_drop" };
  if (drops.some((d) => d.type !== 5)) return { ok: false, why: "Gói trao thẻ/box đặc biệt chưa model trong mock (chỉ gói kim cương cấp tay được)" };
  return { ok: true, stone: drops.reduce((a, d) => a + d.amount, 0) };
}

async function list(ctx) {
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 30), 1), 100);
  const [pk, orders, stats] = await Promise.all([
    pool.query("SELECT id, name, price_cents, rewards, enabled, note FROM recharge_packages ORDER BY id"),
    pool.query(
      `SELECT o.id, o.package_id, p.name AS package_name, o.status, o.created_at, o.paid_at, o.reason,
              a.id AS account_id, a.username, u.username AS admin_username
         FROM recharge_orders o
         JOIN recharge_packages p ON p.id = o.package_id
         JOIN accounts a ON a.id = o.account_id
         LEFT JOIN admin_users u ON u.id = o.admin_id
        ORDER BY o.id DESC
        LIMIT $1`,
      [limit]
    ),
    pool.query(
      `SELECT count(*)::int AS orders,
              count(*) FILTER (WHERE status = 'paid')::int AS paid,
              COALESCE(SUM(CASE WHEN status = 'paid' THEN (SELECT price_cents FROM recharge_packages p WHERE p.id = package_id) END), 0)::int AS paid_cents
         FROM recharge_orders`
    ),
  ]);
  const q = qText(ctx.query, "q").toLowerCase();
  const packages = pk.rows.map((r) => {
    const g = grantable(r);
    return {
      id: Number(r.id), name: r.name, price_cents: Number(r.price_cents),
      price: (Number(r.price_cents) / 100).toFixed(2),
      rewards: rewardsOf(r).map((d) => Object.assign({}, d, { label: DROP_LABEL[d.type] || "loại " + d.type })),
      enabled: r.enabled, note: r.note,
      grantable: g.ok, grant_note: g.ok ? null : g.why, stone: g.ok ? g.stone : 0,
    };
  });
  return {
    stats: stats.rows[0],
    packages: q ? packages.filter((p) => p.name.toLowerCase().includes(q) || String(p.id) === q) : packages,
    orders: orders.rows.map((r) => ({
      id: Number(r.id), package_id: Number(r.package_id), package_name: r.package_name,
      status: r.status, created_at: r.created_at, paid_at: r.paid_at, reason: r.reason,
      account_id: Number(r.account_id), username: r.username,
      username_display: accountName.display(r.username), admin_username: r.admin_username,
    })),
  };
}

async function grant(ctx) {
  const packageId = bodyInt(ctx.body, "package_id", 1e9);
  const characterId = bodyInt(ctx.body, "character_id", 1e15);
  const reason = bodyText(ctx.body, "reason", 300);
  const firstBuy = !!ctx.body.first_buy;
  if (!packageId) throw httpError(400, "Chưa chọn gói nạp");
  if (!characterId) throw httpError(400, "Chưa chọn nhân vật nhận quà");
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  return tx(async (client) => {
    const pk = await client.query("SELECT id, name, price_cents, rewards, enabled FROM recharge_packages WHERE id = $1", [packageId]);
    if (!pk.rows.length) throw httpError(404, "Không tìm thấy gói nạp");
    const pkg = pk.rows[0];
    if (!pkg.enabled) throw httpError(400, "Gói này đang tắt");
    const g = grantable(pkg);
    if (!g.ok) throw httpError(400, g.why);

    // T12u: khoá dòng characters ngay từ câu đọc để `decide()` và đường ghi thẳng nằm trong cùng
    // transaction — Login cũng khoá dòng này và đặt online_at, nên không chen giữa được.
    const ch = await client.query(
      `SELECT c.id, c.name, c.account_id, c.server_id, c.online_at, a.username
         FROM characters c JOIN accounts a ON a.id = c.account_id WHERE c.id = $1 FOR UPDATE OF c`,
      [characterId]
    );
    if (!ch.rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const char = ch.rows[0];

    // Lần nạp đầu của tài khoản: goods_drop.first_buy_extra_stone (chỉ cộng khi GM đánh dấu, vì mock
    // không có lịch sử thanh toán thật để tự biết).
    const extra = firstBuy ? rewardsOf(pkg).reduce((a, d) => a + d.first_buy_extra_stone, 0) : 0;
    const stone = g.stone + extra;
    const rewards = [{ type: 4, item_id: 0, amount: stone }];       // ActiveItem 4 = kim cương
    const title = "Quà nạp: " + pkg.name;
    const body = "Gói nạp " + pkg.name + " (" + (Number(pkg.price_cents) / 100).toFixed(2) + " USD) được cấp thủ công." +
      (extra ? " Kèm " + extra + " kim cương nạp lần đầu." : "") +
      " Lý do: " + reason;

    const order = await client.query(
      `INSERT INTO recharge_orders (account_id, package_id, status, paid_at, raw, admin_id, reason)
       VALUES ($1, $2, 'paid', now(), $3::jsonb, $4, $5) RETURNING id, status, paid_at`,
      [char.account_id, packageId, JSON.stringify({ manual: true, character_id: characterId, stone, first_buy: firstBuy, reason }), ctx.admin.id, reason]
    );
    const mailIns = await client.query(
      `INSERT INTO mail (character_id, title, body, attachments, expires_at, source, message_type,
                         send_name, admin_id, batch_id)
       VALUES ($1, $2, $3, $4::jsonb, now() + ($5 || ' days')::interval, 'admin', 3, 'Ban quản trị', $6, $7::uuid)
       RETURNING id`,
      [characterId, title, body, JSON.stringify(rewards), String(MAIL_DAYS), ctx.admin.id, crypto.randomUUID()]
    );
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "recharge_grant", targetType: "account",
      targetId: Number(char.account_id),
      before: null,
      after: {
        package_id: packageId, package_name: pkg.name, price_cents: Number(pkg.price_cents),
        order_id: Number(order.rows[0].id), character_id: characterId, character_name: char.name,
        stone, first_buy: firstBuy, mail_id: Number(mailIns.rows[0].id),
      },
      reason,
    });

    // T12h (#118): GHI NHẬN NẠP THÀNH CÔNG — nguồn DUY NHẤT của "đã nạp" (quà nạp đầu đọc bộ đếm này;
    // KHÔNG đọc vip_exp/vip_lv: VIP exp còn đến từ nhiệm vụ ngày/quà). Hình dạng `misc.recharge.count`
    // do work/server/recharge_gifts.js giữ. Nhân vật đang online: KHÔNG ghi thẳng characters (state RAM
    // sẽ ghi đè) — xếp hàng delta kind 'recharge' để game tự ghi; offline: ghi thẳng trong transaction
    // này (không có state nào để áp).
    // T82: kèm SỐ $ NGUYÊN của gói (`usd`) + thời điểm đơn (`at`) vào sổ `misc.recharge.log` — nguồn
    // tiến độ sự kiện types 1 "Tổng nạp đạt mốc" (recharge_gifts.rechargeUsdOf). usd =
    // floor(price_cents/100): price_cents là cent USD (cùng đơn vị câu thư in "x.xx USD" ở trên).
    const usd = Math.max(0, Math.floor((Number(pkg.price_cents) || 0) / 100));
    const paidAt = Math.floor(new Date(order.rows[0].paid_at).getTime() / 1000) || Math.floor(Date.now() / 1000);
    const { online } = decide(char);
    let rechargePendingId = null;
    if (online) {
      // ref_id = usd: hàng đợi replay lúc Login cần số $ để ghi sổ (admin_notify.applyPending).
      const row = await client.query(
        `INSERT INTO admin_pending_changes (character_id, kind, ref_id, delta, reason, audit_id, admin_id)
         VALUES ($1, 'recharge', $2, 1, $3, $4, $5) RETURNING id`,
        [characterId, usd, reason, audit.id, ctx.admin.id]
      );
      rechargePendingId = Number(row.rows[0].id);
    } else {
      await client.query(
        `UPDATE characters
            SET data = jsonb_set(jsonb_set(COALESCE(data, '{}'::jsonb), '{misc}', COALESCE(data->'misc', '{}'::jsonb), true),
                                 '{misc,recharge}',
                                 jsonb_build_object(
                                   'count', COALESCE((data#>>'{misc,recharge,count}')::int, 0) + 1,
                                   'log', COALESCE(data#>'{misc,recharge,log}', '[]'::jsonb) ||
                                          jsonb_build_array(jsonb_build_object('t', $2::bigint, 'usd', $3::int))), true)
          WHERE id = $1`,
        [characterId, paidAt, usd]
      );
    }

    if (online) {
      await notify(client, { type: "mail_new", character_id: characterId, audit_id: audit.id });
      await notify(client, {
        type: "character_delta", character_id: characterId, account_id: Number(char.account_id),
        server_id: Number(char.server_id), mode: "queued", audit_id: audit.id, admin_id: ctx.admin.id, reason,
        changes: [{ kind: "recharge", ref_id: null, delta: 1, usd, at: paidAt, pending_id: rechargePendingId }],
      });
    }
    return {
      order: {
        id: Number(order.rows[0].id), package_id: packageId, package_name: pkg.name,
        status: order.rows[0].status, paid_at: order.rows[0].paid_at,
      },
      mail_id: Number(mailIns.rows[0].id),
      character: { id: characterId, name: char.name, username: char.username,
        username_display: accountName.display(char.username), online },
      // Bộ đếm nạp: queued = game sẽ ghi vào state RAM (đã xếp hàng), direct = đã ghi thẳng DB.
      recharge: { mode: online ? "queued" : "direct", pending_id: rechargePendingId },
      stone, rewards, audit,
    };
  });
}

module.exports = { list, grant, grantable, rewardsOf, MAIL_DAYS, DAY };
