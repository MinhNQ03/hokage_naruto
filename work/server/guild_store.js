// Bang hội — state CHUNG của MỘT SERVER (T11d, bug #80-#86).
//
// Vì sao ở đây: danh sách bang, thành viên, đơn xin vào, quỹ/exp bang, tài nguyên bang, trạng thái bang
// chiến là thứ MỌI người chơi cùng server nhìn thấy giống nhau. Nó không phải state của một nhân vật
// (không nằm trong `characters`) và cũng KHÔNG được là biến module (`isolation_audit` chặn: biến module
// làm dữ liệu server này lẫn sang server khác). Vì vậy kho nằm ở `server_store` (khoá theo server_id)
// và được LƯU vào Postgres bảng `server_state` (name='guild', migration 008) — restart mock vẫn còn bang.
//
// Hai tầng:
//   · state CHUNG server  → trong kho này (bag().guilds)
//   · state theo NHÂN VẬT → `S.misc.guild` (cống hiến, lượt quyên góp + lượt lễ bái trong ngày). Lượt
//     trong ngày reset ở MỘT chỗ: side_effects.resetDayCounters (mốc 05:00), không tự đếm ngày ở đây.
//
// Handler (handlers/zz_guild.js) giữ LUẬT + câu lỗi; module này giữ dữ liệu và các phép đổi state.
// #142: đồng hồ server là giờ VN (VPS chạy UTC) — pin TZ trước mọi phép đọc giờ.
require("./vn_time");
const S = require("./state");
const { forServer } = require("./server_store");
const { E } = require("./errors");
const TUNE = require("./tunables");
const db = require("./db/config");

const NOW = () => Math.floor(Date.now() / 1000);
// Khoá trong server_store của tiến trình (KHÔNG phải tên bản ghi trong DB): tránh trùng `s.guild` mà
// handlers/z_seed_guild.js cũ dùng cho quỹ/exp bang (đã chuyển vào đây ở #85).
const KEY = "guilds";
// Tên kho trong bảng Postgres `server_state` (migration 008).
const NAME = "guild";

// Vai trò đúng bảng của client (UnionConst.js:19-22).
const ROLE = { BOSS: 1, ELDER: 2, DARK: 3, NORMAL: 4 };
// Kiểu gia nhập (UnionConst.js:26-28): 1 = cần duyệt, 2 = vào ngay, 3 = không cho vào.
const JOIN = { CONFIRM: 1, FREE: 2, CLOSED: 3 };
// Loại nhật ký bang (UnionConst.js:36-45) — client ghép câu từ `msg_type` + `params`.
const LOG = {
  JOIN_GROUP: 1, APPLY: 2, APPLY_SUCCESS: 3, ROLE_CHANGE: 4, EXIT_BY_SELF: 5, EXIT_BY_OTHER: 6,
  CHANGE_NOTICE: 7, CHANGE_MIN_LV: 8, CHANGE_JOIN_TYPE: 9, TRANSFER: 10,
};

// Số thành viên tối đa: KHÔNG có trong ConfigData/client (bang_hoi.md mục 1 — client chỉ hiện
// `group.capacity` do máy chủ trả). Chọn 50 cho bản test và ghi rõ nguồn gốc ở báo cáo.
const CAPACITY = 50;
// Tên bang tối đa 8 ký tự: client đặt maxLength = Cache.maxUnionNameLength (Cache.js:186,
// CreateUnionView.js:27), server phải chặn cùng con số.
const NAME_MAX = 15; // = Cache.maxUnionNameLength bản vn (Cache.js:215)
// Bang hội mở ở cấp đội GROUP_OPEN_LV (MainScene.js:2460, ShopNinja.js:371); giá tạo bang
// CREATE_GROUP_STONE (CreateUnionView.js:49,91) — đọc từ global_var, không ghi cứng.
const OPEN_LV = () => Number(S.GV.GROUP_OPEN_LV) || 30;
const CREATE_STONE = () => Number(S.GV.CREATE_GROUP_STONE) || 1000;
// Cấp tối thiểu để vào bang: client cho chọn 30..99 (SetUnionView.js:112-127).
const MIN_LV = { MIN: 30, MAX: 99, DEFAULT: 30 };

// ---------------------------------------------------------------------------------------------
// "Phát triển bang" (GuildGrowthView trong UnionView.js:667-734). Các số này KHÔNG có trong
// ConfigData (bang_hoi.md mục 7: config không có bảng bang) — giữ nguyên bộ số mock đã dùng ở
// handlers/z_seed_guild.js, nay state chuyển sang kho chung của server.
// ---------------------------------------------------------------------------------------------
const MAX_LEVEL = 10;
const START_FUND = 5000;
const expRequired = (lv) => (Number(lv) >= MAX_LEVEL ? 0 : 1000 * Number(lv));
// 16/11: phí theo cấp bang — cấp ≥ 7 dùng tunable guild.donate_<field>_cost_lv<cấp>, dưới 7 dùng phí gốc.
function donateCost(kind, g) {
  const d = DONATIONS[kind];
  const lv = Math.min(MAX_LEVEL, Number(g && g.level) || 1);
  if (d && lv >= 7) {
    const v = TUNE.get("guild.donate_" + (kind === "gold" ? "gold" : "stone") + "_cost_lv" + lv);
    if (Number(v) >= 0) return Number(v);
  }
  return d ? d.cost : 0;
}
const DONATIONS = {
  // J155: `cost` và `limit` là tunable (mặc định = đúng số cũ 100000/5 và 100/3), đọc MỖI LẦN dùng
  // để đổi ở console admin áp ngay. exp/fund/contribution giữ nguyên như code cũ.
  gold: {
    field: "gold", exp: 100, fund: 100, contribution: 10,
    get cost() { return TUNE.get("guild.donate_gold_cost"); },
    get limit() { return TUNE.get("guild.donate_gold_limit"); },
  },
  diamond: {
    field: "stone", exp: 500, fund: 500, contribution: 50,
    get cost() { return TUNE.get("guild.donate_stone_cost"); },
    get limit() { return TUNE.get("guild.donate_stone_limit"); },
  },
};
const SKILLS = [
  { key: "hp", name: "Sinh lực" },
  { key: "attack", name: "Công" },
  { key: "defense", name: "Thủ" },
];
const skillCap = (g) => Number(g.level) * 2;
const skillCost = (lv) => 500 * (Number(lv) + 1);
const blankSkills = () => SKILLS.map((s) => ({ key: s.key, name: s.name, level: 0 }));

// ---------------------------------------------------------------------------------------------
// Khung dữ liệu + nạp/lưu Postgres
// ---------------------------------------------------------------------------------------------
function blank() {
  return { seq: 1, guilds: {}, war_match_day: "", war_mail: [] };
}
function blankGuild(id) {
  return {
    id: Number(id) || 0, name: "", icon: 0, notice: "", join_type: JOIN.CONFIRM, min_lv: MIN_LV.DEFAULT,
    capacity: CAPACITY, level: 1, exp: 0, fund: START_FUND, skills: blankSkills(),
    resources: 0, war_status: 0, war_at: 0,
    win_count: 0, lost_count: 0,
    last_opponent: "", last_point: 0, last_is_win: 0, last_opponent_icon: 0, last_opponent_point: 0,
    created_time: NOW(), members: {}, applies: {}, logs: [], pendingGold: {}, hires: {},
  };
}
// Một kho đọc từ DB có thể thiếu khoá (dữ liệu cũ / bản ghi do tay sửa): điền khung rỗng cho đúng
// khoá đó. KHÔNG dựng bang giả: `guilds` rỗng nghĩa là server chưa có bang nào.
function normalize(data) {
  const out = blank();
  if (!data || typeof data !== "object") return out;
  out.seq = Math.max(1, Number(data.seq) || 1);
  out.war_match_day = Number(data.war_match_day) || 0;
  out.war_mail = Array.isArray(data.war_mail) ? data.war_mail : [];
  const guilds = data.guilds && typeof data.guilds === "object" ? data.guilds : {};
  for (const [key, g] of Object.entries(guilds)) {
    const id = Number(key) || Number(g && g.id) || 0;
    if (!id || !g || typeof g !== "object" || !g.name) continue;
    const row = Object.assign(blankGuild(id), g);
    row.members = g.members && typeof g.members === "object" ? g.members : {};
    row.applies = g.applies && typeof g.applies === "object" ? g.applies : {};
    row.pendingGold = g.pendingGold && typeof g.pendingGold === "object" ? g.pendingGold : {};
    row.hires = g.hires && typeof g.hires === "object" ? g.hires : {};
    row.logs = Array.isArray(g.logs) ? g.logs.slice(-LOG_KEEP) : [];
    row.skills = Array.isArray(g.skills) && g.skills.length ? g.skills : blankSkills();
    out.guilds[id] = row;
  }
  return out;
}
const LOG_KEEP = 100;

function bag(serverId) {
  const sid = serverId === undefined ? global.__server_id : serverId;
  const s = forServer(sid);
  if (!s[KEY]) s[KEY] = blank();
  return s[KEY];
}

// Nạp kho của server MỘT lần cho mỗi tiến trình (Login chờ hàm này trước khi chạy handler đầu tiên).
// Nhiều Login cùng lúc dùng chung một promise: chỉ một lượt SELECT.
const loaded = new Map();
function ensureLoaded(serverId) {
  const id = Number(serverId) || 1;
  if (loaded.has(id)) return loaded.get(id);
  const p = db.pool
    .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [id, NAME])
    .then((r) => {
      forServer(id)[KEY] = normalize(r.rows.length ? r.rows[0].data : null);
      return forServer(id)[KEY];
    });
  loaded.set(id, p);
  return p;
}

// Ghi sau khi đã trả lời (như db/persist.js): Postgres chậm không được làm chậm lệnh của người chơi.
// Chỉ ghi khi kho của server này đã được nạp — tức là có một phiên chơi thật; tool/audit gọi thẳng
// handler (delta_audit, seed_groups_audit) thì chỉ đổi trong RAM, không ghi DB của test.
let tail = Promise.resolve();
let queued = false;
function save(serverId) {
  const id = Number(serverId === undefined ? global.__server_id : serverId) || 1;
  if (!loaded.has(id)) return;
  queued = true;
  tail = tail.then(() => write(id)).catch((e) => console.log("[guild] không lưu được bang hội: " + e.message));
}
async function write(id) {
  const data = forServer(id)[KEY] || blank();
  await db.pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [id, NAME, JSON.stringify(data)]
  );
  queued = false;
}
// /__shutdown chờ hàm này: mọi thay đổi bang hội đã trả lời phải nằm trong DB trước khi tắt.
function idle() { return tail; }

// ---------------------------------------------------------------------------------------------
// Truy vấn (dùng chung cho mọi handler)
// ---------------------------------------------------------------------------------------------
function guildById(id) {
  return bag().guilds[Number(id) || 0] || null;
}
// T58: chỉ mục id nhân vật → id bang, kiểm lại mỗi lần (g.members[id]) nên không bao giờ sai, chỉ nhanh.
// Trượt chỉ mục mới quét (người không ở bang / vừa đổi bang).
const guildIdx = new Map(); // `${bag}` không cần: id nhân vật là duy nhất toàn DB
// J470: `serverId` rõ ràng cho đường chạy SAU một bước chờ (lưu nhân vật, dựng BXH): lúc đó global.__server_id đã là
// của người khác ⇒ không thấy bang ⇒ lực chiến thiếu % kỹ năng bang.
function guildOf(characterId, serverId) {
  const id = Number(characterId) || 0;
  if (!id) return null;
  const guilds = bag(Number(serverId) || undefined).guilds;
  const hit = guilds[guildIdx.get(id)];
  if (hit && hit.members[id]) return hit;
  for (const g of Object.values(guilds)) if (g.members[id]) { guildIdx.set(id, g.id); return g; }
  return null;
}
function entryOf(characterId) {
  const id = Number(characterId) || 0;
  const g = guildOf(id);
  return g ? { guild: g, member: g.members[id] } : null;
}
function myEntry() { return entryOf(S.currentPlayerId()); }
function list() { return Object.values(bag().guilds).sort((a, b) => a.id - b.id); }
function size(g) { return Object.keys(g.members).length; }
function applicationsOf(characterId) {
  const id = Number(characterId) || 0;
  const out = [];
  for (const g of list()) if (g.applies[id]) out.push({ group_id: g.id, create_time: Number(g.applies[id].create_time) || 0 });
  return out;
}
function appliedGroups(characterId) { return applicationsOf(characterId); }

// Bản chụp tên/cấp/avatar của một nhân vật. Người đang online đọc thẳng state (tên/cấp mới nhất);
// người offline dùng bản chụp đã lưu trong bang (handler chạy đồng bộ nên không đọc DB được).
function snapshot(characterId) {
  const id = Number(characterId) || 0;
  const st = S.onlineState(id);
  const a = st ? st.attr : (id === S.currentPlayerId() ? S.attr : null);
  if (!a) return null;
  return {
    name: String(a.team_name || ""), level: Number(a.team_lv) || 1, icon: Number(a.icon) || 0,
  };
}

// Đối tượng `group` client đọc (UnionView.js:213-236, JoinUnionItemRender.js:30-46,
// UnionWarView.js:325-355 đọc tiếp last_*).
function view(g) {
  return {
    id: g.id, name: g.name, icon: g.icon, notice: g.notice, join_type: g.join_type, min_lv: g.min_lv,
    capacity: g.capacity, size: size(g), level: g.level, exp: g.exp, fund: g.fund,
    resource: g.resources, resources: g.resources,
    win_count: g.win_count, lost_count: g.lost_count,
    last_opponent: g.last_opponent, last_point: g.last_point, last_is_win: g.last_is_win,
    last_opponent_icon: g.last_opponent_icon, last_opponent_point: g.last_opponent_point,
    cs_last_opponent: "",
    server_id: Number(S.server_id) || 1,
  };
}

// Một dòng của GroupMembers (UnionMemberItemRender.js:21-49 + LastOnlineItemRender.js:26-54):
// player_id, role, team_lv, team_name, icon, last_signin_time.
function memberViews(g) {
  return Object.keys(g.members).map((key) => {
    const m = g.members[key];
    const live = snapshot(Number(key));
    return {
      player_id: Number(key), role: Number(m.role) || ROLE.NORMAL,
      team_lv: live ? live.level : Number(m.level) || 1,
      team_name: live ? live.name : String(m.name || ""),
      icon: live ? live.icon : Number(m.icon) || 0,
      // T58: người đang online ⇒ "bây giờ" (không chờ họ thao tác bang mới đổi).
      last_signin_time: live ? NOW() : (Number(m.last_online) || Number(m.joined_at) || 0),
      contribution: Number(m.contribution) || 0,
    };
  });
}

// Bản chụp của chính người đang chơi, cập nhật mỗi khi họ đổi tiến độ trong bang (tên/cấp/avatar).
function refreshMe(g) {
  const id = S.currentPlayerId();
  const m = g && g.members[id];
  if (!m) return;
  const snap = snapshot(id);
  if (snap) { m.name = snap.name; m.level = snap.level; m.icon = snap.icon; }
  m.last_online = NOW();
}

// T58: lúc đăng nhập / thoát, chụp lại tên/cấp/avatar + last_online của CHÍNH người đó trong bang của họ.
// O(1) theo guildOf; chỉ sửa mục thành viên của người đó; không ở bang ⇒ không làm gì. Gọi sau
// ensureLoaded (login) hoặc trong sessionEnd (kho đã nạp lúc login), serverId rõ ràng.
function touchMember(st, serverId) {
  try {
    const id = Number(st && st.player && st.player.id) || 0;
    if (!id) return;
    const sid = Number(serverId) || Number(st.server_id) || 1;
    const prev = global.__server_id;
    global.__server_id = sid;
    try {
      const g = guildOf(id);
      const m = g && g.members[id];
      if (!m) return;
      const a = st.attr || {};
      if (a.team_name) m.name = String(a.team_name);
      m.level = Number(a.team_lv) || m.level || 1;
      m.icon = Number(a.icon) || 0;
      m.power = warMemberPower(id, m, st);
      m.last_online = NOW();
      save(sid);
    } finally { global.__server_id = prev; }
  } catch (e) { console.log("[guild] touchMember: " + e.message); }
}

function addLog(g, msgType, params) {
  g.logs.push({ msg_type: Number(msgType), params: params.map((x) => String(x === undefined || x === null ? "" : x)).join(","), create_time: NOW() });
  if (g.logs.length > LOG_KEEP) g.logs.splice(0, g.logs.length - LOG_KEEP);
}

// ---------------------------------------------------------------------------------------------
// Phép đổi state của bang
// ---------------------------------------------------------------------------------------------
function create(name, icon) {
  const b = bag();
  const g = blankGuild(b.seq++);
  g.name = String(name);
  g.icon = Number(icon) || 0;
  b.guilds[g.id] = g;
  const member = join(g, S.currentPlayerId(), ROLE.BOSS);
  addLog(g, LOG.APPLY_SUCCESS, [member.name]);
  return g;
}
// `from` là bản chụp dự phòng khi người được thêm KHÔNG phải người đang chơi lệnh này (A duyệt đơn
// của B: state của B không phải `current`, và B có thể đang offline). Dùng bản chụp đã lưu trong đơn
// xin (apply()) — đúng dữ liệu B gửi lúc xin vào, không bịa tên/cấp.
function join(g, characterId, role, from) {
  const id = Number(characterId) || 0;
  const snap = snapshot(id) || (from ? { name: String(from.player_name || ""), level: Number(from.lv) || 1, icon: Number(from.icon) || 0 } : null);
  g.members[id] = {
    role: Number(role) || ROLE.NORMAL,
    name: snap ? snap.name : "",
    level: snap ? snap.level : 1,
    icon: snap ? snap.icon : 0,
    joined_at: NOW(), last_online: NOW(),
  };
  // T175: vào MỘT bang ⇒ huỷ đơn còn treo ở MỌI bang (trước chỉ xoá đơn của bang này ⇒ bang khác vẫn duyệt
  // được ⇒ một người ở 2 bang; danh sách đơn của bang kia vẫn hiện người đã có bang).
  for (const other of list()) delete other.applies[id];
  powerStale([id]);
  return g.members[id];
}
function leave(g, characterId) {
  const id = Number(characterId) || 0;
  delete g.members[id];
  delete g.pendingGold[id];
  removeHires(g, id);      // rời bang thì lính đang phái cũng về đội (không còn trại lính của bang)
  powerStale([id]);
  return size(g);
}
function dissolve(g) {
  const b = bag();
  delete b.guilds[g.id];
  powerStale(Object.keys(g.members || {}));
}
// J470: bang đổi (vào/rời/giải tán/nâng kỹ năng) ⇒ lực chiến đã lưu của thành viên (kể cả đang offline) không còn đúng:
// đánh dấu NULL, BXH tự tính bù ở lần dựng kế tiếp. Chỉ khi kho bang đã nạp (phiên chơi thật, cùng luật với save()).
function powerStale(ids, serverId) {
  const sid = Number(serverId === undefined ? global.__server_id : serverId) || 1;
  const list = (ids || []).map(Number).filter((x) => x > 0);
  if (!list.length || !loaded.has(sid)) return Promise.resolve();
  return require("./leaderboard").markStale(list, sid);
}

// ---------------------------------------------------------------- T12m: gỡ thành viên (xoá tài khoản)
// Một nhân vật bị xoá thì biến khỏi bang. Thành viên thường: chỉ rời bang. CHỦ BANG (role 1): phải
// NHƯỜNG NGÔI, chọn người kế vị theo đúng thứ tự vai trò của client (UnionConst.js:19-22: Trưởng Lão 2
// → Bang Tối 3 → Thành viên 4), cùng vai trò thì CỐNG HIẾN cao hơn trước (cống hiến của thành viên là
// `S.misc.guild.contribution` → cột characters.data, người gọi truyền vào `contributions`), cùng cống
// hiến thì người vào bang sớm hơn. Không còn ai ⇒ GIẢI TÁN bang (đúng luật ExitGroup của chủ bang:
// UnionManageView.js:178-200). Nhật ký bang ghi loại TRANSFER (10) như TransferBoss.
// Hàm THUẦN trên kho `guilds` (không đụng RAM global, không ghi DB) nên game và web admin dùng ĐÚNG
// một luật; người gọi tự lưu.
function purge(data, characterId, contributions) {
  const id = Number(characterId) || 0;
  const out = { changed: false, guild_id: 0, dissolved: false, successor: 0, successor_name: "", old_role: 0 };
  if (!id || !data || !data.guilds) return out;
  const g = Object.values(data.guilds).find((x) => x && x.members && x.members[id]);
  if (!g) return out;
  const member = g.members[id];
  out.changed = true;
  out.guild_id = Number(g.id) || 0;
  out.old_role = Number(member.role) || ROLE.NORMAL;
  if (out.old_role === ROLE.BOSS) {
    const cand = Object.entries(g.members).filter(([cid]) => Number(cid) !== id);
    if (!cand.length) {
      delete data.guilds[g.id];
      out.dissolved = true;
      return out;
    }
    const contrib = (cid) => Number((contributions || {})[cid]) || 0;
    cand.sort((a, b) => {
      const ra = Number(a[1].role) || ROLE.NORMAL, rb = Number(b[1].role) || ROLE.NORMAL;
      if (ra !== rb) return ra - rb;                       // vai trò cao hơn (số nhỏ hơn) trước
      const ca = contrib(a[0]), cb = contrib(b[0]);
      if (ca !== cb) return cb - ca;                       // cống hiến cao hơn trước
      const ja = Number(a[1].joined_at) || 0, jb = Number(b[1].joined_at) || 0;
      if (ja !== jb) return ja - jb;                       // vào bang sớm hơn trước
      return Number(a[0]) - Number(b[0]);
    });
    const [sid, next] = cand[0];
    next.role = ROLE.BOSS;
    out.successor = Number(sid) || 0;
    out.successor_name = String(next.name || "");
    addLog(g, LOG.TRANSFER, [String(member.name || ""), out.successor_name]);
  }
  delete g.members[id];
  delete g.pendingGold[id];
  delete g.applies[id];
  removeHires(g, id);
  return out;
}

// Đường của GAME: gỡ trong kho RAM của server rồi lưu. `contributions` do người gọi đọc từ DB (chỉ
// cần cho trường hợp người bị xoá là chủ bang).
function removeMember(characterId, contributions, serverId) {
  const b = bag(serverId);
  const r = purge(b, characterId, contributions);
  if (r.changed) save(serverId);
  return r;
}

// Cống hiến của từng nhân vật (S.misc.guild.contribution, xem `progress()`), đọc từ DB cho danh sách
// id. `q` là hàm query của pg (client.query của transaction, hoặc pool.query) — một câu, không N+1.
function loadContributions(q, ids) {
  const list = (ids || []).map(Number).filter(Boolean);
  if (!list.length) return Promise.resolve({});
  return Promise.resolve(q(
    "SELECT id, COALESCE((data->'misc'->'guild'->>'contribution')::bigint, 0) AS c " +
    "FROM characters WHERE id = ANY($1::bigint[])",
    [list]
  )).then((r) => {
    const out = {};
    for (const row of (r && r.rows) || []) out[Number(row.id)] = Number(row.c) || 0;
    return out;
  }).catch(() => ({}));
}
// Đơn xin vào: bản chụp tên/cấp/avatar của người xin (InitiationApplyItemRender.js:21-27 đọc
// icon, lv, player_name, player_id).
function apply(g, characterId) {
  const id = Number(characterId) || 0;
  const snap = snapshot(id);
  g.applies[id] = {
    player_id: id,
    player_name: snap ? snap.name : "",
    lv: snap ? snap.level : 1,
    icon: snap ? snap.icon : 0,
    create_time: NOW(),
  };
  addLog(g, LOG.APPLY, [snap ? snap.name : ""]);
  return g.applies[id];
}
function cancelApply(g, characterId) {
  delete g.applies[Number(characterId) || 0];
}
function applyLogs(g) { return Object.values(g.applies).sort((a, b) => a.create_time - b.create_time); }
function nameTaken(name) {
  const want = String(name || "").trim().toLowerCase();
  return list().some((g) => String(g.name).trim().toLowerCase() === want);
}
function findByPlayer(characterId) { return guildOf(characterId); }

// ---------------------------------------------------------------------------------------------
// Tài nguyên bang (tài nguyên để khiêu chiến bang chiến, GROUP_FIGHT_RESOURCE = 5000)
// ---------------------------------------------------------------------------------------------
function addResource(g, n) {
  const amount = Math.floor(Number(n) || 0);
  if (!g || amount <= 0) return 0;
  g.resources = Math.max(0, Number(g.resources) || 0) + amount;
  return g.resources;
}
function spendResource(g, n) {
  const amount = Math.floor(Number(n) || 0);
  if (amount > (Number(g.resources) || 0)) return false;
  g.resources -= amount;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Bang chiến: khung giờ đọc từ luật client (DeclareWarRuleView_01/02: khiêu chiến trước 18h,
// chuẩn bị 18-19h, đánh 19-21h) → WarConst.js:10-15 (1 rảnh, 2 ghép, 3 chuẩn bị, 4 đánh, 5 kết thúc).
// Trả cả `change_time` (mốc bắt đầu giai đoạn) để client đếm ngược (UnionWarView.js:37-40).
// ---------------------------------------------------------------------------------------------
const hourAt = (now, h) => {
  const d = new Date(Number(now) * 1000);
  d.setHours(h, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
};
function warPhase(g, nowSec) {
  const now = Number(nowSec) || NOW();
  const hour = new Date(now * 1000).getHours();
  // UnionWarView.onChangeWarStatus chỉ dựng màn chờ đã tham chiến ở FREE + GroupStatus=1.
  if (hour < 18) return { status: 1, change_time: hourAt(now, 0) };
  if (hour < 19) return { status: 3, change_time: hourAt(now, 18) };
  if (hour < 21) return { status: 4, change_time: hourAt(now, 19) };
  return { status: 5, change_time: hourAt(now, 21) };
}

function warMemberPower(pid, member, state) {
  const st = state || S.onlineState(pid);
  if (!st) return Number(member.power) || 0;
  const SNAP = require("./hero_snapshot");
  const saved = st.arena && st.arena.lineups && st.arena.lineups[2];
  const ids = saved ? saved[0] || [] : Object.keys(st.heroes || {}).slice(0, 5);
  const heroes = ids.map((id) => st.heroes[id]).filter(Boolean);
  return SNAP.totalPower(SNAP.snapshotTeam(heroes, (st.misc || {}).secrets || [], st));
}

// J237: ghép đúng một lần/ngày VN; kho thư chờ được lưu cùng cặp ghép trước khi gửi.
// sendSystem dùng unique (character_id, params.kind), nên retry sau restart không nhân quà.
function syncWar(nowSec) {
  const sid = Number(global.__server_id) || 1;
  const store = forServer(sid);
  if (store.guildWarSync) return store.guildWarSync;
  const b = bag(sid), now = Number(nowSec) || NOW(), day = vnDay(now);
  let changed = false;
  for (const g of Object.values(b.guilds)) {
    const declaredDay = g.war_day || (Number(g.war_at) > 0 ? vnDay(g.war_at) : "");
    if ((Number(g.war_status) === 1 || g.war_day || g.opponent_id) && declaredDay !== day) {
      g.war_status = 0;
      g.war_at = 0;
      g.war_day = "";
      g.opponent_id = 0;
      changed = true;
    }
  }
  if (b.war_match_day && b.war_match_day !== day) {
    b.war_match_day = "";
    changed = true;
  }
  if (new Date(now * 1000).getHours() >= 18 && b.war_match_day !== day) {
    const guilds = Object.values(b.guilds).filter((g) => Number(g.war_status) === 1);
    for (let i = guilds.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [guilds[i], guilds[j]] = [guilds[j], guilds[i]];
    }
    for (let i = 0; i < guilds.length; i += 2) {
      const a = guilds[i], other = guilds[i + 1];
      a.war_day = day;
      a.opponent_id = other ? other.id : 0;
      if (other) {
        other.war_day = day;
        other.opponent_id = a.id;
      } else {
        b.war_mail.push({ day, guild_id: a.id, members: Object.keys(a.members).map(Number),
          gold: Number(require("./tunables").get("guild_war.not_match_gold")),
          group_point: Number(require("./tunables").get("guild_war.not_match_point")) });
      }
    }
    b.war_match_day = day;
    changed = true;
  }
  if (!changed && !b.war_mail.length) return null;
  if (changed) save(sid);
  const pending = b.war_mail.slice();
  if (!pending.length) return null;
  const mail = require("./mail_store");
  const task = (async () => {
    // Ghi cặp + snapshot người nhận bền vững trước lần gửi đầu tiên; lỗi ghi phải chặn gửi.
    await idle();
    if (loaded.has(sid)) await write(sid);
    for (const job of pending) {
      for (const pid of job.members) {
        await mail.sendSystem(pid, {
          message_type: 12, source: "guild_war", attachments: [
            { type: 3, amount: job.gold }, { type: 9, amount: job.group_point },
          ],
          params: { kind: "guild_match_" + sid + "_" + job.day + "_" + job.guild_id,
            gold: job.gold, group_point: job.group_point },
        });
        const online = S.onlineState(pid);
        if (online) await mail.refresh(online);
      }
      b.war_mail = b.war_mail.filter((j) => j !== job);
      save(sid);
    }
    await idle();
  })();
  store.guildWarSync = task.finally(() => { delete store.guildWarSync; });
  return store.guildWarSync;
}

// ---------------------------------------------------------------------------------------------
// Lễ bái (thờ thần): 3 kiểu, mỗi kiểu cho thể lực NGƯỜI ĐI LỄ BÁI và vàng cho NGƯỜI ĐƯỢC lễ bái
// (WorshipChangeItemRender.js:34-63 + WorshipView.js:29-33). Vàng chờ nhận giữ trong bang (người được
// lễ bái có thể offline) và trả bằng ReceiveWorship.
// ---------------------------------------------------------------------------------------------
const WORSHIP = {
  1: { sp: () => Number(S.GV.WORSHIP_FREE_SP) || 15, gold: () => Number(S.GV.WORSHIP_FREE_GOLD) || 1000, cost: 0, field: "" },
  2: { sp: () => Number(S.GV.WORSHIP_GOLD_SP) || 30, gold: () => Number(S.GV.WORSHIP_GOLD_GOLD) || 3000, cost: () => Number(S.GV.WORSHIP_GOLD_COST) || 3000, field: "gold" },
  3: { sp: () => Number(S.GV.WORSHIP_STONE_SP) || 100, gold: () => Number(S.GV.WORSHIP_STONE_GOLD) || 10000, cost: () => Number(S.GV.WORSHIP_STONE_COST) || 100, field: "stone" },
};
// Một lượt lễ bái/ngày: client tự chặn khi `DailyGet ["WORSHIP_COUNT"]` >= 1
// (UnionMemberItemRender.js:61-66 "Số lần lễ bái hôm nay đã hết") và WorshipView hiện `count2` =
// số lần đã lễ bái. Config không có số lượt nên lấy đúng ngưỡng client đang chặn.
const WORSHIP_PER_DAY = 1;
function pendingGold(characterId) {
  const g = guildOf(characterId);
  return g ? Number(g.pendingGold[Number(characterId)]) || 0 : 0;
}
function addPendingGold(g, characterId, n) {
  const id = Number(characterId) || 0;
  g.pendingGold[id] = (Number(g.pendingGold[id]) || 0) + (Number(n) || 0);
  return g.pendingGold[id];
}
function takePendingGold(g, characterId) {
  const id = Number(characterId) || 0;
  const n = Number(g.pendingGold[id]) || 0;
  g.pendingGold[id] = 0;
  return n;
}

// ---------------------------------------------------------------------------------------------
// TRẠI LÍNH — lính cho thuê (#135). State CHUNG của server (mọi thành viên bang thấy cùng một danh
// sách) nên nằm trong kho của bang (`g.hires`), lưu Postgres cùng bang (server_state) — không dựng
// biến module, không giữ trong state của một nhân vật. Mỗi dòng = MỘT ninja đang được phái đi:
//   key   : "<player_id>_<hero_id>"  — ĐÚNG dạng `hire_key` client gửi lên (`WarEmbattleView.js:722`,
//           `ExpeditionEmbattleView.js:687`: Math.floor(hero.id / Hero.Hire_ID_BASE) + "_" + config.id)
//   hero  : bản chụp ninja lúc phái đi (JSON) — client JSON.parse rồi đưa vào Hero.createMercenaryHero
//           (FightEmbattleView.js:262-278, MercenaryCampView.js:41-60), nên phải có hero_id/lv/quality
//           và các chỉ số chiến đấu của `state.refreshStats`.
//
// LUẬT (nguồn):
//  · Bao nhiêu ninja được phái: client `2 + floor(vip_lv/5)` (MercenaryCampView.js:62-65) — server phải
//    cùng luật, nếu không client vẽ thêm ô trống mà lệnh thứ 3 vẫn thành công.
//  · KHÔNG giãn cách giữa hai lần phái (#143): phái được ĐỦ số slot ngay một lúc. Giá trị
//    `GROUP_HIRE_CD_MINUTE` = 30 vẫn có trong global_var nhưng chỉ còn là số của bản test ghi ở
//    docs/game_spec/bang_hoi.md mục 6 — `HIRE.cdSec` giữ lại cho test/đối chiếu, SetHire KHÔNG dùng.
//  · Phải ở trong bang mới có trại lính (UnionView.js:239-264 chỉ vẽ nút khi có bang).
//  · "Lập tức về đội" chỉ được sau 30 phút (MercenaryCampViewItem.js:80-86) và bang phải biết ninja
//    trước khi trả tiền công.
//  · Thu nhập: ninja phái đi tự có vàng theo giờ, phụ thuộc cấp ninja, có TRẦN rồi thì thôi
//    (LANSTR.MercenaryExplainView_02/_03, MercenaryCampViewItem_str). Người khác thuê thì trả vàng
//    (`cost_gold`, ExpeditionEmbattleHireItem.js:40-43) — phần đó vào cột "Thuê" của bảng công.
//  · Con số cụ thể (vàng/giờ, trần, giá thuê) KHÔNG có trong ConfigData: chỉ có hai câu mô tả ở trên.
//    Đây là số của bản test, ghi rõ ở docs/game_spec/bang_hoi.md mục 6.
const HIRE = {
  perPlayer: () => 2 + Math.floor((Number(S.attr.vip_lv) || 0) / 5),
  cdSec: () => (Number(S.GV.GROUP_HIRE_CD_MINUTE) || 30) * 60,   // #143: tài liệu/đối chiếu, KHÔNG chặn phái
  minCampSec: 30 * 60,
  // T182: giá trị theo LỰC CHIẾN lúc phái (hero_snapshot.power — đúng hàm BXH dùng), hệ số = tunable hire.*
  incomePerHour: (power) => Math.floor(Math.max(0, Number(power) || 0) * TUNE.get("hire.income_per_power")),
  maxGold: (power) => Math.floor(Math.max(0, Number(power) || 0) * TUNE.get("hire.cap_per_power")),
  costGold: (power) => Math.max(1, Math.floor(Math.max(0, Number(power) || 0) * TUNE.get("hire.cost_per_power"))),
  minPowerRatio: () => TUNE.get("hire.min_power_ratio"),
  pointPerHire: () => Math.floor(TUNE.get("hire.point_per_hire")),
  pointDayCap: () => Math.floor(TUNE.get("hire.point_day_cap")),
};
// Lực chiến của một ninja (bản ghi sống của người đang chơi) tính ĐÚNG như BXH "5 ninja mạnh nhất"
// (leaderboard.top5Power): refreshStats + duyên + bí kíp/ngọc đang khảm.
function livePower(h) {
  const SNAP = require("./hero_snapshot");
  const snap = SNAP.snapshot(S.withFriendship(S.refreshStats(Object.assign({}, h)), S.getState()), S.secretsList());
  return snap ? Number(snap.fight_value) || 0 : 0;
}
// Ngưỡng tối thiểu để cho thuê = ratio × trung bình lực chiến 5 ninja mạnh nhất của người đang chơi.
function hireMinPower() {
  const ps = Object.values(S.heroes || {}).map(livePower).sort((a, b) => b - a).slice(0, 5);
  if (!ps.length) return 0;
  return Math.floor(HIRE.minPowerRatio() * ps.reduce((a, b) => a + b, 0) / ps.length);
}
// Lực chiến của một dòng lính: số lưu lúc phái (rec.power); bản ghi cũ thiếu ⇒ tính lại từ hero JSON.
function hirePower(rec) {
  if (rec && Number(rec.power) > 0) return Number(rec.power);
  let h = null;
  try { h = JSON.parse(rec && rec.hero || "{}"); } catch (e) { h = null; }
  const p = h ? require("./hero_snapshot").heroPower(h) : 0;
  if (rec && p > 0) rec.power = p;
  return p;
}
const hireCap = (rec) => HIRE.maxGold(hirePower(rec));
const hireCost = (rec) => HIRE.costGold(hirePower(rec));
const vnDay = (sec) => Math.floor(((Number(sec) || NOW()) + 7 * 3600) / 86400);
const hireKey = (playerId, heroId) => Number(playerId) + "_" + Number(heroId);
// Cấp ninja theo bản chụp; bản chụp cũ thiếu thì đọc state của chính người đang chơi.
function hireLevel(rec) {
  if (Number(rec && rec.hero_lv)) return Number(rec.hero_lv);
  let h = null;
  try { h = JSON.parse(rec && rec.hero || "{}"); } catch (e) { h = null; }
  return Number(h && h.lv) || 1;
}
// Cộng dồn thu nhập theo giờ tới `now`. KHÔNG vượt trần `max_gold` (đúng câu "thu nhập có giới hạn
// tối đa"): phần vượt bị bỏ, người chơi phải gọi ninja về đội để nhận.
function accrueHire(rec, nowSec) {
  const now = Number(nowSec) || NOW();
  const last = Number(rec.last_accrue) || Number(rec.hire_time) || now;
  const cap = hireCap(rec);
  let camp = Number(rec.camp_gold) || 0;
  const span = Math.max(0, now - last);
  if (span >= 60) {
    camp += Math.floor(HIRE.incomePerHour(hirePower(rec)) * span / 3600);
    rec.last_accrue = last + Math.floor(span / 60) * 60;
    rec.camp_gold = camp;
  }
  const total = camp + (Number(rec.hire_gold) || 0);
  if (total > cap) {
    // Giữ tổng không vượt trần: trần là của cả hai cột (client hiện camp_gold+hire_gold qua max_gold —
    // MercenaryCampViewItem.js:42-45), cắt vào phần "khai thác" trước.
    const hire = Math.min(cap, Number(rec.hire_gold) || 0);
    rec.hire_gold = hire;
    rec.camp_gold = Math.max(0, cap - hire);
  }
  return rec;
}
const myHires = () => {
  const e = myEntry();
  const id = S.currentPlayerId();
  if (!e) return [];
  return Object.values(e.guild.hires).filter((r) => Number(r.player_id) === Number(id));
};
// Danh sách cho NGƯỜI KHÁC thuê (tab "Tất cả"/"Lính" của màn đội hình): mọi ninja đang phái của bang,
// TRỪ của chính mình — client đẩy `GetPlayerHireEx` vào cùng mảng với `GetGroupHires`
// (MercenaryCampView.js:36-38) nên hai danh sách phải RỜI NHAU, nếu không mỗi lính hiện 2 lần.
function hireRowsExcept(characterId) {
  const id = Number(characterId) || 0;
  const e = myEntry();
  if (!e) return [];
  const now = NOW();
  return Object.values(e.guild.hires)
    .filter((r) => Number(r.player_id) !== id)
    .map((r) => accrueHire(r, now));
}
function findHire(playerId, heroId) {
  const e = myEntry();
  if (!e) return null;
  return e.guild.hires[hireKey(playerId, heroId)] || null;
}
// Id ninja của một nhân vật đang phái ở trại lính — dùng cho cờ "bận" (Hero.CAMP_STATUS = 1) và để
// chặn phái một ninja đang trấn giữ mỏ.
function dispatchedHeroIds(characterId) {
  const id = Number(characterId) || 0;
  const out = new Set();
  if (!id) return out;
  const g = guildOf(id);
  if (!g) return out;
  for (const r of Object.values(g.hires)) if (Number(r.player_id) === id) out.add(Number(r.hero_id));
  return out;
}
// Một lính được NGƯỜI KHÁC thuê cho một lượt (BeforeNinjaFight ở Tranh Bá, BeforePlunderTreasure ở
// Cứ Điểm): người thuê trả vàng đúng `cost_gold` (ExpeditionEmbattleHireItem.js:40-43), chủ lính nhận
// số đó vào cột "Thuê" của bảng công (CommissionRewardView.js:33-38). Chỉ gọi cho NHÂN VẬT ĐANG CHƠI
// (vàng là state của họ — S.attr). Trả {cost, owner, hero_id} hoặc {error}.
function payHire(characterId, key) {
  const id = Number(characterId) || 0;
  const g = guildOf(id);
  const rec = g && g.hires[String(key)];
  if (!rec) return { error: E.hireMissing() };
  if (Number(rec.player_id) === id) return { error: E.hireOwn() };
  accrueHire(rec, NOW());
  const cost = hireCost(rec);
  if ((Number(S.attr.gold) || 0) < cost) return { error: E.gold(cost) };
  S.attr.gold -= cost;
  const cap = hireCap(rec);
  rec.hire_gold = Math.min(cap, (Number(rec.hire_gold) || 0) + cost);
  rec.hired_by = rec.hired_by && typeof rec.hired_by === "object" ? rec.hired_by : {};
  const row = rec.hired_by[id] = rec.hired_by[id] || { count: 0, at: 0 };
  row.count = (Number(row.count) || 0) + 1;
  row.at = NOW();
  // T182: điểm cống hiến cho CHỦ lính — mỗi người thuê tính 1 lần/ngày/lính, trần/chủ/ngày; một đường cho
  // chủ online/offline (pending_edits "hirepoint" như T179 limdef). Sổ trần nằm ở guild (offline cũng đúng).
  let point = 0;
  const day = vnDay(NOW());
  if (Number(row.pt_day) !== day) {
    row.pt_day = day;
    g.hirePt = g.hirePt && typeof g.hirePt === "object" ? g.hirePt : {};
    const led = g.hirePt[rec.player_id] = g.hirePt[rec.player_id] && g.hirePt[rec.player_id].day === day ? g.hirePt[rec.player_id] : { day, n: 0 };
    point = Math.max(0, Math.min(HIRE.pointPerHire(), HIRE.pointDayCap() - led.n));
    if (point > 0) {
      led.n += point;
      rec.hire_point = (Number(rec.hire_point) || 0) + point;
      require("./pending_edits").push(Number(rec.player_id), { type: "hirepoint", amount: point }, "HirePoint");
    }
  }
  save();
  return { cost, point, owner: Number(rec.player_id), hero_id: Number(rec.hero_id), hero_lv: hireLevel(rec) };
}

function removeHires(g, characterId) {
  const id = Number(characterId) || 0;
  if (!g || !g.hires) return 0;
  let n = 0;
  for (const key of Object.keys(g.hires)) {
    if (Number(g.hires[key].player_id) === id) { delete g.hires[key]; n += 1; }
  }
  return n;
}

// ---------------------------------------------------------------------------------------------
// State theo NHÂN VẬT (cống hiến + lượt trong ngày) — S.misc như mọi tiến độ khác, reset lượt/ngày ở
// side_effects.resetDayCounters.
// ---------------------------------------------------------------------------------------------
function progress() {
  const p = S.miscGet("guild", () => ({ contribution: 0, used: { gold: 0, diamond: 0 }, worship: 0 }));
  if (!p.used) p.used = { gold: 0, diamond: 0 };
  if (p.used.gold === undefined) p.used.gold = 0;
  if (p.used.diamond === undefined) p.used.diamond = 0;
  if (p.worship === undefined) p.worship = 0;
  if (p.contribution === undefined) p.contribution = 0;
  return p;
}
// Đọc KHÔNG tạo khoá (DailyGet là lệnh đọc — delta_audit/isolation_audit gọi nó với state khác).
function worshipCount() {
  const p = S.misc && S.misc.guild;
  return p ? Number(p.worship) || 0 : 0;
}
function resetDaily(st) {
  if (!st || !st.misc || !st.misc.guild) return;
  st.misc.guild.used = { gold: 0, diamond: 0 };
  st.misc.guild.worship = 0;
}

// ---------------------------------------------------------------------------------------------
// Phát triển bang
// ---------------------------------------------------------------------------------------------
function addGuildExp(g, n) {
  g.exp = Number(g.exp) + (Number(n) || 0);
  while (expRequired(g.level) && g.exp >= expRequired(g.level)) {
    g.exp -= expRequired(g.level);
    g.level += 1;
  }
}
function growthView(g) {
  const p = progress();
  const out = {
    level: g ? Number(g.level) : 1,
    maxLevel: MAX_LEVEL,
    exp: g ? Number(g.exp) : 0,
    expRequired: expRequired(g ? g.level : 1),
    fund: g ? Number(g.fund) : 0,
    contribution: Number(p.contribution) || 0,
    canUpgrade: !!g,
    donations: {},
    skills: (g ? g.skills : blankSkills()).map((s) => ({
      key: s.key, name: s.name, level: Number(s.level) || 0, cap: g ? skillCap(g) : 0,
      percent: (Number(s.level) || 0) * TUNE.get("guild.skill_pct_per_level"), cost: skillCost(s.level),
    })),
  };
  for (const kind of Object.keys(DONATIONS)) {
    const d = DONATIONS[kind];
    out.donations[kind] = { cost: donateCost(kind, g), exp: d.exp, fund: d.fund, contribution: d.contribution, left: d.limit - (Number(p.used[kind]) || 0), limit: d.limit };
  }
  return out;
}

module.exports = {
  powerStale,
  KEY, NAME, ROLE, JOIN, LOG, CAPACITY, NAME_MAX, MIN_LV, MAX_LEVEL, START_FUND, DONATIONS, donateCost, SKILLS, WORSHIP,
  WORSHIP_PER_DAY, OPEN_LV, CREATE_STONE,
  touchMember, bag, blank, ensureLoaded, save, idle, queued: () => queued,
  list, guildById, guildOf, entryOf, myEntry, size, nameTaken, findByPlayer,
  view, memberViews, refreshMe, snapshot, addLog,
  create, join, leave, dissolve, apply, cancelApply, applyLogs, applicationsOf, appliedGroups,
  purge, removeMember, loadContributions,
  addResource, spendResource, warPhase, syncWar, warMemberPower,
  pendingGold, addPendingGold, takePendingGold,
  HIRE, livePower, hireMinPower, hirePower, hireCap, hireCost, vnDay, hireKey, hireLevel, accrueHire, myHires, hireRowsExcept, findHire, payHire, dispatchedHeroIds, removeHires,
  progress, worshipCount, resetDaily,
  expRequired, skillCap, skillCost, addGuildExp, growthView, blankSkills,
};
