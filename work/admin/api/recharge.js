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
// J147: gói THẺ cũng cấp tay được. Trước đây chặn vì "chưa model"; nay quà của gói/thẻ lấy từ bảng
// `goods_override` (admin sửa tên + quà ngay trên trang này, migration 016) và được trao bằng ĐÚNG quy
// tắc của game (server/goods_override.applyDrops, dùng chung với mua bằng ví + quà ngày của thẻ), nên
// không còn đường nào "đoán" quà. Dòng quà không có trong bảng số hiệu ActiveItem (thẻ) được gắn nhãn
// `goods:1`: mail_store tách sang `params.goods`, ReadMessage trao bằng quy tắc gói.
const crypto = require("crypto");
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyInt, bodyText } = require("../lib/http");
// Online hay không quyết định "ghi thẳng DB" hay "xếp hàng cho game ghi" (một chủ ghi, xem adjust.js).
const { decide } = require("../lib/online");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được ở MỌI danh sách của console.
const accountName = require("../lib/account-name");
// J147: kiểm id vật phẩm/trang bị/bí kíp/tướng của phần quà theo ĐÚNG ConfigData (không bịa id).
const CONFIG = require("../lib/gameconfig");
// J162: GIÁ — dùng ĐÚNG module của game (server/wallet.priceOf) làm một nguồn: giá hiệu lực = giá ví
// thu = giá client hiện sau GoodsOverride. admin/lib/db.js đã dùng chung work/server/db/config.js nên
// module game chạy trong tiến trình console vẫn nối đúng DB và đọc chung bảng goods_override.
const WALLET = require("../../server/wallet");
const GOODS = require("../../server/goods_override");
// J293: exp VIP cấp tay — CÙNG module quy ước với game (server/vip_exp.js: 1$ giá đơn = 100 exp).
const VIP = require("../../server/vip_exp");
const VIP_ROWS = VIP.rowsOf(CONFIG.vip_level || []);
// J166: bảng goods→loại thẻ (3101→11, 3102→14, …) — MỘT nguồn ở server/cards.js TYPES:24-30.
const CARD = require("../../server/cards");
const ID_SETS = {
  item: new Set((CONFIG.item || []).map((r) => Number(r.id))),
  equip: new Set((CONFIG.equip || []).map((r) => Number(r.id))),
  ninja_tool: new Set((CONFIG.ninja_tool || []).map((r) => Number(r.id))),
  hero: new Set((CONFIG.hero || []).map((r) => Number(r.id))),
};
// Bảng số hiệu goods_drop (quà gói/thẻ): loại nào cần id và id thuộc bảng nào.
const DROP_ITEM_TABLE = { 1: "item", 2: "equip", 3: "hero", 13: "ninja_tool", 15: "item" };
// Bảng số hiệu TaskReward (quà NGÀY của thẻ, state.giveRewards numbering "task").
const TASK_TYPES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
const TASK_ITEM_TABLE = { 1: "item", 2: "equip", 6: "item", 7: "item" };

const DAY = 86400;
const MAIL_DAYS = 30;
// Nhãn cho cột type của goods_drop (BOXDROPTYPE_* của client + các mã thẻ của bảng goods).
const DROP_LABEL = {
  1: "vật phẩm", 2: "trang bị", 3: "tướng", 4: "vàng", 5: "kim cương", 8: "điểm ninja",
  9: "điểm đấu trường", 10: "thể lực", 11: "thẻ tháng", 12: "thẻ tháng vàng", 13: "bí kíp",
  14: "thẻ trọn đời", 15: "hộp quà nạp", 16: "thẻ tuần vàng", 17: "thẻ tuần bạch kim",
};

// Quà hiệu lực của gói: ghi đè của admin (bảng goods_override) nếu có, không thì seed của
// `recharge_packages.rewards` (migration 005 chép từ ConfigData goods_drop).
function rewardsOf(pkg, ov) {
  if (ov && Array.isArray(ov.drops) && ov.drops.length) {
    return ov.drops.map((d, i) => ({
      type: Number(d.type), item_id: Number(d.item_id) || 0, amount: Number(d.amount) || 0,
      first_buy_extra_stone: i === 0 ? Number(ov.first_buy_stone) || 0 : 0,
    }));
  }
  const drops = (pkg.rewards && pkg.rewards.drops) || [];
  return drops.map((d) => ({
    type: Number(d.type), item_id: Number(d.item_id || d.target_id) || 0, amount: Number(d.amount) || 0,
    first_buy_extra_stone: Number(d.first_buy_extra_stone) || 0,
  }));
}

// Gói cấp tay được khi có quà để trao (mọi loại — thẻ đi qua dòng nhãn `goods:1`).
function grantable(pkg, ov) {
  const drops = rewardsOf(pkg, ov);
  if (!drops.length) return { ok: false, why: "Gói không có dữ liệu quà trong goods_drop" };
  return { ok: true, stone: drops.reduce((a, d) => a + (d.type === 5 ? d.amount : 0), 0) };
}

// goods_drop type -> ActiveItem type khi HAI bảng cùng nghĩa (client vẽ thư GM bằng ActiveItem).
// Loại không có trong ActiveItem (thẻ 11/12/14/16/17, tướng 3, …) đi dòng nhãn `goods:1`.
const MAIL_MAP = { 1: 1, 15: 1, 2: 2, 4: 3, 5: 4, 8: 8, 9: 9, 12: 12 };
function mailRows(drops) {
  return drops.map((d) => {
    const t = MAIL_MAP[d.type];
    if (t) return { type: t, item_id: d.item_id, amount: d.amount };
    return { type: d.type, item_id: d.item_id, amount: d.amount, goods: 1 };
  });
}

const normDrops = (list) => (Array.isArray(list) ? list : []).map((d) => ({
  type: Number(d && d.type) || 0, item_id: Number(d && (d.item_id || d.target_id || d.id)) || 0,
  amount: Number(d && d.amount) || 0,
}));
const normOv = (row) => row ? {
  goods_id: Number(row.goods_id), name: String(row.name || ""),
  drops: normDrops(row.drops), first_buy_stone: Number(row.first_buy_stone) || 0,
  daily: normDrops(row.daily),
  // J162: null = không sửa giá (dùng giá mặc định).
  price_cents: row.price_cents === null || row.price_cents === undefined ? null : Number(row.price_cents),
} : null;

async function overridesMap(q) {
  const { rows } = await q("SELECT goods_id, name, drops, first_buy_stone, daily, price_cents FROM goods_override");
  const m = new Map();
  for (const r of rows) m.set(Number(r.goods_id), normOv(r));
  return m;
}

// ---------- J162: GIÁ (hiển thị + giá thu) ----------
// MỘT nguồn: server/wallet.priceOf (cùng module với game, cùng DB — admin/lib/db.js cũng đọc
// work/server/db/config.js). Ghi đè nằm ở `goods_override.price_cents` do chính admin ghi, nên nạp lại
// cache trước khi tính. Giá MẶC ĐỊNH (chưa sửa): thẻ quy từ CARD_VND, gói lẻ từ goods.price ConfigData.
function goodsCentsOf(id) {
  const g = (CONFIG.goods || []).find((x) => Number(x.id) === Number(id));
  return g ? Number(g.price) || 0 : 0;
}
function defaultPriceOf(id) {
  const vnd = WALLET.CARD_VND[Number(id)];
  const usd = vnd ? WALLET.round2((vnd * WALLET.RATE_USD) / WALLET.RATE_VND) : WALLET.round2(goodsCentsOf(id) / 100);
  return { usd, cents: WALLET.usdCents(usd), need_vnd: WALLET.needVndOf(usd) };
}
// Đọc body "Giá ($)" ⇒ cent USD. undefined = client cũ không gửi (giữ nguyên), "" = xoá ghi đè giá.
function bodyPriceCents(body) {
  if (body.price_usd === undefined) return undefined;
  const raw = String(body.price_usd === null ? "" : body.price_usd).trim().replace(",", ".");
  if (raw === "") return null;
  const usd = Number(raw);
  if (!Number.isFinite(usd) || usd <= 0) throw httpError(400, "Giá phải là số $ lớn hơn 0");
  if (Math.round(usd * 100) < 1) throw httpError(400, "Giá thấp nhất là $0.01");
  return Math.round(usd * 100);
}

async function list(ctx) {
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 30), 1), 100);
  const [pk, orders, stats] = await Promise.all([
    pool.query("SELECT id, name, price_cents, rewards, enabled, note FROM recharge_packages ORDER BY id"),
    pool.query(
      `SELECT o.id, o.package_id, p.name AS package_name, o.status, o.created_at, o.paid_at, o.reason,
              a.id AS account_id, a.username, a.is_bot, u.username AS admin_username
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
         FROM recharge_orders o2
        -- J448: đơn của bot (accounts.is_bot) không phải doanh thu.
        WHERE NOT EXISTS (SELECT 1 FROM accounts ba WHERE ba.id = o2.account_id AND ba.is_bot)`
    ),
  ]);
  const q = qText(ctx.query, "q").toLowerCase();
  const ovs = await overridesMap((sql, args) => pool.query(sql, args));
  // J162: cache ghi đè của module game phải là bản MỚI NHẤT thì priceOf mới đúng.
  await GOODS.load(true).catch(() => null);
  const packages = pk.rows.map((r) => {
    const ov = ovs.get(Number(r.id)) || null;
    const g = grantable(r, ov);
    const eff = WALLET.priceOf(r.id);
    const def = defaultPriceOf(r.id);
    const clientPrice = (goodsCentsOf(r.id) / 100).toFixed(2);
    const priceOverridden = !!(ov && ov.price_cents !== null);
    return {
      id: Number(r.id), name: (ov && ov.name) || r.name, price_cents: Number(r.price_cents),
      // Giá HIỆU LỰC (đúng giá thu của ví): wallet.priceOf.
      price: (eff ? eff.usd : Number(r.price_cents) / 100).toFixed(2),
      price_overridden: priceOverridden,
      price_default: def.usd.toFixed(2),
      price_default_need_vnd: def.need_vnd,
      // Giá ConfigData client cũ đang hiện — khác giá hiệu lực thì trang hiện cảnh báo nhỏ.
      price_client: clientPrice,
      price_client_differs: clientPrice !== (eff ? eff.usd : Number(r.price_cents) / 100).toFixed(2),
      need_vnd: eff ? eff.need_vnd : def.need_vnd,
      rewards: rewardsOf(r, ov).map((d) => Object.assign({}, d, { label: DROP_LABEL[d.type] || "loại " + d.type })),
      enabled: r.enabled, note: r.note,
      grantable: g.ok, grant_note: g.ok ? null : g.why, stone: g.ok ? g.stone : 0,
      edited: !!ov, override: ov,
    };
  });
  return {
    stats: stats.rows[0],
    packages: q ? packages.filter((p) => p.name.toLowerCase().includes(q) || String(p.id) === q) : packages,
    orders: orders.rows.map((r) => ({
      id: Number(r.id), package_id: Number(r.package_id), package_name: r.package_name,
      status: r.status, created_at: r.created_at, paid_at: r.paid_at, reason: r.reason,
      account_id: Number(r.account_id), username: r.username,
      // J448: đơn của bot hiện kèm "[bot]" để không nhầm với doanh thu thật.
      username_display: accountName.display(r.username) + (r.is_bot ? " [bot]" : ""), admin_username: r.admin_username,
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
    const ovRow = await client.query(
      "SELECT goods_id, name, drops, first_buy_stone, daily FROM goods_override WHERE goods_id = $1", [packageId]);
    const ov = normOv(ovRow.rows[0]);
    const g = grantable(pkg, ov);
    if (!g.ok) throw httpError(400, g.why);

    // T12u: khoá dòng characters ngay từ câu đọc để `decide()` và đường ghi thẳng nằm trong cùng
    // transaction — Login cũng khoá dòng này và đặt online_at, nên không chen giữa được.
    const ch = await client.query(
      `SELECT c.id, c.name, c.account_id, c.server_id, c.online_at, a.username,
              c.vip_lv, c.data->'attr'->>'vip_exp' AS vip_exp
         FROM characters c JOIN accounts a ON a.id = c.account_id WHERE c.id = $1 FOR UPDATE OF c`,
      [characterId]
    );
    if (!ch.rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const char = ch.rows[0];

    // J293 (người dùng chốt 17/11): cấp tay một gói nạp cũng là "mua" ⇒ cộng EXP VIP theo GIÁ ĐƠN
    // (1$ = 100 exp), CÙNG giá game thu (WALLET.priceOf — J162) và cùng module quy đổi cấp của ví.
    const priceInfo = WALLET.priceOf(packageId);
    const usdExact = priceInfo && priceInfo.usd ? priceInfo.usd
      : Math.max(0, (Number(pkg.price_cents) || 0) / 100);
    const vipGain = VIP.expForUsd(usdExact);
    // Online/offline quyết định exp VIP ghi ở đâu. Offline: tính TRƯỚC (cùng transaction, dòng đã khoá)
    // để con số sau khi cộng vào audit + câu trả về; online: state RAM của game quyết định (delta).
    const { online } = decide(char);
    let vipAfter = null;
    if (!online && vipGain) {
      vipAfter = VIP.addExp({ vip_lv: Number(char.vip_lv) || 0, vip_exp: Number(char.vip_exp) || 0 }, vipGain, VIP_ROWS).after;
    }

    // Lần nạp đầu của tài khoản: goods_drop.first_buy_extra_stone (chỉ cộng khi GM đánh dấu, vì mock
    // không có lịch sử thanh toán thật để tự biết).
    // J147: quà trao = quà ĐANG HIỆN trong shop (ghi đè của admin nếu có). Dòng cùng nghĩa ActiveItem
    // giữ nguyên; dòng thẻ/loại khác mang nhãn `goods:1` để game trao bằng quy tắc gói.
    const drops = rewardsOf(pkg, ov);
    const extra = firstBuy ? drops.reduce((a, d) => a + d.first_buy_extra_stone, 0) : 0;
    const stone = g.stone + extra;
    const rewards = mailRows(drops);
    if (extra) rewards.push({ type: 4, item_id: 0, amount: extra }); // ActiveItem 4 = kim cương
    const pkgName = (ov && ov.name) || pkg.name;
    const title = "Quà nạp: " + pkgName;
    const giftText = drops.map((d) => (DROP_LABEL[d.type] || "loại " + d.type) + (d.item_id ? " #" + d.item_id : "") + " ×" + d.amount).join(", ");
    const body = "Gói nạp " + pkgName + " (" + (Number(pkg.price_cents) / 100).toFixed(2) + " USD) được cấp thủ công." +
      (extra ? " Kèm " + extra + " kim cương nạp lần đầu." : "") +
      (giftText ? " Quà: " + giftText + "." : "") +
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
        package_id: packageId, package_name: pkgName, price_cents: Number(pkg.price_cents),
        order_id: Number(order.rows[0].id), character_id: characterId, character_name: char.name,
        stone, first_buy: firstBuy, mail_id: Number(mailIns.rows[0].id),
        vip_gain: vipGain, vip_after: vipAfter,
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
    // round(price_cents/100): price_cents là cent USD (cùng đơn vị câu thư in "x.xx USD" ở trên).
    const usd = Math.max(0, Math.round((Number(pkg.price_cents) || 0) / 100)); // T218: làm tròn $/đơn
    const paidAt = Math.floor(new Date(order.rows[0].paid_at).getTime() / 1000) || Math.floor(Date.now() / 1000);
    let rechargePendingId = null;
    let vipPendingId = null;
    if (online) {
      // ref_id = usd: hàng đợi replay lúc Login cần số $ để ghi sổ (admin_notify.applyPending).
      const row = await client.query(
        `INSERT INTO admin_pending_changes (character_id, kind, ref_id, delta, reason, audit_id, admin_id)
         VALUES ($1, 'recharge', $2, 1, $3, $4, $5) RETURNING id`,
        [characterId, usd, reason, audit.id, ctx.admin.id]
      );
      rechargePendingId = Number(row.rows[0].id);
      // J293: exp VIP đi CHUNG cơ chế hàng đợi (nhân vật online) — game áp bằng server/vip_exp.js
      // trong admin_notify.applyDeltas rồi push PlayerAttr, nên thanh VIP đổi ngay.
      if (vipGain) {
        const v = await client.query(
          `INSERT INTO admin_pending_changes (character_id, kind, ref_id, delta, reason, audit_id, admin_id)
           VALUES ($1, 'vip_exp', NULL, $2, $3, $4, $5) RETURNING id`,
          [characterId, vipGain, reason, audit.id, ctx.admin.id]
        );
        vipPendingId = Number(v.rows[0].id);
      }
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
      // J293: exp VIP + lên cấp — tính bằng ĐÚNG module của game (cùng bảng vip_level với ví) rồi ghi
      // thẳng cột `vip_lv` + `data.attr.vip_exp` (nhân vật offline không có state nào để áp).
      if (vipAfter) {
        await client.query(
          `UPDATE characters
              SET vip_lv = $2,
                  data = jsonb_set(COALESCE(data, '{}'::jsonb), '{attr,vip_exp}', to_jsonb($3::int), true)
            WHERE id = $1`,
          [characterId, vipAfter.lv, vipAfter.exp]
        );
      }
    }

    if (online) {
      await notify(client, { type: "mail_new", character_id: characterId, audit_id: audit.id });
      await notify(client, {
        type: "character_delta", character_id: characterId, account_id: Number(char.account_id),
        server_id: Number(char.server_id), mode: "queued", audit_id: audit.id, admin_id: ctx.admin.id, reason,
        changes: [{ kind: "recharge", ref_id: null, delta: 1, usd, at: paidAt, pending_id: rechargePendingId }]
          .concat(vipGain ? [{ kind: "vip_exp", ref_id: null, delta: vipGain, pending_id: vipPendingId }] : []),
      });
    }
    return {
      order: {
        id: Number(order.rows[0].id), package_id: packageId, package_name: pkgName,
        status: order.rows[0].status, paid_at: order.rows[0].paid_at,
      },
      mail_id: Number(mailIns.rows[0].id),
      character: { id: characterId, name: char.name, username: char.username,
        username_display: accountName.display(char.username), online },
      // Bộ đếm nạp: queued = game sẽ ghi vào state RAM (đã xếp hàng), direct = đã ghi thẳng DB.
      recharge: { mode: online ? "queued" : "direct", pending_id: rechargePendingId },
      // J293: exp VIP của lần cấp tay này (lv/exp chỉ biết chắc khi offline — offline ghi thẳng DB).
      vip: { gain: vipGain, mode: online ? "queued" : "direct", pending_id: vipPendingId,
        lv: vipAfter ? vipAfter.lv : null, exp: vipAfter ? vipAfter.exp : null },
      stone, rewards, audit,
    };
  });
}

// ---------- J147: SỬA TÊN + QUÀ của gói/thẻ (bảng goods_override) ----------
const MAX_OV_DROPS = 10;
const MAX_OV_AMOUNT = 1e9;

function needId(table, id, where) {
  if (!id) throw httpError(400, where + ": chưa chọn id");
  if (!ID_SETS[table].has(id)) throw httpError(400, where + ": id " + id + " không có trong ConfigData");
}

// Quà gói/thẻ — CÙNG định dạng `goods_drop` của ConfigData: [{type, item_id, amount}].
function validateDrops(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw httpError(400, "quà phải là mảng [{type,item_id,amount}]");
  if (list.length > MAX_OV_DROPS) throw httpError(400, "tối đa " + MAX_OV_DROPS + " dòng quà");
  return list.map((d, i) => {
    const where = "quà #" + (i + 1);
    const type = Math.trunc(Number(d && d.type));
    if (!DROP_LABEL[type]) throw httpError(400, where + ": loại " + d.type + " không có trong goods_drop (" + Object.keys(DROP_LABEL).join(",") + ")");
    const amount = Math.trunc(Number(d && d.amount));
    if (!Number.isFinite(amount) || amount < 0) throw httpError(400, where + ": số lượng không hợp lệ");
    if (amount > MAX_OV_AMOUNT) throw httpError(400, where + ": số lượng quá lớn");
    const itemId = Math.trunc(Number(d && (d.item_id || d.id || d.target_id))) || 0;
    const table = DROP_ITEM_TABLE[type];
    if (table) needId(table, itemId, where);
    return { type, item_id: table ? itemId : 0, amount };
  });
}

// J166: gói THẺ (3101-3105, map goods→type = cards.TYPES) mà drops KHÔNG có đúng dòng loại thẻ của
// nó ⇒ 400. Nguồn: ConfigData goods_drop 3102 = {type 14, amount 0} + cards.js TYPES:24-30. Dòng thẻ
// trọn đời (14) có amount 0 nên không được coi là dòng rỗng (t7b.js form "Sửa" đã giữ dòng đó).
function needCardDrop(goodsId, drops) {
  const type = CARD.typeOfGoods(goodsId);
  if (!type) return;
  if ((drops || []).some((d) => Number(d && d.type) === type)) return;
  throw httpError(400, "Gói thẻ phải có quà " + (DROP_LABEL[type] || ("loại " + type)));
}

// Quà NGÀY của thẻ — CÙNG định dạng `award_type_*/award_id_*/award_amount_*` của ConfigData
// `daily_task` (numbering TaskReward), tối đa 3 dòng như config.
function validateDaily(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) throw httpError(400, "quà ngày phải là mảng [{type,item_id,amount}]");
  if (list.length > 3) throw httpError(400, "quà ngày tối đa 3 dòng (đúng config daily_task)");
  return list.map((d, i) => {
    const where = "quà ngày #" + (i + 1);
    const type = Math.trunc(Number(d && d.type));
    if (!TASK_TYPES.has(type)) throw httpError(400, where + ": loại " + d.type + " không có trong bảng thưởng nhiệm vụ (1..10)");
    const amount = Math.trunc(Number(d && d.amount));
    if (!Number.isFinite(amount) || amount <= 0) throw httpError(400, where + ": số lượng phải lớn hơn 0");
    if (amount > MAX_OV_AMOUNT) throw httpError(400, where + ": số lượng quá lớn");
    const itemId = Math.trunc(Number(d && (d.item_id || d.id))) || 0;
    const table = TASK_ITEM_TABLE[type];
    if (table) needId(table, itemId, where);
    return { type, item_id: table ? itemId : 0, amount };
  });
}

async function saveOverride(ctx) {
  const goodsId = bodyInt(ctx.body, "goods_id", 1e9);
  if (!goodsId) throw httpError(400, "Chưa chọn gói cần sửa");
  const name = bodyText(ctx.body, "name", 60);
  const priceCents = bodyPriceCents(ctx.body);
  const asked = bodyText(ctx.body, "reason", 300);
  if (asked && asked.length < 3) throw httpError(400, "Lý do phải có ít nhất 3 ký tự");
  // J162: CHỈ SỬA GIÁ — không gửi name/drops ⇒ giữ NGUYÊN tên + quà đang có của dòng đó (không ghi đè
  // bằng rỗng). Dòng chưa có thì phải nhập tên (bảng 016: name NOT NULL), nên báo lỗi rõ.
  const priceOnly = !name && ctx.body.drops === undefined;
  if (!priceOnly) {
    if (!name) throw httpError(400, "Tên gói không được để trống");
  } else if (priceCents === undefined) {
    throw httpError(400, "Chưa có gì để sửa");
  }
  const drops = priceOnly ? null : validateDrops(ctx.body.drops);
  // J166: chỉ-giá (priceOnly) giữ drops cũ như hiện có; còn LƯU QUÀ thì gói thẻ phải có dòng thẻ.
  if (drops) needCardDrop(goodsId, drops);
  const daily = priceOnly ? null : validateDaily(ctx.body.daily);
  const firstBuy = priceOnly ? null
    : Math.min(Math.max(Math.trunc(Number(ctx.body.first_buy_stone) || 0), 0), MAX_OV_AMOUNT);

  return tx(async (client) => {
    const pk = await client.query("SELECT id, name FROM recharge_packages WHERE id = $1", [goodsId]);
    if (!pk.rows.length) throw httpError(404, "Không thấy gói nạp " + goodsId);
    let row;
    if (priceOnly) {
      // priceCents === null (ô "Giá ($)" để trống) = trả giá về mặc định; name/drops/daily KHÔNG đụng.
      const cur = await client.query(
        "SELECT goods_id, name, price_cents FROM goods_override WHERE goods_id = $1", [goodsId]);
      if (!cur.rows.length) {
        throw httpError(400, "Gói " + goodsId + " chưa có ghi đè: nhập tên gói (và quà) trước khi đặt giá");
      }
      row = (await client.query(
        "UPDATE goods_override SET price_cents = $2, updated_at = now(), updated_by = $3 WHERE goods_id = $1 RETURNING goods_id, name, price_cents",
        [goodsId, priceCents, ctx.admin.id])).rows[0];
      const audit = await writeAudit(client, {
        adminId: ctx.admin.id, ip: ctx.ip, action: "recharge_override_save", targetType: "package",
        targetId: goodsId, before: { goods_id: goodsId, price_cents: cur.rows[0].price_cents },
        after: { goods_id: goodsId, name: row.name, price_cents: row.price_cents, old_name: pk.rows[0].name },
        reason: asked || ("Sửa giá gói " + goodsId + " ở trang Nạp & các gói"),
      });
      return { goods_id: goodsId, name: row.name, price_cents: row.price_cents, audit };
    }
    // Gửi price_usd ⇒ đặt/xoá giá; KHÔNG gửi (client cũ, test cũ) ⇒ GIỮ NGUYÊN giá đang có.
    const setPrice = priceCents !== undefined;
    await client.query(
      `INSERT INTO goods_override (goods_id, name, drops, first_buy_stone, daily, price_cents, updated_at, updated_by)
       VALUES ($1, $2, $3::jsonb, $4, $5::jsonb, $6, now(), $7)
       ON CONFLICT (goods_id) DO UPDATE SET name = EXCLUDED.name, drops = EXCLUDED.drops,
         first_buy_stone = EXCLUDED.first_buy_stone, daily = EXCLUDED.daily,
         price_cents = ` + (setPrice ? "EXCLUDED.price_cents" : "goods_override.price_cents") + `,
         updated_at = now(), updated_by = EXCLUDED.updated_by`,
      [goodsId, name, JSON.stringify(drops), firstBuy, JSON.stringify(daily),
        setPrice ? priceCents : null, ctx.admin.id]
    );
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "recharge_override_save", targetType: "package",
      targetId: goodsId, before: null,
      after: { goods_id: goodsId, name, drops, first_buy_stone: firstBuy, daily,
        price_cents: setPrice ? priceCents : undefined, old_name: pk.rows[0].name },
      reason: asked || ("Sửa tên + quà gói " + goodsId + " ở trang Nạp & các gói"),
    });
    const saved = await client.query("SELECT price_cents FROM goods_override WHERE goods_id = $1", [goodsId]);
    return { goods_id: goodsId, name, drops, first_buy_stone: firstBuy, daily,
      price_cents: saved.rows[0] ? saved.rows[0].price_cents : null, audit };
  });
}

async function resetOverride(ctx) {
  const goodsId = bodyInt(ctx.body, "goods_id", 1e9);
  if (!goodsId) throw httpError(400, "Chưa chọn gói cần trả về mặc định");
  const asked = bodyText(ctx.body, "reason", 300);
  if (asked && asked.length < 3) throw httpError(400, "Lý do phải có ít nhất 3 ký tự");
  return tx(async (client) => {
    const del = await client.query("DELETE FROM goods_override WHERE goods_id = $1 RETURNING goods_id, name", [goodsId]);
    if (!del.rows.length) throw httpError(404, "Gói " + goodsId + " đang dùng cấu hình gốc, không có gì để trả lại");
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "recharge_override_reset", targetType: "package",
      targetId: goodsId, before: { goods_id: goodsId, name: del.rows[0].name }, after: null,
      reason: asked || ("Trả gói " + goodsId + " về cấu hình gốc (ConfigData) ở trang Nạp & các gói"),
    });
    return { goods_id: goodsId, reset: true, audit };
  });
}

module.exports = { list, grant, grantable, rewardsOf, saveOverride, resetOverride, MAIL_DAYS, DAY };
