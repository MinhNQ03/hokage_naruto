// Gift codes (T7b): the web admin creates codes in Postgres (`gift_codes`), the player types one in the
// game mailbox screen (`UseGiftBagCode`, modules/aboard/ExchangeView.js) and the game grants the
// reward + records the use (`gift_code_uses`).
//
// Commands are SYNCHRONOUS in this mock (index.js calls the handler and sends the reply), so the codes
// and their use counters are kept in this process's memory and the DB write follows the reply:
//   * the game process is the single writer of `gift_code_uses`,
//   * the snapshot is reloaded at startup and whenever the console NOTIFYs 'gift_codes',
//   * a use is written immediately after the reply (uses/last_used_at), so a restart re-reads it.
// The counters here (not the DB) decide "hết lượt / đã dùng rồi", which is why the same code used
// twice in a row is answered by RAM, not by a race with Postgres.
const { pool } = require("./db/config");

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const ms = (v) => (v ? new Date(v).getTime() : 0);
// Mã không phân biệt hoa/thường và bỏ khoảng trắng người chơi gõ thêm.
const norm = (code) => String(code === undefined || code === null ? "" : code).trim().toUpperCase();

// CODE -> {code, rewards, max_uses, per_account, server_id, starts_at, expires_at, enabled,
//          used_total, used: Map(characterId -> uses)}
const codes = new Map();
let loaded = false;

function entry(row) {
  const rewards = Array.isArray(row.rewards) ? row.rewards : (row.rewards && row.rewards.items) || [];
  return {
    code: String(row.code),
    rewards,
    admin_id: row.admin_id === null || row.admin_id === undefined ? null : n(row.admin_id),
    max_uses: n(row.max_uses),
    per_account: Math.max(1, n(row.per_account) || 1),
    server_id: row.server_id === null || row.server_id === undefined ? null : n(row.server_id),
    starts_at: ms(row.starts_at),
    expires_at: ms(row.expires_at),
    enabled: row.enabled !== false,
    used_total: n(row.used_total),
    used: new Map(),
  };
}

async function reload() {
  const [codeRows, useRows] = await Promise.all([
    pool.query(
      `SELECT g.code, g.rewards, g.max_uses, g.per_account, g.server_id, g.starts_at, g.expires_at,
              g.enabled, g.admin_id, COALESCE(u.total, 0) AS used_total
         FROM gift_codes g
         LEFT JOIN (SELECT code, SUM(uses)::int AS total FROM gift_code_uses GROUP BY code) u
                ON u.code = g.code`
    ),
    pool.query("SELECT code, character_id, uses FROM gift_code_uses"),
  ]);
  const next = new Map();
  for (const row of codeRows.rows) next.set(norm(row.code), entry(row));
  for (const u of useRows.rows) {
    const e = next.get(norm(u.code));
    if (e) e.used.set(n(u.character_id), n(u.uses));
  }
  codes.clear();
  for (const [k, v] of next) codes.set(k, v);
  loaded = true;
  return codes.size;
}

function ready() { return loaded; }

// Kiểm một mã cho một nhân vật/server. Trả {ok:true, entry} hoặc {ok:false, code, msg} (msg tiếng
// Việt hiện thẳng cho người chơi qua pkg.error). Không đụng DB: quyết định trên snapshot RAM.
function check(rawCode, opts) {
  const o = opts || {};
  const key = norm(rawCode);
  const at = o.now || Date.now();
  if (!key) return { ok: false, msg: "Chưa nhập mã quà tặng" };
  const e = codes.get(key);
  if (!e) return { ok: false, msg: "Mã quà tặng không tồn tại" };
  if (!e.enabled) return { ok: false, msg: "Mã quà tặng đã bị khoá" };
  if (e.starts_at && at < e.starts_at) return { ok: false, msg: "Mã quà tặng chưa tới thời gian sử dụng" };
  if (e.expires_at && at > e.expires_at) return { ok: false, msg: "Mã quà tặng đã hết hạn" };
  if (e.server_id && n(o.serverId) && e.server_id !== n(o.serverId)) {
    return { ok: false, msg: "Mã quà tặng không dùng được ở server này" };
  }
  if (e.max_uses > 0 && e.used_total >= e.max_uses) return { ok: false, msg: "Mã quà tặng đã hết lượt sử dụng" };
  const mine = n(e.used.get(n(o.characterId)));
  if (mine >= e.per_account) {
    return { ok: false, msg: e.per_account > 1 ? "Bạn đã dùng mã này đủ " + e.per_account + " lần" : "Bạn đã dùng mã quà tặng này rồi" };
  }
  return { ok: true, entry: e };
}

// Giữ chỗ MỘT lượt dùng ngay trong RAM (đồng bộ, trước khi trao quà) để hai lần bấm liên tiếp không
// cùng lọt qua. Trả null nếu không hợp lệ (khi đó dùng check() để lấy lý do).
function consume(rawCode, opts) {
  const res = check(rawCode, opts);
  if (!res.ok) return null;
  const e = res.entry;
  const id = n((opts || {}).characterId);
  e.used_total += 1;
  if (id) e.used.set(id, n(e.used.get(id)) + 1);
  return e;
}

// Ghi lượt dùng xuống DB (sau khi đã trả lời). Chạy ngay, không chặn lệnh của người chơi.
function persistUse(code, characterId) {
  const id = n(characterId);
  if (!id) return Promise.resolve(0);
  return pool.query(
    `INSERT INTO gift_code_uses (code, character_id, used_at, uses, last_used_at)
     VALUES ($1, $2, now(), 1, now())
     ON CONFLICT (code, character_id) DO UPDATE SET uses = gift_code_uses.uses + 1, last_used_at = now()`,
    [String(code), id]
  ).then(() => 1).catch((e) => {
    console.log("[giftcode] không ghi được lượt dùng " + code + " cho nhân vật " + id + ": " + e.message);
    return 0;
  });
}

// Số lượt đã dùng của một mã (admin đọc DB, hàm này cho test/console-side check).
function usedTotal(rawCode) {
  const e = codes.get(norm(rawCode));
  return e ? e.used_total : 0;
}

function size() { return codes.size; }

module.exports = { reload, ready, check, consume, persistUse, usedTotal, size, norm, codes };
