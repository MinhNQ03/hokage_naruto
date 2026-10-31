// Character storage: one row per (account, server), split heroes/items/equips into their own tables
// (admin can query/edit them), and everything else (attr extras, tutorial step, arena/formations,
// goods2 counters, box pity, ninja tools) in characters.data jsonb.
//
// T5a loads the character on login and writes it on first creation; persisting after every
// state-changing command (plus the ledger) is T5b.
const { pool } = require("./config");
const S = require("../state");

// attr fields kept in characters.data (the rest — name/level/vip/gold/stone/sp — are columns).
const ATTR_EXTRA = [
  "team_exp", "vip_exp", "arena_point", "group_point", "cs_group_point", "ninja_point",
  "dark_arena_point", "cs_dark_arena_point", "icon", "had_recharge_gift", "card_time", "is_card_forever",
];

function buildState(accountId, username) {
  const st = S.makeState();
  st.player.user_id = accountId;
  st.player.user_name = username;
  return st;
}

function serialize(st) {
  const { attr, items, equips, tools, heroes, arena, goods2Count, guide, boxDraws, misc } = st;
  const extra = {};
  for (const k of ATTR_EXTRA) extra[k] = attr[k];
  return {
    name: attr.team_name, level: attr.team_lv, vip_lv: attr.vip_lv,
    gold: attr.gold, stone: attr.stone, sp: attr.sp,
    data: { attr: extra, guide: guide.step, arena, goods2Count, boxDraws, tools, misc },
    heroes: Object.entries(heroes).map(([hero_id, data]) => ({ hero_id: Number(hero_id), data })),
    items: Object.entries(items).map(([item_id, amount]) => ({ item_id: Number(item_id), amount })),
    equips: Object.entries(equips).map(([equip_id, amount]) => ({ equip_id: Number(equip_id), amount })),
  };
}

function applyData(st, row, heroes, items, equips) {
  const { attr } = st;
  attr.team_name = row.name;
  attr.team_lv = row.level;
  attr.vip_lv = row.vip_lv;
  attr.gold = Number(row.gold);
  attr.stone = Number(row.stone);
  attr.sp = row.sp;
  const d = row.data || {};
  if (d.attr) for (const k of ATTR_EXTRA) if (d.attr[k] !== undefined) attr[k] = d.attr[k];
  if (d.guide !== undefined) st.guide.step = d.guide;
  if (d.arena) Object.assign(st.arena, d.arena);
  if (d.goods2Count) Object.assign(st.goods2Count, d.goods2Count);
  if (d.boxDraws) Object.assign(st.boxDraws, d.boxDraws);
  if (d.tools) Object.assign(st.tools, d.tools);
  if (d.misc) Object.assign(st.misc, d.misc);
  for (const h of heroes) st.heroes[h.hero_id] = h.data;
  for (const it of items) st.items[it.item_id] = it.amount;
  for (const eq of equips) st.equips[eq.equip_id] = eq.amount;
  st.player.id = Number(row.id);
  st.player.create_time = Math.floor(new Date(row.created_at).getTime() / 1000);
  st.player.last_signin_time = Math.floor(new Date(row.last_seen_at || row.created_at).getTime() / 1000);
  return st;
}

// Display-name directory, one entry per character that already has a name, per server. The rename
// handler (handlers/zzz_profile.js CreateRole) runs synchronously, so it cannot query Postgres itself:
// the directory is refreshed from the DB at every login and kept in sync by reserveName/releaseName.
// It is a directory (name -> character id), never player state, so two players still share nothing.
const namesByServer = new Map(); // server_id -> Map(lower-case name -> character id)

function nameKey(name) {
  return String(name || "").trim().toLowerCase();
}

async function refreshNames(serverId) {
  const { rows } = await pool.query("SELECT id, name FROM characters WHERE server_id = $1 AND name <> ''", [serverId]);
  const m = new Map();
  for (const r of rows) m.set(nameKey(r.name), Number(r.id));
  namesByServer.set(Number(serverId), m);
  return m;
}

function nameTaken(serverId, name, exceptId) {
  const m = namesByServer.get(Number(serverId));
  if (!m) return false;
  const owner = m.get(nameKey(name));
  return owner !== undefined && owner !== Number(exceptId || 0);
}

function reserveName(serverId, name, id) {
  const m = namesByServer.get(Number(serverId)) || new Map();
  namesByServer.set(Number(serverId), m);
  m.set(nameKey(name), Number(id));
}

function releaseName(serverId, name) {
  const m = namesByServer.get(Number(serverId));
  if (m) m.delete(nameKey(name));
}

async function getOrCreate(accountId, serverId, username) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT * FROM characters WHERE account_id = $1 AND server_id = $2 FOR UPDATE",
      [accountId, serverId]
    );
    if (rows.length) {
      const [heroes, items, equips] = await Promise.all([
        client.query("SELECT hero_id, data FROM character_heroes WHERE character_id = $1", [rows[0].id]),
        client.query("SELECT item_id, amount FROM character_items WHERE character_id = $1", [rows[0].id]),
        client.query("SELECT equip_id, amount FROM character_equips WHERE character_id = $1", [rows[0].id]),
      ]);
      await client.query("UPDATE characters SET last_seen_at = now() WHERE id = $1", [rows[0].id]);
      await client.query("COMMIT");
      await refreshNames(serverId);
      const st = buildState(accountId, username);
      applyData(st, rows[0], heroes.rows, items.rows, equips.rows);
      st.server_id = serverId;
      return { created: false, state: st };
    }
    const st = buildState(accountId, username);
    const ser = serialize(st);
    const ins = await client.query(
      `INSERT INTO characters (account_id, server_id, name, level, vip_lv, gold, stone, sp, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [accountId, serverId, ser.name, ser.level, ser.vip_lv, ser.gold, ser.stone, ser.sp, JSON.stringify(ser.data)]
    );
    const cid = Number(ins.rows[0].id);
    for (const h of ser.heroes) {
      await client.query("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3)", [cid, h.hero_id, JSON.stringify(h.data)]);
    }
    for (const it of ser.items) {
      await client.query("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, $3)", [cid, it.item_id, it.amount]);
    }
    for (const eq of ser.equips) {
      await client.query("INSERT INTO character_equips (character_id, equip_id, amount) VALUES ($1, $2, $3)", [cid, eq.equip_id, eq.amount]);
    }
    await client.query("COMMIT");
    await refreshNames(serverId);
    st.player.id = cid;
    st.server_id = serverId;
    return { created: true, state: st };
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { getOrCreate, serialize, applyData, ATTR_EXTRA, nameTaken, reserveName, releaseName, refreshNames };
