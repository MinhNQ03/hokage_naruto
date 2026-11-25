// J120 — Đấu Trường Giới Hạn (Arena Limited): toàn bộ phần server của chế độ.
//
// NGUỒN (không đoán):
//  · Client: work/client/src/modules/pk/ArenaLimitedView.js — Info (:1063, listener đọc `data.data`),
//    Opponents (:1246, `data.fighters`), Lineup (:560 tấn công / :635 phòng thủ, trả CẢ object info),
//    Fight (:632, listener đọc `result.fight_data` / `isWin` / `newRank`), Rank (:787, `data.ranks`),
//    History (:844, `data.history` → mỗi dòng `row.result.fight_data`), ClearCD (:1178), BuyFights (:1186).
//  · Luật (người dùng chốt 10/11): (1) danh sách tướng được phép theo kỳ do ADMIN cấu hình, tướng
//    ngoài danh sách bị CẤM ở cả đội công và đội thủ; (2) mỗi đội tối đa 5 tướng SỞ HỮU trong danh
//    sách hôm nay; (3) 5 lượt đấu miễn phí/ngày, cách nhau 10 phút; (4) BXH + đội hình reset khi sang
//    kỳ mới (tuần/tháng theo cấu hình), lượt đấu/cooldown reset 00:00 UTC+7; (5) quà ngày qua Thư lúc
//    00:00 UTC+7 nếu đấu ≥3 trận.
//  · BA LUẬT CHỐT 10/11 (J125): (a) "Mua lượt" dùng ĐÚNG nguồn của Đấu trường thường = goods2 id 3001
//    (`ConfigGoods2.ID_PK_BUY`, ConfigGoods.js:98; PkView.js:180-182/551) — dòng thứ `buyCount`, giá
//    `price` theo `price_type`, số lượt `value`, trần = số dòng + cổng `need_vip_lv` như BuyGoods2
//    (zzz_shop.js:80-118); (b) quà hạng r ≥ 2 GIẢM THEO TỈ LỆ kim cương của Đấu trường thường cùng
//    hạng — đọc `arena_rank_box` (hạng → box_id) + `box_drop` type 5 = kim cương (state.js grant());
//    (c) giá "Xóa CD" = `ARENA_CD_COST_STONE` (ConfigData.global_var, = 50), y như ClearArenaFightCD
//    (zzz_charges.js:38).
//  · Đấu trận: dùng lại ĐÚNG đường của Đấu trường thường — engine `battle/pool` mô phỏng, biên bản
//    kiểm dạng bằng `arena_replay.validRecord` (không tự chế luật replay), đội thủ NPC sinh bằng
//    `arena_ladder.npcRow/npcTeam`. Không sửa `zz_arena.js`/`arena_ladder.js`/`dark_arena.js`.
"use strict";
const S = require("./state");
const { E } = require("./errors");   // module export = { E, CODE } (index.js:67 dùng đúng kiểu này)
const LADDER = require("./arena_ladder");
const SNAP = require("./hero_snapshot");
const REPLAY = require("./arena_replay");
const SIM = require("./battle/pool");
const STORE = require("./server_store");
const mailStore = require("./mail_store");
const dbcfg = require("./db/config");
require("./vn_time");   // TZ = Asia/Ho_Chi_Minh ⇒ mọi mốc "00:00 UTC+7" là giờ máy của tiến trình

const DAILY_FIGHTS = 5;      // luật 3
const CD_SEC = 600;          // luật 3: 10 phút giữa hai trận
const TEAM_SIZE = 5;         // luật 2
const BUY_FIGHTS = 5;        // dự phòng khi ConfigData thiếu dòng — nguồn thật là `value` của goods2 3001
const OPPONENTS = 3;         // ArenaLimitedView.js:1253 vẽ đúng 3 ô đối thủ
const HIST_MAX = 20;         // như Đấu trường thường (arena_match giữ 20 dòng)
const MIN_FIGHTS_FOR_MAIL = 3;   // luật 5
const BAG = "limitedArena";
const BOARD_NAME = "limitedArenaBoard";   // server_state(name), MỖI server một bảng (như 'arena')
const TOP_ROWS = 50;                      // ArenaRank: hạng 1..50, hạng của mình ngoài top thì thêm 1 dòng
const CFG_NAME = "limitedArenaCfg";   // server_state(name) của server_id 0 (dùng chung mọi server)
const CFG_TTL_MS = 1000;

const pad = (n) => (n < 10 ? "0" + n : "" + n);
// J422 (người dùng 25/11): quà ngày CHỐT lúc giờ tổng kết của Đấu trường thường (tunable `arena.mail_hour`,
// prod 21) — không còn 00:00, không còn điều kiện đánh đủ 3 trận: ai có hạng lúc chốt là có quà theo hạng.
const mailHour = () => { const h = Number(require("./tunables").get("arena.mail_hour")); return h >= 0 && h <= 23 ? h : 21; };
// Kỳ quà = ngày của mốc chốt GẦN NHẤT đã qua (trước <giờ>:00 vẫn là kỳ hôm qua) — cùng công thức side_effects.mailDayAt.
function periodKey(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  if (d.getHours() < mailHour()) d.setDate(d.getDate() - 1);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
const sidOf = (serverId) => Number(serverId === undefined ? S.server_id : serverId) || 1;
const myPid = () => Number(S.currentPlayerId()) || 0;
// J131: tên/cấp hiển thị trong BXH = ĐÚNG nguồn của Đấu trường thường (zz_arena.js adminRow:
// `p.team_name` / `p.team_lv`), KHÔNG phải S.player.name / S.player.lv (rỗng ⇒ "Đội vô danh" LV1).
const meAttr = () => global.__player || {};
const teamName = () => String(meAttr().team_name || "");
const teamLv = () => Number(meAttr().team_lv) || 1;
const nowSec = () => Math.floor(Date.now() / 1000);
const clearCdCost = () => Number(S.GV.ARENA_CD_COST_STONE) || 50;
// "Mua lượt" = ĐÚNG nguồn Đấu trường thường: goods2 id 3001 (`ConfigGoods2.ID_PK_BUY`,
// ConfigGoods.js:98), client lấy dòng `Config.goods2[3001][count+1]` (PkView.js:180-182) rồi gửi
// `BuyGoods2 [3001]` (:551); server `BuyGoods2` (zzz_shop.js:80-118) lấy dòng thứ `goods2Count`, trừ
// `price` theo `price_type`, cộng `value` lượt, chặn bằng `need_vip_lv`, hết dòng ⇒ mã BUY_LIMIT.
// Chế độ này giữ bộ đếm RIÊNG (`bag().buyCount`, reset 00:00 UTC+7) nhưng dùng cùng bảng giá/trần.
const PK_GOODS_ID = 3001;    // ConfigGoods2.ID_PK_BUY
const pkRows = () => ((S.CONFIG && S.CONFIG.goods2) || [])
  .filter((r) => Number(r.id) === PK_GOODS_ID)
  .sort((a, b) => Number(a.buy_count) - Number(b.buy_count));
const pkRow = () => pkRows()[Number(bag().buyCount) || 0] || null;
const buyPrice = () => Number((pkRow() || {}).price) || 0;      // giá dòng hiện tại (KC), 0 = không có dòng
const buyFightsStep = () => Number((pkRow() || {}).value) || BUY_FIGHTS;
const buyMax = () => pkRows().length;

// ---------------------------------------------------------------- cấu hình ADMIN (server_state)
const DEF_CFG = { heroes: [], cycle: "week" };
let cfgCache = { at: 0, value: DEF_CFG };
let cfgPromise = null;   // đang nạp ⇒ mọi lời gọi cùng chờ MỘT promise (không trả DS mặc định khi chưa nạp xong)
function parseCfg(data) {
  const d = data || {};
  const cycle = String(d.cycle || "").toLowerCase() === "month" ? "month" : "week";
  const heroes = Array.isArray(d.heroes) ? d.heroes.map(Number).filter((n) => n > 0) : [];
  return { heroes, cycle };
}
function loadCfg() {
  if (cfgPromise) return cfgPromise;
  cfgPromise = dbcfg.pool.query("SELECT data FROM server_state WHERE server_id = 0 AND name = $1", [CFG_NAME])
    .then((r) => { cfgCache = { at: Date.now(), value: parseCfg(r.rows[0] && r.rows[0].data) }; })
    .catch(() => { cfgCache.at = Date.now(); })
    .then(() => { cfgPromise = null; });
  return cfgPromise;
}
function cfgReady() { return cfgCache.at > 0; }
// Handler/listener gọi trước khi cfgReady() ⇒ phải đợi đúng lần nạp này, không đọc DS mặc định.
function ensureCfg() { return cfgReady() ? Promise.resolve() : (loadCfg() || cfgPromise || Promise.resolve()); }
// Chờ CẢ cấu hình lẫn bảng hạng (whenBoard không tự chờ trong `done`, nên phải chờ trước khi gọi handler).
function ensureReady() { return Promise.all([ensureCfg(), boardReady() || null]); }
// Đọc ĐỒNG BỘ cho handler: trả giá trị đang có, quá CFG_TTL_MS thì nạp lại ở nền (như tunables).
function cfg() {
  if (!cfgCache.at || Date.now() - cfgCache.at > CFG_TTL_MS) loadCfg();
  return cfgCache.value;
}

// ---------------------------------------------------------------- ngày / kỳ (giờ VN)
function dayKey(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
// Kỳ = ISO week (thứ Hai → Chủ nhật) hoặc tháng, theo cấu hình ADMIN. Đổi cấu hình tuần⇔tháng cũng
// đổi chuỗi kỳ ⇒ BXH + đội hình reset đúng luật 4.
function revision(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  if (cfg().cycle === "month") return d.getFullYear() + "-M" + pad(d.getMonth() + 1);
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (t.getDay() + 6) % 7;                       // 0 = thứ Hai
  t.setDate(t.getDate() - dow + 3);                       // thứ Năm của tuần ISO
  const firstThu = new Date(t.getFullYear(), 0, 4);
  const week = 1 + Math.round(((t - firstThu) / 86400000 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  return t.getFullYear() + "-W" + pad(week);
}

// ---------------------------------------------------------------- danh sách tướng được phép
let heroMap = null;
function heroCfg(id) {
  if (!heroMap) {
    heroMap = {};
    for (const r of (S.CONFIG && S.CONFIG.hero) || []) heroMap[Number(r.id)] = r;
  }
  return heroMap[Number(id)] || null;
}
function allHeroIds() {
  if (!heroMap) heroCfg(0);
  return Object.keys(heroMap).map(Number).sort((a, b) => a - b);
}
// Rỗng = ADMIN chưa cấu hình ⇒ mọi tướng trong ConfigData đều được phép (nói rõ trong report).
function allowedIds() {
  const list = cfg().heroes;
  if (!list.length) return allHeroIds();
  return list.filter((id) => !!heroCfg(id));
}
function isAllowed(id) { return allowedIds().indexOf(Number(id)) >= 0; }
// J129 (B): admin đổi danh sách giữa kỳ ⇒ bỏ tướng KHÔNG còn được phép khỏi đội đã lưu.
function allowedTeam(ids) { return (ids || []).map(Number).filter((id) => isAllowed(id)); }
function allowedRecs(recs) { return (recs || []).filter((h) => h && isAllowed(Number(h.hero_id))); }
function qualityOf(id) {
  const own = S.heroes[Number(id)] || {};
  const c = heroCfg(id) || {};
  return Number(own.quality) || Number(c.quality) || 1;
}
function heroRows() {
  return allowedIds().map((id) => ({
    id, name: String((heroCfg(id) || {}).name || ("Ninja " + id)), owned: S.heroes[id] ? 1 : 0,
  }));
}
function heroIds(ids) {
  const out = [];
  for (const raw of ids) {
    const id = Number(raw) || 0;
    if (!id || out.indexOf(id) >= 0) continue;
    out.push(id);
  }
  return out;
}

// ---------------------------------------------------------------- trạng thái người chơi
function bag() {
  if (!S.misc.limitedArena) S.miscGet(BAG, () => ({}));   // đọc thẳng khoá để state_audit phân loại được
  const b = S.misc.limitedArena;
  const rev = revision(), day = dayKey();
  // T265: quà ngày cũ chưa phát (due chưa chạy) mà người chơi đã mở màn hình sau 00:00 ⇒ lưu lại trước khi reset,
  // nếu không sang ngày mới b.day đổi + b.fights về 0 ⇒ mất thư (nhất là ngày cuối kỳ).
  if (!b.mailVer && b.day && b.day !== day && b.mailDay === b.day && (Number(b.fights) || 0) >= MIN_FIGHTS_FOR_MAIL && !b.pend) {
    b.pend = { day: b.day, rev: b.revision, rank: Number(b.rank) || 0 };
  }
  if (b.revision !== rev) {          // luật 4: sang kỳ mới ⇒ đội hình + lịch sử + hạng của kỳ cũ bỏ
    b.revision = rev; b.attack = []; b.defense = []; b.history = []; b.seq = 0; b.foes = []; b.rank = 0;
  }
  if (b.day !== day) {               // 00:00 UTC+7: lượt đấu / lượt mua / cooldown reset
    b.day = day; b.fights = 0; b.buyCount = 0; b.lastFightTime = 0; b.foes = [];
  }
  if (!b.mailDay) { b.mailDay = periodKey(); b.mailVer = 2; }   // J422: kỳ quà mới chốt lúc mail_hour
  if (!Array.isArray(b.attack)) b.attack = [];
  if (!Array.isArray(b.defense)) b.defense = [];
  if (!Array.isArray(b.history)) b.history = [];
  if (!Array.isArray(b.foes)) b.foes = [];
  return b;
}
// Số lượt đã mua = tổng `value` của các dòng đã mua (mọi dòng 3001 đều value 5, nhưng đọc config).
const boughtFights = () => {
  const rows = pkRows();
  const n = Number(bag().buyCount) || 0;
  if (!rows.length) return n * BUY_FIGHTS;                    // config thiếu ⇒ giữ như trước
  return rows.slice(0, n).reduce((a, r) => a + (Number(r.value) || 0), 0);
};
const dailyFights = () => DAILY_FIGHTS + boughtFights();

// ---------------------------------------------------------------- bảng xếp hạng (theo server, theo kỳ)
// COPY LUẬT Đấu trường thường (arena_ladder) trên bảng RIÊNG của Đấu Trường Giới Hạn:
//  · mỗi người giữ ĐÚNG MỘT hạng; hạng nào không có người thật thì NPC giữ (dùng chung npcRow/npcTeam)
//  · người mới vào bốc NGẪU NHIÊN một hạng trống trong [START_MIN, START_MAX], KHÔNG phải hạng cuối
//    (bản trước ghép vào cuối mảng `rows` ⇒ người đầu tiên = hạng 1, trùng NPC hạng 1)
//  · bảng lưu Postgres server_state(name 'limitedArenaBoard') theo server ⇒ restart không mất hạng
// J130: bảng hạng nằm trong DB nên phải NẠP XONG trước khi cấp hạng. Bản trước nạp ở nền rồi trả lời
// ngay ⇒ lệnh đầu tiên sau khi restart thấy bảng RỖNG, enter() cấp hạng NGẪU NHIÊN MỚI (2000..4000) và
// ghi đè DB ⇒ hạng màn hình (175) ≠ hạng dùng ở Opponents/Fight ⇒ thắng hạng số lớn hơn vẫn "đổi hạng".
const BOARD_READY = new Map();   // boardKey(sid) -> Promise nạp xong (mỗi kỳ nạp MỘT lần)
const CHAIN = new Map();    // sid -> Promise ghi tuần tự (hai UPSERT không chen nhau)
const boardKey = (sid) => String(sid) + "|" + revision();

function ladder(serverId) {
  const sid = sidOf(serverId);
  const store = STORE.forServer(sid);
  const rev = revision();
  let l = store[BAG];
  if (!l || l.revision !== rev || !l.byRank) {   // luật 4: sang kỳ mới ⇒ bảng kỳ cũ bỏ; bảng dạng cũ {rows} (trước J128, không có byRank) ⇒ dựng lại
    // Giữ bảng kỳ cũ để phát thư quà ngày CUỐI kỳ (00:00 thứ Hai) đúng hạng cuối kỳ (T265).
    if (l && l.byRank && l.revision && l.revision !== rev) store[BAG + "Prev"] = { revision: l.revision, byRank: l.byRank, snap: l.snap || null };
    l = store[BAG] = { revision: rev, byRank: {}, seq: 0 };
    loadBoard(sid, l);
  }
  return l;
}
function rankOf(l, pid) {
  const id = Number(pid) || 0;
  const book = (l && l.byRank) || {};
  for (const k of Object.keys(book)) if (Number(book[k] && book[k].pid) === id) return Number(k);
  return 0;
}
// J422: chụp hạng của MỌI người trong bảng ngay khi qua mốc chốt (lệnh đầu tiên sau <giờ>:00 — nhịp phút
// dueAll của người online, hoặc trận đầu tiên sau mốc: applyFight gọi TRƯỚC khi đổi hạng). Không ai đánh sau
// mốc ⇒ bảng không đổi ⇒ chụp muộn vẫn đúng hạng lúc chốt. Bảng chưa nạp xong DB ⇒ chưa chụp.
const settleMs = (day) => { const q = String(day).split("-"); return new Date(Number(q[0]), Number(q[1]) - 1, Number(q[2]), mailHour()).getTime(); };
function ensureSnap(l, serverId, ms) {
  if (!l || !l.byRank || (l.loading && !l.loaded)) return;
  const day = periodKey(ms);
  if (l.snap && l.snap.day === day) return;
  if (l.revision !== revision(settleMs(day))) return;   // bảng kỳ MỚI (sang thứ Hai) ⇒ không chụp thay cho mốc của kỳ cũ
  const ranks = {};
  for (const k of Object.keys(l.byRank)) { const e = l.byRank[k]; if (e && Number(e.pid) > 0) ranks[Number(e.pid)] = Number(k); }
  l.snap = { day, ranks };
  saveBoard(serverId, l);
}
// Hạng chốt của pid ở kỳ `day`: bảng chụp (kỳ này hoặc kỳ cũ) ⇒ không có thì hạng hiện có trong bảng.
function snapRank(serverId, pid, day) {
  const l = ladder(serverId);
  const prev = STORE.forServer(sidOf(serverId))[BAG + "Prev"];
  for (const src of [l, prev]) if (src && src.snap && src.snap.day === day) return Number(src.snap.ranks[Number(pid)]) || 0;
  const rev = revision(settleMs(day));                   // không có ảnh chụp ⇒ bảng CÙNG kỳ với mốc chốt
  if (l && l.revision === rev) return rankOf(l, pid) || 0;
  if (prev && prev.revision === rev) return rankOf(prev, pid) || 0;
  return 0;
}
// Hạng trống: ngẫu nhiên trong [START_MIN, START_MAX] như Đấu trường thường; hết chỗ mới quét rộng.
function emptyRank(l, rnd) {
  const rand = typeof rnd === "function" ? rnd : Math.random;
  const book = (l && l.byRank) || {};
  const min = Number(LADDER.START_MIN) || 2000, max = Number(LADDER.START_MAX) || 4000;
  for (let i = 0; i < 128; i += 1) {
    const r = min + Math.floor(rand() * (max - min + 1));
    if (!book[r]) return r;
  }
  for (let r = min; r <= max; r += 1) if (!book[r]) return r;
  for (let r = 1; r <= Number(LADDER.MAX_RANK); r += 1) if (!book[r]) return r;
  return 0;
}
// THẮNG người hạng cao hơn ⇒ đổi chỗ; thắng người hạng thấp hơn (hoặc hoà/thua) ⇒ giữ nguyên hạng.
// Người bị lấy hạng tụt xuống đúng hạng của mình; nếu hạng kia là NPC thì hạng cũ trở lại tay NPC.
function swapWin(l, pid, myRank, foeRank) {
  const a = Number(myRank) || rankOf(l, pid), t = Number(foeRank) || 0;
  if (!a || !t || t >= a) return a;
  const me = l.byRank[a], other = l.byRank[t];
  if (!me || Number(me.pid) !== Number(pid)) return a;
  delete l.byRank[a];
  l.byRank[t] = me;
  if (other) l.byRank[a] = other;
  return t;
}
function cardAt(l, rank) {
  const r = Number(rank);
  const row = l.byRank[r];
  if (row) return rowCard(row, r);
  const npc = LADDER.npcRow(r);
  npc.info_cmd = INFO_CMD;   // dòng NPC Limited cũng mở chi tiết bằng lệnh của Limited
  return npc;
}
// Nạp bảng đã lưu (một lần/tiến trình/kỳ). Người chơi ĐANG có trong kỳ (vừa xếp hạng) được giữ nguyên,
// người trong bảng cũ được xếp lại theo luật người mới — không hai người cùng hạng, không ai hạng 1 trùng NPC.
function loadBoard(sid, l) {
  const key = boardKey(sid);
  const prev = BOARD_READY.get(key);
  if (prev) { l.loading = prev; return prev; }   // đã nạp / đang nạp ⇒ dùng lại, không đọc DB lần hai
  const p = dbcfg.pool
    .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [sid, BOARD_NAME])
    .then((r) => {
      const d = r.rows[0] && r.rows[0].data;
      if (d && l.revision === revision() && l.revision === d.revision) { adoptBoard(l, d); saveBoard(sid, l); }
      else if (d && d.revision && d.revision !== l.revision) STORE.forServer(sid)[BAG + "Prev"] = { revision: d.revision, byRank: d.byRank || {}, snap: d.snap || null };  // sau restart đầu kỳ mới: bảng cũ còn trong DB
      l.loaded = true;                             // đọc DB xong (kể cả bảng trống) ⇒ lệnh sau khỏi chờ
      return l;
    })
    .catch((e) => { console.log("[limited_arena] nạp bảng hạng: " + e.message); l.loaded = true; return l; });
  l.loading = p;
  BOARD_READY.set(key, p);
  return p;
}
function adoptBoard(l, d) {
  const book = (d && d.byRank) || {};
  const legacy = Array.isArray(d && d.rows) ? d.rows : [];
  const list = Object.keys(book).map((k) => ({ rank: Number(k), entry: book[k] }))
    .concat(legacy.map((entry) => ({ rank: 0, entry })));
  for (const it of list) {
    const e = it.entry;
    if (!e || !Number(e.pid) || rankOf(l, e.pid)) continue;
    const rank = it.rank && !l.byRank[it.rank] ? it.rank : emptyRank(l);
    if (rank) l.byRank[rank] = Object.assign({}, e);
  }
  dedupe(l);                                       // J130: DB cũ có thể có 2 dòng cùng pid ⇒ giữ 1 dòng
  l.seq = Math.max(Number(l.seq) || 0, Number(d && d.seq) || 0);
  if (d && d.snap && !l.snap) l.snap = d.snap;     // J422: bảng chốt lúc mail_hour sống qua restart
}
// J130: mỗi pid CHỈ một dòng trong byRank. rankOf trả dòng ĐẦU theo số hạng tăng dần, nên hai dòng cùng
// pid làm hạng hiển thị / Opponents / Fight đọc hai dòng khác nhau (hạng màn hình 175, hạng dùng 894).
// Giữ hạng NHỎ nhất (= hạng cao nhất, cũng là dòng enter()/Info đang hiển thị), bỏ các dòng trùng.
function dedupe(l) {
  const book = (l && l.byRank) || {};
  const seen = new Set();
  let dropped = 0;
  for (const k of Object.keys(book).map(Number).sort((a, b) => a - b)) {
    const pid = Number(book[k] && book[k].pid) || 0;
    if (!pid) continue;
    if (seen.has(pid)) { delete book[k]; dropped += 1; continue; }
    seen.add(pid);
  }
  return dropped;
}
// Lệnh chạm bảng hạng: bảng CHƯA nạp xong thì trả lời SAU khi nạp (index.js hiểu `{__async, done}` như
// LimitedArenaFight) — trả lời ngay sẽ cấp hạng ngẫu nhiên mới trước khi biết hạng đã lưu trong DB.
function boardReady(serverId) {
  const l = ladder(serverId);
  return l.loaded ? null : (l.loading || null);
}
function whenBoard(fn) {
  return function (...args) {
    const wait = boardReady();
    if (!wait) return fn.apply(null, args);
    return { __async: wait, done: () => fn.apply(null, args) };
  };
}
function saveBoard(serverId, l) {
  const sid = sidOf(serverId);
  const data = { revision: l.revision, byRank: l.byRank, seq: Number(l.seq) || 0, snap: l.snap || null };
  const prev = CHAIN.get(sid) || Promise.resolve();
  const next = prev.then(() => dbcfg.pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [sid, BOARD_NAME, data],
  )).catch((e) => console.log("[limited_arena] lưu bảng hạng: " + e.message));
  CHAIN.set(sid, next);
  return next;
}
function teamRecs(ids, secrets) {
  // #163: đội này dựng từ `S.heroes` = state đang chạy ⇒ duyên của CHÍNH chủ state đó.
  // Bí kíp/ngọc đang khảm nằm ở S.misc.secrets (không phải trên bản ghi ninja): thiếu thì chiến lực thẻ thủ
  // thiếu phần bí kíp (118k ở client, 96k ở BXH).
  return SNAP.snapshotTeam(ids.map((id) => S.heroes[id]).filter(Boolean), secrets || (S.misc && S.misc.secrets) || [], S.getState());
}
const powerOf = (recs) => (recs || []).reduce((sum, h) => sum + SNAP.power(h), 0);
function iconOf(ids) { return Number((ids || [])[0]) || 10010; }
function seatAt(l, rank, entry) {
  const r = Number(rank) || 0;
  if (!r) return 0;
  l.byRank[r] = entry;
  return r;
}
// Đưa người chơi vào bảng kỳ này: hạng ngẫu nhiên còn trống (KHÔNG phải hạng cuối), cập nhật thẻ đội thủ.
function enter(serverId) {
  const sid = sidOf(serverId);
  const l = ladder(sid);
  const pid = myPid();
  if (dedupe(l)) saveBoard(sid, l);         // J130: dòng trùng của chính mình (bảng DB cũ) bỏ trước khi đọc hạng
  const ids = allowedTeam(bag().defense);   // J129 (B): bỏ tướng admin đã cấm khỏi đội thủ đang lưu
  const def = teamRecs(ids);
  let rank = rankOf(l, pid);
  if (!rank) {
    rank = seatAt(l, emptyRank(l), {
      pid, name: teamName(), lv: teamLv(),
      icon: iconOf(ids), fv: powerOf(def), wins: 0, def,
    });
    saveBoard(sid, l);
  }
  const row = l.byRank[rank];
  if (row) {
    row.name = String(teamName() || row.name || "");
    row.lv = Number(meAttr().team_lv) || Number(row.lv) || 1;
    const keep = allowedRecs(row.def);   // J129 (B): thẻ đội thủ cũ còn tướng admin đã cấm ⇒ thay bằng đội đã lọc
    if (!Array.isArray(row.def) || keep.length !== row.def.length || !keep.length) { row.def = def; row.fv = powerOf(def); row.icon = iconOf(ids); }
    row.rank = rank;
  }
  return { rank, row };
}
// J131 (B): dòng BXH Limited mang `info_cmd` để PkRankItemRender (PkRankItemRender.js:47/64) mở chi
// tiết bằng lệnh của Limited; Đấu trường thường không có `info_cmd` ⇒ vẫn dùng PlayerArenaInfo.
const INFO_CMD = "LimitedArenaPlayerInfo";
function rowCard(r, rank) {
  return {
    fighter_id: r.pid, player_id: r.pid, player_name: r.name, player_lv: r.lv, icon: r.icon,
    fight_value: Number(r.fv) || 0, rank, win_count: Number(r.wins) || 0, info_cmd: INFO_CMD,
    atk_heros: "[]", def_heros: JSON.stringify(allowedRecs(r.def).map((h) => ({ hero_id: h.hero_id }))),
    server_id: sidOf(),
  };
}

// ---------------------------------------------------------------- thông tin cho client
function info() {
  const b = bag();
  const seat = enter();
  const rank = seat.rank, me = seat.row || {};
  b.rank = rank;
  const defIds = allowedTeam(b.defense), atkIds = allowedTeam(b.attack);   // J129 (B): bỏ tướng admin đã cấm
  const defRecs = defIds.length ? teamRecs(defIds) : allowedRecs(me.def);  // đội thủ rỗng ⇒ như chưa đặt đội
  if (defIds.length) { me.def = defRecs; me.fv = powerOf(defRecs); me.icon = iconOf(defIds); }
  const atkRecs = atkIds.length ? teamRecs(atkIds) : [];
  const last = Number(b.lastFightTime) || 0;
  return {
    day: b.day, revision: revision(), rank, heroIds: allowedIds(), heroes: heroRows(),
    attack: atkIds.map((id) => ({ hero_id: id, quality: qualityOf(id) })),
    defense: defIds.map((id) => ({ hero_id: id, quality: qualityOf(id) })),
    defensePower: powerOf(defRecs), attackPower: powerOf(atkRecs),
    fightCount: Number(b.fights) || 0, dailyFights: dailyFights(), freeFights: DAILY_FIGHTS,
    lastFightTime: last, cooldown: CD_SEC,
    buyCount: Number(b.buyCount) || 0, buyFights: buyFightsStep(), buyPrice: buyPrice(),
    buyAvailable: !!pkRow() && Number(pkRow().need_vip_lv) <= (Number(S.attr.vip_lv) || 0),
    clearCooldownCost: clearCdCost(),
  };
}

// ---------------------------------------------------------------- lưu đội hình
function saveLineup(side, rawIds, day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) return bad;
  const b = bag();
  const ids = heroIds(String(rawIds === undefined || rawIds === null ? "" : rawIds).split(","));
  if (!ids.length) return E.invalid("đội hình rỗng — chọn tướng trước khi lưu");
  if (ids.length > TEAM_SIZE) return E.invalid("đội hình tối đa " + TEAM_SIZE + " tướng");
  for (const id of ids) {
    if (!heroCfg(id)) return E.invalid("tướng #" + id + " không có trong ConfigData");
    if (!isAllowed(id)) return E.invalid("tướng #" + id + " nằm ngoài danh sách được phép của kỳ này");
    if (!S.heroes[id]) return E.invalid("bạn chưa sở hữu tướng #" + id);
  }
  const key = String(side || "").toLowerCase() === "defense" ? "defense" : "attack";
  b[key] = ids;
  if (key === "defense") {
    const seat = enter();
    const me = seat.row;
    if (me) {
      me.def = teamRecs(ids);
      me.fv = powerOf(me.def);
      me.icon = iconOf(ids);
      saveBoard(sidOf(), ladder());
    }
  }
  return info();
}

// `day` + `revision` client gửi kèm (ArenaLimitedView.js:560/632) ⇒ chặn yêu cầu của kỳ/ngày cũ.
function checkStamp(day, rev) {
  const b = bag();
  if (day !== undefined && day !== null && String(day) !== "" && String(day) !== b.day) {
    return E.invalid("ngày " + day + " đã qua — mở lại màn hình Đấu Trường Giới Hạn");
  }
  if (rev !== undefined && rev !== null && String(rev) !== "" && String(rev) !== revision()) {
    return E.invalid("kỳ " + rev + " đã kết thúc — mở lại màn hình Đấu Trường Giới Hạn");
  }
  return null;
}

// ---------------------------------------------------------------- đối thủ
// Danh sách đối thủ = 3 HẠNG trong dải quanh hạng của mình (dùng chung `arena_ladder.matchRanks` như
// Đấu trường thường). Hạng nào không có người thật thì chính NPC giữ hạng đó ra trận — không bịa
// thêm đối thủ ngoài bảng (bản trước bù NPC quanh hạng của mình ⇒ trùng hạng 1).
function foeEntries() {
  const b = bag();
  const l = ladder();
  const pid = myPid();
  const myRank = rankOf(l, pid) || enter().rank;
  const want = LADDER.matchRanks(myRank, b.foeRanks || [], Math.random, OPPONENTS) || [];
  const out = [];
  for (const r of want) {
    const rank = Number(r);
    if (!rank || rank === myRank || out.some((x) => x.rank === rank)) continue;
    const row = l.byRank[rank];
    out.push(row ? { fid: Number(row.pid), rank, row } : { fid: LADDER.npcId(rank), rank, npc: rank });
  }
  let step = 1;                                  // dải hạng quá hẹp (sát top) ⇒ bù hạng kề bên
  while (out.length < OPPONENTS && step < 200) {
    const rank = myRank + step * (step % 2 ? 1 : -1);
    step += 1;
    if (rank < 1 || rank === myRank || out.some((x) => x.rank === rank)) continue;
    const row = l.byRank[rank];
    out.push(row ? { fid: Number(row.pid), rank, row } : { fid: LADDER.npcId(rank), rank, npc: rank });
  }
  return out;
}
function opponents() {
  const b = bag();
  enter();
  const foes = foeEntries();
  b.foes = foes.map((f) => Number(f.fid));
  b.foeRanks = foes.map((f) => Number(f.rank));
  return { fighters: foes.map((f) => cardAt(ladder(), f.rank)) };
}
function foeById(fid) {
  const b = bag();
  const ids = (b.foes || []).map(Number);
  const ranks = (b.foeRanks || []).map(Number);
  const at = ids.indexOf(Number(fid));
  if (at < 0) return null;
  const listed = Number(ranks[at]) || 0;
  const l = ladder();
  const rank = rankOf(l, fid) || listed;
  const row = rank && l.byRank[rank] && Number(l.byRank[rank].pid) === Number(fid) ? l.byRank[rank] : null;
  if (row) {
    const recs = allowedRecs(row.def);   // J129 (B): người khác đánh mình cũng không gặp tướng đã bị cấm
    if (recs.length) return { fid: Number(fid), rank, row, recs };
  }                                      // đội thủ rỗng ⇒ rơi xuống nhánh NPC như chưa đặt đội
  if (rank && (Number(fid) === Number(LADDER.npcId(rank)) || !row)) {
    return { fid: Number(fid), rank, npc: rank, recs: LADDER.npcTeam(rank) };
  }
  return null;
}

// ---------------------------------------------------------------- đánh
// Engine tắt/không dùng được ⇒ so chiến lực (không có biên bản): hạng vẫn được chốt như Đấu trường
// thường khi engine bận, nhưng client sẽ báo không xem lại được trận.
function simJob(atkRecs, defRecs, seed) {
  if (!SIM.usable || SIM.usable()) {
    try { return SIM.simulate({ atk: atkRecs, def: defRecs, seed }, {}); } catch (e) { /* rơi xuống dưới */ }
  }
  return Promise.resolve({ result: powerOf(atkRecs) >= powerOf(defRecs) ? 1 : 0, fightData: "", fallback: true });
}
// Trả {fail} (chưa trừ lượt) hoặc {seed, sim: Promise}: phần đồng bộ (trừ lượt + đặt cooldown) làm
// NGAY như Đấu trường thường, phần chốt hạng/lịch sử làm trong `apply` sau khi engine mô phỏng xong.
// J130: bảng hạng chưa nạp xong ⇒ CHỜ nạp rồi mới tìm đối thủ. Bản trước tìm ngay trên bảng rỗng ⇒ hạng
// của mình (và hạng đối thủ) lệch với hạng màn hình. `st.fail` có thể được đặt SAU khi chờ; handler đọc
// lại nó trong applyFight (done) nên vẫn trả đúng lỗi, không trừ lượt.
function startFight(foeId, day, rev) {
  const st = { seed: 0, foe: null, atkRecs: null, defRecs: null, fail: null, sim: null };
  const wait = boardReady();
  if (!wait) {
    startFightNow(st, foeId, day, rev);
    if (!st.fail) st.sim = simJob(st.atkRecs, st.defRecs, st.seed);
    return st;
  }
  st.sim = wait.then(() => {
    startFightNow(st, foeId, day, rev);
    return st.fail ? null : simJob(st.atkRecs, st.defRecs, st.seed);
  });
  return st;
}
function startFightNow(st, foeId, day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) { st.fail = bad; return; }
  const b = bag();
  const fid = Number(foeId) || 0;
  if (!fid) { st.fail = E.arenaFoe(); return; }
  if (fid === myPid()) { st.fail = E.arenaSelf(); return; }
  if ((Number(b.fights) || 0) >= dailyFights()) { st.fail = E.arenaNoFight(); return; }
  const t = nowSec();
  if (Number(b.lastFightTime) && CD_SEC - (t - Number(b.lastFightTime)) > 0) {
    st.fail = E.arenaCd(CD_SEC - (t - Number(b.lastFightTime)));
    return;
  }
  if (!(b.attack || []).length) { st.fail = E.invalid("chưa lưu đội hình tấn công"); return; }
  for (const id of b.attack) {
    if (!isAllowed(id) || !S.heroes[id]) { st.fail = E.invalid("đội hình tấn công có tướng không hợp lệ (#" + id + ")"); return; }
  }
  const foe = foeById(fid);
  if (!foe) { st.fail = E.arenaFoe(); return; }
  const atkRecs = teamRecs(b.attack, (S.misc && S.misc.secrets) || null);
  const defRecs = (foe.recs || []).length ? foe.recs : LADDER.npcTeam(foe.rank || 1);
  const seed = (Math.floor(Math.random() * 1e9) || 1) + 1;
  b.fights = (Number(b.fights) || 0) + 1;
  b.lastFightTime = b.fights > DAILY_FIGHTS ? 0 : t;   // 22/11: lượt ĐÃ MUA (sau 5 lượt miễn phí) không CD
  st.seed = seed; st.foe = foe; st.atkRecs = atkRecs; st.defRecs = defRecs;
}

// ---------------------------------------------------------------- T179: dòng lịch sử (PkNoteVo + day/result)
const LIM_ID_BASE = 1500000000;   // Number an toàn; Đấu trường thường < 1e8
let limIdLast = 0;
function nextLimId() {
  limIdLast = Math.max(limIdLast + 1, LIM_ID_BASE + (Date.now() % 400000000));
  return limIdLast;
}
const me0 = (row) => ({ fid: myPid(), name: teamName(), lv: teamLv(), icon: Number(row && row.icon) || 0 });
function foeInfo(foe) {
  const f = foe || {};
  if (f.row) return { fid: Number(f.fid), name: String(f.row.name || ""), lv: Number(f.row.lv) || 1, icon: Number(f.row.icon) || 0 };
  const n = f.npc ? LADDER.npcRow(f.npc) : {};
  return { fid: Number(f.fid) || 0, name: String(n.player_name || ""), lv: Number(n.player_lv) || 1, icon: Number(n.icon) || 0 };
}
// Dòng đúng dạng PkNoteVo (Đấu trường thường: arena_match.arenaNote) + `day`/`isWin`/`newRank` của dòng cũ.
function noteRow(o) {
  const win = o.isWin ? 1 : 0;
  const viewWin = o.asDef ? 1 - win : win;
  return {
    id: o.id, day: bag().day, isWin: viewWin, newRank: o.newRank,
    is_atk_win: win, viewer_is_win: viewWin,
    rank_change: o.delta, viewer_rank_change: o.asDef ? -o.delta : o.delta,
    create_time: nowSec(),
    atk_id: o.atk.fid, atk_name: o.atk.name, atk_lv: o.atk.lv, atk_icon: o.atk.icon, atk_win_count: 0, atk_heros: "[]",
    def_id: o.foe.fid, def_name: o.foe.name, def_lv: o.foe.lv, def_icon: o.foe.icon, def_win_count: 0, def_heros: "[]",
    viewer_is_attacker: o.asDef ? 0 : 1,
  };
}

// Chốt trận: LỊCH SỬ ghi TRƯỚC mọi thay đổi hạng (một lỗi bảng hạng không được làm mất dòng lịch sử
// — đây là bug "đánh xong không có lịch sử"), rồi mới đổi hạng theo luật Đấu trường thường.
function applyFight(st, sim) {
  const b = bag();
  const stt = st || {};
  if (stt.fail) return stt.fail;                    // J130: startFight từ chối SAU khi chờ nạp bảng hạng
  let isWin = false;
  try { isWin = Number(sim && sim.result) === 1 || (sim && sim.result) === true; } catch (e) { isWin = false; }
  let rec = "";
  try { rec = REPLAY.validRecord(sim && sim.fightData, stt.seed, isWin) || ""; } catch (e) { rec = ""; }
  const l = ladder();
  ensureSnap(l);                                    // J422: trận đầu sau mốc chốt ⇒ chụp hạng TRƯỚC khi đổi
  const pid = myPid();
  let myRank = rankOf(l, pid) || enter().rank;      // bảng bị dựng lại giữa chừng ⇒ cấp lại hạng, vẫn ghi lịch sử
  const foe = stt.foe || {};
  const foeRank = Number(foe.rank) || 0;
  const newRank = isWin && foeRank > 0 && foeRank < myRank ? foeRank : myRank;
  // T179: id dòng lịch sử = số nguyên RIÊNG của Limited (≥ LIM_ID_BASE, tăng dần trong tiến trình) — không
  // đụng không gian id của Đấu trường thường (arena_match: Date.now()%99e6 + seq < 1e8) và không đặt lại khi
  // sang kỳ mới như l.seq (REPLAY.put ghi đè biên bản kỳ trước nếu trùng id). Mỗi bên một id + một biên bản.
  l.seq = (Number(l.seq) || 0) + 1;
  const id = nextLimId();
  const delta = Math.max(0, myRank - newRank);
  const atkInfo = me0(l.byRank[myRank]);
  const atkRow = noteRow({ id, isWin, newRank, delta, atk: atkInfo, foe: foeInfo(foe), asDef: false });
  b.history.unshift(atkRow);
  if (b.history.length > HIST_MAX) b.history.length = HIST_MAX;
  b.rank = newRank;
  // Bên thủ (người thật; NPC không có state): cùng trận, thắng/thua đảo, hạng đổi ngược — MỘT đường qua
  // pending_edits (online áp ngay, offline áp lúc Login), giống #169/T64 của Đấu trường thường.
  let defRow = null;
  if (Number(foe.fid) > 0 && !LADDER.isNpcId(foe.fid) && Number(foe.fid) !== pid) {
    try {
      defRow = noteRow({ id: nextLimId(), isWin, newRank: delta ? myRank : foeRank, delta, atk: atkInfo, foe: foeInfo(foe), asDef: true });
      require("./pending_edits").push(Number(foe.fid), { type: "limdef", revision: revision(), row: defRow }, "LimitedArenaFight");
    } catch (e) { defRow = null; }
  }
  if (rec) {
    try { REPLAY.put(id, { atk_id: pid, def_id: atkRow.def_id }, rec); } catch (e) { /* biên bản lỗi không mất trận */ }
    if (defRow) { try { REPLAY.put(defRow.id, { atk_id: pid, def_id: defRow.def_id }, rec); } catch (e) { /* idem */ } }
  }
  try {
    if (newRank !== myRank) swapWin(l, pid, myRank, foeRank);
    const me = l.byRank[newRank];
    if (me) me.wins = (Number(me.wins) || 0) + (isWin ? 1 : 0);
  } catch (e) { /* hạng lỗi không được làm mất lượt/lịch sử */ }
  saveBoard(sidOf(), l);
  return { isWin: isWin ? 1 : 0, newRank, fight_data: rec, seed: stt.seed, note_id: id };
}

// ---------------------------------------------------------------- hạng / lịch sử
// Như ArenaRank (zz_arena.js): hạng 1..50 — hạng trống là NPC — rồi thêm dòng của CHÍNH MÌNH nếu
// hạng của mình ngoài top (client tô đậm dòng cuối theo player_id).
function rankInfo() {
  const seat = enter();
  const l = ladder();
  const ranks = [];
  for (let r = 1; r <= TOP_ROWS; r += 1) ranks.push(cardAt(l, r));
  if (Number(seat.rank) > TOP_ROWS) ranks.push(rowCard(seat.row || {}, seat.rank));
  return { ranks };
}
// J131 (B): chi tiết một dòng BXH Limited — ĐÚNG định dạng PlayerArenaInfo của Đấu trường thường
// (`{def_heros, fight_value, win_count}`, zz_arena.js:302-310) nhưng lấy đội THỦ / chiến lực / số thắng
// từ bảng Limited; NPC ⇒ LADDER.npcTeam(hạng Limited). Hạng dùng để tra, không trả về (client lấy từ dòng).
function playerInfo(fighterId) {
  const fid = Number(fighterId) || 0;
  // Lệnh đọc hiển thị: không có fighter_id (audit gọi []) ⇒ trả rỗng, KHÔNG lỗi (delta_audit
  // READ_ONLY yêu cầu "không đổi state, không lỗi"); id khác vẫn báo 20003 như PlayerArenaInfo.
  if (!fid) return { def_heros: "[]", fight_value: 0, win_count: 0, rank: 0 };
  const l = ladder();
  const r = fid > 0 ? rankOf(l, fid) : 0;
  const row = r ? l.byRank[r] : null;
  if (row) {
    return {
      def_heros: JSON.stringify(allowedRecs(row.def)), fight_value: Number(row.fv) || 0,
      win_count: Number(row.wins) || 0, rank: r,
    };
  }
  if (LADDER.isNpcId(fid)) {
    const rank = LADDER.npcRankOf(fid);
    // T176: thẻ đối thủ (opponents) có thể là NPC hạng > 50 ⇒ chi tiết phải mở được với MỌI hạng NPC hợp lệ
    // (trước chỉ ≤ TOP_ROWS vì chỉ BXH gọi lệnh này).
    if (rank >= 1) {
      const team = LADDER.npcTeam(rank);
      return { def_heros: JSON.stringify(team), fight_value: LADDER.teamPower(team), win_count: 0, rank };
    }
  }
  return E.arenaFoe();
}
function historyInfo() {
  const b = bag();
  return {
    history: (b.history || []).map((h) => {
      const rec = REPLAY.own(h.id);
      // Dòng cũ thiếu trường (trước T179) vẫn trả được: client hiện "?" cho tên/cấp.
      return Object.assign({}, h, { result: { isWin: h.isWin, newRank: h.newRank, fight_data: rec ? rec.data : "" } });
    }),
  };
}

// ---------------------------------------------------------------- xoá cooldown / mua lượt
function clearCD(day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) return bad;
  const b = bag();
  if (!(Number(b.lastFightTime) > 0)) return info();
  const price = clearCdCost();
  if ((Number(S.attr.stone) || 0) < price) return E.stone(price);
  S.attr.stone -= price;
  b.lastFightTime = 0;
  return info();
}
function buyFights(day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) return bad;
  const b = bag();
  const row = pkRow();                                        // dòng thứ buyCount của goods2 3001
  if (!row) return E.buyLimit();                              // hết dòng = hết lượt mua hôm nay
  const needVip = Number(row.need_vip_lv) || 0;
  if (needVip > (Number(S.attr.vip_lv) || 0)) return E.noVip("VIP " + needVip);
  const fail = S.charge(Number(row.price_type), Number(row.price));   // cùng hàm trừ tiền của BuyGoods2
  if (fail) return fail;
  b.buyCount = (Number(b.buyCount) || 0) + 1;   // J129 (A): dailyFights() đã cộng boughtFights ⇒ KHÔNG trừ b.fights nữa
  b.lastFightTime = 0;   // J365: mua lượt mới = bỏ thời gian chờ 10 phút của trận cuối (người dùng 21/11)
  return info();
}

// ---------------------------------------------------------------- quà ngày qua Thư (luật 5)
// Bảng thưởng (người dùng chốt 10/11): hạng 1 = 1000 Táo (10150) + 10 Rương Nhẫn cụ cao cấp (11020)
// + Khung Discord 8 (808); hạng r ≥ 2 GIẢM THEO ĐÚNG TỈ LỆ kim cương của Đấu trường thường cùng hạng:
// k = kim_cương(r)/kim_cương(1) ⇒ Táo = round(1000·k), Rương = max(0, round(10·k)). Hạng ngoài bảng
// `arena_rank_box` ⇒ không quà. Nguồn kim cương = `arena_rank_box` (hạng → box_id) + `box_drop`
// type 5 = kim cương (state.js grant(), đúng bảng thư thường dùng ở side_effects.js:334/403).
const REWARD_APPLES = { item_id: 10150, amount: 1000 };        // ConfigData.item 10150 "Táo"
const REWARD_CHESTS = { item_id: 11020, amount: 10 };          // 11020 "Rương Nhẫn cụ cao cấp"
const REWARD_FRAME = 808;                                      // 808 "Khung Discord 8" — CHỈ hạng 1
const STONE_DROP_TYPE = 5;                                     // box_drop type 5 = kim cương
function arenaBoxId(rank) {
  const r = Number(rank) || 0;
  const row = ((S.CONFIG && S.CONFIG.arena_rank_box) || [])
    .find((b) => r >= Number(b.rank_start) && r <= Number(b.rank_end));
  return row ? Number(row.box_id) || 0 : 0;
}
// Tổng kim cương trong rương thưởng hạng của Đấu trường thường (0 = hạng ngoài bảng).
function arenaDiamonds(rank) {
  const box = arenaBoxId(rank);
  if (!box) return 0;
  let n = 0;
  for (const r of ((S.CONFIG && S.CONFIG.box_drop) || [])) {
    if (Number(r.box_id) === box && Number(r.type) === STONE_DROP_TYPE) n += Number(r.amount) || 0;
  }
  return n;
}
// Danh sách quà của một hạng; null = hạng ngoài bảng (không phát thư).
function rankReward(rank) {
  const base = arenaDiamonds(1);
  const cur = arenaDiamonds(rank);
  if (!(base > 0) || !(cur > 0)) return null;
  const k = cur / base;
  const items = [
    { type: 1, item_id: REWARD_APPLES.item_id, amount: Math.round(REWARD_APPLES.amount * k) },
    { type: 1, item_id: REWARD_CHESTS.item_id, amount: Math.max(0, Math.round(REWARD_CHESTS.amount * k)) },
  ];
  if (Number(rank) === 1) items.push({ type: 1, item_id: REWARD_FRAME, amount: 1 });
  return items;
}
// Gọi từ side_effects.due(st, nowSec) — state đã trỏ đúng nhân vật, nên dùng `st.misc` TRỰC TIẾP.
async function legacyDailyMail(st, whenSec) {
  if (!st || !st.player || !st.player.id) return null;
  const m = st.misc || (st.misc = {});
  const b = m[BAG] || (m[BAG] = {});
  const today = dayKey((Number(whenSec) || nowSec()) * 1000);
  if (!b.mailDay) { b.mailDay = today; return null; }        // nhân vật mới: kỳ đầu chưa có gì để phát
  if (today <= b.mailDay) return null;                       // đồng hồ lùi về kỳ cũ ⇒ không gửi lại
  const prevDay = b.mailDay;
  let prevRank = 0, prevRev = b.revision;
  if (b.pend && b.pend.day === prevDay) { prevRank = Number(b.pend.rank) || 0; prevRev = b.pend.rev; }
  else if (prevDay !== b.day || (Number(b.fights) || 0) < MIN_FIGHTS_FOR_MAIL) { b.mailDay = today; delete b.pend; return null; }   // không có trận ngày đó
  else prevRank = Number(b.rank) || 0;
  // Hạng CHỐT của ngày cũ: kỳ cũ ⇒ bảng giữ lại lúc sang kỳ; cùng kỳ ⇒ bảng hiện tại. Chờ nạp DB xong (restart).
  const l = ladder(st.server_id);
  if (l.loading) { try { await l.loading; } catch (e) { /* dùng bảng hiện có */ } }
  const pm = prevDay.split("-");
  const prevRevOfDay = revision(new Date(Number(pm[0]), Number(pm[1]) - 1, Number(pm[2]), 12).getTime());
  let rank = 0;
  if (prevRevOfDay === revision()) rank = rankOf(l, st.player.id);
  else {
    const pb = STORE.forServer(sidOf(st.server_id))[BAG + "Prev"];
    if (pb && pb.revision === prevRevOfDay) rank = rankOf(pb, st.player.id);
  }
  if (!rank) rank = prevRank;                                // không tra được bảng ⇒ hạng cuối biết của người chơi
  b.mailDay = today; delete b.pend;
  // J159: admin đặt quà hạng cho chế độ này (server_state 'rankRewards') ⇒ dùng ĐÚNG danh sách đó
  // (đổi sang số hiệu ActiveItem như mọi quà đi bằng `attachments` của thư); không có ⇒ luật cũ.
  const ov = require("./rank_rewards").rewardFor("limited_arena", rank);
  const items = Array.isArray(ov) ? require("./rank_rewards").mailItems(ov) : rankReward(rank);
  b.fights = 0;                                              // đã chốt quà ngày cũ
  b.lastFightTime = 0;
  if (!items) return { rank, skipped: "rank_reward_unknown" };
  await mailStore.sendSystem(st.player.id, {
    message_type: 3, box_id: 0, attachments: items,
    params: { kind: "limited_arena_daily_" + prevDay, rank, intro: "Quà ngày Đấu Trường Giới Hạn — hạng " + rank + "." },
    title: "", body: "", send_name: "Hệ thống", source: "limited_arena_rank",
  });
  await mailStore.refresh(st);
  return { message_type: 3, rank, kind: "limited_arena_daily_" + prevDay };
}

// J422: quà ngày chốt lúc `arena.mail_hour` (prod 21:00), KHÔNG cần đánh đủ trận: có hạng lúc chốt là có quà.
// Nhân vật còn quà kiểu cũ (kỳ 00:00, b.mailVer chưa có) ⇒ phát nốt bằng đường cũ rồi chuyển sang kỳ mới.
async function dailyMail(st, whenSec) {
  if (!st || !st.player || !st.player.id) return null;
  const m = st.misc || (st.misc = {});
  const b = m[BAG] || (m[BAG] = {});
  const nowMs = (Number(whenSec) || nowSec()) * 1000;
  if (!b.mailVer) {
    const old = b.mailDay ? await legacyDailyMail(st, whenSec) : null;
    b.mailVer = 2; b.mailDay = periodKey(nowMs); delete b.pend;
    return old;
  }
  const today = periodKey(nowMs);
  if (!b.mailDay) { b.mailDay = today; return null; }
  if (today <= b.mailDay) return null;                       // đã phát kỳ này / đồng hồ lùi
  const l = ladder(st.server_id);
  if (l.loading && !l.loaded) { try { await l.loading; } catch (e) { /* dùng bảng hiện có */ } }
  ensureSnap(l, st.server_id, nowMs);
  const rank = snapRank(st.server_id, st.player.id, today);
  b.mailDay = today;
  if (!(rank > 0)) return null;                              // không có trong bảng lúc chốt
  const ov = require("./rank_rewards").rewardFor("limited_arena", rank);
  const items = Array.isArray(ov) ? require("./rank_rewards").mailItems(ov) : rankReward(rank);
  if (!items) return { rank, skipped: "rank_reward_unknown" };
  await mailStore.sendSystem(st.player.id, {
    message_type: 3, box_id: 0, attachments: items,
    params: { kind: "limited_arena_daily_" + today, rank, intro: "Quà ngày Đấu Trường Cấm Chọn (chốt " + mailHour() + ":00) — hạng " + rank + "." },
    title: "", body: "", send_name: "Hệ thống", source: "limited_arena_rank",
  });
  await mailStore.refresh(st);
  return { message_type: 3, rank, kind: "limited_arena_daily_" + today };
}

module.exports = {
  BAG, CFG_NAME, DAILY_FIGHTS, CD_SEC, TEAM_SIZE, BUY_FIGHTS, OPPONENTS,
  PK_GOODS_ID, pkRows, buyMax, buyFightsStep, arenaDiamonds, rankReward,
  cfg, cfgReady, ensureCfg, ensureReady, parseCfg, dayKey, revision, allowedIds, heroRows, checkStamp, historyInfo, startFight, applyFight, dailyMail, legacyDailyMail, periodKey, ensureSnap, snapRank, mailHour,
  // J130: lệnh đọc/ghi bảng hạng phải CHỜ nạp bảng từ DB trước khi cấp hạng (xem whenBoard).
  info: whenBoard(info), saveLineup: whenBoard(saveLineup), opponents: whenBoard(opponents),
  rankInfo: whenBoard(rankInfo), clearCD: whenBoard(clearCD), buyFights: whenBoard(buyFights),
  playerInfo: whenBoard(playerInfo),
  // Bảng hạng (luật dùng chung với Đấu trường thường): test t68 kiểm trực tiếp các hàm thuần này.
  BOARD_NAME, TOP_ROWS, ladder, rankOf, emptyRank, swapWin, cardAt, enter, dedupe, adoptBoard,
};
