// Read-side views shared by the account page and the money page: one character with Vietnamese
// hero/item names, its chapter progress from characters.data, and the account ban state.
const { nameOfItem, nameOfHero, nameOfEquip, nameOfTool } = require("../lib/catalog");
const { isOnline, decide } = require("./online");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được (thẻ nhân vật ở trang Tài khoản).
const accountName = require("./account-name");
// #160: điểm kỹ năng (`characters.data.misc.skillPts`) — đọc bằng đúng hàm dùng chung với game/console.
const SKILL = require("../../server/skill_points");

const n = (v) => Number(v || 0);

// characters.data.misc.fightProgress = { difficult: { chapterId: star } } (see z_seed_fight.js).
// Show the furthest cleared chapters per difficulty — that is what "tiến độ ải" means to a GM.
function progress(data) {
  const fp = (data && data.misc && data.misc.fightProgress) || {};
  const out = [];
  for (const [difficult, rows] of Object.entries(fp)) {
    if (!rows || typeof rows !== "object") continue;
    const list = Object.entries(rows)
      .map(([cid, star]) => ({ difficult: Number(difficult), chapter_id: Number(cid), star: n(star) }))
      .sort((a, b) => b.chapter_id - a.chapter_id)
      .slice(0, 5);
    out.push(...list);
  }
  return out.sort((a, b) => b.difficult - a.difficult || b.chapter_id - a.chapter_id);
}

function heroRow(r) {
  const d = r.data || {};
  return {
    hero_id: Number(r.hero_id),
    name: nameOfHero(r.hero_id),
    lv: n(d.lv),
    quality: n(d.quality),
    exp: n(d.exp),
    star: n(d.star || d.star_num),
  };
}

async function characterView(client, id) {
  const { rows } = await client.query(
    `SELECT c.*, s.name AS server_name, s.status AS server_status,
            a.username, a.banned_until, a.ban_reason
       FROM characters c
       JOIN servers s ON s.id = c.server_id
       JOIN accounts a ON a.id = c.account_id
      WHERE c.id = $1`,
    [id]
  );
  if (!rows.length) return null;
  const row = rows[0];
  const [heroes, items, equips, pending] = await Promise.all([
    client.query("SELECT hero_id, data FROM character_heroes WHERE character_id = $1 ORDER BY hero_id", [id]),
    client.query("SELECT item_id, amount FROM character_items WHERE character_id = $1 AND amount > 0 ORDER BY item_id", [id]),
    client.query("SELECT equip_id, amount FROM character_equips WHERE character_id = $1 AND amount > 0 ORDER BY equip_id", [id]),
    // Thay đổi GM đã gửi nhưng game chưa áp (người chơi offline) hoặc vừa bị từ chối — hiện ở thẻ nhân vật.
    client.query(`SELECT id, kind, ref_id, delta, status, error, created_at FROM admin_pending_changes
                   WHERE character_id = $1 AND (status = 'pending' OR (status = 'rejected' AND created_at > now() - interval '1 day'))
                   ORDER BY id DESC LIMIT 20`, [id]),
  ]);
  return {
    id: Number(row.id),
    account_id: Number(row.account_id),
    username: row.username,
    username_display: accountName.display(row.username),
    server_id: Number(row.server_id),
    server_name: row.server_name,
    name: row.name,
    // T12m: tên đã giải phóng lúc xoá mềm (characters.name = '' để nhả tên cho người khác dùng) —
    // trang Tài khoản hiện lại tên cũ để GM biết mình đang xoá/khôi phục ai.
    deleted_name: row.deleted_name || null,
    level: n(row.level),
    vip_lv: n(row.vip_lv),
    gold: n(row.gold),
    stone: n(row.stone),
    sp: n(row.sp),
    // #160: điểm kỹ năng đang có (`misc.skillPts.left`) — đúng hình dạng game giữ, chưa có thì mặc
    // định theo trần VIP như `pts()` của server/skill_points.js. Không phải trần: GM cấp vượt trần vẫn
    // hợp lệ nên chỉ hiển thị số thật.
    skill_pts: SKILL.leftOf(row.data, row.vip_lv, 0),
    created_at: row.created_at,
    last_seen_at: row.last_seen_at,
    banned_until: row.banned_until,
    ban_reason: row.ban_reason,
    heroes: heroes.rows.map(heroRow),
    items: items.rows.map((r) => ({ item_id: Number(r.item_id), name: nameOfItem(r.item_id), amount: n(r.amount) })),
    equips: equips.rows.map((r) => ({ equip_id: Number(r.equip_id), name: nameOfEquip(r.equip_id), amount: n(r.amount) })),
    tools: Object.entries((row.data && row.data.tools) || {}).filter(([, a]) => n(a) > 0)
      .map(([tid, a]) => ({ tool_id: Number(tid), name: nameOfTool(tid), amount: n(a) })),
    online: isOnline(row),
    pending: pending.rows.map((r) => ({
      id: Number(r.id), kind: r.kind, ref_id: r.ref_id === null ? null : Number(r.ref_id), delta: n(r.delta),
      status: r.status, error: r.error, created_at: r.created_at,
      name: r.kind === "item" ? nameOfItem(r.ref_id) : r.kind === "equip" ? nameOfEquip(r.ref_id)
        : r.kind === "tool" ? nameOfTool(r.ref_id) : r.kind === "hero" ? nameOfHero(r.ref_id) : r.kind,
    })),
    progress: progress(row.data),
    tutorial_step: row.data && row.data.guide !== undefined ? row.data.guide : null,
  };
}

// Dòng tóm tắt của thẻ nhân vật trong DANH SÁCH tài khoản: cần `online_at` để thẻ hiện đúng trạng thái
// bằng CÙNG luật với mọi route (decide), không chỉ thẻ chi tiết (characterView).
async function characterSummaries(client, accountIds) {
  if (!accountIds.length) return new Map();
  const { rows } = await client.query(
    `SELECT c.id, c.account_id, c.server_id, s.name AS server_name, c.name, c.deleted_name, c.level, c.vip_lv,
            c.gold, c.stone, c.sp, c.last_seen_at, c.online_at
       FROM characters c JOIN servers s ON s.id = c.server_id
      WHERE c.account_id = ANY($1::bigint[])
      ORDER BY c.server_id`,
    [accountIds]
  );
  const out = new Map();
  for (const r of rows) {
    const list = out.get(Number(r.account_id)) || [];
    list.push({
      id: Number(r.id), server_id: Number(r.server_id), server_name: r.server_name, name: r.name,
      deleted_name: r.deleted_name || null,
      level: n(r.level), vip_lv: n(r.vip_lv), gold: n(r.gold), stone: n(r.stone), sp: n(r.sp),
      last_seen_at: r.last_seen_at, online: decide(r).online,
    });
    out.set(Number(r.account_id), list);
  }
  return out;
}

module.exports = { characterView, characterSummaries, progress };
