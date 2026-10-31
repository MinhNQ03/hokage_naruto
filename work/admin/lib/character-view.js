// Read-side views shared by the account page and the money page: one character with Vietnamese
// hero/item names, its chapter progress from characters.data, and the account ban state.
const { nameOfItem, nameOfHero } = require("../lib/catalog");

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
  const [heroes, items, equips] = await Promise.all([
    client.query("SELECT hero_id, data FROM character_heroes WHERE character_id = $1 ORDER BY hero_id", [id]),
    client.query("SELECT item_id, amount FROM character_items WHERE character_id = $1 AND amount > 0 ORDER BY item_id", [id]),
    client.query("SELECT equip_id, amount FROM character_equips WHERE character_id = $1 AND amount > 0 ORDER BY equip_id", [id]),
  ]);
  return {
    id: Number(row.id),
    account_id: Number(row.account_id),
    username: row.username,
    server_id: Number(row.server_id),
    server_name: row.server_name,
    name: row.name,
    level: n(row.level),
    vip_lv: n(row.vip_lv),
    gold: n(row.gold),
    stone: n(row.stone),
    sp: n(row.sp),
    created_at: row.created_at,
    last_seen_at: row.last_seen_at,
    banned_until: row.banned_until,
    ban_reason: row.ban_reason,
    heroes: heroes.rows.map(heroRow),
    items: items.rows.map((r) => ({ item_id: Number(r.item_id), name: nameOfItem(r.item_id), amount: n(r.amount) })),
    equips: equips.rows.map((r) => ({ equip_id: Number(r.equip_id), amount: n(r.amount) })),
    progress: progress(row.data),
    tutorial_step: row.data && row.data.guide !== undefined ? row.data.guide : null,
  };
}

async function characterSummaries(client, accountIds) {
  if (!accountIds.length) return new Map();
  const { rows } = await client.query(
    `SELECT c.id, c.account_id, c.server_id, s.name AS server_name, c.name, c.level, c.vip_lv,
            c.gold, c.stone, c.sp, c.last_seen_at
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
      level: n(r.level), vip_lv: n(r.vip_lv), gold: n(r.gold), stone: n(r.stone), sp: n(r.sp),
      last_seen_at: r.last_seen_at,
    });
    out.set(Number(r.account_id), list);
  }
  return out;
}

module.exports = { characterView, characterSummaries, progress };
