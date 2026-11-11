// GM mail lives in the Postgres table `mail` (written by the web admin console, work/admin), NOT in
// the character state blob: the game only READS those rows, so an admin INSERT can never race the
// per-command persistence of T5b, and a player who is offline still gets the mail on next Login.
//
// Claiming a mail (ReadMessage) grants the attachments through the ordinary state path — T5b then
// writes characters/items + one ledger row per change, so items really land in the bag by the game's
// own writer — and marks the row read/claimed. The claim columns are written only by the game
// process (single writer); the console just inserts rows.
//
// Loaded into the character state at Login (state.mails) and reloaded when the console announces new
// mail over the ninja_admin channel (see admin_notify.js).
const { pool } = require("./db/config");
const S = require("./state");

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const epoch = (d) => (d ? Math.floor(new Date(d).getTime() / 1000) : 0);

// Loại thư client đọc rương ở `params.box_id` (baseModel/Mail.js:39-47 + MailReward.js:222).
const CS_BOX_MAIL_TYPES = new Set([14, 16, 18, 19, 22]);

// One `mail` row -> the shape client Mail/MailView/MailReward read (TSb "thư" contract):
// {id, box_id, has_read, message_type, send_name, create_time, params:"<json>"}.
function view(row) {
  const items = Array.isArray(row.attachments) ? row.attachments : [];
  // Client MailItemRender vẽ TIÊU ĐỀ CỐ ĐỊNH theo message_type và chỉ hiện `params.intro` trong popup
  // (modules/mailbox/MailItemRender.js:124, MailReward.js:47), nên tiêu đề GM phải nằm trong intro:
  // "Tiêu đề\nNội dung" — người chơi đọc được đúng chủ đề thư.
  const intro = [row.title, row.body].filter((x) => x && String(x).trim()).join("\n");
  // Thư của GAME (không phải GM) mang thêm dữ liệu riêng của loại thư, vd thư hạng đấu trường loại 2
  // cần `params.rank` (MailReward.js:44). Cột `params` jsonb giữ nguyên các khoá đó.
  const params = Object.assign({}, (row.params && typeof row.params === "object") ? row.params : {});
  if (intro) params.intro = intro;
  // `items` only when there is something to claim: an empty [] is truthy for the client and would
  // hide a read system mail (MailView.js:59 `mail.params.items`).
  if (items.length) params.items = items;
  // T92: thư LIÊN SERVER (14/16/18/19/22) có rương ở CỘT `mail.box_id`, nhưng màn thư chỉ vẽ đính kèm
  // khi `data.params.box_id > 0` (MailReward.js:245 → Config.box_drop) ⇒ thư hiện "đính kèm TRỐNG".
  // Đặt lại lúc ĐỌC để thư đã ghi trong DB từ trước cũng đúng, không phải sửa từng chỗ gửi thư.
  if (CS_BOX_MAIL_TYPES.has(n(row.message_type) || 3) && !(Number(params.box_id) > 0) && n(row.box_id) > 0) {
    params.box_id = n(row.box_id);
  }
  return {
    id: n(row.id),
    // Rương thưởng của thư (thư loại 2 = thưởng hạng đấu trường): client vẽ quà từ `box_drop[box_id]`
    // (MailReward.js:321-345) và lệnh nhận thư trao cả rương đó.
    box_id: n(row.box_id),
    has_read: row.read_at ? 1 : 0,
    message_type: n(row.message_type) || 3,
    send_name: row.send_name || "Hệ thống",
    create_time: epoch(row.created_at),
    expires_at: epoch(row.expires_at),       // 0 = không hết hạn; MessageInfo lọc lại theo giờ thật
    params: JSON.stringify(params),
    // Không phải field của client Mail: giữ lại để lệnh nhận thư ghi ledger source='admin' + admin_id
    // (nguồn gốc là GM), và để trang quản trị lần vết lô gửi (batch_id).
    admin_id: row.admin_id === null || row.admin_id === undefined ? null : Number(row.admin_id),
    batch_id: row.batch_id || null,
    claimed: !!row.claimed_at,
  };
}

// Thư CHƯA NHẬN và còn hạn (thư đã nhận không bao giờ trả lại cho client; thư hết hạn cũng vậy).
async function fetchMails(characterId) {
  const id = n(characterId);
  if (!id) return [];
  const { rows } = await pool.query(
    `SELECT id, attachments, box_id, params, body, message_type, send_name, created_at, read_at, claimed_at,
            expires_at, admin_id, batch_id
       FROM mail
      WHERE character_id = $1 AND claimed_at IS NULL AND (expires_at IS NULL OR expires_at > now())
      ORDER BY id DESC`,
    [id]
  );
  return rows.map(view);
}

// Reload the mailbox of one character state (Login, new mail from the console).
async function refresh(st) {
  if (!st || !st.player) return [];
  st.mails = await fetchMails(st.player.id);
  return st.mails;
}

async function markRead(characterId, mailId) {
  const id = n(characterId);
  if (!id) return 0;
  const { rowCount } = await pool.query(
    "UPDATE mail SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND character_id = $2",
    [n(mailId), id]
  );
  return rowCount;
}

// read_at + claimed_at in one statement; returns 0 when another session already claimed it (the
// player would then see "đã nhận" and get nothing twice).
async function markClaimed(characterId, mailId) {
  const id = n(characterId);
  if (!id) return 0;
  const { rowCount } = await pool.query(
    `UPDATE mail SET read_at = COALESCE(read_at, now()), claimed_at = now()
      WHERE id = $1 AND character_id = $2 AND claimed_at IS NULL`,
    [n(mailId), id]
  );
  return rowCount;
}

// Thư tân thủ (bug #26): MỘT thư cho mỗi nhân vật, ghi vào bảng `mail` nên đăng nhập lại không gửi
// trùng (unique index `mail_kind_uniq` trên (character_id, params->>'kind')) và nhân vật offline vẫn
// nhận được ở lần vào sau. Quà khởi đầu KHÔNG nằm trong thư: `ConfigData.json` không có bảng thư nào
// (account.md mục 4, thu.md "Kỳ vọng cho tài khoản mới") — gói khởi đầu là `global_var.INIT_GOLD` /
// `INIT_STONE` / `INIT_VIP` + `data/starter.json`, đã trao vào state lúc tạo nhân vật. Thư chỉ giải
// thích luật chơi. Khi có quà, `params.items` phải theo bảng số hiệu BOXDROPTYPE của client
// (MailReward.js:249-283) — numbering ActiveItem cũ làm thư hiện "ninja id 0 ×1.000.000" (#26).
const NEWBIE_TITLE = "Thư tân thủ";
function newbieBody() {
  const gv = {};
  for (const r of S.CONFIG.global_var) gv[r.k] = r.v_string;
  const gold = Number(gv.INIT_GOLD) || 0, stone = Number(gv.INIT_STONE) || 0;
  return "Chào mừng ninja đến với Làng Lá!\n"
    + "Tài khoản của bạn đã có sẵn " + gold.toLocaleString("vi-VN") + " vàng và "
    + stone.toLocaleString("vi-VN") + " kim cương, ninja Naruto, Sasuke, Sakura cùng bộ nhẫn thuật cơ bản.\n"
    + "Hãy làm theo bàn tay hướng dẫn để đi hết phần mở đầu, rồi mở Nhiệm vụ mỗi ngày và Đấu Trường khi đủ cấp.";
}
async function sendNewbie(characterId) {
  const id = n(characterId);
  if (!id) return null;
  const { rows } = await pool.query(
    `INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source)
     VALUES ($1, $2, $3, '[]'::jsonb, 3, $4, 0, $5::jsonb, 'system')
     ON CONFLICT (character_id, (params->>'kind')) DO NOTHING
     RETURNING id`,
    [id, NEWBIE_TITLE, newbieBody(), "Hệ thống", JSON.stringify({ kind: "newbie" })]
  );
  return rows[0] ? Number(rows[0].id) : null;
}

// Thư do GAME tự phát (không phải GM): thư thưởng hạng Đấu trường hằng ngày (loại 2), thư mốc hạng
// (loại 6/7), thư tân thủ. Game là chủ ghi của bảng `mail` với loại thư này (một dòng/1 nhân vật/1 kỳ),
// console chỉ INSERT thư GM; nhận thư vẫn đi qua đường ghi state bình thường của nhân vật (T5b + ledger).
// Thư khai báo `params.kind` được chống trùng ở tầng DB (unique index `mail_kind_uniq`, migration 007):
// gửi lại cùng mốc (hai lần tick chồng nhau, hai lần settle) không tạo thư thứ hai.
async function sendSystem(characterId, msg) {
  const id = n(characterId);
  if (!id) return null;
  const { rows } = await pool.query(
    `INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (character_id, (params->>'kind')) DO NOTHING
     RETURNING id`,
    [
      id, msg.title || "", msg.body || "", JSON.stringify(msg.attachments || []),
      n(msg.message_type) || 3, msg.send_name || "Hệ thống",
      n(msg.box_id), JSON.stringify(msg.params || {}), msg.source || "system",
    ]
  );
  return rows[0] ? Number(rows[0].id) : null;
}

// T57: còn thư hệ thống nào có `params.kind` bắt đầu bằng `prefix` mà nhân vật CHƯA nhận quà không.
async function hasUnclaimedKind(characterId, prefix) {
  const { rows } = await pool.query(
    "SELECT 1 FROM mail WHERE character_id = $1 AND params->>'kind' LIKE $2 AND claimed_at IS NULL LIMIT 1",
    [n(characterId), String(prefix).replace(/[\\%_]/g, "\\$&") + "%"]);
  return rows.length > 0;
}

module.exports = { hasUnclaimedKind, view, fetchMails, refresh, markRead, markClaimed, sendSystem, sendNewbie };
