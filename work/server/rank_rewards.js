// J159 — QUÀ XẾP HẠNG của 8 chế độ (+ J290: BXH Nạp theo kỳ), admin sửa được (bảng `server_state` server_id 0, name 'rankRewards').
//
// Người dùng 12/11: quà hạng đang lấy cứng từ ConfigData (`*_rank_box` → `box_id` → `box_drop`), admin
// không có trang nào sửa. KHÔNG sửa `box_drop`: nhiều chế độ dùng CHUNG một hộp (80001 = Đấu trường
// hạng 1 VÀ Guild chiến hạng 1; 81951 = LSV 1vs1 VÀ Boss LSV), nên ghi đè theo (chế độ, mốc hạng).
//
// Hình dạng dữ liệu (cùng chỗ với wallet.js / zzz_ui_config.js STATE_NAME/readCfg):
//   {"<mode>": [{rank_start, rank_end[, level], items:[{type,item_id,amount}]} | {rank_start, rank_end, point}]}
//  · items  = quà thay cho CỘT rương của chế độ (`type` theo bảng BOXDROPTYPE, y như `box_drop`);
//  · point  = thay cho cột điểm (bảng thưởng ĐIỂM như `arenateam_rank_box`, `cs_arenateam_rank_box`);
//  · chế độ KHÔNG có khoá ⇒ y như cũ (ConfigData) — NULL = đi đường cũ, không phải "không thưởng".
//
// Mọi đường trao quà hạng gọi `rewardFor()` TRƯỚC: side_effects (Đấu trường, Lôi Đài), limited_arena
// (Đấu trường cấm chọn), cross_arena (LSV 1vs1 rương + LSV 7vs7 điểm), cs_boss (Boss liên server).
// Guild chiến + Guild chiến liên server: bảng `war_rank_box` / `cs_group_fight_season_rank_box` có
// trong ConfigData nhưng KHÔNG có đường trao quà nào ở server mock (cross_arena.status còn trả
// "Bang chiến liên server chưa mở") ⇒ hai chế độ đó hiện chỉ hiện/sửa được trong admin, chưa nối
// vào đường trao (xem báo cáo "chưa xác định").
const { pool } = require("./db/config");
const S = require("./state");

const STATE_SERVER = 0;
const STATE_NAME = "rankRewards";

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Bảng số hiệu thưởng của client: `box_drop` là BOXDROPTYPE (state.js grant), còn attachments của thư
// được trao bằng ActiveItem (zz_events.js ReadMessage → S.giveRewards(items, "active")). Admin chọn
// quà theo ĐÚNG bảng của rương (BOXDROPTYPE) nên khi đi đường thư phải đổi số hiệu — chỉ 3 loại quà
// trang sửa được (Vàng / Kim cương / Vật phẩm) nên bảng đổi rất nhỏ.
// T221: thêm Xu đấu trường (box 9 → active 6) và Xu Kage (box 11 → active 7), thể lực box 10 → active 5
// (trước ghi 8 = điểm ninja — sai bảng, state.js:734-741). Thiếu 9 ⇒ thư đi active 9 = điểm BANG.
// J290: thêm bí kíp (BOXDROPTYPE 13 = equip/ninja_tool) → ActiveItem 12 (NinjaTool) cho quà hạng BXH Nạp.
const MAIL_TYPE = { 4: 3, 5: 4, 9: 6, 10: 5, 11: 7, 1: 1, 2: 2, 13: 12 };

// Các chế độ. `col` = cột thật sự được TRAO trong bảng nguồn; `levels` = bảng tách theo cấp
// (`cs_arena_rank_box` / `cs_world_boss_rank_box` có cột `level`), `pointTable` = bảng thưởng ĐIỂM
// cùng chế độ (Lôi Đài tích luỹ Xu Kage theo hạng).
const MODES = [
  {
    key: "arena", label: "Đấu trường", table: "arena_rank_box", kind: "box",
    cols: ["box_id"], grant: "work/server/side_effects.js:355-358 (arenaRankBox → box_id) + thư loại 2 sendArenaMail",
    screen: "work/client/src/modules/pk/PkExplain.js:23-26 (Config.pkReward → Config.box_drop[box_id])",
  },
  {
    key: "dark_arena", label: "Lôi đài", table: "arena_rank_box", kind: "box",
    cols: ["box_id2"], pointTable: "arenateam_rank_box",
    grant: "work/server/side_effects.js:388-401 (pendingDarkMail → box_id2) + thư loại 15 sendDarkMail",
    screen: "work/server/dark_arena.js:120-129 (point/giờ, màn CrossShadowView in hour_point)",
  },
  {
    key: "limited_arena", label: "Đấu trường cấm chọn", table: "arena_rank_box", kind: "items",
    cols: ["box_id"], note: "quà ngày tính theo tỉ lệ kim cương của rương Đấu trường (box_id)",
    grant: "work/server/limited_arena.js:678-687 rankReward + dailyMail:694-712 (thư attachments)",
    screen: "work/client/src/modules/pk/PkExplain.js (màn thưởng hạng Đấu trường dùng chung)",
  },
  {
    // J340 (người dùng 19/11): thư 1vs1 20:00 CHỈ Hoa Hồng (item 10120) — số = dòng 10120 trong
    // `box_drop` của rương `cs_arena_rank_box` theo (hạng, dải cấp). Ghi đè ở đây thay cho thư.
    key: "cross_1v1", label: "Liên server 1vs1 (thư 20:00)", table: "cs_arena_rank_box", kind: "items",
    cols: [], levels: true,
    grant: "work/server/cross_arena.js mailJob('1v1') → pendingMails + due (thư loại 18, toàn Hoa Hồng)",
    screen: "work/client/src/mainCtrl/RuleText.js CS_PkExplain_rule điều 6 (cs1_flower_table)",
  },
  {
    // J340: thư 7vs7 22:00 = Chìa bạc 10420 + Duel Coin LSV (type 14). Giữ NGUYÊN `cross_7v7` bên dưới
    // cho Xu theo GIỜ (cross_arena.js:538 hourRate đọc) — hai khoá riêng, không giẫm nhau.
    key: "cross_7v7_mail", label: "Liên server 7vs7 (thư 22:00)", table: null, kind: "items", cols: [],
    grant: "work/server/cross_arena.js mailJob('7v7') → pendingMails + due (thư loại 16 = Chìa bạc + Duel Coin)",
    screen: "work/client/src/mainCtrl/RuleText.js CS_ShadowExplain_rule điều 12 (cs7_key_table/cs7_coin_table)",
    note: "Quà THƯ 22:00 (top 200). Xu theo giờ vẫn sửa ở chế độ “Liên server 7vs7”.",
  },
  {
    key: "cross_7v7", label: "Liên server 7vs7 (Xu theo giờ)", table: "cs_arenateam_rank_box", kind: "point",
    cols: ["point"],
    grant: "work/server/cross_arena.js rateRows/hourRate + claimPoint (J304: tích luỹ theo GIỜ, điểm Bóng Tối LSV)",
    screen: "work/client/src/modules/crossShadow/CrossShadowView.js:304 (hour_point)",
  },
  {
    key: "cs_boss", label: "Boss liên server", table: "cs_world_boss_rank_box", kind: "box",
    cols: ["box_id"], levels: true,
    grant: "work/server/cs_boss.js:330-338 rankBox + dailyMail:339-372 (thư box_id)",
    screen: "work/server/cs_boss.js:339 (CrossBossExplain.js chỉ có chữ luật)",
  },
  {
    // J290 (người dùng 17/11): quà hạng BXH NẠP theo KỲ (1..10). Khung/avatar hạng 1–3 gắn trong code
    // (ảnh LbReward, thu hồi khi rớt hạng); các món Mật Quyển/chìa khóa/bí kíp dưới đây sửa được.
    key: "lb_nap", label: "BXH Nạp (quà theo kỳ)", table: null, kind: "items", cols: [],
    grant: "work/server/lb_reward.js settleServer (thư quà mỗi kỳ, attachments ActiveItem)",
    screen: "work/client/src/modules/rank/LeaderboardView.js (tab Nạp — chữ giải thích do server gửi)",
    note: "Quà hạng NẠP TRONG KỲ; hạng 1 khung 901 + avatar 9004, hạng 2–3 khung 903 (code giữ/thu hồi theo hạng). Không sửa được ở đây: khung/avatar.",
  },
  {
    // J360: quà hạng BXH LỰC CHIẾN theo kỳ (top 1–10). Khung/avatar hạng 1 vẫn giữ trong code.
    key: "lb_power", label: "BXH Lực chiến (quà theo kỳ)", table: null, kind: "items", cols: [],
    grant: "work/server/lb_reward.js settleServer (thư quà mỗi kỳ, attachments ActiveItem)",
    screen: "work/client/src/modules/rank/LeaderboardView.js (tab Lực chiến)",
    note: "Quà hạng LỰC CHIẾN lúc chốt kỳ (ảnh chụp BXH hiện tại); hạng 1 thêm avatar động + khung 902 (code giữ/thu hồi). Không sửa được ở đây: khung/avatar.",
  },
  {
    // J366: Đua Tuyết (Lễ Hội Tuyết Trắng) — quà hạng 1..10 mỗi tuần, điểm = số lượt quay vòng Giáng sinh.
    key: "xmas_race", label: "Đua Tuyết (Lễ Hội, theo tuần)", table: null, kind: "items", cols: [],
    grant: "work/server/xmas_race.js settleServer (thư quà mỗi tuần, attachments ActiveItem)",
    screen: "work/client/src/modules/xmas/XmasHub.js (tab ĐUA TUYẾT)",
    note: "Quà hạng 1–10 mỗi tuần Đua Tuyết. Hạng 1–3 còn khung động 904 VĨNH VIỄN (code trao, không sửa ở đây).",
  },
  {
    key: "guild_war", label: "Guild chiến", table: "war_rank_box", kind: "box", active: false, note: "Server chưa kết toán quà hạng chế độ này — chưa sửa được",
    cols: ["box_id"],
    grant: "chưa xác định — server mock không có đường trao quà hạng Guild chiến",
    screen: "chưa xác định",
  },
  {
    key: "cs_guild_war", label: "Guild chiến liên server", table: "cs_group_fight_season_rank_box", kind: "box", active: false, note: "Server chưa kết toán quà hạng chế độ này — chưa sửa được",
    cols: ["box_id"],
    grant: "chưa xác định — cross_arena.js:359-377 còn trả 'Bang chiến liên server chưa mở'",
    screen: "chưa xác định",
  },
];
const BY_KEY = {};
for (const m of MODES) BY_KEY[m.key] = m;

const modeOf = (key) => BY_KEY[String(key)] || null;
const cfgTable = (name) => (S.CONFIG && S.CONFIG[name]) || [];

// Dòng `box_drop` → danh sách quà {type,item_id,amount} (đúng hình dạng admin sửa).
function boxItems(boxId) {
  const id = n(boxId);
  if (!id) return [];
  return cfgTable("box_drop")
    .filter((r) => n(r.box_id) === id)
    .map((r) => ({ type: n(r.type), item_id: n(r.item_id), amount: n(r.amount) || 1 }));
}

function rowOf(m) {
  return {
    rank_start: n(m && m.rank_start), rank_end: n(m && m.rank_end),
    level: n(m && m.level),
    point: m && m.point !== undefined && m.point !== null ? n(m.point) : null,
    items: Array.isArray(m && m.items)
      ? m.items.map((r) => ({ type: n(r && r.type), item_id: n(r && r.item_id), amount: n(r && r.amount) }))
        .filter((r) => r.amount > 0)
      : [],
  };
}

// Chuẩn hoá dữ liệu DB/console: chế độ lạ bỏ, mốc sai bỏ, mảng rỗng ⇒ bỏ khoá (về mặc định).
function sanitize(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const m of MODES) {
    const list = Array.isArray(src[m.key]) ? src[m.key] : null;
    if (!list) continue;
    const rows = list.map(rowOf).filter((r) => r.rank_start > 0 && r.rank_end >= r.rank_start && (r.items.length || r.point !== null));
    if (rows.length) out[m.key] = rows;
  }
  return out;
}

let cache = null;
let cacheAt = 0;
let loading = null;

async function readCfg() {
  const { rows } = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2",
    [STATE_SERVER, STATE_NAME]);
  return sanitize(rows[0] && rows[0].data);
}

// Cache 5 s như wallet.loadCfg; admin lưu xong NOTIFY ⇒ admin_notify gọi load(true).
function load(force) {
  const now = Date.now();
  if (!force && cache && now - cacheAt < 5000) return Promise.resolve(cache);
  if (loading) return loading;
  loading = readCfg()
    .then((d) => { cache = d; cacheAt = Date.now(); loading = null; return d; })
    .catch((e) => { loading = null; throw e; });
  return loading;
}
function cfgNow() { return cache || {}; }

// ---------------------------------------------------------------- đọc cho đường trao quà
// Mốc hạng khớp: `level` của dòng = 0 ⇒ áp cho MỌI cấp (bảng cs_* tách theo cấp).
function rowFor(mode, rank, opt) {
  const m = modeOf(mode);
  if (!m) return null;
  const rows = cfgNow()[m.key];
  if (!Array.isArray(rows) || !rows.length) return null;
  const r = n(rank);
  if (!(r > 0)) return null;
  const lv = opt && opt.level !== undefined && opt.level !== null ? n(opt.level) : null;
  const hit = rows.find((x) => r >= x.rank_start && r <= x.rank_end && (!x.level || lv === null || x.level === lv));
  return hit || null;
}

// items (mảng) | point (số) | null (= đi đường cũ, y như ConfigData).
function rewardFor(mode, rank, opt) {
  const hit = rowFor(mode, rank, opt);
  if (!hit) return null;
  if (hit.items && hit.items.length) return hit.items.map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount }));
  if (hit.point !== null) return hit.point;
  return null;
}

// Quà của dòng ghi đè, đổi sang số hiệu ActiveItem để đi đường `attachments` của thư — ReadMessage
// (zz_events.js:406-430) trao bằng S.giveRewards(items, "active"), KHÔNG phải BOXDROPTYPE.
function mailItems(list) {
  return (Array.isArray(list) ? list : []).map((r) => ({
    type: MAIL_TYPE[n(r.type)] !== undefined ? MAIL_TYPE[n(r.type)] : n(r.type),
    item_id: n(r.item_id), amount: n(r.amount),
  })).filter((r) => r.amount > 0);
}

// Tên + dạng của từng chế độ cho console/client.
function modes() {
  return MODES.map((m) => ({
    key: m.key, label: m.label, table: m.table, kind: m.kind, cols: m.cols.slice(),
    levels: !!m.levels, point_table: m.pointTable || null, note: m.note || "", active: m.active !== false,
    grant: m.grant, screen: m.screen,
  }));
}

// Mốc hạng + quà ĐANG trao theo ConfigData (để admin thấy trước khi sửa).
// Bảng tách cấp: mỗi cấp một bộ dòng (dòng có `level`). Bảng điểm: dòng có `point`.
// Quà hạng MẶC ĐỊNH của BXH Nạp (người dùng chốt 17/11: "top 1 khung+avatar, top 2–3 khung, top 10 mật
// quyển/bí kíp giảm dần"). Người dùng sửa được trong admin → lưu vào server_state đè bảng này.
// Số hiệu quà = BOXDROPTYPE (admin sửa theo bảng đó; `mailItems` đổi sang ActiveItem khi gửi thư).
const NAP_DEFAULTS = [
  { rank_start: 1, rank_end: 1, level: 0, point: null, items: [
    { type: 1, item_id: 10040, amount: 40 },   // Mật Quyển Ngày Lễ
    { type: 1, item_id: 10430, amount: 150 },   // Chìa khóa vàng
    { type: 5, item_id: 0, amount: 50000 },   // Kim cương
    { type: 13, item_id: 100201, amount: 1 },  // Bí kíp: Băng đô huyền thoại
  ] },
  { rank_start: 2, rank_end: 2, level: 0, point: null, items: [
    { type: 1, item_id: 10040, amount: 28 },   // Mật Quyển Ngày Lễ
    { type: 1, item_id: 10430, amount: 110 },   // Chìa khóa vàng
    { type: 5, item_id: 0, amount: 35000 },   // Kim cương
    { type: 13, item_id: 100201, amount: 1 },  // Bí kíp: Băng đô huyền thoại
  ] },
  { rank_start: 3, rank_end: 3, level: 0, point: null, items: [
    { type: 1, item_id: 10040, amount: 20 },   // Mật Quyển Ngày Lễ
    { type: 1, item_id: 10430, amount: 80 },   // Chìa khóa vàng
    { type: 5, item_id: 0, amount: 25000 },   // Kim cương
  ] },
  { rank_start: 4, rank_end: 4, level: 0, point: null, items: [
    { type: 1, item_id: 10040, amount: 14 },   // Mật Quyển Ngày Lễ
    { type: 1, item_id: 10430, amount: 55 },   // Chìa khóa vàng
    { type: 5, item_id: 0, amount: 15000 },   // Kim cương
  ] },
  { rank_start: 5, rank_end: 5, level: 0, point: null, items: [
    { type: 1, item_id: 10040, amount: 10 },   // Mật Quyển Ngày Lễ
    { type: 1, item_id: 10430, amount: 40 },   // Chìa khóa vàng
    { type: 5, item_id: 0, amount: 10000 },   // Kim cương
  ] },
  { rank_start: 6, rank_end: 7, level: 0, point: null, items: [
    { type: 1, item_id: 10040, amount: 6 },   // Mật Quyển Ngày Lễ
    { type: 1, item_id: 10430, amount: 25 },   // Chìa khóa vàng
    { type: 5, item_id: 0, amount: 6000 },   // Kim cương
  ] },
  { rank_start: 8, rank_end: 10, level: 0, point: null, items: [
    { type: 1, item_id: 10040, amount: 4 },   // Mật Quyển Ngày Lễ
    { type: 1, item_id: 10430, amount: 15 },   // Chìa khóa vàng
    { type: 5, item_id: 0, amount: 3000 },   // Kim cương
  ] },
];

// J360: quà hạng BXH LỰC CHIẾN theo kỳ (thứ tự: Chìa khóa vàng, Mật Quyển, Kim cương).
const POWER_DEFAULTS = [
  { rank_start: 1, rank_end: 1, level: 0, point: null, items: [
    { type: 1, item_id: 10430, amount: 80 },
    { type: 1, item_id: 10040, amount: 15 },
    { type: 5, item_id: 0, amount: 30000 },
  ] },
  { rank_start: 2, rank_end: 2, level: 0, point: null, items: [
    { type: 1, item_id: 10430, amount: 60 },
    { type: 1, item_id: 10040, amount: 10 },
    { type: 5, item_id: 0, amount: 20000 },
  ] },
  { rank_start: 3, rank_end: 3, level: 0, point: null, items: [
    { type: 1, item_id: 10430, amount: 45 },
    { type: 1, item_id: 10040, amount: 7 },
    { type: 5, item_id: 0, amount: 15000 },
  ] },
  { rank_start: 4, rank_end: 5, level: 0, point: null, items: [
    { type: 1, item_id: 10430, amount: 30 },
    { type: 1, item_id: 10040, amount: 5 },
    { type: 5, item_id: 0, amount: 10000 },
  ] },
  { rank_start: 6, rank_end: 10, level: 0, point: null, items: [
    { type: 1, item_id: 10430, amount: 20 },
    { type: 1, item_id: 10040, amount: 3 },
    { type: 5, item_id: 0, amount: 5000 },
  ] },
];

// J366: quà hạng Đua Tuyết (KC / Chìa vàng 10430 / Mật Quyển 10040). Số hiệu = BOXDROPTYPE (KC = 5).
const XMAS_RACE_DEFAULTS = [
  { rank_start: 1, rank_end: 1, level: 0, point: null, items: [{ type: 5, item_id: 0, amount: 8000 }, { type: 1, item_id: 10430, amount: 40 }, { type: 1, item_id: 10040, amount: 10 }] },
  { rank_start: 2, rank_end: 2, level: 0, point: null, items: [{ type: 5, item_id: 0, amount: 5000 }, { type: 1, item_id: 10430, amount: 30 }, { type: 1, item_id: 10040, amount: 7 }] },
  { rank_start: 3, rank_end: 3, level: 0, point: null, items: [{ type: 5, item_id: 0, amount: 3000 }, { type: 1, item_id: 10430, amount: 20 }, { type: 1, item_id: 10040, amount: 5 }] },
  { rank_start: 4, rank_end: 5, level: 0, point: null, items: [{ type: 5, item_id: 0, amount: 2000 }, { type: 1, item_id: 10430, amount: 12 }, { type: 1, item_id: 10040, amount: 3 }] },
  { rank_start: 6, rank_end: 10, level: 0, point: null, items: [{ type: 5, item_id: 0, amount: 1000 }, { type: 1, item_id: 10430, amount: 8 }, { type: 1, item_id: 10040, amount: 2 }] },
];

function defaults(mode) {
  const m = modeOf(mode);
  if (!m) return [];
  if (m.key === "lb_nap") return NAP_DEFAULTS.map((r) => rowOf(r));
  if (m.key === "lb_power") return POWER_DEFAULTS.map((r) => rowOf(r));
  if (m.key === "xmas_race") return XMAS_RACE_DEFAULTS.map((r) => rowOf(r));
  if (m.key === "cross_7v7") {   // J311: bảng gốc điều 13 CS_ShadowExplain_rule, một nguồn với hourRate
    return require("./cross_arena").HOUR_POINT_7V7.map((t) => ({ rank_start: t[0], rank_end: t[1], level: 0, point: t[2], items: [] }));
  }
  if (m.key === "cross_1v1") return require("./cross_arena").defaultRows1v1();   // J340/J326: một nguồn với thư đang trao (Hoa Hồng)
  if (m.key === "cross_7v7_mail") return require("./cross_arena").defaultRows7v7Mail();   // J340: một nguồn với REWARD_7V7
  if (m.key === "cs_boss") return require("./cs_boss").defaultRows();
  if (m.kind === "point") {
    return cfgTable(m.table)
      .map((r) => ({ rank_start: n(r.rank_start), rank_end: n(r.rank_end), level: n(r.level), point: n(r.point), items: [] }))
      .filter((r) => r.rank_start > 0);
  }
  if (m.key === "limited_arena") {
    // Quà ngày Đấu trường cấm chọn do chính module tính (tỉ lệ kim cương của rương Đấu trường) —
    // lấy hàm đó làm mặc định, không chép lại luật.
    const LA = require("./limited_arena");
    return cfgTable(m.table)
      .map((r) => ({ rank_start: n(r.rank_start), rank_end: n(r.rank_end), level: 0, point: null, items: LA.rankReward(n(r.rank_start)) || [] }))
      .filter((r) => r.rank_start > 0);
  }
  const table = cfgTable(m.table);
  const out = [];
  for (const r of table) {
    const boxId = n(r[m.cols[0]]);
    if (!boxId) continue;
    out.push({ rank_start: n(r.rank_start), rank_end: n(r.rank_end), level: n(r.level), point: null, items: boxItems(boxId), box_id: boxId });
  }
  return out.filter((r) => r.rank_start > 0);
}

// Dữ liệu cho client: mỗi chế độ là danh sách mốc hạng có quà (`items`) hoặc `point` — client tự cấp
// box_id ảo và sửa bảng Config mà màn thưởng đọc (xem Config.applyRankRewardOverride).
function forClient() {
  const modesOut = {};
  for (const m of MODES) {
    const rows = cfgNow()[m.key];
    if (!Array.isArray(rows) || !rows.length) continue;
    modesOut[m.key] = rows.map((r) => ({
      rank_start: r.rank_start, rank_end: r.rank_end, level: r.level || 0,
      items: (r.items || []).map((x) => ({ type: x.type, item_id: x.item_id, amount: x.amount })),
      point: r.point,
    }));
  }
  return { modes: modesOut };
}

function clear() { cache = null; cacheAt = 0; }

module.exports = {
  STATE_SERVER, STATE_NAME, MODES, modes, defaults, rewardFor, mailItems, boxItems,
  load, cfgNow, readCfg, sanitize, forClient, clear,
};
