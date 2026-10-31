// Per-command persistence (T5b): after a command that changed the character, ONE transaction writes
// the character row, the bag/hero rows that changed and one ledger row per change.
//
// The reply is already on the wire when this runs: index.js captures the "before" snapshot, runs the
// handler, sends the reply, and only then calls after(). Writes are queued per character, so two
// commands of the same character can never interleave (the second one's UPDATE would otherwise write
// the state of the first one back), while two players still write in parallel. A failed write is
// logged and never fails the command the player already saw succeed.
const { pool } = require("./config");
const { serialize } = require("./characters");

// attr fields the ledger tracks: every currency/point/level the player sees on the HUD, plus the
// tutorial step (guide) so a restart cannot replay the intro for an account that finished it.
const LEDGER_ATTR = [
  "gold", "stone", "sp", "vip_lv", "vip_exp", "team_lv", "team_exp",
  "arena_point", "group_point", "cs_group_point", "ninja_point", "dark_arena_point", "cs_dark_arena_point",
];
const BAG = { items: ["character_items", "item_id", "item"], equips: ["character_equips", "equip_id", "equip"] };

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// params for a jsonb column, always VALID json: a raw JSON.stringify(...).slice() can cut a long
// string in the middle, the cast to jsonb then throws and the whole write (state + ledger) is lost.
function paramsJson(params, max) {
  const limit = max || 1000;
  let s;
  try { s = JSON.stringify(params === undefined ? null : params); } catch (e) { return null; }
  if (s && s.length > limit) s = JSON.stringify({ truncated: s.slice(0, limit - 100) });
  return s;
}

// Everything the ledger compares, as plain numbers (before/after of one command).
function ledgerSnap(st) {
  const attr = {};
  for (const k of LEDGER_ATTR) attr[k] = num(st.attr[k]);
  const heroes = {};
  for (const [id, h] of Object.entries(st.heroes)) heroes[id] = { lv: num(h.lv), exp: num(h.exp) };
  return {
    attr, guide: num(st.guide.step),
    items: Object.assign({}, st.items), equips: Object.assign({}, st.equips), tools: Object.assign({}, st.tools),
    heroes,
  };
}

// Snapshot taken before the handler runs; index.js hands it back to after().
function capture(st) {
  const ser = serialize(st);
  return { ser, json: JSON.stringify(ser), led: ledgerSnap(st) };
}

// One ledger row per value that moved. `kind` is the ledger column (attr name, 'item'/'equip'/'tool',
// 'hero' for a new hero, 'hero_lv'/'hero_exp', 'guide' for the tutorial step).
function diff(before, after) {
  const rows = [];
  const add = (kind, ref, b, a) => { if (a !== b) rows.push({ kind, ref_id: ref, before: b, after: a, delta: a - b }); };
  for (const k of LEDGER_ATTR) add(k, null, before.attr[k], after.attr[k]);
  add("guide", null, before.guide, after.guide);
  for (const key of Object.keys(BAG)) {
    const kind = BAG[key][2];
    const ids = new Set(Object.keys(before[key]).concat(Object.keys(after[key])));
    for (const id of ids) add(kind, Number(id), num(before[key][id]), num(after[key][id]));
  }
  const ids = new Set(Object.keys(before.tools).concat(Object.keys(after.tools)));
  for (const id of ids) add("tool", Number(id), num(before.tools[id]), num(after.tools[id]));
  const heroIds = new Set(Object.keys(before.heroes).concat(Object.keys(after.heroes)));
  for (const id of heroIds) {
    const b = before.heroes[id], a = after.heroes[id];
    if (!b) rows.push({ kind: "hero", ref_id: Number(id), before: 0, after: 1, delta: 1 });
    else if (!a) rows.push({ kind: "hero", ref_id: Number(id), before: 1, after: 0, delta: -1 });
    else {
      add("hero_lv", Number(id), b.lv, a.lv);
      add("hero_exp", Number(id), b.exp, a.exp);
    }
  }
  return rows;
}

async function write(characterId, cap, ser, rows, cmd, params) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE characters SET name = $2, level = $3, vip_lv = $4, gold = $5, stone = $6, sp = $7,
              data = $8, last_seen_at = now()
        WHERE id = $1`,
      [characterId, ser.name, ser.level, ser.vip_lv, ser.gold, ser.stone, ser.sp, JSON.stringify(ser.data)]
    );
    // Bag rows whose amount moved; a row that reached 0 disappears (the client shows no entry either).
    for (const r of rows) {
      const table = r.kind === "item" ? BAG.items : r.kind === "equip" ? BAG.equips : null;
      if (!table) continue;
      const [name, col] = table;
      if (r.after > 0) {
        await client.query(
          `INSERT INTO ${name} (character_id, ${col}, amount) VALUES ($1, $2, $3)
             ON CONFLICT (character_id, ${col}) DO UPDATE SET amount = EXCLUDED.amount`,
          [characterId, r.ref_id, r.after]
        );
      } else {
        await client.query(`DELETE FROM ${name} WHERE character_id = $1 AND ${col} = $2`, [characterId, r.ref_id]);
      }
    }
    // Hero records that changed (level/exp/equips/skills all live in the record).
    const kept = new Map((cap.ser.heroes || []).map((h) => [h.hero_id, JSON.stringify(h.data)]));
    for (const h of ser.heroes || []) {
      const json = JSON.stringify(h.data);
      if (kept.get(h.hero_id) === json) { kept.delete(h.hero_id); continue; }
      await client.query(
        `INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3)
           ON CONFLICT (character_id, hero_id) DO UPDATE SET data = EXCLUDED.data`,
        [characterId, h.hero_id, json]
      );
      kept.delete(h.hero_id);
    }
    for (const heroId of kept.keys()) {
      await client.query("DELETE FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [characterId, heroId]);
    }
    // One ledger row per change, same transaction as the state, so the sum of deltas always equals
    // the balance the player has.
    if (rows.length) {
      const args = [characterId, cmd, paramsJson(params)];
      const slots = rows.map((r, i) => {
        const b = 3 + i * 6;
        args.push(r.kind, r.ref_id, r.delta, r.before, r.after, "player");
        return `($1, $2, $${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $3::jsonb, $${b + 6})`;
      });
      await client.query(
        `INSERT INTO ledger (character_id, cmd, kind, ref_id, delta, before, after, params, source)
         VALUES ${slots.join(", ")}`,
        args
      );
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// Per-character write queue: order is preserved, players do not wait for each other.
const queues = new Map();
function after(st, cmd, params, cap) {
  const id = num(st.player.id);
  if (!id) return Promise.resolve();          // no character (tools call handlers directly)
  const ser = serialize(st);
  if (JSON.stringify(ser) === cap.json) return Promise.resolve();   // the command changed nothing
  const rows = diff(cap.led, ledgerSnap(st));
  const prev = queues.get(id) || Promise.resolve();
  const next = prev.then(() => write(id, cap, ser, rows, cmd, params)).catch((e) => {
    console.error("[db] persist " + cmd + " (character " + id + ") failed: " + e.message);
  });
  queues.set(id, next);
  return next;
}

// Resolves when every queued write has finished (tests and shutdown).
function idle() { return Promise.all(Array.from(queues.values())); }

module.exports = { capture, after, idle, diff, ledgerSnap, paramsJson, LEDGER_ATTR };
