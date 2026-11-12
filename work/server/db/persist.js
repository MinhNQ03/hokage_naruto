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
const S = require("../state");
const METRICS = require("../metrics");
// J165: bộ đệm Bảng Xếp Hạng (power_top5 + recharge_total) — luật + nguồn số ở work/server/leaderboard.js.
const LEADERBOARD = require("../leaderboard");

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

// JSON của TỪNG bản ghi ninja (đúng cái `character_heroes.data` lưu) + json của cả snapshot.
// Vì sao cần: ledger chỉ theo dõi lv/exp, nhưng bản ghi còn đổi mà KHÔNG đổi lv/exp — nâng bậc/phẩm
// chất (`UpgradeQuality`), kỹ năng (`UpgradeSkill`/`UpgradeTfSkill`/`SelectTfSkill`), trang bị
// (`LearnEquip`), ninja tool (`WearNinjaTool`/`UnWearNinjaTool`) — bug #140 (mất dữ liệu: nâng xong,
// thoát vào lại thì ninja về như cũ). Vì vậy tập ninja cần ghi tính bằng SO SÁNH BẢN GHI, không bằng
// dòng ledger.
// capture() chạy trên MỌI lệnh nên bản ghi ninja chỉ được stringify MỘT lần: json của cả snapshot được
// dựng từ chính các chuỗi đó (chèn vào chỗ giữ giá trị đánh dấu của `heroes`) thay vì stringify toàn bộ
// snapshot thêm lần nữa. Giá trị đánh dấu là chuỗi nên không đụng khoá `heroes` nào khác.
const HERO_MARK = '"heroes":"__t15e_heroes__"';
function heroSnapshot(ser) {
  const list = ser.heroes || [];
  const heroes = {}, parts = [];
  for (const h of list) {
    const s = JSON.stringify(h.data);
    heroes[h.hero_id] = s;
    parts.push('{"hero_id":' + h.hero_id + ',"data":' + s + "}");
  }
  const shell = JSON.stringify(Object.assign({}, ser, { heroes: "__t15e_heroes__" }));
  const at = shell.lastIndexOf(HERO_MARK);
  // Không tìm thấy chỗ đánh dấu (không nên xảy ra) ⇒ dựng json kiểu cũ, chỉ mất tốc độ.
  const json = at < 0 ? JSON.stringify(ser) : shell.slice(0, at) + '"heroes":[' + parts.join(",") + "]" + shell.slice(at + HERO_MARK.length);
  return { json, heroes };
}

// Snapshot taken before the handler runs; index.js hands it back to after().
function capture(st) {
  const ser = serialize(st);
  const sn = heroSnapshot(ser);
  return { ser, json: sn.json, led: ledgerSnap(st), heroes: sn.heroes };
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

// T5c: thời gian MỘT lượt ghi chia làm hai: chờ client của pool (pool cạn khi đông người) và thời
// gian transaction thật. Ring buffer cố định nên chạy 5 phút 450 người cũng không phình.
const KEEP = 512;
const stats = { enqueued: 0, written: 0, failed: 0, depth: 0, maxDepth: 0, wait: [], poolWait: [], tx: [] };
function keep(arr, v) { arr.push(v); if (arr.length > KEEP) arr.shift(); }

// Which hero RECORDS the write must touch: the union of the ledger rows of kind hero/hero_lv/hero_exp
// (kept so the ledger keeps meaning what it meant) and every hero whose record JSON moved between the
// snapshot before the command and the one after it. `gone` are the rows that must be DELETED.
function heroRows(before, after, rows) {
  const touched = new Set(), gone = new Set();
  for (const r of rows) {
    if (r.kind !== "hero" && r.kind !== "hero_lv" && r.kind !== "hero_exp") continue;
    if (r.kind === "hero" && r.after === 0) gone.add(r.ref_id);
    else touched.add(r.ref_id);
  }
  const b = before.heroes || {}, a = after.heroes || {};
  for (const id of Object.keys(a)) {
    if (b[id] !== a[id]) touched.add(Number(id));
    gone.delete(Number(id));
  }
  for (const id of Object.keys(b)) if (a[id] === undefined) gone.add(Number(id));
  return { touched, gone };
}

async function write(characterId, ser, rows, heroes, cmd, params, opts, st) {
  const tPool = process.hrtime.bigint();
  const client = await pool.connect();
  keep(stats.poolWait, Number(process.hrtime.bigint() - tPool) / 1e6);
  const tTx = process.hrtime.bigint();
  try {
    await client.query("BEGIN");
    // T12m — KHÔNG để lần ghi còn xếp hàng "mọc lại" tài khoản đã bị xoá: web admin xoá mềm đặt
    // accounts.deleted_at + đưa characters.name về '' (giải phóng tên), và ngắt socket ngay. Lần ghi
    // cuối của phiên đang chơi (lệnh vừa xong / "Disconnect") vẫn còn trong hàng đợi và sẽ ghi đè
    // name/cấp/túi của nhân vật vừa bị xoá. Điều kiện dưới đây áp ở tầng DB nên đúng cả khi tài khoản
    // bị xoá từ tiến trình khác (web admin). Không có dòng nào ⇒ nhân vật đã bị xoá vĩnh viễn hoặc tài
    // khoản đã xoá mềm: bỏ luôn cả transaction (ledger cũng không ghi — ledger FK tới characters).
    const upd = await client.query(
      `UPDATE characters SET name = $2, level = $3, vip_lv = $4, gold = $5, stone = $6, sp = $7,
              data = $8, last_seen_at = now()
        WHERE id = $1
          AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = characters.account_id AND a.deleted_at IS NOT NULL)`,
      [characterId, ser.name, ser.level, ser.vip_lv, ser.gold, ser.stone, ser.sp, JSON.stringify(ser.data)]
    );
    if (!upd.rowCount) {
      await client.query("COMMIT");
      console.log("[db] bỏ lần ghi " + cmd + " cho nhân vật " + characterId + " (tài khoản đã bị xoá / nhân vật không còn)");
      return;
    }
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
    // Hero records that changed (level/exp/equips/skills all live in the record). The set comes from
    // the RECORD comparison (heroRows): a star/skill/equip change moves no ledger row at all (#140).
    const { touched, gone } = heroes;
    for (const h of ser.heroes || []) {
      if (!touched.has(h.hero_id)) continue;
      await client.query(
        `INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3)
           ON CONFLICT (character_id, hero_id) DO UPDATE SET data = EXCLUDED.data`,
        [characterId, h.hero_id, JSON.stringify(h.data)]
      );
    }
    for (const heroId of gone) {
      await client.query("DELETE FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [characterId, heroId]);
    }
    // One ledger row per change, same transaction as the state, so the sum of deltas always equals
    // the balance the player has.
    if (rows.length) {
      // source: 'player' for a command of that player, 'admin' when the web console changed the
      // character (T7a) — the GM id is kept too so the money log can be traced back.
      const source = (opts && opts.source) || "player";
      const adminId = (opts && opts.adminId) || null;
      const args = [characterId, cmd, paramsJson(params), source, adminId];
      const slots = rows.map((r, i) => {
        // 5 giá trị mỗi dòng, bắt đầu ở $6 (sau $1..$5 là character, cmd, params, source, admin_id).
        const b = 6 + i * 5;
        args.push(r.kind, r.ref_id, r.delta, r.before, r.after);
        return `($1, $2, $${b}, $${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $3::jsonb, $4, $5)`;
      });
      await client.query(
        `INSERT INTO ledger (character_id, cmd, kind, ref_id, delta, before, after, params, source, admin_id)
         VALUES ${slots.join(", ")}`,
        args
      );
    }
    // J165 — BẢNG XẾP HẠNG: MỘT lời gọi cập nhật bộ đệm (power_top5 + recharge_total) trong CÙNG
    // transaction với lần lưu nhân vật, để mở bảng xếp hạng không phải tính chiến lực cho mọi người
    // (★LAG). Hàm tự bọc try/catch ⇒ lỗi bộ đệm không làm hỏng lần lưu này.
    await LEADERBOARD.refresh(client, characterId, st, heroes);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    keep(stats.tx, Number(process.hrtime.bigint() - tTx) / 1e6);
    client.release();
  }
}

// Per-character write queue: order is preserved, players do not wait for each other.
const queues = new Map();
// Two snapshots per character, both written by track() on Login:
//   saved   = what Postgres holds now (the "before" of the ledger for a change that was NOT made by a
//             command of that character: mail, a gift, an arena settlement, a stolen treasure),
//   pending = the after-state of the last QUEUED (maybe not written yet) change.
// The "before" of a markDirty() is `pending` when a write is still in flight, otherwise `saved`:
// taking `saved` twice in a burst would write the same difference into the ledger twice.
const saved = new Map();
const pending = new Map();

function track(st) {
  const id = num(st.player.id);
  if (!id || saved.has(id)) return;      // already tracked (second socket of the same character)
  const cap = capture(st);
  saved.set(id, { json: cap.json, led: cap.led });
  pending.delete(id);
}

// The character went offline and its last write may still be in the queue (e.g. the clear of the
// transient flags in index.js close): forget the snapshots only AFTER that write, otherwise the queued
// write resurrects `saved` for a character nobody is tracking.
function untrackAfter(st) {
  const id = num(st && st.player.id);
  const p = queues.get(id) || Promise.resolve();
  return p.then(() => untrack(st)).catch(() => untrack(st));
}

// The character went offline: forget the snapshots so the next Login records a fresh one.
function untrack(st) {
  const id = num(st && st.player.id);
  if (id) { saved.delete(id); pending.delete(id); }
}

// T64: móc "state đổi" — thẻ đội thủ + sổ mỏ chung luôn theo state mới nhất (online hay không).
let changeHook = null;
function onChange(fn) { changeHook = fn; }
function enqueue(id, cmd, params, before, st, opts) {
  const ser = serialize(st);
  const sn = heroSnapshot(ser);
  const json = sn.json;
  if (json === before.json) return Promise.resolve();   // nothing changed since the last write
  if (changeHook) { try { changeHook(st); } catch (e) { console.log("[persist] changeHook: " + e.message); } }
  const led = ledgerSnap(st);
  const rows = diff(before.led, led);
  // J78 (#154): thay đổi mà `diff` KHÔNG tự so được (bí kíp Học viện ở `misc.secrets` — ledger chỉ
  // theo dõi attr/túi/tool/ninja) do người gọi truyền vào, để vẫn có dòng ledger trong CÙNG transaction
  // với state. Không truyền thì hành vi y như trước.
  for (const r of (opts && opts.extraRows) || []) rows.push(r);
  const snap = { json, led, heroes: sn.heroes };
  const heroSet = heroRows(before, snap, rows);
  pending.set(id, snap);
  const prev = queues.get(id) || Promise.resolve();
  const t0 = process.hrtime.bigint();
  stats.enqueued += 1;
  stats.depth += 1;
  if (stats.depth > stats.maxDepth) stats.maxDepth = stats.depth;
  const next = prev.then(async () => {
    const t1 = process.hrtime.bigint();
    try {
      await write(id, ser, rows, heroSet, cmd, params, opts, st);
    } finally {
      keep(stats.wait, Number(t1 - t0) / 1e6);
    }
    stats.written += 1;
    saved.set(id, snap);
    if (pending.get(id) === snap) pending.delete(id);
  }).catch((e) => {
    // The write failed: forget the pending snapshot so the next one is computed against Postgres
    // again (the change is still in RAM and will be written by the next markDirty/command).
    stats.failed += 1;
    if (pending.get(id) === snap) pending.delete(id);
    console.error("[db] persist " + cmd + " (character " + id + ") failed: " + e.message);
  });
  next.then(() => { stats.depth -= 1; });
  queues.set(id, next);
  // keep the map to the pending writes only (idle() waits for exactly those)
  next.then(() => { if (queues.get(id) === next) queues.delete(id); });
  return next;
}

// Snapshot of the write queue for the load test (GET /__metrics).
function metrics() {
  return {
    enqueued: stats.enqueued, written: stats.written, failed: stats.failed,
    queued: stats.depth, max_queued: stats.maxDepth, tracked: saved.size,
    wait_ms: METRICS.summarize(stats.wait), pool_ms: METRICS.summarize(stats.poolWait), tx_ms: METRICS.summarize(stats.tx),
  };
}

// Called after the reply of a command was sent (index.js). `cap` is the snapshot taken before the
// handler ran.
function after(st, cmd, params, cap, opts) {
  const id = num(st.player.id);
  if (!id) return Promise.resolve();          // no character (tools call handlers directly)
  return enqueue(id, cmd, params, cap, st, opts);
}

// Write a character whose state was changed by SOMEBODY ELSE's command (see editOther) or by the
// server itself: the "before" comes from the last snapshot written to Postgres, so the ledger rows
// are still exact. Safe to call twice — an unchanged state writes nothing.
function markDirty(st, cmd, params, opts) {
  const id = num(st.player.id);
  if (!id) return Promise.resolve();
  if (!saved.has(id)) track(st);
  const before = pending.get(id) || saved.get(id);
  return enqueue(id, cmd, params, before, st, opts);
}

// Change ANOTHER character's state from a handler (mail, gift, arena settlement, guild, stolen
// treasure) and persist it: `fn` runs with that character as the current state, then its write (with
// its own ledger rows) is queued. Returns null when that character is offline — there is no live
// state to change (a future mail/gift for an offline player must go through the DB, T7).
function editOther(characterId, cmd, params, fn, opts) {
  const other = S.onlineState(characterId);
  if (!other) return null;
  const prevState = S.getState(), prevPlayer = global.__player;
  S.setState(other);
  global.__player = other.attr;
  try {
    return fn(other);
  } finally {
    S.setState(prevState);
    global.__player = prevPlayer;
    markDirty(other, cmd, params, opts);
  }
}

// Resolves when every queued write has finished (tests and shutdown).
function idle() { return Promise.all(Array.from(queues.values())); }

// Writes queued by the stop itself (closing a socket runs persist.after("Disconnect")) land AFTER
// idle() took its snapshot, so one idle() is not enough: wait until the queue stays empty over two
// checks. A reply the player already saw must be durable before the process goes away (T9: systemd
// stops the game with SIGTERM on every deploy). Returns false if the queue is still busy at timeout.
async function flush(timeoutMs) {
  const end = Date.now() + (Number(timeoutMs) || 15000);
  let quiet = 0;
  for (;;) {
    await idle();
    if (!queues.size && !stats.depth) quiet += 1;
    else quiet = 0;
    if (quiet >= 2) return true;
    if (Date.now() >= end) return !queues.size && !stats.depth ? true : false;
    await new Promise((r) => setTimeout(r, 25));
  }
}

// J146b: server reset vừa NGẮT và XOÁ nhân vật của các phiên dưới đây. Bỏ ảnh chụp còn xếp hàng của chúng
// để state RAM cũ không được ghi lại sau khi DB đã sạch (lần ghi đang chạy vẫn tự bỏ qua nhờ UPDATE
// characters ... rowCount = 0 trong write()). Không được để lỗi ở đây làm chết tiến trình game.
function dropCharacters(ids) {
  for (const raw of ids || []) {
    const id = num(raw);
    if (!id) continue;
    pending.delete(id);
    saved.delete(id);
    queues.delete(id);
  }
}

// Resolves when THAT character has no queued write left. Login must wait for it: the character state
// is loaded from Postgres, and a socket that just closed can still have its last write in flight —
// reading the row first would hand the returning player a state that is about to be overwritten
// (bag/ledger then drift: "dùng 1 sách vẫn còn 1 sách").
async function idleFor(id) {
  const key = num(id);
  if (!key) return;
  for (let i = 0; i < 100; i++) {
    const q = queues.get(key);
    if (!q) return;
    await q.catch(() => {});
  }
}

module.exports = { onChange, capture, track, untrack, untrackAfter, after, markDirty, editOther, idle, flush, idleFor, dropCharacters, diff, ledgerSnap, heroRows, paramsJson, LEDGER_ATTR, metrics };
