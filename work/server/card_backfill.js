"use strict";
// T65: dựng THẺ ĐỘI THỦ cho người đang giữ hạng (Đấu trường / Lôi Đài / Liên server) mà CHƯA có thẻ (dữ liệu trước T64:
// thẻ chỉ ghi lúc họ thoát/mở màn). Thiếu thẻ ⇒ người khác thấy NPC ở hạng thật của họ. Chạy lúc khởi động, MỘT lần cho
// mỗi server (cờ trong server_state 'card_backfill'); nạp đọc-chỉ theo lô, dựng bằng CHÍNH saveMyCard/refreshCards, bỏ state ngay.
const db = require("./db/config");
const BATCH = 100;
const FLAG = "card_backfill";

async function flags() {
  const r = await db.pool.query("SELECT data FROM server_state WHERE server_id = 0 AND name = $1", [FLAG]);
  return (r.rows[0] && r.rows[0].data && r.rows[0].data.done) || {};
}
async function saveFlags(done) {
  await db.pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, $1, $2, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [FLAG, JSON.stringify({ done })]);
}
const real = (LADDER, pid) => Number(pid) > 0 && !LADDER.isNpcId(pid);

async function build(pids, fn) {
  const characters = require("./db/characters");
  let n = 0;
  for (let i = 0; i < pids.length; i += BATCH) {
    for (const st of await characters.loadManyReadOnly(pids.slice(i, i + BATCH))) {
      try { fn(st); n += 1; } catch (e) { console.log("[cards] không dựng được thẻ " + (st.player && st.player.id) + ": " + e.message); }
    }
  }
  return n;
}

async function run() {
  const t0 = Date.now();
  const LADDER = require("./arena_ladder"), DA = require("./dark_arena"), CROSS = require("./cross_arena"), ZZ = require("./handlers/zz_arena");
  const done = await flags();
  const sids = (await db.pool.query("SELECT DISTINCT server_id FROM server_state WHERE name IN ('arena','dark_arena') AND server_id > 0")).rows.map((r) => Number(r.server_id));
  let total = 0;
  for (const sid of sids) {
    if (done[sid]) continue;
    await LADDER.ensureLoaded(sid);
    await DA.loadLadder(sid);
    const m = LADDER.bag(sid), d = LADDER.dark.bag(sid);
    const miss = (store, bag) => [...new Set(Object.values(bag.byRank).map(Number))].filter((p) => real(LADDER, p) && !store.cardOf(p, sid));
    total += await build(miss(LADDER, m), (st) => ZZ.saveMyCard(st));
    total += await build(miss(LADDER.dark, d), (st) => DA.saveMyCard(st));
    done[sid] = Date.now();
  }
  if (!done.cross) {
    await CROSS.ensureLoaded();
    const need = new Set();
    for (const kind of Object.keys(CROSS.data().boards)) for (const b of Object.values(CROSS.data().boards[kind])) {
      for (const p of Object.values(b.byRank || {})) if (real(LADDER, p) && !(b.cards || {})[p]) need.add(Number(p));
    }
    total += await build([...need], (st) => CROSS.refreshCards(st));
    done.cross = Date.now();
  }
  await LADDER.idleAll(); await CROSS.idle();
  await saveFlags(done);
  console.log("[cards] dựng " + total + " thẻ trong " + (Date.now() - t0) + " ms");
  return total;
}
module.exports = { run };
