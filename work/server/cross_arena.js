// Liên server: Đấu trường 1v1 (client modules/crossPK) + 7v7 (modules/crossShadow) — BẢNG HẠNG CHUNG
// mọi server (S1/S2/S3), đối thủ là NGƯỜI THẬT ở mọi server, hạng/lịch sử/thư thưởng theo luật Đấu trường.
//
// NGUỒN (đọc từ client + ConfigData + vn.json, không đoán):
//  · CrossArenaInfo (CrossPkView.js:57-200): `data.rank.rank`, `data.fightCount`, `data.lastFightTime`;
//    `data.rank.def_heros_1` = JSON bản ghi ĐỘI THỦ, `data.rank.def_heros_2` = CSV id NINJA BỊ CẤM
//    (J304b — luật gốc điều 2-4: 1v1 chỉ 1 đội, hàng 2 là hàng CẤM; client CrossPkView.js:108-130 vẫn
//    vẽ 2 hàng nên server phải gửi đủ `def_heros_1..3`, hàng 3 = "").
//  · CrossDarkArenaInfo (CrossShadowView.js:57-130,551-604): như trên + `team_num` = 7
//    (CrossShadowEmbattleView.js:71,85; CrossShadowView.js:205 gửi 7 cột đội hình).
//  · CrossMatchArenaFighters (CrossPKChallengeView.js:54-95): reply là MAP hạng→dòng, client vẽ 3 ô
//    (`for i < 3`) và sắp theo `rank`; mỗi ô có rank/server_id/player_id/def_heros_*.
//  · CrossPlayerArenaInfo (CrossPKChallengeItemRender.js:66): params [arena_lv, server_id, fighter_id];
//    reply có `def_heros_N` JSON (CrossPKEmbattleView.js:539-540).
//  · CrossArenaRank (CrossPkRankView.js:194-206): params [level] → `{ranks:[...]}`; dòng cần
//    rank/icon/player_name/server_id/player_lv/group_name/fighter_id (CrossPkRankItemRender.js:17-52).
//  · CrossArenaAllRankInfo (CrossPKMainView.js:63-130): `{my_info:{lv,cur_rank,min_lv,max_lv}, <lv>:{...}}`.
//  · CrossArenaFightHistory → `{history:[PkNoteVo]}` (CrossPkFightNotes.js:38-51); xem lại trận đọc
//    `history.fight_data` (Common.js:301-304).
//  · Luật cấm ninja + tổng kết 20:00: language vn.json `CS_PkExplain_rule` điều 2-5.
//  · Thư hạng: ConfigData `cs_arena_rank_box` (level + rank_start/rank_end → box_id), thư loại 18
//    (Mail.js:43 TYPE_CS_ARENA); 7v7 = `cs_arenateam_rank_box` (point/bonus_rate, KHÔNG có box_id).
//  · TRẬN: CrossPKEmbattleView.js:459-465 gửi CrossSetArenaLineup rồi CrossArenaFight [server_id,
//    player_id]; listener CrossArenaFight (dòng 420-456) CHỈ phát lại replay server gửi (`fightData1` +
//    `useZip`), KHÔNG có nhánh `local_fight` và KHÔNG có lệnh báo kết quả ⇒ mock không có engine thì
//    không được giả replay (work/TASKS_NEXT.md:40) — xem `fightBlocked`.
//
// KHO: Postgres `server_state`, MỘT dòng dùng chung mọi server — server_id = 0, name = 'crossArena'
// (cùng quy ước chat_store.js CROSS_SERVER = 0): bảng hạng không theo server_id của người chơi.
// Hạng khởi đầu + dải đối thủ dùng CHUNG luật Đấu trường: hằng số START_MIN/START_MAX/MAX_RANK của
// arena_ladder.js và hàm `arena_ladder.matchRanks` (top 4 + dải ⌊r/2⌋, J97/J99) — CHỈ GỌI, không sửa.
const db = require("./db/config");
const S = require("./state");
const LADDER = require("./arena_ladder");
const SNAP = require("./hero_snapshot");
const MAIL = require("./mail_store");
const MATCH = require("./arena_match");
const persist = require("./db/persist");
const LIVE = require("./live_state");
// J304: 7v7 tích luỹ Duel Coin theo GIỜ — dùng CHUNG khung giờ + trần điểm của Lôi Đài (dark_arena), không chép lại.
const DL = require("./dark_arena");
const { E } = require("./errors");
const { CROSS_NIGHT_END_MIN, crossMinuteVN } = require("./vn_time");

const NOW = () => Math.floor(Date.now() / 1000);
const CROSS_SERVER = 0;
const NAME = "crossArena";
const MAIL_HOUR = 20;          // CS_PkExplain_rule điều 5: tổng kết lúc 20:00
// CS_ShadowExplain_rule điều 1 (vn.json): LSV 7vs7 tổng kết 22:00 hằng ngày, thưởng gửi qua thư (rule_vars cs7_mail_hour).
const MAIL_HOUR_7V7 = 22;
const MAIL_7V7_MAX_RANK = 200;  // chỉ top 200 nhận thư (cs_arenateam_rank_box dừng ở hạng 200)
const SNAP_KEEP_DAYS = 3;       // giữ ảnh chụp hạng của 3 kỳ gần nhất
// CS_PkExplain_rule điều 4: ninja đem cấm phải ĐÃ THỨC TỈNH (vn.json CS_PK_forbidden_tips). Client chặn
// `quality <= Hero.QUALITY_LIUDAO` (CrossPKSetView.js:496 — LIUDAO = 11, Hero.js:1119) ⇒ ngưỡng ĐANG CHẠY
// là 12 chứ không phải 11 như bản cũ (Q_BAN cũ vừa dùng làm mốc vừa dùng làm ngưỡng nhận).
const Q_BAN = 11;              // mốc Lục đạo = mức BỊ CHẶN, phải TRÊN mốc này mới cấm được
const Q_BAN_MIN = Q_BAN + 1;   // 12 = chất lượng nhỏ nhất cấm được (rule_vars.js: cs_arena_ban_q)
const BAN_MAX = 5;             // vn.json CS_PK_SetView_onlyfive "Chỉ được cấm tối đa 5 ninja"

const GV = S.GV || {};
const KINDS = {
  // J304b: 1v1 chỉ có MỘT đội hình (điều 3). Cột 2 của gói CrossSetArenaLineup là DANH SÁCH CẤM chứ
  // KHÔNG phải đội thứ 2 (client CrossPKSetView.js:362 / CrossPkView.js:223 đều gửi [2, đội, cấm, ""])
  // ⇒ teams = 1 cho mọi vòng đọc/ghi đội của chế độ này.
  "1v1": {
    id: "1v1", teams: 1, teamSize: 5, daily: 5, cdSec: 600, banMax: BAN_MAX,
    openLv: () => Number(GV.CS_ARENA_OPEN_LV) || 70,
    cdCost: () => Number(GV.CS_ARENA_CD_COST_STONE) || 50,
    lineupKey: "cross_lineups", lineupBag: (st) => st.arena.cross_lineups,
    miscKey: "crossArena", foesKey: "crossFoes", dayKey: "cross_fight", liveKind: "cross1v1",
    hist: "cross_history", mailType: 18, boxTable: "cs_arena_rank_box",
    matchKey: "cross", lastKey: "crossArenaLast", mailHour: MAIL_HOUR,
    label: "Đấu Trường liên server",
  },
  "7v7": {
    id: "7v7", teams: 7, teamSize: 5, daily: 5, cdSec: 600,
    openLv: () => Number(GV.CS_DARK_ARENA_OPEN_LV) || 70,
    cdCost: () => Number(GV.CS_DARK_ARENA_CD_COST_STONE) || 100,
    lineupKey: "cross_dark_lineups", lineupBag: (st) => st.arena.cross_dark_lineups,
    miscKey: "crossDarkArena", foesKey: "crossDarkFoes", dayKey: "cross_dark_fight", liveKind: "crossDark",
    hist: "cross_dark_history", mailType: 16, boxTable: "cs_arenateam_rank_box",
    matchKey: "crossDark", lastKey: "crossDarkArenaLast", mailHour: MAIL_HOUR_7V7,
    label: "Bóng Tối liên server",
  },
  // J274 — Liên server 3v3: đúng như bản Play 1.0.3.74 (CS_3v3Explain_rule): 3 đội × 5 ninja, chỉ ninja
  // ĐÃ THỨC TỈNH, luật thư hạng 22:00, KHÔNG có điểm theo giờ như 7v7. Bảng thưởng riêng
  // `cs_3v3arena_rank_box` (cùng bộ rương 81951-81959 nhưng KHÔNG đọc bảng của chế độ khác).
  "3v3": {
    id: "3v3", teams: 3, teamSize: 5, daily: 5, cdSec: 600,
    openLv: () => Number(GV.CS_3V3_ARENA_OPEN_LV) || 70,
    cdCost: () => Number(GV.CS_3V3_ARENA_CD_COST_STONE) || 100,
    needAwake: 15, onlyAwake: true,
    lineupKey: "cross_3v3_lineups", lineupBag: (st) => st.arena.cross_3v3_lineups,
    miscKey: "cross3v3Arena", foesKey: "cross3v3Foes", dayKey: "cross_3v3_fight", liveKind: "cross3v3",
    hist: "cross_3v3_history", mailType: 16, boxTable: "cs_3v3arena_rank_box",
    matchKey: "cross3v3", lastKey: "cross3v3ArenaLast", mailHour: 22,
    label: "Đấu trường 3v3 liên server",
  },
};
const KINDS_ALL = Object.keys(KINDS);
const kindOf = (k) => KINDS[String(k)] || KINDS["1v1"];
// Loại ứng với khoá biên nhận của arena_match ("cross"/"crossDark"/"cross3v3") — dùng cho kho defNotes cũ.
const kindByMatchKey = (key) => KINDS_ALL.map((id) => KINDS[id]).find((k) => k.matchKey === String(key)) || KINDS["1v1"];

// ---------------------------------------------------------------- kho chung mọi server
// J304: `points` = mốc + kho chốt tích luỹ 7v7 THEO NGƯỜI (`{at, bank}`), nằm trong kho CHUNG (server_state 0)
// nên người đang offline vẫn được chốt đúng hạng cũ khi bị đẩy hạng — cùng cách dark_arena.js meta.acc/bank.
function blank() {
  const boards = {};
  for (const kind of KINDS_ALL) boards[kind] = {};
  return { boards: boards, defNotes: {}, points: {}, snap: {} };
}
function normalize(d) {
  const out = blank();
  if (!d || typeof d !== "object") return out;
  const pts = (d.points && typeof d.points === "object") ? d.points : {};
  for (const [pid, rec] of Object.entries(pts)) {
    const id = Number(pid);
    if (!(id > 0) || !rec || typeof rec !== "object") continue;
    out.points[String(id)] = { at: Number(rec.at) || 0, bank: Number(rec.bank) || 0 };
  }
  for (const [kind, days] of Object.entries((d.snap && typeof d.snap === "object") ? d.snap : {})) {
    if (!days || typeof days !== "object") continue;
    out.snap[kind] = {};
    for (const [day, ranks] of Object.entries(days)) if (ranks && typeof ranks === "object") out.snap[kind][day] = ranks;
  }
  for (const kind of KINDS_ALL) {
    const src = (d.boards && d.boards[kind]) || {};
    for (const [lv, b] of Object.entries(src)) {
      if (!b || typeof b !== "object") continue;
      const board = { byRank: {}, cards: {} };
      for (const [r, pid] of Object.entries(b.byRank || {})) {
        const rank = Number(r), id = Number(pid);
        if (rank >= 1 && rank <= LADDER.MAX_RANK && id > 0) board.byRank[rank] = id;
      }
      for (const [pid, card] of Object.entries(b.cards || {})) if (card && typeof card === "object") board.cards[Number(pid)] = card;
      out.boards[kind][String(Number(lv) || 0)] = board;
    }
  }
  for (const [key, rows] of Object.entries(d.defNotes || {})) if (Array.isArray(rows)) out.defNotes[key] = rows.filter((x) => x && typeof x === "object");
  return out;
}
let store = null;
// T305: `loaded` = kho đã nạp THẬT từ DB. Trước đây nhịp 60 s (dueAll → snapshotAll, T313) chạm data() lúc
// chưa ai đăng nhập sau restart ⇒ kho RỖNG rồi dirty() GHI ĐÈ bảng hạng thật ⇒ cả BXH LSV về đáy (19/11).
// Luật: chưa nạp xong thì KHÔNG bao giờ ghi; nạp được thì thay kho tạm bằng dữ liệu DB.
let loaded = false;
let tail = Promise.resolve();
function ensureLoaded() {
  if (store && loaded) return Promise.resolve(store);
  return db.pool
    .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [CROSS_SERVER, NAME])
    .then((r) => {
      if (!loaded) {
        store = normalize(r.rows.length ? r.rows[0].data : null); loaded = true;
        try { sweepStale(); } catch (e) { console.log("[cross] J428 sweepStale lúc nạp lỗi: " + (e && e.message)); }   // J428
      }
      return store;
    })
    .catch((e) => { console.log("[cross-arena] không đọc được bảng hạng: " + e.message); return data(); });
}
function data() { return store || (store = blank()); }
let dirtyQueued = false;   // T65: gộp nhiều lần dirty() liền nhau thành một lần ghi (JSON dựng lúc ghi)
function dirty() {
  if (!loaded) { console.log("[cross-arena] bỏ qua ghi: bảng hạng chưa nạp từ DB"); return tail; }
  if (dirtyQueued) return tail;
  dirtyQueued = true;
  tail = tail.then(() => {
    dirtyQueued = false;
    return db.pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [CROSS_SERVER, NAME, JSON.stringify(data())]
  ); }).catch((e) => console.log("[cross-arena] không lưu được bảng hạng: " + e.message));
  return tail;
}
const idle = () => tail;

// ---------------------------------------------------------------- dải cấp + bảng hạng
// Dải cấp = cột `level` của `cs_arena_rank_box` (70/90/…/230). Client có tab theo cấp
// (CrossPKMainView.js:100-130, `my_info.lv`) ⇒ chỉ đấu trong cùng dải cấp.
const LEVELS = (() => {
  const t = (S.CONFIG || {}).cs_arena_rank_box || [];
  const set = Array.from(new Set(t.map((r) => Number(r.level)).filter(Boolean))).sort((a, b) => a - b);
  return set.length ? set : [70, 90, 110, 130, 150, 170, 190, 210, 230];
})();
function levelOf(teamLv) {
  const lv = Number(teamLv) || 1;
  let out = LEVELS[0];
  for (const x of LEVELS) if (lv >= x) out = x;
  return out;
}
function maxLvOf(level) {
  const i = LEVELS.indexOf(Number(level));
  return i >= 0 && i + 1 < LEVELS.length ? LEVELS[i + 1] - 1 : 999;
}
function boardFor(kindId, lv) {
  const d = data();
  const boards = (d.boards[kindId] = d.boards[kindId] || {});
  const key = String(Number(lv) || levelOf(1));
  const b = (boards[key] = boards[key] || { byRank: {}, cards: {} });
  if (!b.byRank) b.byRank = {};
  if (!b.cards) b.cards = {};
  return b;
}
const myLevel = (st) => levelOf(st && st.attr && st.attr.team_lv);
function rankIn(board, pid) {
  for (const [r, id] of Object.entries(board.byRank)) if (Number(id) === Number(pid)) return Number(r);
  return 0;
}
function place(board, rank, pid) {
  const id = Number(pid);
  for (const [r, v] of Object.entries(board.byRank)) if (Number(v) === id) delete board.byRank[r];
  if (rank) board.byRank[rank] = id;
}
// Hạng đầu tiên: một hạng TRỐNG ngẫu nhiên trong [START_MIN, START_MAX] rồi tới MAX_RANK — đúng thuật
// toán arena_ladder.ensureRank (nơi duy nhất giữ luật này của Đấu trường), dùng hằng số của nó.
function pickFreeRank(board) {
  const span = LADDER.START_MAX - LADDER.START_MIN + 1;
  for (let i = 0; i < span && i < 256; i += 1) {
    const r = LADDER.START_MIN + Math.floor(Math.random() * span);
    if (!board.byRank[r]) return r;
  }
  for (let i = 0; i < span; i += 1) {
    const r = LADDER.START_MIN + ((i + Math.floor(Math.random() * span)) % span);
    if (!board.byRank[r]) return r;
  }
  for (let r = LADDER.START_MAX + 1; r <= LADDER.MAX_RANK; r += 1) if (!board.byRank[r]) return r;
  return 0;
}
// J428: MỘT người chỉ được đứng trên MỘT bảng mốc cấp của mỗi chế độ. Lên cấp sang mốc mới ⇒ rời mọi bảng
// mốc khác (hạng cũ bỏ trống = bot NPC như Ninja Rebirth), không thì vẫn chiếm hạng mốc cũ mãi (28/11:
// WisadelxT/DG-Bá Khí/whyu4getme LV 93-94 vẫn top 70~89 với thẻ cũ LV 89) và nhận thưởng hạng 2 bảng.
function evictElsewhere(kindId, pid, keepLv) {
  const id = Number(pid), keep = String(Number(keepLv));
  const boards = data().boards[kindId] || {};
  let n = 0;
  for (const key of Object.keys(boards)) {
    if (key === keep) continue;
    const b = boards[key];
    const r = b && b.byRank ? rankIn(b, id) : 0;
    if (r) { place(b, 0, id); n += 1; console.log("[cross] J428 rời bảng cũ kind=" + kindId + " lv=" + key + " hạng=" + r + " pid=" + id + " (mốc hiện tại " + keep + ")"); }
    if (b && b.cards && b.cards[id]) { delete b.cards[id]; n += 1; }
  }
  if (n) dirty();
  return n;
}
// Mốc cấp THẬT của một người theo thẻ mới nhất trên mọi bảng (thẻ ở mốc cũ đứng yên ở cấp cũ).
function cardLvOf(kindId, pid) {
  const boards = data().boards[kindId] || {};
  let best = 0;
  for (const key of Object.keys(boards)) {
    const c = boards[key] && boards[key].cards && boards[key].cards[pid];
    if (c) best = Math.max(best, levelOf(Number(c.player_lv) || 0), Number(c.arena_lv) || 0);
  }
  return best;
}
// J428: quét MỌI bảng, ai đứng ở mốc khác mốc thẻ mới nhất của họ ⇒ rời bảng đó. Chạy lúc nạp dữ liệu
// (dọn ngay dữ liệu bẩn khi deploy) và trước khi chụp hạng phát thư (không nhận thưởng hạng bảng cũ).
function sweepStale() {
  let n = 0;
  for (const kind of KINDS_ALL) {
    const kindId = kindOf(kind).id;
    const boards = data().boards[kindId] || {};
    for (const key of Object.keys(boards)) {
      for (const pid of Object.values((boards[key] && boards[key].byRank) || {})) {
        const real = cardLvOf(kindId, Number(pid));
        if (real && real !== Number(key)) n += evictElsewhere(kindId, Number(pid), real);
      }
    }
  }
  if (n) console.log("[cross] J428 sweepStale dọn " + n + " mục ở bảng mốc cũ");
  return n;
}
const lastLvSeen = new Map();   // pid -> mốc cấp lần cuối (chỉ để bỏ việc quét bảng khi mốc không đổi)
function ensureRank(st, kind) {
  const board = boardFor(kind, myLevel(st));
  const pid = S.currentPlayerId();
  evictElsewhere(kindOf(kind).id, pid, myLevel(st));
  const has = rankIn(board, pid);
  if (has) return has;
  const rank = pickFreeRank(board);
  if (!rank) return 0;
  place(board, rank, pid);
  dirty();
  return rank;
}

// ---------------------------------------------------------------- đội thủ của một nhân vật
const idsOf = (s) => String(s || "").split(",").map(Number).filter(Boolean);
// J304b — LUẬT CẤM của 1v1 (CS_PkExplain_rule điều 2-4). Gói client gửi là
// [type, đội, DANH SÁCH CẤM, ""] (CrossPKSetView.js:362, CrossPkView.js:223) ⇒ cột 2 là CẤM, không phải
// đội 2. Client vẽ hàng cấm từ `def_heros_2` dạng CSV (CrossPkView.js:112-130, CrossPKFoeDetial.js:96).
const csvOfIds = (ids) => (Array.isArray(ids) ? ids : []).map(Number).filter((x) => x > 0).join(",");
function banOf(st, kind) {
  const k = kindOf(kind);
  if (k.id !== "1v1") return [];
  const bag = k.lineupBag(st) || {};
  if (Array.isArray(bag.ban)) return bag.ban.map(Number).filter((x) => x > 0);
  // DỮ LIỆU CŨ (người chơi đã đặt đội trước bản sửa): bản cũ cắt gói thành [đội, cấm] rồi lưu nguyên vào
  // `bag["2"]` ⇒ cột 2 chính là danh sách cấm. Đọc ra, KHÔNG cần migrate/ghi lại.
  const cols = Array.isArray(bag[2]) ? bag[2] : [];
  return Array.isArray(cols[1]) ? cols[1].map(Number).filter((x) => x > 0) : [];
}
// Tên ninja để câu từ chối đọc được ("Nhẫn giả A bị đối thủ cấm", không phải id thô) — cùng bảng
// ConfigData.hero mà client hiện tên (hero_busy.js:35-39 làm y hệt cho cứ điểm).
let BAN_NAMES = null;
function heroNameOf(heroId) {
  if (!BAN_NAMES) {
    BAN_NAMES = {};
    for (const r of (S.CONFIG || {}).hero || []) BAN_NAMES[Number(r.id)] = String(r.name || "");
  }
  return BAN_NAMES[Number(heroId)] || ("Ninja " + heroId);
}
// client gửi CrossSetArenaLineup [2, đội 1, đội 2, …] (CrossPKSetView.js:362, CrossShadowView.js:205)
// ⇒ cột 1..N của `bag[2]` là N đội thủ (N = 1 với 1v1, 7 với 7v7).
function lineupsOf(st, kind, fallback) {
  const k = kindOf(kind);
  const bag = k.lineupBag(st) || {};
  const cols = (bag[2] || []).map((c) => (Array.isArray(c) ? c : []));
  const own = Object.keys(st.heroes).map(Number);
  const out = [];
  for (let i = 0; i < k.teams; i += 1) {
    const ids = (cols[i] || []).filter((id) => st.heroes[id]);
    // fallback = false: KHÔNG bịa đội thủ cho tài khoản chưa đặt đội hình (client tự gửi
    // CrossSetArenaLineup khi thấy def_heros_1 rỗng — CrossPkView.js:190-215).
    out.push(ids.length || fallback === false ? ids : own.slice(i * k.teamSize, (i + 1) * k.teamSize));
  }
  // Điều 3: ninja mình cấm thì KHÔNG được dùng để THỦ (đội CÔNG không bị luật này trói — điều 2 chỉ nói
  // đối thủ không được dùng ninja đó để ĐÁNH mình). Lọc ở đây để dữ liệu cũ lưu lẫn cũng thành đúng.
  if (k.id === "1v1" && out.length) {
    const banned = new Set(banOf(st, k.id));
    if (banned.size) out[0] = out[0].filter((id) => !banned.has(id));
  }
  return out;
}
// #163: `st` là state của CHỦ đội (người đang đăng nhập hoặc nhân vật được dựng thẻ) ⇒ duyên của họ.
const recsOf = (st, ids) => SNAP.snapshotTeam((ids || []).map((id) => st.heroes[id]).filter(Boolean), (st.misc && st.misc.secrets) || [], st);
// J489: chiến lực thẻ = TỔNG mọi đội của chế độ (7v7 = 7 đội, 3v3 = 3 đội); trước chỉ tính đội 1 ⇒ 7v7 hiện ~1/7.
// 1v1 thẻ cũ có teams[1] = danh sách cấm ⇒ chỉ cộng k.teams đội đầu.
function teamsPower(teams, k) { let s = 0; for (let i = 0; i < k.teams; i += 1) s += SNAP.totalPower((teams && teams[i]) || []); return s; }
function teamsSnapshot(st, kind, fallback) { return lineupsOf(st, kind, fallback).map((ids) => recsOf(st, ids)); }
function cardOfState(st, kind, fallback) {
  const k = kindOf(kind);
  const teams = teamsSnapshot(st, k.id, fallback);
  const p = st.attr || {};
  const id = Number((st.player && st.player.id) || 0);
  return {
    player_id: id, fighter_id: id, player_name: String(p.team_name || ""),
    player_lv: Number(p.team_lv) || 1, icon: Number(p.icon) || 10010,
    server_id: Number(st.server_id) || 1, win_count: Number((st.arena && st.arena.win_count) || 0),
    fight_value: teamsPower(teams, k), teams, team_num: k.teams,
    // J304b: danh sách CẤM đi theo THẺ (kho chung) để người server khác thấy được khi mình offline.
    ban: k.id === "1v1" ? banOf(st, k.id) : [],
    arena_lv: levelOf(p.team_lv),
  };
}
// Thẻ đội thủ vào kho CHUNG để người server KHÁC khiêu chiến được lúc mình offline. Gọi khi mở màn /
// đổi đội / sau trận / lúc thoát (index.js đường close như J98).
function saveMyCard(st, kind) {
  const k = kindOf(kind);
  const state = st || S.getState();
  if (!state || !state.heroes || !state.player) return null;
  const prev = S.getState(), prevPlayer = global.__player, prevServer = global.__server_id;
  const swap = state !== prev;
  try {
    if (swap) { S.setState(state); global.__player = state.attr; global.__server_id = state.server_id || 0; }
    const card = cardOfState(state, k.id);
    if (!card.player_id) return null;
    boardFor(k.id, card.arena_lv).cards[card.player_id] = card;
    dirty();
    return card;
  } finally {
    if (swap) { S.setState(prev); global.__player = prevPlayer; global.__server_id = prevServer; }
  }
}
// T64: ghi lại thẻ MỖI KHI state đổi — chỉ cho người ĐÃ có hạng trên bảng của kind đó (không tạo thẻ cho người chưa vào).
function refreshCards(st) {
  const pid = Number(st && st.player && st.player.id) || 0;
  if (!pid || !st.heroes) return;
  // J428: mốc cấp đổi (lên cấp) ⇒ rời bảng mốc cũ của mọi chế độ, kể cả khi chưa mở Liên server lần nào sau đó.
  const lvNow = myLevel(st);
  if (lastLvSeen.get(pid) !== lvNow) {
    lastLvSeen.set(pid, lvNow);
    for (const kind of KINDS_ALL) { try { evictElsewhere(kindOf(kind).id, pid, lvNow); } catch (e) { console.log("[cross] J428 evict lỗi: " + (e && e.message)); } }
  }
  for (const kind of KINDS_ALL) {
    try { if (rankIn(boardFor(kindOf(kind).id, myLevel(st)), pid) > 0) saveMyCard(st, kind); } catch (e) { /* không chặn */ }
  }
}
function saveAllCards(st) { for (const kind of KINDS_ALL) { try { saveMyCard(st, kind); } catch (e) { /* không chặn đường thoát */ } } }

// ---------------------------------------------------------------- dòng PkVo
const publicRow = (row) => { const out = Object.assign({}, row); delete out.teams; return out; };
function rowFromCard(card, rank, kind) {
  const k = kindOf(kind);
  const teams = Array.isArray(card.teams) && card.teams.length ? card.teams : [card.def_recs || []];
  const out = {
    fighter_id: Number(card.player_id) || 0, player_id: Number(card.player_id) || 0,
    player_name: String(card.player_name || ""), player_lv: Number(card.player_lv) || 1,
    icon: Number(card.icon) || 10010, server_id: Number(card.server_id) || 1,
    fight_value: teamsPower(teams, k) || Number(card.fight_value) || 0,
    rank, win_count: Number(card.win_count) || 0, team_num: k.teams,
    group_name: String(card.group_name || ""), arena_lv: Number(card.arena_lv) || 0,
  };
  // Đội CHƯA có ⇒ chuỗi RỖNG (client chỉ JSON.parse khi `.length > 0`: CrossPKEmbattleView.js:539,
  // CrossPkView.js:108) — "[]" vẫn bị coi là "có đội hình" ở audit tài khoản mới.
  for (let i = 0; i < k.teams; i += 1) {
    const recs = SNAP.snapshotTeam(teams[i] || [], null);
    out["def_heros_" + (i + 1)] = recs.length ? JSON.stringify(recs) : "";
  }
  // J304b: 1v1 hàng 2 = DANH SÁCH CẤM dạng CSV (client CrossPkView.js:112-130 tách ","), hàng 3 = "" để
  // màn nào đọc `.length` tới hàng 3 cũng không văng. Thẻ CŨ có 2 phần tử teams: teams[1] chính là cấm bị
  // lưu nhầm ⇒ đọc ra, không mất tính năng cấm của người chơi đã đặt trước bản sửa.
  if (k.id === "1v1") {
    // Thẻ cũ có thể lưu cấm dạng ID (bag cũ) hoặc dạng bản ghi đã chụp (cardOfState cũ) ⇒ nhận cả hai.
    const raw = Array.isArray(card.ban) ? card.ban
      : (Array.isArray(card.teams) && card.teams.length > 1 ? card.teams[1] : []);
    out.def_heros_2 = csvOfIds(raw.map((x) => (x && typeof x === "object" ? x.hero_id : x)));
    out.def_heros_3 = "";
  }
  return out;
}
// Hạng trống = NPC, sinh bằng CHÍNH hàm của Đấu trường (arena_ladder.npcRow/npcTeam).
function npcRow(rank, kind) {
  const k = kindOf(kind);
  const row = LADDER.npcRow(rank);
  const recs = SNAP.snapshotTeam(LADDER.npcTeam(rank), null);
  const json = JSON.stringify(recs);
  row.team_num = k.teams;
  for (let i = 0; i < k.teams; i += 1) row["def_heros_" + (i + 1)] = json;
  // NPC KHÔNG có cấm (điều 2-4 chỉ áp cho người chơi) nhưng vẫn phải gửi đủ hàng để client đọc.
  if (k.id === "1v1") { row.def_heros_2 = ""; row.def_heros_3 = ""; }
  row.fight_value = SNAP.totalPower(recs) * k.teams;
  return row;
}
function rowAtLv(st, kind, lv, rank) {
  const k = kindOf(kind);
  const board = boardFor(k.id, lv);
  const pid = Number(board.byRank[Number(rank)]) || 0;
  if (!pid) return npcRow(rank, k.id);
  // J428: người này đã sang mốc cấp KHÁC (chính mình theo state, người khác theo thẻ mới nhất) ⇒ hạng ở mốc
  // này là bot, và dọn luôn khỏi bảng này (dữ liệu cũ đã bẩn trước bản sửa).
  const realLv = pid === S.currentPlayerId() ? myLevel(st) : cardLvOf(k.id, pid);
  if (realLv && realLv !== Number(lv)) { evictElsewhere(k.id, pid, realLv); return npcRow(rank, k.id); }
  if (pid === S.currentPlayerId()) return selfRow(st, k.id);
  // T64: LUÔN dùng thẻ đã lưu (ghi lại mỗi khi state đổi + lúc thoát), không rẽ nhánh online.
  const card = board.cards[pid];
  return card ? rowFromCard(card, rank, k.id) : npcRow(rank, k.id);
}
// Dòng của CHÍNH mình trong CrossArenaInfo: `def_heros_1` = JSON bản ghi, `def_heros_2` = CSV id CẤM
// (CrossPkView.js:108-130 đọc đúng hai dạng đó); 7v7 JSON.parse MỌI cột (CrossShadowView.js:122-135).
function selfRow(st, kind) {
  const k = kindOf(kind);
  const board = boardFor(k.id, myLevel(st));
  const teams = lineupsOf(st, k.id, false);
  const row = rowFromCard(cardOfState(st, k.id, false), rankIn(board, S.currentPlayerId()), k.id);
  // 1v1: cột 2 là CSV DANH SÁCH CẤM (là đội mình cấm đối thủ, không phải đội 2); cột 3 luôn có mặt vì
  // một số màn đọc `.length` tới cột 3 (CrossPKFoeDetial.js:34 cứng _teamNum = 2 nhưng tab khác đọc 3).
  if (k.id === "1v1") { row["def_heros_2"] = csvOfIds(banOf(st, k.id)); row["def_heros_3"] = ""; }
  row.team_num = k.teams;
  row.arena_lv = myLevel(st);
  // J109: 7v7 `CrossShadowEmbattleView.js:102-123` nạp SẴN 7 đội CÔNG từ `rank.atk_heros_N` (CSV id
  // của chính mình) — thiếu thì màn đội hình mở ra TRỐNG rồi báo "Đội N chưa có người", không đánh
  // được. Cùng một bộ đội hình người chơi đã đặt (như Lôi Đài dark_arena.js:244-255), KHÔNG bịa đội mới.
  // J322: đội CÔNG đã dùng lần trước (CrossSet*ArenaLineup type 1, lưu ở bag[1]) phải được nhớ — bản cũ chỉ
  // đọc đội THỦ (bag[2]) nên đánh bằng đội khác xong mở lại là đội công bị đặt lại về đội thủ.
  const atkBag = (k.lineupBag(st) || {})[1];
  for (let i = 0; i < k.teams; i += 1) {
    const col = Array.isArray(atkBag && atkBag[i]) ? atkBag[i].filter((id) => st.heroes[id]) : [];
    row["atk_heros_" + (i + 1)] = (col.length ? col : (teams[i] || [])).join(",");
  }
  return row;
}

// ---------------------------------------------------------------- lượt / thời gian chờ
// State ĐƯỢC TRUYỀN VÀO, không phải `current`: due()/dueAll() chạy cho nhân vật KHÁC state của lệnh
// đang chạy (thư hạng 20:00 phát cho người đang online), đọc nhầm state sẽ ghi mốc sang người khác.
function miscOf(st, kind) {
  const k = kindOf(kind);
  const s = st || S.getState();
  if (!s.misc) s.misc = {};
  let m = s.misc[k.miscKey];
  if (!m || typeof m !== "object" || Array.isArray(m)) m = s.misc[k.miscKey] = { rank: 0, win_count: 0, lastFight: 0, mailDay: "", pointDay: "", pointLeft: 0 };
  return m;
}
// J322: mua thêm lượt (BuyGoods2 15001 = 7v7/3v3, 18001 = 1v1). Lượt là số ĐÃ dùng hôm nay ⇒ mua = giảm bộ đếm.
// Client 7v7 và 3v3 cùng gửi 15001 (ConfigGoods2.ID_CS_SHADOW_BUY) nên chế độ được nhớ theo màn mở gần nhất.
function addFights(st, kind, n) {
  const k = kindOf(kind);
  const m = S.miscGet("dayCounts", () => ({}));
  const used0 = Number(m[k.dayKey]) || 0;
  m[k.dayKey] = Math.max(0, used0 - (Number(n) || 0));
  LIVE.addBought(st || S.getState(), k.dayKey, used0 - m[k.dayKey]);   // 22/11: lượt mua không CD
  return m[k.dayKey];
}
function buyKind(st, goodsId) {
  if (Number(goodsId) === 18001) return "1v1";
  const c = st && st.misc && st.misc.crossBuyCtx;
  return c === "3v3" ? "3v3" : "7v7";
}
function fightCount(st, kind) { return S.dayCount(kindOf(kind).dayKey); }
// J365: mua lượt mới = bỏ thời gian chờ 10 phút của trận cuối (người dùng 21/11)
function clearBuyCd(st, kind) { return LIVE.setCd(st, kindOf(kind).liveKind, 0); }
// J419 (25/11): MỖI chế độ Liên server một ngăn chờ RIÊNG (cross1v1 / crossDark / cross3v3) — trước đó 1v1 dùng
// ngăn "arena", 7v7 dùng ngăn "dark" ⇒ đánh Đấu trường xong vào 1vs1 Liên server cũng bị đếm ngược 10 phút dù
// chưa đánh trận nào. Client gốc tách hẳn: reply riêng (ArenaInfo/CrossArenaInfo), lệnh xoá chờ riêng, giá riêng.
// T12j [A3]: mốc chờ của Liên server cùng KHO `misc.chargesCd` (ngăn riêng, xem J419) do
// live_state.setCd ghi (zz_arena lúc vào trận, zzz_charges lúc xoá chờ). Trước đây cross_arena giữ mốc
// riêng ở misc.crossArena.lastFight nên CrossClearArenaFightCD trả 43003 "không có thời gian chờ" dù
// người chơi đang chờ. Luật "còn chờ bao lâu" vẫn MỘT chỗ: live_state.cdLeft (PkView.TIME_COLD = 600 s).
function cdLeft(st, kind) {
  return LIVE.cdLeft(st, kindOf(kind).liveKind);
}
function fightAllowed(st, kind) {
  const k = kindOf(kind);
  if (crossMinuteVN(S.NOW()) < CROSS_NIGHT_END_MIN) return E.invalidMsg("Liên server không khả dụng từ 00:00 đến 08:00");
  if (Number(st.attr && st.attr.team_lv) < k.openLv()) return E.invalid("Cần đạt cấp " + k.openLv() + " mới vào " + k.label);
  if (fightCount(st, k.id) >= k.daily) return E.arenaNoFight();
  const left = cdLeft(st, k.id);
  if (left > 0) return E.arenaCd(left);
  return null;
}
function shownFoes(st, kind) {
  const k = kindOf(kind);
  const s = st || S.getState();
  if (!s.misc) s.misc = {};
  let bag = s.misc[k.foesKey];
  if (!bag || typeof bag !== "object" || Array.isArray(bag)) bag = s.misc[k.foesKey] = { ranks: [], ids: [] };
  if (!Array.isArray(bag.ranks)) bag.ranks = [];
  if (!Array.isArray(bag.ids)) bag.ids = [];
  return bag;
}
// Mở màn: cấp hạng nếu chưa có + làm mới thẻ đội thủ. Mốc mở cấp 70 là CLIENT chặn
// (MainScene.js:537 `CS_DARK_ARENA_OPEN_LV`, MainScene.js:336 `ARENA_OPEN_LV`) — server không tự chặn,
// đúng như Đấu trường (zz_arena.js:203-205: "mốc mở cấp 10 do client chặn").
// KHÔNG ghi state của nhân vật ở đây: đọc màn hình phải là lệnh chỉ-đọc (delta_audit READ_ONLY).
function open(st, kind) {
  const k = kindOf(kind);
  // J274: 3v3 chỉ cho ninja ĐÃ THỨC TỈNH (CS_3v3Explain_rule điều 3) và cần đủ 15 ninja thức tỉnh
  // (`CS_3v3Arena_notenoughawaken`). Chặn ở MỌI lệnh của chế độ, không chỉ ở CrossServerStatus.
  if (k.needAwake && awakeCount(st) < k.needAwake) {
    return E.invalid("Cần " + k.needAwake + " ninja đã thức tỉnh mới vào " + k.label + " (hiện có " + awakeCount(st) + ")");
  }
  const rank = ensureRank(st, k.id);
  if (!rank) return E.arenaFull();
  saveMyCard(st, k.id);
  return null;
}
// Ninja đã thức tỉnh = phẩm bậc >= 12, CÙNG nguồn với state.awakeFlag (Hero.QUALITY_JUEXING).
function awakeCount(st) {
  const heroes = (st && st.heroes) || {};
  return Object.keys(heroes).filter((id) => {
    const h = heroes[id];
    return S.awakeFlag ? S.awakeFlag(h.quality) : Number(h.quality) >= 12;
  }).length;
}

// Cổng vào Liên server (J116) — lệnh CrossServerStatus. Client gọi nó TRƯỚC khi mở màn và chặn khi
// `enabled !== true`, hiện `message` (Netty.js:390-404). Điều kiện mở của 2 màn đọc từ client
// CrossBattleChoose.js:70-112: 1v1 cần team_lv >= CS_ARENA_OPEN_LV; 7v7 cần >= CS_DARK_ARENA_OPEN_LV
// VÀ sở hữu >= 15 ninja (LANSTR.MainScene_ownbuzu15ming). Boss liên server: CrossBattleChoose.js:115
// cần team_lv >= CS_ARENA_OPEN_LV (cùng điều kiện 1v1). Bang chiến liên server chưa model.
function status(st) {
  const lv = Number(st && st.attr && st.attr.team_lv) || 1;
  const owned = Object.keys((st && st.heroes) || {}).length;
  const awake = awakeCount(st);
  const closed = (feature, message) => ({ feature, enabled: false, message });
  return {
    features: ["arena", "boss", "dark_arena", "3v3", "guild_war"].map((feature) => {
      if (feature === "guild_war") return closed(feature, "Bang chiến liên server chưa mở");
      if (feature === "boss") {
        const bk = KINDS["1v1"];
        if (lv < bk.openLv()) return closed(feature, "Cần đạt cấp " + bk.openLv() + " mới vào Boss liên server");
        return { feature, enabled: true, message: "" };
      }
      const k = KINDS[feature === "arena" ? "1v1" : feature === "dark_arena" ? "7v7" : "3v3"];
      if (lv < k.openLv()) return closed(feature, "Cần đạt cấp " + k.openLv() + " mới vào " + k.label);
      if (k.id === "7v7" && owned < 15) return closed(feature, "Cần sở hữu đủ 15 ninja mới vào " + k.label);
      if (k.needAwake && awake < k.needAwake) {
        return closed(feature, "Cần " + k.needAwake + " ninja đã thức tỉnh mới vào " + k.label + " (hiện có " + awake + ")");
      }
      return { feature, enabled: true, message: "" };
    }),
  };
}

// ---------------------------------------------------------------- lệnh client
// J137: tỉ lệ điểm/giờ theo HẠNG — y hệt Lôi Đài thường (dark_arena.js:120-129 `rateRows`/`hourRate`
// trên `arenateam_rank_box`). Liên server lấy đúng bảng cs_* của từng loại: 7v7 =
// `cs_arenateam_rank_box` (có `point`/`bonus_rate`), 1v1 = `cs_arena_rank_box` (CHỈ box_id/level,
// KHÔNG có cột point ⇒ hour_point = 0; màn 1v1 cũng không vẽ ô này — CrossPkView.js:322 COMMENT).
function rateRows(kind) {
  return ((S.CONFIG || {})[kindOf(kind).boxTable] || [])
    .map((r) => ({ from: Number(r.rank_start) || 0, to: Number(r.rank_end) || 0, point: Number(r.point) || 0 }))
    .filter((r) => r.from && r.to);
}
// J311: Duel Coin cơ bản/giờ LSV 7v7 theo HẠNG — bảng gốc vn.json CS_ShadowExplain_rule điều 13 (người
// chơi quyết 18/11, thay cho cs_arenateam_rank_box.point). MỘT nguồn: hourRate + chữ luật (cs7PointTable).
const HOUR_POINT_7V7 = [
  [1, 1, 300], [2, 2, 250], [3, 3, 200], [4, 4, 180], [5, 5, 160], [6, 6, 140], [7, 7, 120], [8, 8, 100],
  [9, 9, 90], [10, 10, 80], [11, 20, 70], [21, 30, 60], [31, 40, 50], [41, 50, 40], [51, 70, 30],
  [71, 100, 25], [101, 200, 20],
];
function hourRate(kind, rank) {
  const r = Number(rank) || 0;
  // J159: điểm/giờ theo hạng do admin sửa (server_state 'rankRewards', chế độ LSV 7vs7) ⇒ dùng điểm
  // mới; chưa có khoá ⇒ đọc `cs_arenateam_rank_box` như cũ.
  if (kindOf(kind).id === "7v7") {
    const ov = require("./rank_rewards").rewardFor("cross_7v7", r);
    if (typeof ov === "number") return ov;
    const t = HOUR_POINT_7V7.find((x) => r >= x[0] && r <= x[1]);
    return t ? t[2] : 0;
  }
  const row = rateRows(kind).find((x) => r >= x.from && r <= x.to);
  return row ? row.point : 0;
}

// ------------------------------------------------- J304: tích luỹ Duel Coin 7v7 THEO GIỜ (từng người)
// Luật: `RuleText.js:80` CS_ShadowExplain_rule điều 8-10 — top 200 tích luỹ mỗi giờ trong khung
// `dark_accrue_from`..`dark_accrue_to`, tốc độ theo HẠNG, dừng khi chạm `cs_max_point`. Mốc giờ + khung +
// trần dùng CHUNG dark_arena (windowHours/maxPoint) ⇒ Lôi Đài và LSV 7v7 không bao giờ lệch nhau.
// Mốc `at` + `bank` lưu trong kho CHUNG theo pid ⇒ người offline vẫn được chốt đúng hạng CŨ (bankAt).
function pointRec(pid) {
  const id = Number(pid) || 0;
  const pts = data().points || (data().points = {});
  let rec = pts[String(id)];
  if (!rec || typeof rec !== "object") rec = pts[String(id)] = { at: 0, bank: 0 };
  rec.at = Number(rec.at) || 0;
  rec.bank = Number(rec.bank) || 0;
  return rec;
}
// Cộng phần [mốc, now) theo `rank` (hạng đang giữ) rồi dời mốc; trả số ĐÃ TÍCH nhưng CHƯA nhận.
function accruePoint(pid, rank, nowSec) {
  const id = Number(pid) || 0;
  if (!(id > 0)) return 0;
  const now = Number(nowSec) || NOW();
  const rec = pointRec(id);
  if (!rec.at) { rec.at = now; dirty(); return rec.bank; }
  if (now > rec.at) {
    const gain = DL.windowHours(rec.at, now) * hourRate("7v7", rank);
    if (gain > 0) rec.bank = Math.min(DL.maxPoint(), rec.bank + gain);
    rec.at = now;
    dirty();
  }
  return rec.bank;
}
// Hạng đổi (mình thắng đè hạng trên, hoặc bị người khác đẩy khi offline) ⇒ chốt phần đã tích tới `t` theo
// hạng CŨ rồi dời mốc để phần sau tính hạng MỚI (cùng luật dark_arena.bankAt, T63).
function bankAt(pid, oldRank, t) {
  const id = Number(pid) || 0;
  if (!(id > 0)) return;
  const now = Number(t) || NOW();
  const rec = pointRec(id);
  if (!rec.at) { rec.at = now; dirty(); return; }
  if (now > rec.at) {
    const gain = DL.windowHours(rec.at, now) * hourRate("7v7", oldRank);
    if (gain > 0) rec.bank = Math.min(DL.maxPoint(), rec.bank + gain);
    rec.at = now;
    dirty();
  }
}

function info(st, kind) {
  const k = kindOf(kind);
  const fail = open(st, k.id);
  if (fail) return fail;
  const row = selfRow(st, k.id);
  // J137: client CrossShadowView.js:304 in `cc.formatStr(LANSTR.ShadowView_xiaoshi, hour_point)`,
  // dòng 310 in `total_point`; server thiếu 2 trường ⇒ màn 7v7 liên server hiện "undefined".
  // total_point = điểm Bóng Tối liên server đã nhận (currency 14 = `attr.cs_dark_arena_point`,
  // state.js:204,632; claimPoint cộng dồn) — KHÔNG bịa nguồn điểm khác.
  // J304: mở màn cũng là một mốc tích luỹ của chính mình (dark_arena.info accrue ở lệnh ĐỌC màn);
  // 1v1/3v3 không có thưởng giờ nên KHÔNG ghi mốc.
  const pending = k.id === "7v7" ? Math.floor(accruePoint(S.currentPlayerId(), row.rank, NOW())) : 0;
  if (k.id !== "1v1" && st.misc) st.misc.crossBuyCtx = k.id;
  return {
    rank: row, fightCount: fightCount(st, k.id),
    lastFightTime: LIVE.cdAt(st, k.liveKind),
    team_num: k.teams, arena_lv: myLevel(st), min_lv: myLevel(st), max_lv: maxLvOf(myLevel(st)),
    // J481: màn khiêu chiến mở BXH bằng CHÍNH gói này (CrossPkView.js:623, CrossShadowView.js:621,
    // Cross3v3View.js:607 → *RankView ctor đọc `lv` chọn tab + `cur_rank || "9999"` ở dòng 104). Thiếu 2
    // trường ⇒ "Xếp hạng bản thân 9999" dù đang hạng 2 (DimSum id 189 S3, 06/12). Cùng nghĩa my_info của allRankInfo.
    lv: myLevel(st), cur_rank: Number(row.rank) || 0,
    // 3v3 KHÔNG có thưởng điểm theo giờ (CS_3v3Explain_rule chỉ có thư hạng 22:00, bảng thưởng không
    // có cột point) ⇒ trả 0, không đọc điểm Bóng Tối của chế độ khác.
    hour_point: k.id === "3v3" ? 0 : hourRate(k.id, row.rank),
    // T306: ô cạnh nút Nhận = xu ĐANG TÍCH chưa nhận (client đặt lại bằng left_point sau khi nhận,
    // CrossShadowView.js:661 — cùng nghĩa Lôi Đài dark_arena.info totalPoint). Trước đây gửi SỐ DƯ VÍ
    // (cs_dark_arena_point) ⇒ nhận xong mở lại vẫn hiện số cũ "hiện hoài" (ID25 7200, 19/11).
    total_point: pending,
  };
}
// Bốc đối thủ bằng CHUNG arena_ladder.matchRanks (top 4 + dải ⌊r/2⌋ J97/J99); client vẽ 3 ô
// (CrossPKChallengeView.js:74-95) nên count = 3.
function matchFighters(st, kind) {
  const k = kindOf(kind);
  const fail = open(st, k.id);
  if (fail) return fail;
  const lv = myLevel(st);
  const board = boardFor(k.id, lv);
  const bag = shownFoes(st, k.id);
  const ranks = LADDER.matchRanks(rankIn(board, S.currentPlayerId()), bag.ranks, Math.random, 3);
  const rows = ranks.map((r) => rowAtLv(st, k.id, lv, r));
  bag.ranks = rows.map((row) => Number(row.rank)).filter(Boolean);
  bag.ids = rows.map((row) => Number(row.fighter_id)).filter(Boolean);
  const out = {};
  for (const row of rows) out[String(Number(row.rank))] = publicRow(row);
  return out;
}
function ranks(st, kind, level) {
  const k = kindOf(kind);
  const fail = open(st, k.id);
  if (fail) return fail;
  const lv = Number(level) || myLevel(st);
  const rows = [];
  for (let r = 1; r <= 50; r += 1) rows.push(publicRow(rowAtLv(st, k.id, lv, r)));
  const mine = rankIn(boardFor(k.id, lv), S.currentPlayerId());
  if (lv === myLevel(st) && mine > 50) rows.push(publicRow(selfRow(st, k.id)));
  return { ranks: rows };
}
function allRankInfo(st, kind) {
  const k = kindOf(kind);
  const fail = open(st, k.id);
  if (fail) return fail;
  const lvNow = myLevel(st);
  const curRank = rankIn(boardFor(k.id, lvNow), S.currentPlayerId());
  const out = {
    // J137b: màn chọn dải 7v7 đọc hour_point/total_point (CrossShadowMainView.js:135,141) — cùng nguồn với info().
    my_info: {
      lv: lvNow, cur_rank: curRank, min_lv: lvNow, max_lv: maxLvOf(lvNow), arena_lv: lvNow, team_num: k.teams,
      hour_point: hourRate(k.id, curRank),
      total_point: k.id === "7v7" ? Math.floor(accruePoint(S.currentPlayerId(), curRank, NOW())) : 0,   // T306: như info()
    },
  };
  for (const lv of LEVELS) {
    const rows = [];
    for (let r = 1; r <= 10; r += 1) rows.push(publicRow(rowAtLv(st, k.id, lv, r)));
    // J117: thẻ mốc cấp đọc `data.data.icon/server_id/player_name` (CrossPKMainViewItem.js:30-31,
    // CrossShadowMainViewItem.js:30) và `data.data.ranks` khi bấm tab (CrossPkRankView.js:202,
    // CrossShadowRankView.js:202). Thiếu `data` ⇒ `TypeError: … reading 'icon'` ngay khi dựng thẻ,
    // màn hình TRỐNG + toast "Có lỗi khi hiển thị dữ liệu". `data` = người đang giữ hạng 1 của mốc
    // (dòng do chính rowAtLv sinh, không bịa), kèm danh sách hạng của mốc.
    const top = rows[0] || {};
    out[String(lv)] = {
      lv, min_lv: lv, max_lv: maxLvOf(lv), ranks: rows,
      data: Object.assign({}, top, { ranks: rows }),
    };
  }
  return out;
}
function playerInfo(st, kind, params) {
  const k = kindOf(kind);
  const fail = open(st, k.id);
  if (fail) return fail;
  const p = Array.isArray(params) ? params : [];
  const lv = LEVELS.indexOf(Number(p[0])) >= 0 ? Number(p[0]) : myLevel(st);
  const fighterId = Number(p[2]) || Number(p[1]);
  const board = boardFor(k.id, lv);
  const rank = rankIn(board, fighterId);
  if (rank) return publicRow(rowAtLv(st, k.id, lv, rank));
  // fighter_id NPC mà hạng đã có người thật → không tồn tại (cùng luật foeRow của Đấu trường).
  if (LADDER.isNpcId(fighterId)) {
    const nr = LADDER.npcRankOf(fighterId);
    if (!Number(board.byRank[nr])) return publicRow(npcRow(nr, k.id));
  }
  return E.arenaFoe();
}
// Luật cấm (CS_PkExplain_rule điều 2-4). J304b: gói của client là [type, đội, DANH SÁCH CẤM, ""]
// (CrossPKSetView.js:362, CrossPkView.js:223) ⇒ cột 2 = cấm. Bản cũ đọc nhầm `p[1 + teams]` (cột 3, luôn
// rỗng) nên KHÔNG BAO GIỜ lưu cấm; đồng thời coi cột 2 là đội 2 nên mất luôn đội thủ. Xem banOf().
function setLineup(st, kind, params) {
  const k = kindOf(kind);
  const p = Array.isArray(params) ? params : [];
  const type = Number(p[0]) === 2 ? 2 : 1;
  // J322: tài khoản nạp từ DB cũ có thể thiếu khoá đội hình của chế độ này ⇒ tạo, không văng TypeError.
  if (!k.lineupBag(st)) st.arena[k.lineupKey] = {};
  const bag = k.lineupBag(st);
  // J274: 3v3 cố định ĐÚNG `teams` đội (CS_3v3Explain_rule điều 3) — client cũ gửi 7 cột thì cột 4-7
  // KHÔNG được lặng lẽ cắt bỏ (người chơi tưởng đã lưu), phải báo lỗi. Mỗi đội tối đa `teamSize` ninja.
  if (k.onlyAwake && p.length - 1 > k.teams) return E.invalid("Chế độ " + k.label + " chỉ có " + k.teams + " đội");
  const cols = p.slice(1, 1 + k.teams).map(idsOf);
  if (k.onlyAwake) {
    for (const col of cols) {
      if (col.length > k.teamSize) return E.invalid("Mỗi đội tối đa " + k.teamSize + " ninja");
      for (const id of col) {
        const h = st.heroes[id];
        if (!h) return E.invalid("Ninja không thuộc quyền sở hữu của bạn");
        if (!(S.awakeFlag ? S.awakeFlag(h.quality) : Number(h.quality) >= 12)) return E.invalid("Chỉ chọn được ninja đã thức tỉnh");
      }
    }
  }
  if (k.id === "1v1" && type === 2) {
    // teams = 1 ⇒ cột cấm là p[2] = đúng cột client gửi.
    const ban = idsOf(p[1 + k.teams]);
    if (ban.length > k.banMax) return E.invalid("Chỉ được cấm tối đa " + k.banMax + " ninja");
    for (const id of ban) {
      const h = st.heroes[id];
      if (!h) return E.invalid("Ninja bị cấm không thuộc quyền sở hữu của bạn");
      // Điều 4: phải ĐÃ THỨC TỈNH ⇒ chất lượng TRÊN mốc Lục đạo (client chặn đúng mức này).
      if (Number(h.quality) <= Q_BAN) return E.invalid("Ninja " + heroNameOf(id) + " chưa thức tỉnh nên không cấm được (phải đạt chất lượng " + Q_BAN_MIN + " trở lên)");
    }
    bag.ban = ban;
    // Điều 3: KHÔNG dùng ninja mình cấm để THỦ ⇒ lọc ngay trên cột vừa gửi (bản cũ lọc `bag` rồi mới gán
    // đè `bag[type] = cols` nên ninja bị cấm vẫn nằm trong đội thủ). Đội CÔNG không bị lọc.
    const banned = new Set(ban);
    for (let i = 0; i < cols.length; i += 1) cols[i] = cols[i].filter((id) => !banned.has(id));
    if (Array.isArray(bag[2])) bag[2] = bag[2].map((col) => (Array.isArray(col) ? col.filter((id) => !banned.has(id)) : col));
  }
  bag[type] = cols;
  saveMyCard(st, k.id);
  return {};
}
function history(st, kind) {
  const k = kindOf(kind);
  return { history: Array.isArray(st.arena[k.hist]) ? st.arena[k.hist] : [] };
}
function historyInfo(st, kind, params) {
  const k = kindOf(kind);
  const id = Number((Array.isArray(params) ? params : [])[0]) || 0;
  const row = (st.arena[k.hist] || []).find((r) => Number(r.id) === id);
  // Không có trận/biên bản ⇒ chuỗi rỗng (client tự hiện "Lỗi dữ liệu video"), KHÔNG bịa replay và
  // KHÔNG trả lỗi cho một lệnh chỉ-đọc.
  if (!row) return { history: { fight_data: "" } };
  let fightData = "";
  try {
    // T45: 7v7 có tối đa 7 biên bản / dòng (khoá theo ván, client gửi [id, ván]); 1v1 một biên bản ở đúng id.
    const round = Number((Array.isArray(params) ? params : [])[1]) || 0;
    const rd = k.teams > 2 && round ? require("./arena_replay").roundData(id, round) : "";
    fightData = rd || (require("./arena_replay").ownHistory(id) || {}).fight_data || "";
  } catch (e) { fightData = ""; }
  return { history: { fight_data: fightData, atk_name: row.atk_name, def_name: row.def_name } };
}
function clearCd(st, kind) {
  const k = kindOf(kind);
  if (cdLeft(st, k.id) <= 0) { LIVE.setCd(st, k.liveKind, 0); return E.invalid("bạn không có thời gian chờ nào để xoá"); }
  const fail = S.charge(2, k.cdCost());
  if (fail) return fail;
  LIVE.setCd(st, k.liveKind, 0);
  return {};
}
// CrossReceiceDarkArenaRecordPoint — J304: NHẬN Duel Coin 7v7 đã tích luỹ THEO GIỜ (trước đây là stub
// `{point:0,left_point:0}` nên bấm "Nhận" không bao giờ được gì, và bản 1 lần/ngày ở đây đã bị bỏ).
// Luật: CS_ShadowExplain_rule điều 8-10 (RuleText.js:80), tốc độ = hourRate("7v7", hạng) — CÙNG nguồn với
// `hour_point` trên màn và bảng `cs7_point_table` trong chữ luật. Trần `cs_max_point` (dark_arena.maxPoint).
// Reply: `point` = số vừa cộng (CrossShadowView.js:651 mở popup), `left_point` = số còn lại chưa nhận
// (CrossShadowView.js:660 ghi vào ô tổng) — nhận hết nên 0, cùng ngữ nghĩa ShadowView.js:555-577.
function claimPoint(st) {
  const max = DL.maxPoint();
  if ((Number(st.attr.cs_dark_arena_point) || 0) >= max) return E.darkArenaMaxPoint();
  const pid = S.currentPlayerId();
  const rank = rankIn(boardFor("7v7", myLevel(st)), pid);
  const point = Math.min(max, Math.floor(accruePoint(pid, rank, NOW())));
  if (point <= 0) return { point: 0, left_point: 0 };
  // currency 14 = `attr.cs_dark_arena_point` (state.js:980); ActiveItem type 11 cộng đúng ô này
  // (state.js:896) ⇒ dùng grantActive để "số hứa = số vào ví".
  S.grantActive([{ type: 11, item_id: 0, amount: point }]);
  pointRec(pid).bank = 0;
  dirty();
  return { point: point, left_point: 0 };
}


// ---------------------------------------------------------------- TRẬN (giống Đấu trường / Lôi Đài)
// Client Liên server hiện tại CHỈ phát lại replay do server gửi (CrossPKEmbattleView.js:420-456) và
// KHÔNG có lệnh báo kết quả ⇒ mock không có engine thì không được giả replay (TASKS_NEXT.md:40).
// Vì vậy đường trận ở đây làm ĐÚNG cơ chế Đấu trường (#117) / Lôi Đài (J64): server cấp hạt giống +
// đội thủ (`local_fight`) và áp HẠNG/LỊCH SỬ khi client báo kết quả THẬT qua `ArenaFightReport` —
// bản client có nhánh local_fight (như ShadowEmbattleView đã có) sẽ chạy được ngay, không phải sửa
// thêm server. Client hiện tại bỏ qua payload này ⇒ hiện lỗi "cần máy chủ thật" như bug #52.
function rowForFoe(st, kindId, fighterId) {
  const lv = myLevel(st);
  const board = boardFor(kindId, lv);
  const id = Number(fighterId);
  if (LADDER.isNpcId(id)) {
    const r = LADDER.npcRankOf(id);
    return board.byRank[r] ? null : npcRow(r, kindId);
  }
  const r = rankIn(board, id);
  return r ? rowAtLv(st, kindId, lv, r) : null;
}
// Đổi hạng CHỈ khi bên công hạng thấp hơn (số hạng lớn hơn) và THẮNG — "đánh xuống hạng không đổi"
// (dau_truong.md; PkExplain_pkintro3 điều 2; J99). Cùng luật arena_ladder.swapWin, áp trên bảng CHUNG.
function swapWin(st, kind, foeRank) {
  const k = kindOf(kind);
  const board = boardFor(k.id, myLevel(st));
  const pid = S.currentPlayerId();
  const myRank = rankIn(board, pid);
  const fr = Number(foeRank) || 0;
  if (!myRank || !fr || fr >= myRank) return null;
  const foePid = Number(board.byRank[fr]) || 0;
  // J304: hạng ĐỔI ⇒ chốt phần Duel Coin đã tích tới giờ theo hạng CŨ của CẢ HAI người (người bị đẩy có
  // thể đang OFFLINE; mốc của họ nằm trong kho chung nên vẫn chốt được), rồi mới đặt hạng mới.
  if (k.id === "7v7") {
    const t = NOW();
    bankAt(pid, myRank, t);
    if (foePid) bankAt(foePid, fr, t);
  }
  place(board, fr, pid);
  if (foePid) place(board, myRank, foePid);
  dirty();
  return { pid, myRank0: myRank, foeRank0: fr, foePid };
}

// T45: SERVER mô phỏng trận (1v1 = 1 ván; 7v7 = tối đa 7 ván, dừng khi một bên đủ 4 — CS_ShadowExplain_rule
// điều 4, đúng cách client CrossArenaLive.decided) trong worker, chốt kết quả NGAY bằng settleResult, rồi trả
// `fightData1..N` cho client PHÁT LẠI (nhánh replay có sẵn của CrossPKEmbattleView/CrossShadowEmbattleView).
// Lượt + CD tiêu ngay lúc mở trận; mô phỏng lỗi/quá trần ⇒ hoàn lượt + CD, không đổi gì.
const SIM = require("./battle/pool");
const REPLAY = require("./arena_replay");
const BG = require("./battle/bg_settle");
const SYNC_REPLY = process.env.MOCK_TEST === "1" && process.env.BATTLE_SYNC_REPLY === "1";
// J391: ô ninja của một ván trong dòng lịch sử (đúng dạng Lôi Đài atkDisplay: CrossNotesViewItemRender đọc hero_id/quality/lv/beast).
const teamJson = (recs) => JSON.stringify((recs || []).map((h) => ({ hero_id: Number(h.hero_id) || 0, lv: Number(h.lv) || 1,
  quality: Number(h.quality) || 1, beast: Number(h.beast) || 0, bagate_level: Number(h.bagate_level) || 0 })));
const parseRecs = (raw) => { try { const l = JSON.parse(raw); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const boostRecs = (rs) => rs.map((r) => Object.assign({}, r, { hp: r.hp * 1000, atk: r.atk * 1000, mp: r.mp * 1000, def: r.def * 1000, mp_def: r.mp_def * 1000 }));

// T61: kho biên bản (arena_replay) là theo SERVER; người bị đánh ở SERVER KHÁC (Liên server) đọc kho server của họ ⇒ biên bản của
// dòng lịch sử phía bên thủ phải nằm ở kho của server họ (receipt.foeSid), không chỉ ở kho server người đánh.
function putDefRec(receipt, row, rec, round) {
  const sid = Number(receipt && receipt.foeSid) || 0;
  const prev = global.__server_id;
  try {
    if (sid) global.__server_id = sid;
    if (round) REPLAY.putRound(row.id, round, row, rec); else REPLAY.put(row.id, row, rec);
  } finally { global.__server_id = prev; }
}
function fight(st, kind, params) {
  const k = kindOf(kind);
  const fail = open(st, k.id);
  if (fail) return fail;
  const p = Array.isArray(params) ? params : [];
  const foeId = Number(p[1]) || Number(p[0]);
  if (foeId === S.currentPlayerId()) return E.arenaSelf();
  BG.flush(S.currentPlayerId(), k.matchKey, "trận mới cùng loại"); // T61
  const foe = rowForFoe(st, k.id, foeId);
  if (!foe) return E.arenaFoe();
  const allowed = fightAllowed(st, k.id);
  if (allowed) return allowed;
  const key = k.matchKey;
  // 1v1 = 1 ván (2 đội: công/thủ); 7v7 và 3v3 = mỗi đội một ván, thắng >= nửa số ván.
  const rounds = k.teams > 2 ? k.teams : 1;
  const needed = Math.floor(rounds / 2) + 1;
  // Đội CÔNG = cột 1..N của `lineupBag[1]` (client gửi CrossSetArenaLineup [1, đội1..N] ngay trước trận).
  const atkCols = ((k.lineupBag(st) || {})[1] || []).map((c) => (Array.isArray(c) ? c : []));
  const atkRecs = [], defRecs = [];
  for (let i = 0; i < rounds; i += 1) {
    // Chưa đặt đội công (lệnh gọi thẳng/audit): dùng ninja của mình theo thứ tự, như đội thủ mặc định (lineupsOf).
    // J274: chế độ chỉ-ninja-thức-tỉnh thì đội dự phòng cũng CHỈ lấy ninja đã thức tỉnh.
    const own = Object.keys(st.heroes).map(Number).filter((id) => !k.onlyAwake ||
      (S.awakeFlag ? S.awakeFlag(st.heroes[id].quality) : Number(st.heroes[id].quality) >= 12));
    const ids = (atkCols[i] || []).filter((id) => st.heroes[id]);
    atkRecs.push(recsOf(st, ids.length ? ids : (atkCols.some((c) => c.length) ? [] : own.slice(i * k.teamSize, (i + 1) * k.teamSize))));
    defRecs.push(SNAP.snapshotTeam(parseRecs(foe["def_heros_" + (i + 1)]), null));
    if (!atkRecs[i].length) return E.invalid("Đội " + (i + 1) + " chưa có người");
    if (!defRecs[i].length) return E.arenaFoe();
  }
  // J304b (CS_PkExplain_rule điều 2): ninja ĐỐI THỦ đã cấm thì mình KHÔNG được dùng để đánh họ. Đọc cấm
  // của đối thủ từ `def_heros_2` (CSV, xem rowFromCard/npcRow). NPC / người chưa cấm ⇒ danh sách rỗng ⇒
  // KHÔNG chặn. Câu từ chối nêu TÊN ninja (heroNameOf) để người chơi biết bỏ ai.
  if (k.id === "1v1") {
    const banned = new Set(idsOf(foe["def_heros_2"]));
    if (banned.size) {
      const hit = atkRecs[0].map((r) => Number(r.hero_id)).filter((id) => banned.has(id));
      if (hit.length) {
        return E.invalidMsg("Không thể dùng ninja bị đối thủ cấm: " + hit.map(heroNameOf).join(", ") +
          " — hãy chọn đội đánh khác");
      }
    }
  }
  MATCH.take(st, key);
  const board = boardFor(k.id, myLevel(st));
  const seeds = [];
  for (let i = 0; i < rounds; i += 1) seeds.push(1 + Math.floor(Math.random() * 2147483646));
  const me = selfRow(st, k.id);
  const prevCd = LIVE.cdAt(st, k.liveKind);
  S.bumpDayCount(k.dayKey);
  const usedBought = LIVE.chargeFightCd(st, k.liveKind, k.dayKey);
  const receipt = MATCH.arm(st, {
    foeId, foeRank: Number(foe.rank) || 0, myRank: rankIn(board, S.currentPlayerId()), seed: seeds[0], seeds,
    // J391: nhiều ván ⇒ heros = MẢNG chuỗi JSON từng ván (CrossNotesView JSON.parse atk_heros_N) dựng từ đúng
    // đội đã đánh; trước là chuỗi đội 1 ⇒ darkNote ghi "[]" mọi ván. 1v1 giữ nguyên chuỗi như cũ.
    atk: { fighter_id: me.fighter_id, player_name: me.player_name, player_lv: me.player_lv, icon: me.icon, heros: rounds > 1 ? atkRecs.map(teamJson) : me["def_heros_1"] },
    foe: { fighter_id: foe.fighter_id, player_name: foe.player_name, player_lv: foe.player_lv, icon: foe.icon, win_count: foe.win_count, heros: rounds > 1 ? defRecs.map(teamJson) : foe["def_heros_1"] },
  }, key);
  // T45b: DỰ PHÒNG luồng cũ (client tự đánh, chốt ở ArenaFightReport) khi engine server không dùng được / mô phỏng lỗi.
  const localReply = () => {
    const out = {
      skipReply: 0, local_fight: 1, fight_data: "", seed: seeds[0], settled: false, reward: {},
      arena_request_id: p[4], foe_id: foeId,
      def_name: String(foe.player_name || ""), def_lv: Number(foe.player_lv) || 1, def_icon: Number(foe.icon) || 10010,
      team_num: k.teams,
    };
    for (let i = 1; i <= k.teams; i += 1) { out["def_heros_" + i] = foe["def_heros_" + i] || "[]"; out["seed_" + i] = seeds[0]; }
    // J304b: 1v1 — hàng 2 là danh sách CẤM của đối thủ (CrossPKEmbattleView.js:396-401 đọc CSV này để
    // làm mờ + chặn ninja), hàng 3 rỗng cho màn đọc tới hàng 3.
    if (k.id === "1v1") { out.def_heros_2 = String(foe.def_heros_2 || ""); out.def_heros_3 = ""; }
    out.def_heros = out["def_heros_1"];
    return out;
  };
  receipt.foeSid = Number(p[1]) ? Number(p[0]) || 0 : 0; // server của người bị đánh (chỉ khi client gửi sid ở tham số 1)
  receipt.charged = 1; // lượt + CD ĐÃ tính lúc mở trận ⇒ report() của client KHÔNG tính lần nữa (lỗi nhân đôi ở T45b)
  if (!SIM.usable()) return localReply();
  // CHỈ MOCK_TEST=1: tham số 6 "WIN"/"LOSE" ép kết quả MỖI ván (đánh lại ván đó với chỉ số bên cần thắng x1000).
  const force = process.env.MOCK_TEST === "1" ? String(p[5] || "") : "";
  // 1v1 = 1 ván; 7v7 = tối đa 7 ván TUẦN TỰ (dừng khi một bên đủ 4) — mỗi ván một job, ván của người khác xen giữa được.
  const runAll = async (opts) => {
    const out = [];
    let aw = 0, dw = 0;
    for (let i = 0; i < rounds && aw < needed && dw < needed; i += 1) {
      let r = await SIM.simulate({ atk: atkRecs[i], def: defRecs[i], seed: seeds[i] }, opts);
      if ((force === "WIN" || force === "LOSE") && r.result !== (force === "WIN")) {
        const want = force === "WIN";
        r = await SIM.simulate(want ? { atk: boostRecs(atkRecs[i]), def: defRecs[i], seed: seeds[i] } : { atk: atkRecs[i], def: boostRecs(defRecs[i]), seed: seeds[i] }, opts);
      }
      out.push(r);
      if (r.result) aw += 1; else dw += 1;
    }
    return out;
  };
  const refund = () => {
    MATCH.take(st, key);
    const m = S.miscGet("dayCounts", () => ({}));
    m[k.dayKey] = Math.max(0, (Number(m[k.dayKey]) || 1) - 1);
    LIVE.setCd(st, k.liveKind, prevCd);
    LIVE.refundBought(st, k.dayKey, usedBought);
  };
  // Chốt (chạy TRONG state người chơi). null = không áp được (biên bản sai dạng).
  const apply = (rs) => {
    if (!Array.isArray(rs) || !rs.length) return null;
    const wins = rs.map((r) => (r.result ? 1 : 2));
    const reps = rs.map((r, i) => REPLAY.validRecord(r.fightData, seeds[i], wins[i] === 1));
    if (reps.some((x) => !x)) return null;
    const isWin = wins.filter((x) => x === 1).length >= needed;
    if (MATCH.pending(st, key) === receipt) MATCH.take(st, key); // T61: không xoá biên nhận trận MỚI
    const row = settleResult(st, k, receipt, isWin, wins);
    if (row) {
      if (rounds === 1) REPLAY.put(row.id, row, reps[0]);
      else reps.forEach((rec, i) => REPLAY.putRound(row.id, i + 1, row, rec));
    }
    if (receipt.defRow) {
      if (rounds === 1) putDefRec(receipt, receipt.defRow, reps[0], 0);
      else reps.forEach((rec, i) => putDefRec(receipt, receipt.defRow, rec, i + 1));
    }
    saveMyCard(st, k.id);
    const lastKey = k.lastKey;
    if (st.misc && st.misc[lastKey]) st.misc[lastKey].server = 1;
    return { isWin: isWin ? 1 : 0, note_id: row ? row.id : 0, wins, reps };
  };
  // HYBRID (T45d): trả NGAY `local_fight` + `server_settle:1`; server mô phỏng NỀN rồi tự chốt (battle/bg_settle.js).
  if (!SYNC_REPLY) {
    // T61: báo cáo client hợp lệ = đúng đối thủ + biên bản ván 1 qua validRecord (đúng seed) + biên nhận còn nguyên.
    const validClient = (pp, j) => Number((pp || [])[0]) === foeId && !!REPLAY.validRecord((pp || [])[3], receipt.seed, Number((pp || [])[1]) === 1) &&
      MATCH.pending(j.state, key) === receipt;
    const job = BG.start({ state: st, kind: key, foeId, receipt, run: runAll, refund, rounds, validClient,
      apply: (rs) => { const x = apply(rs); return x && { isWin: x.isWin, note_id: x.note_id }; } });
    if (!job) return localReply();
    return Object.assign(localReply(), { server_settle: 1 });
  }
  // Chế độ TEST cũ (BATTLE_SYNC_REPLY=1 + MOCK_TEST): reply đồng bộ có biên bản — xem zz_arena.js.
  receipt.server = true; // biên nhận do SERVER chốt: ArenaFightReport của client KHÔNG được áp thay
  const toLocal = (why) => {
    console.log("[cross-arena] " + why + " — chuyển luồng client tự đánh");
    const pend = MATCH.pending(st, key);
    if (!pend || Number(pend.foeId) !== foeId) { refund(); return E.fightExpired(); }
    pend.server = false;
    return localReply();
  };
  const all = runAll({});
  all.catch(() => {});
  return {
    __async: all,
    done: (rs, err) => {
      if (err || !Array.isArray(rs) || !rs.length) return toLocal("mô phỏng trận lỗi: " + (err && err.message));
      const pend = MATCH.pending(st, key);
      if (!pend || Number(pend.foeId) !== foeId || !Array.isArray(pend.seeds) || pend.seeds[0] !== seeds[0]) return E.fightExpired();
      const x = apply(rs);
      if (!x) return toLocal("biên bản engine sai dạng");
      const out = {
        skipReply: 0, useZip: 0, isWin: x.isWin, settled: true, reward: {}, seed: seeds[0],
        arena_request_id: p[4], foe_id: foeId, note_id: x.note_id, wins: x.wins, rounds: rs.length,
      };
      for (let i = 1; i <= k.teams; i += 1) out["fightData" + i] = i <= x.reps.length ? x.reps[i - 1] : "";
      return out;
    },
  };
}

// Áp kết quả MỘT trận (hạng đổi khi thắng người hạng cao hơn, số trận thắng, lịch sử hai bên) — dùng chung
// cho đường server chốt (fight) và biên nhận cũ do client báo (report). Không tiêu lượt/CD ở đây.
function settleResult(st, k, pend, isWin, wins) {
  const board = boardFor(k.id, myLevel(st));
  const myRank0 = rankIn(board, S.currentPlayerId());
  let rankChange = 0;
  if (isWin && Number(pend.foeRank) > 0) {
    // T64: đổi chỗ với ĐÚNG người đã đánh (cùng luật Đấu trường/Lôi Đài), không với người khác đang giữ hạng cũ.
    const target = LADDER.foeTargetRank(pend.foe, Number(pend.foeRank), (id) => rankIn(board, id), (r) => Number(board.byRank[r]) || 0);
    const swap = target ? swapWin(st, k.id, target) : null;
    if (swap) rankChange = swap.myRank0 - swap.foeRank0;
  }
  if (isWin) miscOf(st, k.id).win_count = (Number(miscOf(st, k.id).win_count) || 0) + 1;
  // J391: đủ N ván (7v7 = 7, 3v3 = 3); ván không đánh (dừng sớm khi đủ ván thắng) = 0 ⇒ màn lịch sử bỏ cột đó.
  const w3 = k.teams > 2 && Array.isArray(wins) ? Array.from({ length: k.teams }, (_, i) => Number(wins[i]) || 0) : null;
  pend.defRow = defNote(pend, isWin, -rankChange, w3, Number(miscOf(st, k.id).win_count) || 0);
  return MATCH.note(st, pend, isWin, rankChange, Number(miscOf(st, k.id).win_count) || 0, true, w3);
}

// Dòng lịch sử "BỊ ĐÁNH" cho người bị đánh (có thể ở SERVER KHÁC): online → state sống của họ
// (persist.editOther); offline → dòng chờ trong kho CHUNG (server_state 0) giao vào lịch sử của họ ở
// lần Đăng nhập kế tiếp (mergeDefNotes). NPC không có state ⇒ không ghi.
// T64: dùng CHUNG hàng đợi + hàm dựng dòng với Đấu trường/Lôi Đài (arena_match.defNote → pending_edits).
function defNote(receipt, isWin, foeRankChange, wins, atkWinCount) {
  return MATCH.defNote(receipt, isWin, foeRankChange, wins, atkWinCount);
}
// Chỉ còn xả kho cũ (defNotes ghi trước T64); đường ghi mới KHÔNG dùng kho này.
function mergeDefNotes(st) {
  if (!st || !st.arena) return 0;
  const pid = Number(st.player && st.player.id) || 0;
  if (!pid) return 0;
  const d = data();
  const pend = d.defNotes[String(pid)] || [];
  if (!pend.length) return 0;
  d.defNotes[String(pid)] = [];
  dirty();
  let n = 0;
  for (const rec of pend) {
    const row = rec && rec.row;
    if (!row) continue;
    const hist = kindByMatchKey(rec.kind).hist;
    if (!Array.isArray(st.arena[hist])) st.arena[hist] = [];
    st.arena[hist].unshift(row);
    if (st.arena[hist].length > 20) st.arena[hist].length = 20;
    n += 1;
  }
  return n;
}

// Loại biên nhận Liên server đang mở cho `foeId` (null khi không có) — để ArenaFightReport biết
// chuyển sang đường Liên server. Chỉ ĐỌC, không lấy biên nhận.
function pendingKind(st, foeId) {
  for (const kind of KINDS_ALL) {
    const key = kindOf(kind).matchKey;
    const pend = MATCH.pending(st, key);
    if (pend && Number(pend.foeId) === Number(foeId)) return kind;
  }
  return null;
}

function report(st, kind, params) {
  const k = kindOf(kind);
  const p = Array.isArray(params) ? params : [];
  const foeId = Number(p[0]);
  const isWin = Number(p[1]) === 1;
  const key = k.matchKey;
  const pend = MATCH.pending(st, key);
  if (pend && pend.server) return E.fightExpired(); // T45: trận do SERVER chốt — client không áp thay
  if (pend && Number(pend.foeId) === foeId) {
    MATCH.take(st, key);
    // Lượt + mốc chờ tính ở đây (kết quả THẬT) chỉ cho biên nhận KHÔNG phải do fight() mở (`charged` = đã tính lúc mở trận;
    // T45b tính lần 2 ở đây là lỗi nhân đôi lượt).
    if (!pend.charged) {
      S.bumpDayCount(k.dayKey);
      LIVE.chargeFightCd(st, k.liveKind, k.dayKey);
    }
    const rec = REPLAY.validRecord ? REPLAY.validRecord(p[3], pend.seed, isWin) : null;
    // J391: nhiều ván — client (CrossArenaLive.report) gửi thêm p[4] = kết quả từng ván "1,2,1,…" và p[5] = JSON
    // mảng biên bản từng ván. Hợp lệ khi số ván thắng khớp kết quả chung + mọi biên bản đã đánh qua validRecord.
    // Client cũ không gửi ⇒ vẫn ghi ván 1 = biên bản đã báo, để màn lịch sử có ít nhất một ván xem được.
    let wins = null, reps = null;
    if (k.teams > 2) {
      const ws = String(p[4] || "").split(",").map(Number).slice(0, k.teams);
      let list = null;
      try { list = JSON.parse(String(p[5] || "null")); } catch (e) { list = null; }
      const played = ws.filter((x) => x === 1 || x === 2).length;
      const ok = played > 0 && ws.every((x) => x === 0 || x === 1 || x === 2) && Array.isArray(list) &&
        ((ws.filter((x) => x === 1).length >= Math.floor(k.teams / 2) + 1) === isWin);
      if (ok) {
        const rr = ws.map((x, i) => (x ? REPLAY.validRecord(list[i], pend.seed, x === 1) : ""));
        if (ws.every((x, i) => !x || rr[i])) { wins = ws; reps = rr; }
      }
      if (!wins && rec) { wins = [isWin ? 1 : 2]; reps = [rec]; }
    }
    const row = settleResult(st, k, pend, isWin, wins);
    if (row && rec) REPLAY.put(row.id, row, rec);
    if (pend.defRow && rec) putDefRec(pend, pend.defRow, rec, 0);
    if (row && reps) reps.forEach((r, i) => { if (r) { REPLAY.putRound(row.id, i + 1, row, r); if (pend.defRow) putDefRec(pend, pend.defRow, r, i + 1); } });
    saveMyCard(st, k.id);
    return { isWin: isWin ? 1 : 0, reward: {}, note_id: row ? row.id : 0, replay: rec ? 1 : 0 };
  }
  const last = (st.misc || {})[k.lastKey];
  if (last && Number(last.foeId) === foeId && last.server) return { isWin: Number(last.isWin), reward: {} };
  if (last && Number(last.foeId) === foeId && Number(last.isWin) === (isWin ? 1 : 0)) return { isWin: isWin ? 1 : 0, reward: {} };
  return E.fightExpired();
}

// ---------------------------------------------------------------- thư thưởng 20:00
function mailDayAt(nowSec, hour) {
  const d = new Date((Number(nowSec) || NOW()) * 1000);
  if (d.getHours() < Number(hour)) d.setDate(d.getDate() - 1);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function rankBox(kind, level, rank) {
  const table = (S.CONFIG || {})[kindOf(kind).boxTable] || [];
  const r = Number(rank) || 0;
  return table.find((b) => Number(b.level) === Number(level) && Number(b.box_id) && r >= Number(b.rank_start) && r <= Number(b.rank_end)) || null;
}
// Điểm Duel Coin của thư 7v7 = điểm/giờ của hạng × bonus_rate (cs_arenateam_rank_box); admin ghi đè
// (rankRewards "cross_7v7") là số điểm/giờ ⇒ cũng nhân bonus_rate. MỘT nguồn nhân duy nhất ở đây.
function bonusPoint7(rank) {
  const r = Number(rank) || 0;
  if (!(r >= 1 && r <= MAIL_7V7_MAX_RANK)) return 0;
  const row = rateRowsRaw("7v7").find((x) => r >= Number(x.rank_start) && r <= Number(x.rank_end));
  const rate = row ? (Number(row.bonus_rate) || 1) : 2;
  return Math.max(0, Math.floor(hourRate("7v7", r) * rate));
}
// J340 (người dùng 19/11): THƯ 7v7 22:00 = Chìa bạc + Duel Coin theo hạng — bảng này là bảng thư 1v1
// của J311 chuyển nguyên sang (J311 gắn nhầm chỗ). Dải [từ hạng, đến hạng, Chìa bạc, Duel Coin LSV].
const SILVER_KEY_ID = 10420;
const REWARD_7V7 = [   // người chơi chốt 18/11 cho thư LSV (nay thuộc 7v7), top 200 = MAIL_7V7_MAX_RANK
  [1, 1, 400, 6000], [2, 2, 300, 4500], [3, 3, 230, 3500], [4, 5, 170, 2600], [6, 10, 130, 1900],
  [11, 20, 95, 1300], [21, 50, 75, 900], [51, 100, 55, 600], [101, 200, 40, 400],
];
const SILVER_KEY_7V7 = REWARD_7V7.map((b) => [b[0], b[1], b[2]]);
const COIN_7V7 = REWARD_7V7.map((b) => [b[0], b[1], b[3]]);
const pickBand = (t, r) => { const x = t.find((b) => r >= b[0] && r <= b[1]); return x ? x[2] : 0; };
function silverKeys7v7(rank) { return pickBand(SILVER_KEY_7V7, Number(rank) || 0); }
function coin7v7(rank) { return pickBand(COIN_7V7, Number(rank) || 0); }
// J340: thư 1v1 CHỈ Hoa Hồng — số lượng = dòng item_id 10120 trong `box_drop` của rương mà
// `cs_arena_rank_box` chọn theo (hạng, dải cấp), y hệt cs_boss lấy hoa từ rương Boss LSV.
const FLOWER_ID = 10120;
function flowersOfBox(boxId) {
  const rows = S.boxDropRows ? S.boxDropRows(Number(boxId)) : [];
  const f = rows.find((r) => Number(r.type) === 1 && Number(r.item_id) === FLOWER_ID);
  return f ? Number(f.amount) || 0 : 0;
}
function roses1v1(level, rank) {
  const row = rankBox("1v1", level, rank);
  return row ? flowersOfBox(row.box_id) : 0;
}
// J326: mặc định admin (box-type: 1 = vật phẩm, 14 = Duel Coin LSV; thư đổi coin ra bonus_point). Một nguồn với bảng trao.
const COIN_BOX_TYPE = 14;
// J340: mặc định admin cross_1v1 = ĐÚNG thư đang trao: Hoa Hồng theo (hạng, dải cấp), KHÔNG KC/vàng/chìa.
function defaultRows1v1() {
  const out = [];
  for (const r of (S.CONFIG || {}).cs_arena_rank_box || []) {
    const a = Number(r.rank_start), b = Number(r.rank_end), box = Number(r.box_id);
    if (!(a > 0) || !box) continue;
    const fl = flowersOfBox(box);
    if (fl > 0) out.push({ rank_start: a, rank_end: b, level: Number(r.level) || 0, point: null, items: [{ type: 1, item_id: FLOWER_ID, amount: fl }] });
  }
  return out;
}
// J340: mặc định admin cho THƯ 7v7 (khoá riêng `cross_7v7_mail` để không đụng `cross_7v7` = Xu theo GIỜ).
function defaultRows7v7Mail() {
  return REWARD_7V7.map((b) => ({ rank_start: b[0], rank_end: b[1], level: 0, point: null, items: [
    { type: 1, item_id: SILVER_KEY_ID, amount: b[2] }, { type: COIN_BOX_TYPE, item_id: 0, amount: b[3] } ] }));
}
// Danh sách quà admin ghi đè (box-type) => {items (ActiveItem), bonusPoint}: coin LSV tách ra bonus_point như thư mặc định.
function splitOverrideMail(ov) {
  const list = Array.isArray(ov) ? ov : [];
  const coin = list.filter((r) => Number(r.type) === COIN_BOX_TYPE).reduce((a, r) => a + (Number(r.amount) || 0), 0);
  return { items: require("./rank_rewards").mailItems(list.filter((r) => Number(r.type) !== COIN_BOX_TYPE)), bonusPoint: coin };
}
// MỘT nguồn cho THƯ hạng LSV 1v1/7v7: server (pendingMails) và script bù (deploy/send_cs1_rose_comp.js)
// cùng gọi hàm này ⇒ số trong thư, số trong admin mặc định và số script gửi không bao giờ lệch.
function mailJob(kindId, rank, level) {
  const RR = require("./rank_rewards");
  const r = Number(rank) || 0;
  if (kindId === "7v7") {
    if (!(r >= 1 && r <= MAIL_7V7_MAX_RANK)) return null;
    const ov = RR.rewardFor("cross_7v7_mail", r, { level });
    if (Array.isArray(ov)) { const sp = splitOverrideMail(ov); return sp.items.length || sp.bonusPoint > 0 ? sp : null; }
    const keys = silverKeys7v7(r), coin = coin7v7(r);
    if (!(keys > 0 || coin > 0)) return null;
    return { items: keys > 0 ? [{ type: 1, item_id: SILVER_KEY_ID, amount: keys }] : [], bonusPoint: coin };
  }
  if (kindId === "1v1") {
    const ov = RR.rewardFor("cross_1v1", r, { level });
    if (Array.isArray(ov)) { const sp = splitOverrideMail(ov); return sp.items.length || sp.bonusPoint > 0 ? sp : null; }
    const rose = roses1v1(level, r);
    return rose > 0 ? { items: [{ type: 1, item_id: FLOWER_ID, amount: rose }], bonusPoint: 0 } : null;
  }
  return null;
}
// Chữ luật điều 6 của 1v1: Hoa Hồng theo hạng của DẢI CẤP THẤP NHẤT (như cs_boss.flowerText).
function flowerText() {
  const rows = (S.CONFIG && S.CONFIG.cs_arena_rank_box) || [];
  const lv = rows.length ? Number(rows[0].level) : 0;
  return rows.filter((r) => Number(r.level) === lv && Number(r.box_id)).map((r) => {
    const a = Number(r.rank_start), b = Number(r.rank_end);
    return (a === b ? "hạng " + a : "hạng " + a + "-" + b) + ": " + flowersOfBox(r.box_id);
  }).join(", ");
}
function bandText(t, unit) {
  return t.map((b) => (b[0] === b[1] ? "hạng " + b[0] : "hạng " + b[0] + "-" + b[1]) + ": " + b[2] + (unit ? " " + unit : "")).join(", ");
}
function rateRowsRaw(kind) { return (S.CONFIG || {})[kindOf(kind).boxTable] || []; }

// Ảnh chụp hạng lúc tới giờ thư (kể cả người offline): snap[kind][day] = {pid: hạng}, giữ 3 kỳ gần nhất.
function snapshotAll(nowSec) {
  const d = data();
  d.snap = d.snap || {};
  let changed = false;
  try { sweepStale(); } catch (e) { console.log("[cross] J428 sweepStale lỗi: " + (e && e.message)); }
  for (const kind of KINDS_ALL) {
    const day = mailDayAt(nowSec, kindOf(kind).mailHour);
    const bag = (d.snap[kind] = d.snap[kind] || {});
    if (bag[day]) continue;
    const ranks = {};
    for (const board of Object.values(d.boards[kind] || {})) {
      for (const [r, pid] of Object.entries(board.byRank || {})) {
        const rank = Number(r), id = Number(pid);
        if (id > 0 && rank >= 1 && (!ranks[id] || rank < ranks[id])) ranks[id] = rank;
      }
    }
    bag[day] = ranks;
    for (const old of Object.keys(bag).sort().slice(0, -SNAP_KEEP_DAYS)) delete bag[old];
    changed = true;
  }
  if (changed) dirty();
}
// Các kỳ chưa phát cho người chơi này (cũ → mới): mỗi kỳ còn ảnh chụp 1 thư theo hạng LÚC ĐÓ; kỳ hiện tại
// chưa có ảnh chụp thì dùng hạng hiện tại.
function pendingMails(st, kind, nowSec) {
  const k = kindOf(kind);
  const day = mailDayAt(nowSec, k.mailHour);
  const m = miscOf(st, k.id);
  if (!m.mailDay) { m.mailDay = day; return []; }   // tài khoản mới: kỳ này chưa kết thúc
  if (day <= m.mailDay) return [];
  // Người chơi của CHÍNH state truyền vào (due/dueAll chạy cho người đang online, không phải state
  // của lệnh đang chạy).
  const pid = Number(st.player && st.player.id) || S.currentPlayerId();
  const level = myLevel(st);
  const bag = (data().snap || {})[k.id] || {};
  const days = Object.keys(bag).filter((x) => x > m.mailDay && x <= day);
  if (!days.includes(day)) days.push(day);
  days.sort();
  const out = [];
  for (const d of days) {
    const rank = bag[d] ? Number(bag[d][pid]) || 0 : rankIn(boardFor(k.id, level), pid);
    if (!(rank > 0)) continue;
    // J340: THƯ hạng LSV (một nguồn `mailJob`): 7v7 = Chìa bạc + Duel Coin theo REWARD_7V7; 1v1 = chỉ
    // Hoa Hồng theo rương `cs_arena_rank_box` (KHÔNG KC/vàng/chìa). Admin: `cross_7v7_mail` / `cross_1v1`.
    if (k.id === "1v1" || k.id === "7v7") {
      const job = mailJob(k.id, rank, level);
      if (job) out.push({ day: d, rank, level, boxId: 0, items: job.items, bonusPoint: job.bonusPoint, team: k.id });
      continue;
    }
    const row = rankBox(k.id, level, rank);
    out.push({ day: d, rank, level, boxId: row ? Number(row.box_id) : 0, team: k.id });
  }
  return out;
}
async function due(st, nowSec) {
  const state = st || S.getState();
  if (!state || !state.player) return [];
  snapshotAll(nowSec);
  const out = [];
  for (const kind of KINDS_ALL) {
    const jobs = pendingMails(state, kind, nowSec);
    if (!jobs.length) continue;
    // đánh dấu TRƯỚC await (tick chồng nhau không gửi 2 thư)
    miscOf(state, kind).mailDay = mailDayAt(nowSec, kindOf(kind).mailHour);
    for (const job of jobs) {
      if (job.boxId || (job.items && job.items.length) || job.bonusPoint > 0) {
        const params = { rank: job.rank, kind: "cross_" + job.team + "_" + job.day };
        if (job.bonusPoint > 0) params.bonus_point = job.bonusPoint;
        await MAIL.sendSystem(state.player.id, {
          message_type: kindOf(kind).mailType, box_id: job.boxId, attachments: job.items || [],
          params,
          title: "", body: "", send_name: "Hệ thống", source: "cross_" + job.team,
        });
        await MAIL.refresh(state);
      }
      out.push(job);
    }
  }
  return out;
}
async function dueAll(nowSec) {
  await ensureLoaded();
  if (!loaded) return [];
  snapshotAll(nowSec);
  const out = [];
  for (const st of S.onlineStates()) {
    try {
      for (const job of await due(st, nowSec)) {
        out.push({ character_id: Number(st.player.id), rank: job.rank, box_id: job.boxId, day: job.day, team: job.team });
      }
    } catch (e) { console.log("[cross-arena] không phát được thư hạng: " + e.message); }
  }
  return out;
}

module.exports = {
  addFights, buyKind, clearBuyCd,
  MAIL_HOUR, MAIL_HOUR_7V7, MAIL_7V7_MAX_RANK, HOUR_POINT_7V7, SILVER_KEY_ID, FLOWER_ID, REWARD_7V7, COIN_BOX_TYPE, defaultRows1v1, defaultRows7v7Mail, splitOverrideMail, mailJob, flowerText, flowersOfBox, roses1v1, SILVER_KEY_7V7, COIN_7V7, silverKeys7v7, coin7v7, bandText, snapshotAll, bonusPoint7, Q_BAN, Q_BAN_MIN, BAN_MAX, hourRate, rateRows,   // T181: rule_vars.js đọc đúng hằng/bảng đang chạy
  NAME, CROSS_SERVER, KINDS, LEVELS, levelOf, maxLvOf, idle, data, save: dirty, ensureLoaded, saveAllCards, refreshCards, saveMyCard,
  open, status, info, matchFighters, ranks, allRankInfo, playerInfo, setLineup, history, historyInfo, clearCd,
  claimPoint, accruePoint, bankAt,   // J304: tích luỹ Duel Coin 7v7 theo giờ (bỏ receivePoint 1 lần/ngày)
  due, dueAll, fightAllowed, shownFoes, fight, report, pendingKind, mergeDefNotes, swapWin,
  teamsPower,   // J489: chiến lực thẻ = tổng mọi đội
  rankOf: (st, kind) => rankIn(boardFor(kindOf(kind).id, myLevel(st)), S.currentPlayerId()),
};
