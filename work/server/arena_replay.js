// Biên bản replay của MỘT trận Đấu Trường — để XEM LẠI và CHIA SẺ đúng trận đó.
//
// Trận do CHÍNH client chạy (#117): engine của client vừa đánh vừa GHI (BattleManager
// `beginWithModle(bm, record=true, seed)` → ReplayData), rồi gửi biên bản đó kèm ArenaFightReport.
// Server KHÔNG tự sinh replay (không có engine) và KHÔNG bịa: không có biên bản ⇒ không có gì để lưu.
//
// Hai đường client đọc lại biên bản (đều đã có sẵn trong client):
//   · Lịch sử trận (PkFightNotes → PkNotesItemRender.onVideo) → `GetChatFightData [note.id]`
//     → `history.fight_data` → ReplayScene;
//   · chia sẻ trận qua chat (PkSharePopup → LsvChatSend ["", note.id]) → người nhận
//     `GetChatFightData [fight_record_id]` (chat_store.fightData).
//
// Vì sao không nhét vào dòng lịch sử (`arena.history` của nhân vật): biên bản một trận vài trăm KB,
// mà `characters.data` được JSON.stringify + ghi lại SAU MỖI lệnh đổi state (db/persist.js capture) —
// nhét vào đó là mọi lệnh của người chơi đều phải đẩy cả biên bản. Kho riêng này chỉ ghi MỘT lần cho
// mỗi trận, cùng kiểu arena_ladder.js (server_state, ghi sau khi trả lời, /__shutdown chờ idle()).
//
// Giới hạn KEEP_MAX/KEEP_BYTES là lựa chọn kỹ thuật của mock (luật game không nói gì về dung lượng):
// biên bản cũ nhất bị bỏ khi vượt, dòng lịch sử vẫn còn (client hiện "Không tìm thấy dữ liệu trận đấu"
// — đúng nhánh xử lý sẵn có, không giả replay).
const zlib = require("zlib");
const db = require("./db/config");
const S = require("./state");
const forServer = require("./server_store").forServer;

const NAME = "arenaReplay";
const KEY = "arenaReplay";
const KEEP_MAX = 30;                    // số biên bản giữ mỗi server
const KEEP_BYTES = 8 * 1024 * 1024;     // tổng dung lượng biên bản giữ mỗi server
const MAX_RECORD = 4 * 1024 * 1024;     // một biên bản lớn hơn mức này là bất thường ⇒ không nhận

function blank() { return { order: [], rows: {} }; }
function normalize(d) {
  const out = blank();
  if (d && typeof d === "object" && d.rows && typeof d.rows === "object") {
    for (const id of Array.isArray(d.order) ? d.order : []) {
      const rec = d.rows[id];
      if (!rec || typeof rec.data !== "string" || !rec.data) continue;
      if (out.rows[id]) continue;
      out.order.push(Number(id));
      out.rows[id] = rec;
    }
  }
  return out;
}
function sidOf(serverId) { return Number(serverId === undefined ? (global.__server_id || S.server_id) : serverId) || 1; }
function bag(serverId) {
  const s = forServer(sidOf(serverId));
  if (!s[KEY]) s[KEY] = blank();
  return s[KEY];
}

const loaded = new Map();
function ensureLoaded(serverId) {
  const id = Number(serverId) || 1;
  if (loaded.has(id)) return loaded.get(id);
  const p = db.pool
    .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [id, NAME])
    .then((r) => { forServer(id)[KEY] = normalize(r.rows.length ? r.rows[0].data : null); return bag(id); });
  loaded.set(id, p);
  return p;
}
let tail = Promise.resolve();
function save(serverId) {
  const id = sidOf(serverId);
  if (!loaded.has(id)) return; // audit gọi thẳng handler: chỉ RAM
  const b = bag(id);
  tail = tail.then(() => db.pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [id, NAME, JSON.stringify({ order: b.order, rows: b.rows })]
  )).catch((e) => console.log("[arena] không lưu được biên bản trận: " + e.message));
}
function idle() { return tail; }

// Kiểm ĐÚNG dạng biên bản mà chính client đòi khi phát lại (PkTeamSet.js:605 — `bm` chuỗi, `result`
// boolean, `seed` khớp trận, `arena_protocol === 2`, `maxframetime > 0`). Sai dạng ⇒ KHÔNG lưu (không
// bao giờ phục vụ một replay giả). Dùng CHUNG cho Đấu trường (zz_arena) và Lôi Đài (dark_arena).
function validRecord(raw, seed, isWin) {
  if (typeof raw !== "string" || !raw || raw.length > MAX_RECORD) return "";
  let rec;
  try { rec = JSON.parse(raw); } catch (e) { return ""; }
  if (!rec || typeof rec.bm !== "string" || !rec.bm) return "";
  if (typeof rec.result !== "boolean" || rec.result !== !!isWin) return "";
  if (!Number(seed) || Number(rec.seed) !== Number(seed)) return "";
  if (Number(rec.arena_protocol) !== 2) return "";
  if (!(Number(rec.maxframetime) > 0)) return "";
  return raw;
}

function totalBytes(b) {
  let n = 0;
  for (const id of b.order) n += String((b.rows[id] || {}).data || "").length;
  return n;
}
function dropOldest(b) {
  const id = b.order.pop();
  delete b.rows[id];
}

// Lưu biên bản của MỘT trận. `row` = dòng lịch sử vừa ghi (giữ tên/hai bên để biên bản tự đứng được
// khi chia sẻ). Chỉ nhận chuỗi đã qua kiểm dạng ở zz_arena (ArenaFightReport).
// T45: biên bản vài trăm KB/trận ⇒ lưu nén (zlib deflate + base64, tiền tố "Z1:"); mọi đường ĐỌC trả chuỗi
// JSON gốc (client luôn nhận JSON `{...}`). Bản ghi cũ (chưa nén, bắt đầu bằng "{") đọc như cũ.
const ZP = "Z1:";
const pack = (d) => (d.charAt(0) === "{" ? ZP + zlib.deflateSync(Buffer.from(d, "utf8")).toString("base64") : d);
function unpack(d) {
  if (typeof d !== "string" || !d.startsWith(ZP)) return d;
  try { return zlib.inflateSync(Buffer.from(d.slice(ZP.length), "base64")).toString("utf8"); } catch (e) { return ""; }
}
const inflated = (rec) => (rec && typeof rec.data === "string" && rec.data.startsWith(ZP) ? Object.assign({}, rec, { data: unpack(rec.data) }) : rec);

function put(fightId, row, data) {
  const id = Number(fightId) || 0;
  if (!id || typeof data !== "string" || !data || data.length > MAX_RECORD) return false;
  const b = bag();
  b.rows[id] = {
    at: Math.floor(Date.now() / 1000),
    atk_id: Number(row && row.atk_id) || 0,
    def_id: Number(row && row.def_id) || 0,
    row: row || null,
    data: pack(data),
  };
  b.order = b.order.filter((x) => Number(x) !== id);
  b.order.unshift(id);
  while (b.order.length > KEEP_MAX) dropOldest(b);
  while (b.order.length > 1 && totalBytes(b) > KEEP_BYTES) dropOldest(b);
  save();
  return true;
}

function raw(fightId) {
  const id = Number(fightId) || 0;
  return id ? inflated(bag().rows[id] || null) : null;
}
// Biên bản của CHÍNH người chơi đang đăng nhập (Lịch sử → Xem lại): trận mình ĐÁNH (`atk_id`) hoặc trận
// mình BỊ ĐÁNH (#169 — dòng lịch sử phía bên thủ cũng trỏ về đúng biên bản này). Trận của người khác
// KHÔNG trả ở đây: người nhận một trận chia sẻ đọc bản chụp trong kho chat (chat_store.fightData).
function mine(rec) {
  const me = Number(S.currentPlayerId());
  return !!rec && (Number(rec.atk_id) === me || Number(rec.def_id) === me);
}
function own(fightId) {
  const rec = raw(fightId);
  if (!mine(rec)) return null;
  return rec;
}
// Dữ liệu replay (chuỗi JSON `bm`/frame/result) của trận của chính mình, "" khi không có.
// J64: Lôi Đài một dòng lịch sử có 3 biên bản (ván 1..3) ⇒ lưu dưới khoá dẫn xuất `id*10+ván`
// (`putRound`). Trận Đấu trường thường vẫn là một biên bản ở đúng `id`; chia sẻ một trận Lôi Đài lấy
// biên bản VÁN 1 (cùng dòng lịch sử) thay vì không có gì.
function ownData(fightId) {
  const rec = own(fightId) || roundRecord(fightId, 1);
  return rec ? rec.data : "";
}
// Dòng lịch sử của CHÍNH người chơi đang đăng nhập cho `fightId` — kể cả trận KHÔNG có biên bản (kho
// replay chỉ giữ trận đã lưu được biên bản). `GetChatFightData` dùng hàm này để trả `history` ĐÚNG
// DẠNG (object, `fight_data` rỗng) khi thật sự không có dữ liệu xem lại: client đọc
// `data.data.history.fight_data`, nên một chuỗi rỗng ở đây làm listener ném TypeError (#119).
function ownRow(fightId) {
  const id = Number(fightId) || 0;
  if (!id) return null;
  const st = S.getState() || {};
  const arena = st.arena || {};
  for (const list of [arena.history, arena.dark_history, arena.cross_history, ((st.misc || {}).limitedArena || {}).history]) {
    if (!Array.isArray(list)) continue;
    for (const r of list) if (r && Number(r.id) === id) return r;
  }
  return null;
}
// Dòng lịch sử + `fight_data` để client dựng ReplayScene, hoặc null.
function ownHistory(fightId) {
  const rec = own(fightId) || roundRecord(fightId, 1);
  if (!rec) return null;
  return Object.assign({}, rec.row || {}, { fight_data: rec.data });
}

// ------------------------------------------------------------------ Lôi Đài: 3 biên bản / một dòng
// Một trận Lôi Đài có 3 ván (best-of-3, ShadowExplain_rule điều 4) nên mỗi ván một biên bản riêng,
// khoá dẫn xuất từ id dòng lịch sử. `DarkArenaFightHistoryInfo [id, ván]` đọc đúng ván người chơi bấm.
function roundKey(fightId, round) {
  return Number(fightId) * 10 + Number(round);
}
function roundRecord(fightId, round) {
  const id = Number(fightId) || 0;
  const n = Number(round) || 0;
  if (!id || n < 1 || n > 9) return null;
  const rec = raw(roundKey(id, n));
  return mine(rec) ? rec : null;
}
function putRound(fightId, round, row, data) {
  const id = Number(fightId) || 0;
  const n = Number(round) || 0;
  if (!id || n < 1 || n > 9) return false;
  return put(roundKey(id, n), row, data);
}
function roundData(fightId, round) {
  const rec = roundRecord(fightId, round);
  return rec ? rec.data : "";
}

module.exports = {
  NAME, KEEP_MAX, KEEP_BYTES, MAX_RECORD,
  blank, ensureLoaded, save, idle, put, raw, own, ownData, ownRow, ownHistory, validRecord,
  roundKey, roundRecord, putRound, roundData,
};
