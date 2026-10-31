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

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const epoch = (d) => (d ? Math.floor(new Date(d).getTime() / 1000) : 0);

// One `mail` row -> the shape client Mail/MailView/MailReward read (TSb "thư" contract):
// {id, box_id, has_read, message_type, send_name, create_time, params:"<json>"}.
function view(row) {
  const items = Array.isArray(row.attachments) ? row.attachments : [];
  // Client MailItemRender vẽ TIÊU ĐỀ CỐ ĐỊNH theo message_type và chỉ hiện `params.intro` trong popup
  // (modules/mailbox/MailItemRender.js:124, MailReward.js:47), nên tiêu đề GM phải nằm trong intro:
  // "Tiêu đề\nNội dung" — người chơi đọc được đúng chủ đề thư.
  const intro = [row.title, row.body].filter((x) => x && String(x).trim()).join("\n");
  const params = { intro };
  // `items` only when there is something to claim: an empty [] is truthy for the client and would
  // hide a read system mail (MailView.js:59 `mail.params.items`).
  if (items.length) params.items = items;
  return {
    id: n(row.id),
    box_id: 0,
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
    `SELECT id, attachments, body, message_type, send_name, created_at, read_at, claimed_at,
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

module.exports = { view, fetchMails, refresh, markRead, markClaimed };
