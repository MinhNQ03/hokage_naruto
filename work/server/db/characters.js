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

// Hình dạng RỖNG của những chỗ luôn phải có khoá (bộ đếm/đội hình): dùng khi dữ liệu cũ thiếu khoá.
// Đây là "bộ đếm mặc định hợp lệ" — không phải nội dung (món/ninja/đội hình/thư) mọc thêm.
const ARENA_SHAPE = { fight_count: 0, lineups: {}, dark_lineups: {}, cross_lineups: {}, cross_dark_lineups: {}, cross_3v3_lineups: {} };
const BOX_DRAWS_SHAPE = { 1: 0, 2: 0 };

// Nạp nhân vật ĐÃ CÓ từ Postgres. QUY TẮC (loại lỗi review T5c điểm 1): mọi TẬP HỢP khoá theo id
// (túi, nhẫn cụ, ninja tool, ninja, đội hình, bộ đếm mua, tiến trình phụ, thư…) lấy DUY NHẤT từ DB;
// makeState() chỉ còn là "khuôn rỗng" (attr mặc định + bộ đếm 0 + hàm push). Trước đây state khởi đầu
// nằm DƯỚI state DB: món/ninja đã tiêu lại hiện ra sau mỗi lần đăng nhập và ledger lệch khỏi túi.
// Từng trường và nguồn:
//   name/level/vip_lv/gold/stone/sp      → cột của characters
//   team_exp, vip_exp, điểm, icon, ...   → data.attr (thiếu khoá = giá trị tài khoản mới, là bộ đếm)
//   items / equips / heroes              → bảng character_items / character_equips / character_heroes
//   tools                                → data.tools
//   arena (đội hình + fight_count)       → data.arena, khoá thiếu = rỗng/0
//   goods2Count (lượt mua trong ngày)    → data.goods2Count, không có = chưa mua
//   boxDraws (bộ đếm pity rương)         → data.boxDraws, thiếu = 0 (lần mở đầu dùng rương free)
//   guide.step (bước hướng dẫn)          → data.guide, thiếu = 0
//   misc (fightProgress, evMails = THƯ, beasts, blacks, evKeyValues, …) → data.misc
//   server_id, user_id/user_name, online → phiên đăng nhập (index.js/state.registerOnline)
// Chats thế giới KHÔNG thuộc nhân vật: state chung theo server (server_store) — giới hạn đã biết (T5b).
// #159: chuẩn hoá kỹ năng thiên phú của MỘT state vừa nạp (xem chú thích trong applyData).
const TF_SLOTS = [11, 12];
function normalizeTfSkill(st) {
  for (const h of Object.values(st.heroes || {})) {
    const cfg = S.heroCfg[Number(h.hero_id)] || {};
    for (const s of TF_SLOTS) {
      if (!Number(cfg["skill_id_" + s])) continue;      // ninja không có ô thiên phú này
      const key = "skill_" + s + "_lv";
      if (!(Number(h[key]) > 0)) h[key] = 1;            // Lv 0 → 1; ô đã > 0 không đụng
    }
    // #172: thiên phú MẶC ĐỊNH phải có trong bản ghi (client hụt 1 dòng danh sách kỹ năng nếu thiếu
    // `sel_tf_skill` — xem state.js `tfSelected`); chuẩn hoá cùng chỗ với cấp TF ở trên.
    S.tfSelected(h);
  }
  return st;
}

// Ghi bền những bản ghi ninja mà DB còn Lv 0 (rows = dữ liệu thô vừa đọc từ character_heroes).
async function saveTfSkillDefaults(client, characterId, st, rows) {
  for (const r of rows || []) {
    const id = Number(r.hero_id);
    const h = st.heroes[id];
    if (!h) continue;
    const before = r.data || {};
    const changed = TF_SLOTS.some((s) => Number((S.heroCfg[id] || {})["skill_id_" + s]) && !(Number(before["skill_" + s + "_lv"]) > 0))
      || ((Number(h.sel_tf_skill) || 0) > 0 && Number(before.sel_tf_skill) !== Number(h.sel_tf_skill));
    if (!changed) continue;
    await client.query("UPDATE character_heroes SET data = $1 WHERE character_id = $2 AND hero_id = $3",
      [JSON.stringify(h), characterId, id]);
  }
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
  // attr phụ: chỉ gán khi DB có; thiếu khoá nghĩa là "chưa từng đổi" (bộ đếm mặc định của tài khoản
  // mới), không phải nội dung người chơi đã mất.
  if (d.attr) for (const k of ATTR_EXTRA) if (d.attr[k] !== undefined) attr[k] = d.attr[k];
  st.guide = { step: d.guide === undefined ? 0 : Number(d.guide) };
  st.arena = Object.assign({}, ARENA_SHAPE, d.arena || {});
  st.goods2Count = Object.assign({}, d.goods2Count || {});
  st.boxDraws = Object.assign({}, BOX_DRAWS_SHAPE, d.boxDraws || {});
  st.tools = Object.assign({}, d.tools || {});
  st.misc = Object.assign({}, d.misc || {});
  st.items = {};
  st.equips = {};
  st.heroes = {};
  for (const h of heroes) {
    // Tập ninja = ĐÚNG các dòng character_heroes. Dữ liệu cũ thiếu lv/exp (bản T5a đầu tiên) thì lấy
    // 1/0 — mặc định của một ninja mới, không thêm ninja nào.
    const id = Number(h.hero_id);
    st.heroes[id] = Object.assign({ hero_id: id, lv: 1, exp: 0 }, h.data || {});
  }
  // #159 (luật chủ game 2/11): kỹ năng THIÊN PHÚ (ô 11/12) mặc định Lv 1. Bản ghi cũ Lv 0 được nâng
  // ngay tại đây — MỘT chỗ chuẩn hoá lúc nạp nhân vật, không cần migration; ô đã > 0 giữ nguyên, ninja
  // không có thiên phú ở ô đó giữ 0. getOrCreate ghi lại bền các bản ghi vừa đổi.
  normalizeTfSkill(st);
  // `beast` = SỐ vĩ thú đã mở của ninja (Hero.js:22 "现有几尾兽"): ô đội hình Đấu trường/Liên server vẽ
  // chữ Nhất..Cửu từ trường này (PkFoeDetial.js:49-54) khi ninja chưa có Bát Môn. Nguồn: misc.beasts.
  // Chỉ gán khi đã mở ≥ 1, không thêm trường cho ninja chưa mở — giữ bản ghi khớp DB.
  const beastsBy = (st.misc && st.misc.beasts) || {};
  for (const id of Object.keys(st.heroes)) { const n = (beastsBy[id] || []).length; if (n) st.heroes[id].beast = n; }
  for (const it of items) st.items[Number(it.item_id)] = Number(it.amount);
  for (const eq of equips) st.equips[Number(eq.equip_id)] = Number(eq.amount);
  // J128: `attr.avatar_frame_ids` là DẪN XUẤT của túi (khung 801..811 có amount > 0) — tính lại
  // sau khi nạp items từ DB, không lưu thành cột/trường riêng.
  S.syncFrameIds(st);
  st.player.id = Number(row.id);
  st.player.create_time = Math.floor(new Date(row.created_at).getTime() / 1000);
  st.player.last_signin_time = Math.floor(new Date(row.last_seen_at || row.created_at).getTime() / 1000);
  return st;
}

// Tên hiển thị duy nhất theo server: danh bạ nằm ở server/name_index.js (handler đổi tên chạy đồng bộ).
// Ở đây chỉ bảo đảm danh bạ đã nạp (một lần cho mỗi server) trước khi nhân vật vào game.
const NAME_INDEX = require("../name_index");

async function getOrCreate(accountId, serverId, username) {
  // Nạp danh bạ tên TRƯỚC khi giữ một kết nối của pool. ensureLoaded cũng cần một kết nối: gọi nó
  // trong lúc đang giữ client (bản cũ) thì 20 lượt đăng nhập đồng thời giữ hết pool và cùng chờ
  // ensureLoaded → treo cả mock (đo được ở T5c: 2508 lượt ghi xếp hàng, Postgres rảnh, không ai lỗi).
  await NAME_INDEX.ensureLoaded(serverId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT * FROM characters WHERE account_id = $1 AND server_id = $2 FOR UPDATE",
      [accountId, serverId]
    );
    if (rows.length) {
      // T52: 3 query tuần tự trên CÙNG một client (Promise.all trên một client gây cảnh báo pg).
      const heroes = await client.query("SELECT hero_id, data FROM character_heroes WHERE character_id = $1", [rows[0].id]);
      const items = await client.query("SELECT item_id, amount FROM character_items WHERE character_id = $1", [rows[0].id]);
      const equips = await client.query("SELECT equip_id, amount FROM character_equips WHERE character_id = $1", [rows[0].id]);
      // T12u: Login là lúc nhân vật CÓ socket ⇒ đặt `online_at` ngay trong transaction đang giữ
      // `FOR UPDATE` trên dòng characters. Web admin đọc cột này để quyết định ghi thẳng hay xếp hàng
      // (admin/lib/online.js); khoá dòng làm hai bên xếp hàng đúng thứ tự, nên admin không ghi thẳng
      // khi game đang nạp state và game không ghi đè thay đổi của admin.
      await client.query("UPDATE characters SET last_seen_at = now(), online_at = now() WHERE id = $1", [rows[0].id]);
      await client.query("COMMIT");
      const st = buildState(accountId, username);
      applyData(st, rows[0], heroes.rows, items.rows, equips.rows);
      // #159: bản ghi cũ Lv 0 vừa được nâng Lv 1 lúc nạp — ghi lại bền ngay (không cần migration).
      await saveTfSkillDefaults(client, rows[0].id, st, heroes.rows);
      st.server_id = serverId;
      return { created: false, state: st };
    }
    const st = buildState(accountId, username);
    const ser = serialize(st);
    const ins = await client.query(
      // `online_at` ngay từ dòng đầu tiên: nhân vật mới cũng đang có socket, không có khe hở để admin
      // ghi thẳng vào state mà game sắp ghi đè.
      `INSERT INTO characters (account_id, server_id, name, level, vip_lv, gold, stone, sp, data, online_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now()) RETURNING id`,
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

// Character id for (account, server) without loading it: Login uses it to wait for that character's
// queued writes before reading the row (see persist.idleFor).
async function findId(accountId, serverId) {
  const r = await pool.query("SELECT id FROM characters WHERE account_id = $1 AND server_id = $2", [accountId, serverId]);
  return r.rows.length ? Number(r.rows[0].id) : 0;
}

// T65: nạp ĐỌC-CHỈ nhiều nhân vật theo id (cùng applyData như Login; không khoá, không đặt online_at, không ghi).
// Dùng để dựng thẻ đội thủ lúc khởi động; trả mảng state (không đăng ký online, caller bỏ đi ngay sau khi dùng).
async function loadManyReadOnly(ids) {
  const list = (ids || []).map(Number).filter(Boolean);
  if (!list.length) return [];
  const chars = (await pool.query("SELECT * FROM characters WHERE id = ANY($1::bigint[])", [list])).rows;
  const hrows = (await pool.query("SELECT character_id, hero_id, data FROM character_heroes WHERE character_id = ANY($1::bigint[])", [list])).rows;
  const by = {};
  for (const h of hrows) (by[h.character_id] = by[h.character_id] || []).push(h);
  return chars.map((row) => {
    const st = applyData(buildState(row.account_id, ""), row, by[row.id] || [], [], []);
    st.server_id = Number(row.server_id) || 1;
    return st;
  });
}

// J448i: dựng state CHỈ ĐỌC từ bản chụp {row, heroes} (bots/snap_extract.py trích từ bản sao lưu ngày) —
// cùng cách loadManyReadOnly dựng từ DB, để bot chép đúng trạng thái người thật ở ngày D của họ.
function fromSnapshot(snap) {
  const row = (snap && snap.row) || {};
  const st = applyData(buildState(row.account_id, ""), row, (snap && snap.heroes) || [], (snap && snap.items) || [], []);   // J448k11: + vật phẩm (duyên)
  st.server_id = Number(row.server_id) || 1;
  return st;
}

module.exports = { loadManyReadOnly, fromSnapshot, getOrCreate, findId, serialize, applyData, ATTR_EXTRA };
