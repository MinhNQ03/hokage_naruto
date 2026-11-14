"use strict";
// T191: dọn kho DỮ LIỆU người chơi nằm ở server_state.server_id = 0 (dùng chung mọi server) khi nhân vật
// biến mất. Hàm THUẦN trên dữ liệu của từng kho (game và web admin dùng chung), người gọi tự lưu.
//   DỌN (dữ liệu người chơi): chat (kênh Liên SV), crossArena (BXH + thẻ 1v1/7v7), csBossBoard (BXH ngày).
//   GIỮ (cấu hình GM): limitedArenaCfg, rankRewards, bpRewards, guildBossRewards, walletCfg, uiConfig,
//   card_backfill (cờ). Kho theo server (lb_reward, arena, guild…) đã bị RESET_TABLES xoá theo server_id.
const n = (v) => Number(v) || 0;
const NAMES = { CHAT: "chat", CROSS: "crossArena", BOSS: "csBossBoard" };

// pred(pid, serverId?, ts?) => true nếu dòng đó phải gỡ.
// opts.server: server vừa reset; opts.ids: Set id nhân vật đã xoá; opts.alive: Map id => {server_id, ts}.
function makePred(opts) {
  const o = opts || {};
  return (pid, sid, ts) => {
    const id = n(pid), s = n(sid);
    if (o.server && s === n(o.server)) return true;
    if (o.ids && id && o.ids.has(id)) return true;
    if (o.alive && id) {
      const a = o.alive.get(id);
      if (!a) return true;                                   // nhân vật không còn tồn tại
      if (s > 0 && a.server_id > 0 && s !== a.server_id) return true;   // id bị dùng lại ở server khác
      if (n(ts) > 0 && a.ts > n(ts)) return true;            // nhân vật hiện có tạo SAU dòng này
    }
    return false;
  };
}

function purgeChat(d, pred) {
  let removed = 0;
  if (!d) return removed;
  const dead = (r) => pred(r && r.player_id, r && r.source_server, r && r.create_time) ||
    (n(r && r.send_to) > 0 && pred(r.send_to));
  const strip = (list) => { const keep = (list || []).filter((r) => !dead(r)); removed += (list || []).length - keep.length; return keep; };
  d.world = strip(d.world);
  for (const k of ["guild", "private"]) {
    for (const [key, list] of Object.entries(d[k] || {})) {
      const keep = strip(list);
      if (keep.length && !(k === "private" && pred(key))) d[k][key] = keep;
      else { delete d[k][key]; removed += k === "private" && keep.length ? keep.length : 0; }
    }
  }
  for (const [fid, rec] of Object.entries(d.fights || {})) {
    if (rec && (pred(rec.atk_id) || pred(rec.def_id))) { delete d.fights[fid]; removed += 1; }
  }
  return removed;
}

function purgeCrossArena(d, pred) {
  let removed = 0;
  if (!d) return removed;
  for (const kind of Object.values(d.boards || {})) {
    for (const b of Object.values(kind || {})) {
      for (const [r, pid] of Object.entries((b && b.byRank) || {})) {
        const card = (b.cards || {})[pid];
        if (pred(pid, card && card.server_id)) { delete b.byRank[r]; removed += 1; }
      }
      for (const [pid, card] of Object.entries((b && b.cards) || {})) {
        if (pred(pid, card && card.server_id)) { delete b.cards[pid]; removed += 1; }
      }
    }
  }
  for (const pid of Object.keys(d.defNotes || {})) if (pred(pid)) { delete d.defNotes[pid]; removed += 1; }
  return removed;
}

function purgeBoss(d, pred) {
  let removed = 0;
  if (!d) return removed;
  const fix = (tiers) => {
    for (const [k, list] of Object.entries(tiers || {})) {
      if (!Array.isArray(list)) continue;
      const keep = list.filter((r) => !pred(r && r.pid, r && r.server_id, r && r.at));
      removed += list.length - keep.length;
      tiers[k] = keep;
    }
  };
  fix(d.tiers);
  if (d.prev) fix(d.prev.tiers);
  return removed;
}

const FN = { [NAMES.CHAT]: purgeChat, [NAMES.CROSS]: purgeCrossArena, [NAMES.BOSS]: purgeBoss };

// Đường DB: đọc → gỡ → ghi từng dòng server_id = 0 (FOR UPDATE). `q` = query của một transaction/pool.
async function purgeInDb(q, pred) {
  const out = {};
  for (const [name, fn] of Object.entries(FN)) {
    const sel = await q("SELECT data FROM server_state WHERE server_id = 0 AND name = $1 FOR UPDATE", [name]);
    out[name] = 0;
    if (!sel.rows.length || !sel.rows[0].data || typeof sel.rows[0].data !== "object") continue;
    const data = sel.rows[0].data;
    out[name] = fn(data, pred);
    if (out[name]) await q("UPDATE server_state SET data = $2, updated_at = now() WHERE server_id = 0 AND name = $1",
      [name, JSON.stringify(data)]);
  }
  return out;
}

// Quét một lần lúc khởi động: gỡ dòng của nhân vật không còn / bị dùng lại id. Idempotent.
async function sweepOrphans(pool) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ch = await client.query("SELECT id, server_id, created_at FROM characters");
    const alive = new Map();
    for (const r of ch.rows) alive.set(n(r.id), { server_id: n(r.server_id), ts: Math.floor(new Date(r.created_at).getTime() / 1000) });
    const out = await purgeInDb(client.query.bind(client), makePred({ alive }));
    await client.query("COMMIT");
    const total = Object.values(out).reduce((a, b) => a + b, 0);
    console.log("[cross-clean] quét kho chung: gỡ " + total + " dòng mồ côi " + JSON.stringify(out));
    return out;
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch (e2) { /* bỏ */ }
    console.log("[cross-clean] quét lỗi (bỏ qua): " + e.message);
    return null;
  } finally { client.release(); }
}

// Đường GAME (RAM): sau server_reset gỡ dòng của server đó khỏi kho đang nạp rồi lưu. Idempotent.
function purgeRam(serverId) {
  const pred = makePred({ server: serverId });
  const out = {};
  const CHAT = require("./chat_store"), CA = require("./cross_arena"), BOSS = require("./cs_boss");
  out.chat = purgeChat(CHAT.crossBag(), pred); if (out.chat) CHAT.saveCross();
  out.crossArena = purgeCrossArena(CA.data(), pred); if (out.crossArena) CA.save();
  out.csBoss = BOSS.purgeWith(pred, purgeBoss);
  return out;
}

module.exports = { NAMES, makePred, purgeChat, purgeCrossArena, purgeBoss, purgeInDb, sweepOrphans, purgeRam };
