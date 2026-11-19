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
  // Thư của GAME (không phải GM) mang thêm dữ liệu riêng của loại thư, vd thư hạng đấu trường loại 2
  // cần `params.rank` (MailReward.js:44). Cột `params` jsonb giữ nguyên các khoá đó.
  const params = Object.assign({}, (row.params && typeof row.params === "object") ? row.params : {});
  // T142: `params.intro` do NƠI GỬI đặt (vd thư kho dự trữ "+X thể lực, +Y điểm kỹ năng") phải được GIỮ —
  // client message_type 3 chỉ vẽ `params.intro` (MailReward.js:47), ghi đè bằng title/body làm popup ra
  // chữ cố định không có số (ảnh người dùng 11/11). Chỉ dựng intro từ title/body khi thư KHÔNG có intro.
  const storedIntro = params.intro === undefined || params.intro === null ? "" : String(params.intro).trim();
  const intro = storedIntro || [row.title, row.body].filter((x) => x && String(x).trim()).join("\n");
  if (intro) params.intro = intro;
  // `items` only when there is something to claim: an empty [] is truthy for the client and would
  // hide a read system mail (MailView.js:59 `mail.params.items`).
  // J147: quà của GÓI/THẺ (admin Cấp tay) gắn nhãn `goods:1` — tách sang `params.goods` để client
  // không vẽ chúng bằng bảng số hiệu ActiveItem (sai món) và để ReadMessage trao bằng quy tắc gói.
  const goodsRows = items.filter((r) => r && Number(r.goods) === 1);
  const activeRows = goodsRows.length ? items.filter((r) => !(r && Number(r.goods) === 1)) : items;
  let outType = n(row.message_type) || 3;
  let outItems = activeRows;
  // T316 (LIVE): client vẽ thư loại 16/18/19 CHỈ bằng `bonus_point` + rương `box_id` (MailReward.js:218-255),
  // KHÔNG vẽ attachments ⇒ thư hạng LSV có chìa/hoa/coin hiện TRỐNG. Thư KHÔNG rương mà có quà đổi sang
  // loại 3 (TYPE_SYS, nhánh GM MailReward.js:427 vẽ mọi ActiveItem kể cả 11 = Duel Coin, đúng icon) và
  // `bonus_point` thành dòng ActiveItem 11 (ReadMessage trao qua giveRewards "active" ⇒ số hiện = số nhận).
  // Làm ở view() nên thư cũ trong DB cũng đúng; `params.kind` (chống trùng) giữ nguyên.
  if ([16, 18, 19].includes(outType) && !(n(row.box_id) > 0) && !(Number(params.box_id) > 0)) {
    const coin = Math.max(0, n(params.bonus_point));
    if (coin > 0 || activeRows.length) {
      outItems = (coin > 0 && outType !== 19 ? [{ type: 11, item_id: 0, amount: coin }] : []).concat(activeRows);
      delete params.bonus_point;
      const kind = String(params.kind || "");
      const m = /(\d{4})-(\d{2})-(\d{2})$/.exec(kind);
      const day = m ? " ngày " + m[3] + "/" + m[2] : "";
      const name = outType === 19 ? "Boss Liên server" : (/_7v7_/.test(kind) || (outType === 16) ? "Liên server 7v7" : "Liên server 1v1");
      params.intro = (n(params.rank) > 0 ? "Xếp hạng " + name + day + ": hạng " + n(params.rank) : "Phần thưởng " + name + day)
        + (storedIntro ? "\n" + storedIntro : "");
      outType = 3;
    }
  }
  if (outItems.length) params.items = outItems;
  if (goodsRows.length) params.goods = goodsRows;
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
    message_type: outType,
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

// J318: đánh dấu đã nhận theo `params.kind` (đường nhận ở màn kết quả Hợp Kích dùng CÙNG thư).
async function markClaimedByKind(characterId, kind) {
  const id = n(characterId);
  if (!id) return 0;
  const { rowCount } = await pool.query(
    `UPDATE mail SET read_at = COALESCE(read_at, now()), claimed_at = now()
      WHERE character_id = $1 AND params->>'kind' = $2 AND claimed_at IS NULL`, [id, String(kind)]);
  return rowCount;
}

// T142: thư KHÔNG có gì để nhận = không `attachments`, không `box_id`, không `params.items`/`boxId`
// (ReadMessage trao quà đúng hai nguồn đó — zz_events.js ReadMessage). Thư như vậy đọc xong là hết.
const NO_REWARD = "((attachments IS NULL OR attachments = '[]'::jsonb) AND coalesce(box_id, 0) = 0"
  + " AND (params IS NULL OR (NOT params ? 'items' AND NOT params ? 'boxId')))";

// Ẩn một thư không quà đã đọc (T142/J142). KHÔNG xoá dòng: thư hệ thống có unique (character_id,
// params->>'kind') nên xoá hẳn sẽ làm login gửi lại đúng thư đó với id mới. Đặt expires_at = now() để
// list/refresh (đã lọc hết hạn) không trả nữa, nhưng dòng còn ⇒ guard unique vẫn chặn gửi lại.
// Trả số dòng đã ẩn.
async function deleteMail(characterId, mailId) {
  const id = n(characterId);
  if (!id) return 0;
  const { rowCount } = await pool.query(
    `UPDATE mail SET expires_at = now() WHERE id = $1 AND character_id = $2 AND ${NO_REWARD}
      AND (expires_at IS NULL OR expires_at > now())`,
    [n(mailId), id]
  );
  return rowCount;
}

// T142/J142: dọn tồn đọng lúc Login — ẩn (không xoá, xem deleteMail) các thư KHÔNG quà ĐÃ đọc.
// Thư có quà chưa nhận / thư chưa đọc KHÔNG bị đụng.
async function purgeReadNoReward(characterId) {
  const id = n(characterId);
  if (!id) return 0;
  const { rowCount } = await pool.query(
    `UPDATE mail SET expires_at = now() WHERE character_id = $1 AND read_at IS NOT NULL AND claimed_at IS NULL
      AND ${NO_REWARD} AND (expires_at IS NULL OR expires_at > now())`,
    [id]
  );
  return rowCount;
}

// Số thể lực / điểm kỹ năng ghi trong một thư kho: ưu tiên `params.bankSp`/`bankSkill`, không có thì
// đọc lại câu intro (thư cũ chỉ có intro dạng "Kho dự trữ: +X thể lực, +Y điểm kỹ năng").
function bankNums(params) {
  const sp = n(params.bankSp), skill = n(params.bankSkill);
  if (sp || skill) return { sp, skill };
  const m = /\+(\d+)[^+]*\+(\d+)/.exec(String(params.intro || ""));
  return m ? { sp: n(m[1]), skill: n(m[2]) } : { sp: 0, skill: 0 };
}

// T142: CHỈ MỘT thư "Kho dự trữ" chưa đọc cho mỗi nhân vật. Gộp mọi thư kho CHƯA ĐỌC (bản cũ đặt
// `kind: "sp_bank_"+Date.now()` nên mỗi lần đăng nhập lại thêm một thư trùng) thành thư CŨ NHẤT, cộng
// dồn số vào `params`; thêm `addSp`/`addSkill` của lần đăng nhập này nếu có. Thư chưa có thì tạo mới
// (chỉ khi có số để báo). Trả id thư giữ lại, 0 = không có thư nào.
async function bankMailAdd(characterId, addSp, addSkill) {
  const id = n(characterId);
  if (!id) return 0;
  const extraSp = n(addSp), extraSkill = n(addSkill);
  const { rows } = await pool.query(
    `SELECT id, params FROM mail
      WHERE character_id = $1 AND params->>'kind' LIKE 'sp_bank%' AND read_at IS NULL
      ORDER BY id ASC`,
    [id]
  );
  let sumSp = extraSp, sumSkill = extraSkill;
  for (const r of rows) {
    const b = bankNums(r.params && typeof r.params === "object" ? r.params : {});
    sumSp += b.sp; sumSkill += b.skill;
  }
  if (!rows.length) {
    if (!(extraSp > 0 || extraSkill > 0)) return 0;
    return sendSystem(id, {
      title: "Kho dự trữ",
      body: "Thể lực và điểm kỹ năng tích trong kho dự trữ đã được cộng vào nhân vật.",
      attachments: [], message_type: 3, send_name: "Hệ thống", box_id: 0,
      params: {
        kind: "sp_bank", bankSp: extraSp, bankSkill: extraSkill,
        intro: "Kho dự trữ: +" + extraSp + " thể lực, +" + extraSkill + " điểm kỹ năng",
      },
      source: "system",
    });
  }
  // Giữ thư cũ nhất, xoá các bản trùng; cập nhật số đã cộng dồn để popup hiện đúng tổng.
  const keepId = n(rows[0].id);
  const keep = Object.assign({}, rows[0].params || {});
  keep.kind = "sp_bank";
  keep.bankSp = sumSp;
  keep.bankSkill = sumSkill;
  keep.intro = "Kho dự trữ: +" + sumSp + " thể lực, +" + sumSkill + " điểm kỹ năng";
  await pool.query("UPDATE mail SET params = $2 WHERE id = $1", [keepId, JSON.stringify(keep)]);
  if (rows.length > 1) {
    await pool.query("DELETE FROM mail WHERE character_id = $1 AND id = ANY($2::bigint[])",
      [id, rows.slice(1).map((r) => n(r.id))]);
  }
  return keepId;
}

// T142: định kỳ lúc Login — gộp các thư kho chưa đọc trùng nhau (không thêm số mới).
const mergeBankMails = (characterId) => bankMailAdd(characterId, 0, 0);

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
    `INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source, read_at, claimed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, ${msg.claimed ? "now()" : "NULL"}, ${msg.claimed ? "now()" : "NULL"})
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

module.exports = {
  hasUnclaimedKind, view, fetchMails, refresh, markRead, markClaimed, markClaimedByKind, sendSystem, sendNewbie,
  deleteMail, purgeReadNoReward, bankMailAdd, mergeBankMails,
};
