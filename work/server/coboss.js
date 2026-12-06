// T279a — Hợp Kích "Huyết Nguyệt Thảo Phạt" (boss nhóm theo phòng, tiền tố lệnh CoBoss*).
// Luật: work/tools/reports/T279_coboss_design.md §3 · Giao thức: §4 · Bộ kiểm: §6.
//
// ── BẰNG CHỨNG TRẦN ENGINE = 5 ninja MỖI BÊN (đo trên máy này bằng tools/tests/probe_j279_units.js)
// `work/server/battle/vendor/src/modules/battle/BattleManager.js:706-716`: `placeUnit` chỉ có ĐÚNG 5 ô
// `cc.p(...)`; đội 6 unit ⇒ `aplace[5]` undefined ⇒ `TypeError: Cannot read properties of undefined
// (reading 'x')` NGAY khi dựng trận (chưa kịp đánh). Đo thật: 4 unit 433 ms · 5 unit 223 ms ·
// 6 unit 2 ms (lỗi) · 7 unit 4 ms (lỗi). Vì vậy `coboss.slots` mặc định 5 và bị kẹp ≤ 5 khi chia ô
// (1 người: 5 · 2 người: 3+2 · 3 người: 2+2+1) ⇒ tổng quân số một phòng không bao giờ vượt trần.
// Cùng giới hạn này đã ghi ở work/server/cs_boss.js (ENGINE_MAX_LV) và guild_boss (tối đa 5 ninja/trận).
//
// Boss TÁI DÙNG NPC Vĩ thú CÓ SẴN trong ConfigData — `hero` 16101/16201/16301/16401/16501
// (Shukaku/Matatabi/Isobu/Son Goku/Kokuo; chapter_npc 55051.., xem `work/server/guild_boss.js`
// HERO_BASE + NAMES + teamFor). Mượn `GB.teamFor` để lấy bản ghi ĐÃ CÂN BẰNG def/mp_def (J195: def Vĩ
// thú trong engine lệch ~1e5 giữa bậc lẻ/chẵn ⇒ một hệ gần như vô sát thương), rồi nhân máu/thế công
// theo `coboss.boss_hp_base` + `coboss.diff_hp_*` + `coboss.diff_atk_*`. Không bịa id vật phẩm/ninja mới.
//
// Điểm khác T278 (bài học work/tools/reports/T278/study.md §1.2, §4.2, §9 — KHÔNG lặp lại):
//  · KHÔNG tin client khai thắng/thua: máu boss + sát thương từng ninja đọc từ BIÊN BẢN THẬT do engine
//    trả về (`fightData.d`), không nhận tham số "win"/"damage" từ client.
//  · KHÔNG polling: mọi thay đổi phòng đẩy push `CoBossRoom` (kèm `roomVersion`), kết quả trận đẩy
//    `CoBossBattle` + `CoBossRoom`; chỉ mốc thời gian (autostart/idle/hết hạn lời mời) mới do sweep 1 s.
//  · KHÔNG số cứng trong code: mọi con số nằm ở tunables `coboss.*` (xem work/server/tunables.js).
//
// Kho dữ liệu: phòng/lời mời/bảng tuần là RAM theo server (`server_store.forServer`, mất khi khởi động
// lại — đúng tính chất "phòng tạm"), còn TIẾN ĐỘ người chơi (lượt đã dùng, đã thắng độ khó nào, kỷ lục
// sát thương, trận gần nhất) nằm trong `misc` của nhân vật nên bền qua restart; nhân vật cũ chưa có
// `misc.coboss` vẫn chạy (tạo lười).
"use strict";
const S = require("./state");
const FS = require("./boss_fight_snap");
const SNAP = require("./hero_snapshot");
const GB = require("./guild_boss");
const G = require("./guild_store");
const CHAT = require("./chat_store");
const MAIL = require("./mail_store");
const NOTIFY = require("./admin_notify");
const STORE = require("./server_store");
const SIM = require("./battle/pool");
const PERSIST = require("./db/persist");
const RANK = require("./rank_rewards");
const TUNE = require("./tunables");
const { pool } = require("./db/config");
const { E } = require("./errors");

const T = (k) => Number(TUNE.get("coboss." + k));
const nowSec = () => Math.floor(Date.now() / 1000);
const serverId = () => Number(S.getState().server_id) || Number(global.__server_id) || 1;

// Boss tuần: 5 Vĩ thú CÓ SẴN trong ConfigData (guild_boss.js HERO_BASE), xoay theo tuần.
const BOSS_NAMES = ["Shukaku", "Matatabi", "Isobu", "Son Goku", "Kokuo", "Saiken", "Chōmei", "Gyūki", "Kurama"];
const BOSS_IDS = [16101, 16201, 16301, 16401, 16501, 16601, 16701, 16801, 16901];
const MAX_DIFF = 9;   // J371: 1..6; J394: thêm 7/8; J408: thêm 9 (Cửu Vĩ)
const DIFFS_ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9];
// J408: Vĩ thú có luật riêng (engine đọc rec.beast_rule). Nhất–Tứ Vĩ KHÔNG gắn.
const WEEK_BOSS_N = 5;
const BEAST_RULE_IDS = [16501, 16601, 16701, 16801, 16901];
const DIFFS = DIFFS_ALL;   // danh sách độ khó theo tunable `diff_count`: xem diffList()
const diffList = () => DIFFS_ALL.slice(0, Math.max(1, Math.min(MAX_DIFF, Math.round(T("diff_count")))));
const capOf = () => Math.max(1, Math.min(5, Math.floor(T("slots")) || 5, Math.round(T("room_size")) || 5));
// Ninja được buff tuần: id CÓ trong ConfigData.hero (7 id mở đầu — trong khoảng 6..9 theo thiết kế §3).
const WEEK_HEROES = [10020, 10030, 10040, 10050, 10060, 10070, 10080];
const ROSE = 10120;          // Hoa Hồng — work/server/gb_rewards.js rose()
const SILVER_ITEM = 10420;  // Chìa bạc
const KEY_ITEM = 10430;      // Chìa khoá — work/server/gb_rewards.js key()
const MAIL_TYPE = 19;        // thư hệ thống — work/server/cs_boss.js MAIL_TYPE

// ---------------------------------------------------------------------------------------------
// Tuần / độ khó
function weekIdx(t) { return Math.floor((Number(t) || nowSec()) / (7 * 86400)); }
// Mốc chốt tuần gần nhất ≤ t: `rank_close_dow` (1=Thứ Hai … 7=Chủ nhật) + `rank_close_hour` giờ VN.
// TZ của tiến trình đã ghim UTC+7 (work/server/vn_time.js qua index.js:9) nên `getDay/getHours` là giờ VN.
function closeAt(t) {
  const now = Number(t) || nowSec();
  const dow = Math.min(7, Math.max(1, Math.round(T("rank_close_dow")))) % 7;   // 7 → 0 (Chủ nhật)
  const hour = Math.min(23, Math.max(0, Math.round(T("rank_close_hour"))));
  const d = new Date(now * 1000);
  d.setHours(hour, 0, 0, 0);
  let x = Math.floor(d.getTime() / 1000) - ((d.getDay() - dow + 7) % 7) * 86400;
  if (x > now) x -= 7 * 86400;
  return x;
}
const periodKey = (t) => "p" + closeAt(t);

function weekInfo(t) {
  const now = Number(t) || nowSec();
  const wi = weekIdx(now);
  const bi = wi % WEEK_BOSS_N;   // J408: xoay boss TUẦN chỉ trong 5 Vĩ thú cũ (Lục–Cửu Vĩ chỉ vào đội theo mức)
  // 6 ninja buff mỗi tuần: cửa sổ trượt 6 trong danh sách 7 id có thật, xoay theo tuần.
  const heroes = [];
  const nh = Math.max(0, Math.min(WEEK_HEROES.length, Math.round(T("week_heroes_count"))));
  for (let i = 0; i < nh; i += 1) heroes.push(WEEK_HEROES[(wi + i) % WEEK_HEROES.length]);
  return {
    boss: { id: BOSS_IDS[bi], name: BOSS_NAMES[bi] },
    heroes, bonus_pct: T("week_bonus_pct"), startsAt: closeAt(now), endsAt: closeAt(now) + 7 * 86400, key: periodKey(now),
  };
}
const minMembers = (d) => Math.max(1, Math.round(T("min_members_" + Math.min(MAX_DIFF, Math.max(1, Math.floor(Number(d) || 1))))));
const diffHp = (d) => T("diff_hp_" + Math.min(MAX_DIFF, Math.max(1, Math.floor(Number(d) || 1))));
const diffAtk = (d) => T("diff_atk_" + Math.min(MAX_DIFF, Math.max(1, Math.floor(Number(d) || 1))));
// J356: Odyssey XMAS nhân maxhp + physicDmg/magicDmg + physicDef/magicDef CÙNG hệ số theo độ khó
// (work/tools/reports/T278/src/odyssey_xmas.js:1211-1228) ⇒ boss khó hơn vừa đánh mạnh hơn vừa TRÂU hơn.
const diffDef = (d) => T("diff_def_" + Math.min(MAX_DIFF, Math.max(1, Math.floor(Number(d) || 1))));

// Đội boss của trận: 1 đơn vị Vĩ thú (đúng đội hình boss nhóm), máu = boss_hp_base × diff_hp.
// J356e — ĐỘI BOSS = 2 ĐƠN VỊ, đúng khuôn RAID gốc "Kaguya + Vĩ thú"
// (odyssey_raid.js:6-9 · shinobi_raid.js:7-10). Trước đây chỉ 1 đơn vị: 5 ninja + chiêu phụ đẩy/cứng
// nó liên tục (đo J356e d4 5 người: bị khoá 79 % trận, chỉ ra chiêu 1.7 lần/trận) nên boss gần như không đánh.
const KAGUYA_ID = 17001;   // "Kaguya Otsutsuki" — ConfigData hero 17001

function kaguyaRec(like) {
  const lv = Math.max(1, Math.floor(Number(like && like.lv) || 1));   // cùng cấp Vĩ thú của tuần
  const qs = (S.heroQualities && S.heroQualities[KAGUYA_ID]) || [];
  const q = qs.length ? Math.max(...qs) : Math.max(1, Math.floor(Number(like && like.quality) || 1));
  const rec = S.npcHeroQ(KAGUYA_ID, lv, q);
  if (!rec) return null;
  rec.lv = lv;
  return Object.assign({}, rec);
}

// J371 — ĐỘI BOSS THEO MỨC (bảng dữ liệu). Mức KHÔNG có trong bảng = Vĩ thú của TUẦN (weekInfo) + Kaguya.
// Người dùng 22/11: mức 5 = Ngũ Vĩ + Kaguya; mức 6 = Lục Vĩ + Kaguya nhưng game CHƯA có mô hình chiến đấu Lục Vĩ
// (chỉ 5 skeleton client/res/character/skeleton_161x1..16501; Lục Vĩ chỉ là icon thú nuôi beast img 30006) ⇒ tạm
// Ngũ Vĩ + Tứ Vĩ + Kaguya. Thêm mức mới = thêm 1 dòng ở đây + id vào BOSS_IDS/BOSS_NAMES khi có
// hero trong ConfigData + skeleton/texture; rồi MAX_DIFF + tunables diff_*_N. KHÔNG dùng Tam Vĩ 16301 trong đội cố
// định: engine chỉ nhận 1 sát thương/đòn với nó (guild_boss.js J305).
// J394 (người dùng 23/11: mức 6 đội 5 người thắng 24/24 trong ~18s): mức 7 = Ngũ+Tứ+Nhị Vĩ+Kaguya,
// mức 8 = Ngũ+Tứ+Nhị+Nhất Vĩ+Kaguya (đủ 5 ô engine; chưa có mô hình Lục/Thất Vĩ, vẫn bỏ Tam Vĩ).
// J408 (Lục–Cửu Vĩ có mô hình): mức 6 = Lục+Ngũ, 7 = Thất+Lục+Ngũ, 8 = Bát+Thất+Lục+Ngũ, 9 = Cửu+Bát+Thất+Lục
// (Kaguya vẫn thêm sau). Mức 6–9 KHÔNG còn Tứ/Nhị/Nhất Vĩ.
const DIFF_LINEUP = {
  5: [16501],
  6: [16601, 16501],
  7: [16701, 16601, 16501],
  8: [16801, 16701, 16601, 16501],
  9: [16901, 16801, 16701, 16601],
};
const beastName = (id) => BOSS_NAMES[BOSS_IDS.indexOf(Number(id))] || ("#" + id);
function lineupOf(diff, t) {
  const fixed = DIFF_LINEUP[Math.floor(Number(diff) || 1)];
  return (fixed && fixed.length ? fixed : [weekInfo(t).boss.id]).filter((id) => BOSS_IDS.indexOf(Number(id)) >= 0);
}
// Cho client (thẻ độ khó, phòng, kết quả): Vĩ thú trước, Kaguya sau — cùng thứ tự đơn vị của bossTeam.
function lineupView(diff, t) {
  const out = lineupOf(diff, t).map((id) => ({ id, name: beastName(id) }));
  if (Number(T("kaguya_enabled"))) out.push({ id: KAGUYA_ID, name: "Kaguya" });
  return out;
}
const lineupName = (diff, t) => lineupView(diff, t).map((u) => u.name).join(" + ");

function bossTeam(diff, t, solo) {
  const cap = solo ? T("solo_hp_cap") : 0;   // J484: Đánh Đơn có trần hệ số máu riêng
  const pool = Math.max(1, Math.floor(T("boss_hp_base") * (cap > 0 ? Math.min(diffHp(diff), cap) : diffHp(diff))));   // TỔNG máu cả đội boss
  // J408: Nhất–Ngũ Vĩ đi qua GB.teamFor (giữ nguyên); Lục–Cửu Vĩ đi qua GB.teamForBeast với statTier 5 (ngang Ngũ Vĩ).
  const bases = lineupOf(diff, t).map((id) => {
    const idx = BOSS_IDS.indexOf(Number(id));
    const rec = idx < 5 ? GB.teamFor(idx + 1, pool)[0] : GB.teamForBeast(id, 5, pool)[0];
    if (rec && BEAST_RULE_IDS.includes(Number(id))) rec.beast_rule = Number(id);
    return rec;
  }).filter(Boolean);
  const base = bases[0];
  if (!base) return [];
  const a = diffAtk(diff);
  const df = diffDef(diff);
  const scale = (rec, hp) => {
    rec.hp = hp;
    rec.maxhp = hp;
    rec.atk = Math.round((Number(rec.atk) || 0) * a);
    rec.mp = Math.round((Number(rec.mp) || 0) * a);
    rec.def = Math.round((Number(rec.def) || 0) * df);
    rec.mp_def = Math.round((Number(rec.mp_def) || 0) * df);
    return rec;
  };
  // Chia TỔNG máu: Kaguya `kaguya_hp_share` (mặc định 0.4), Vĩ thú phần còn lại. Đơn vị ĐẦU vẫn là
  // Vĩ thú để tên + ảnh boss của tuần (weekInfo) không đổi.
  const share = Math.max(0, Math.min(0.9, Number(T("kaguya_hp_share")) || 0));
  const kg = Number(T("kaguya_enabled")) ? kaguyaRec(base) : null;
  // Thiếu Kaguya trong ConfigData ⇒ Vĩ thú nhận TRỌN máu (tổng máu boss không bao giờ hụt).
  const kaguyaHp = kg ? Math.max(1, Math.floor(pool * share)) : 0;
  // J371: nhiều Vĩ thú ⇒ chia ĐỀU phần máu Vĩ thú (tổng máu đội boss vẫn đúng = pool).
  const beastAll = Math.max(bases.length, pool - kaguyaHp);
  const out = bases.map((b, i) => {
    const hp = i < bases.length - 1 ? Math.floor(beastAll / bases.length) : beastAll - Math.floor(beastAll / bases.length) * (bases.length - 1);
    return scale(Object.assign({}, b), Math.max(1, hp));
  });
  if (kg) out.push(scale(kg, kaguyaHp));
  // J414: mức >= 7 ⇒ MỌI đơn vị boss miễn khống chế (engine Hero.ccImmune); mức thấp không gắn cờ ⇒ y nguyên.
  if (diff >= 7) for (const r of out) r.cc_immune = 1;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Kho RAM theo server
const SIDS = new Set();
let sweepTimer = null;
// J436 — LIÊN SERVER: mọi server chạy chung MỘT tiến trình ⇒ phòng, chỉ mục người→phòng, lời mời, trận (theo mã
// trận DUY NHẤT toàn cục, xem nextId) và "trận gần nhất" nằm ở MỘT kho chung; mọi bag(sid) trỏ cùng đối tượng nên
// roomOf/roomByCode/bindRoom tìm được phòng của server khác mà không phải sửa từng lệnh. Theo TỪNG server vẫn là:
// seq (đã lưu), BXH tuần (board/prev — điểm cộng về server NHÀ của từng người), inflight (hoàn chìa khi khởi động lại).
// Có thấy/vào được phòng server khác hay không do công tắc `coboss.lsv` (lsvOn) quyết định — tắt ⇒ như cũ.
const SHARED = { rooms: {}, byPid: {}, battles: {}, last: {}, invites: {}, inviteAt: {} };
const lsvOn = () => Number(T("lsv")) === 1;
const sidOf = (x) => Number(x) || 1;
// Người chơi thấy/vào được phòng `room` không (server của phòng = server chủ lập).
const reach = (room, sid) => !!room && (lsvOn() || sidOf(room.sid) === sidOf(sid));
function bag(sid) {
  const s = STORE.forServer(sid);
  if (!s.coboss) {
    s.coboss = Object.assign({ seq: 0, board: null, prev: null, inflight: {} }, SHARED);
  }
  SIDS.add(Number(sid) || 1);
  ensureTimer();
  return s.coboss;
}
// J436: mã trận DUY NHẤT mọi server (trước đây mỗi server đếm riêng ⇒ S1 và S2 cùng có trận 50 ⇒ kho trận chung
// lẫn trận, thư chống trùng `coboss_<trận>_<pid>` có thể nuốt quà). Lấy lớn nhất của mọi server đã nạp + 1 ⇒ luôn
// lớn hơn mọi mã cũ của mọi server, không đụng lịch sử.
function nextId(sid) {
  let top = 0;
  for (const x of SIDS) top = Math.max(top, Number(bag(x).seq) || 0);
  const b = bag(sid);
  b.seq = Math.max(top, Number(b.seq) || 0) + 1;
  return b.seq;
}

// ---------------------------------------------------------------------------------------------
// J318 — BỀN: BXH tuần + tuần trước + danh sách thắng tốt nhất từng ngày + số trận (seq) + trận đang chạy
// (để hoàn chìa nếu máy chủ khởi động lại giữa lúc bắt đầu và chốt) nằm trong Postgres `server_state`
// (name 'coboss', mỗi server một dòng). Phòng/lời mời CHỈ ở RAM (tạm thời, mất khi khởi động lại là đúng).
const STATE_NAME = "coboss";
const dbPool = () => require("./db/config").pool;
const loadedP = new Map();
const dirtyQ = new Set();
let tail = Promise.resolve();
const dump = (b) => ({ seq: Number(b.seq) || 0, board: b.board || null, prev: b.prev || null, inflight: b.inflight || {} });
function dirty(sid) {
  const id = Number(sid) || 1;
  if (dirtyQ.has(id)) return tail;
  dirtyQ.add(id);
  tail = tail.then(() => {
    dirtyQ.delete(id);
    return dbPool().query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [id, STATE_NAME, JSON.stringify(dump(bag(id)))]);
  }).catch((e) => console.log("[coboss] khong luu duoc: " + (e && e.message)));
  return tail;
}
const idle = () => tail;
function ensureLoaded(sid) {
  const id = Number(sid) || 1;
  if (loadedP.has(id)) return loadedP.get(id);
  const b = bag(id);
  const pr = dbPool().query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [id, STATE_NAME])
    .then(async (r) => {
      const d = (r.rows[0] && r.rows[0].data) || {};
      b.seq = Math.max(Number(b.seq) || 0, Number(d.seq) || 0);
      if (d.board && !b.board) b.board = d.board;
      if (d.prev && !b.prev) b.prev = d.prev;
      b.inflight = Object.assign({}, d.inflight || {}, b.inflight || {});
      await refundStale(id, b);
    })
    .catch((e) => { console.log("[coboss] khong nap duoc: " + (e && e.message)); });
  loadedP.set(id, pr);
  return pr;
}
// Trận đã TRỪ lượt nhưng chưa chốt trước lúc khởi động lại ⇒ hoàn ĐÚNG thứ đã trừ, đúng 1 lần:
//  · lượt miễn phí trong ngày ⇒ trả lại lượt nếu còn cùng ngày game (mốc day_reset_hour), qua ngày ⇒ thư 1 Chìa sắt;
//  · chìa trong túi ⇒ thư Chìa sắt (kind chống trùng ở DB);
//  · lượt trợ giúp ⇒ trả lại số lượt nếu còn cùng ngày.
// Một giao dịch DB khoá dòng server_state, sửa nhân vật rồi xoá trận khỏi danh sách ⇒ chạy lại không hoàn thêm.
async function refundStale(sid, b) {
  const live = new Set(Object.keys(b.battles || {}));
  const nowDay = rankDay(nowSec());
  for (const id of Object.keys(b.inflight || {})) {
    if (live.has(id)) continue;
    const ent = b.inflight[id];
    const sameDay = rankDay(Number(ent.at) || 0) === nowDay;
    console.log("[coboss] hoan_khoi_dong " + JSON.stringify({ id, sid, sameDay, keys: (ent.keys || []).map((k) => [k.pid, k.mode, k.pay || null]) }));
    const dc = [];                                   // [pid, field] cần trừ 1 trong dayCounts
    for (const k of ent.keys || []) {
      const pid = Number(k.pid);
      let mailKey = false;
      if (k.mode === "reward" && k.pay === "free") { if (sameDay) dc.push([pid, "coboss_reward"]); else mailKey = true; }
      else if (k.mode === "reward") mailKey = true;                 // pay 'bag' (hoặc bản ghi cũ không có pay)
      else if (k.mode === "help" && sameDay) dc.push([pid, "coboss_help"]);
      if (mailKey) {
        await MAIL.sendSystem(pid, {
          message_type: 3, box_id: 0, attachments: [{ type: 1, item_id: KEY_SAT_ITEM, amount: Math.max(1, Math.round(k.cost) || 1) }],
          params: { kind: "coboss_refund_" + id + "_" + pid, intro: "Huyết Nguyệt Thảo Phạt: máy chủ khởi động lại khi trận chưa chốt — hoàn lại Chìa sắt đã dùng." },
          title: "", body: "", send_name: "Hệ thống", source: "coboss_refund",
        }).catch((e) => console.log("[coboss] thu hoan chia loi: " + (e && e.message)));
        const st = S.onlineState(pid);
        if (st) MAIL.refresh(st).catch(() => {});
      }
    }
    const c = await dbPool().connect();
    try {
      await c.query("BEGIN");
      const r = await c.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2 FOR UPDATE", [sid, STATE_NAME]);
      const data = (r.rows[0] && r.rows[0].data) || null;
      if (data && data.inflight && data.inflight[id]) {            // chưa ai hoàn trận này
        for (const [pid, field] of dc) {
          const q = await c.query("SELECT data FROM characters WHERE id = $1 FOR UPDATE", [pid]);
          if (!q.rows[0]) continue;
          const cd = q.rows[0].data || {};
          const m = (cd.misc || (cd.misc = {}));
          const counts = (m.dayCounts || (m.dayCounts = {}));
          counts[field] = Math.max(0, (Number(counts[field]) || 0) - 1);
          await c.query("UPDATE characters SET data = $2 WHERE id = $1", [pid, JSON.stringify(cd)]);
        }
        delete data.inflight[id];
        await c.query("UPDATE server_state SET data = $3, updated_at = now() WHERE server_id = $1 AND name = $2", [sid, STATE_NAME, JSON.stringify(data)]);
      }
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      console.log("[coboss] hoan luot loi: " + (e && e.message));
      continue;
    } finally { c.release(); }
    delete b.inflight[id];
  }
}
// Gọi LÚC KHỞI ĐỘNG: nạp + hoàn cho mọi server đang có dữ liệu Hợp Kích (không đợi người chơi đăng nhập).
async function initAll() {
  const r = await dbPool().query("SELECT server_id FROM server_state WHERE name = $1 AND server_id > 0", [STATE_NAME]);
  for (const row of r.rows) await ensureLoaded(Number(row.server_id));
}

// Tiến độ bền của một nhân vật (tạo lười ⇒ nhân vật cũ chưa có coboss vẫn chạy bình thường).
// J279d — "Chìa sắt" (ConfigData.item 10410) là VÉ vào trận NHẬN THƯỞNG: 1 chìa/lượt, giống
// Odyssey/Shinobi ("Chìa khóa sắt: N · Không giới hạn lượt/ngày"). Không có chìa vẫn vào đánh
// chế độ TRỢ GIÚP (thưởng nhỏ, tối đa coboss.help_daily/ngày) ⇒ phòng không bao giờ trống.
const KEY_SAT_ITEM = 10410;   // "Chìa sắt" — vé vào trận nhận thưởng (khác 10430 "Chìa khoá vàng" là quà)
const keyCount = (st) => Number(((st || {}).items || {})[KEY_SAT_ITEM]) || 0;
function dayStamp(t) {
  const d = new Date((Number(t || nowSec()) + 25200) * 1000);
  return d.getUTCFullYear() + "-" + (d.getUTCMonth() + 1) + "-" + d.getUTCDate();
}

function myMisc(st) {
  const s = st || S.getState();
  if (!s.misc) s.misc = {};
  if (!s.misc.coboss) s.misc.coboss = { win: {}, best: {}, last: null, played: 0 };
  const c = s.misc.coboss;
  if (!c.win) c.win = {};
  if (!c.best) c.best = {};
  return c;
}
const unlockedOf = (st, diff) => {
  const d = Math.floor(Number(diff) || 1);
  if (d <= 1) return true;
  const w = myMisc(st).win || {};
  for (let i = 1; i < d; i += 1) if (!w[i]) return false;
  return true;
}
// J371: Chìa vàng (10430) mỗi người khi thắng = reward_gold_key_<mức> (mặc định 0/0/0/3/4/5), KHÔNG nhân hệ số.
const goldKeys = (d) => Math.max(0, Math.round(T("reward_gold_key_" + Math.min(MAX_DIFF, Math.max(1, Math.floor(Number(d) || 1))))));
const rewardFactor = (d) => { const f = Number(T("reward_factor_" + Math.min(MAX_DIFF, Math.max(1, Math.floor(Number(d) || 1))))); return f > 0 ? f : d; };   // J414: hệ số thưởng theo mức (thay cho d tuyến tính)
function rewardView(d) { return { gold: Math.round(T("reward_gold_base") * rewardFactor(d)), stone: Math.round(T("reward_stone_base") * rewardFactor(d)), rose: Math.round(T("reward_rose_base") * rewardFactor(d)), silver: Math.round(T("reward_silver_key_" + d)), key: goldKeys(d) }; }

// ---------------------------------------------------------------------------------------------
// Phòng
// J356b — Ô THEO NGƯỜI (kiểu Raid Odyssey/Shinobi: phòng ≤ 5, MỖI NGƯỜI ĐÚNG 1 ninja):
// mỗi người `per_member_slots` ô, tổng cả phòng ≤ trần `slots`; vượt trần thì CẮT người vào sau (ô 0), KHÔNG chia lại.
const perSlotOf = () => Math.max(1, Math.min(5, Math.floor(T("per_member_slots")) || 1));
const quotasOf = (n, slots) => {
  const s = Math.min(5, Math.max(1, Math.floor(slots === undefined ? T("slots") : slots) || 5));   // trần engine = 5 (xem đầu file)
  const per = perSlotOf();
  const c = Math.max(1, Math.min(capOf(), Math.floor(n) || 1));
  const out = [];
  let used = 0;
  for (let i = 0; i < c && used < s; i += 1) {
    const q = Math.min(per, s - used);
    out.push(q);
    used += q;
  }
  return out;
};

// J431 — ĐÁNH ĐƠN: chủ phòng chọn khi lập phòng (không bao giờ vô tình): phòng KHOÁ (không ai vào/ghép/mời),
// mức ≤ solo_max_diff, MỘT người mang solo_slots ninja; quà = solo_reward_pct% quà thắng thường, KHÔNG Chìa vàng,
// không thưởng đội/đủ phòng; điểm BXH cũng × solo_reward_pct%. Cho server ít người online (đánh đêm một mình).
const soloMax = () => Math.max(0, Math.min(MAX_DIFF, Math.floor(T("solo_max_diff")) || 0));
const soloSlots = () => Math.max(1, Math.min(5, Math.floor(T("solo_slots")) || 1));
const roomQuotas = (room) => (room && room.solo ? [soloSlots()] : quotasOf(room ? room.members.length : 0));
const roomNeed = (room) => (room && room.solo ? 1 : minMembers(room.diff));

function roomByCode(sid, code) { return bag(sid).rooms[String(code)] || null; }
function roomOf(sid, pid) {
  const b = bag(sid);
  const code = b.byPid[Number(pid)];
  return code ? b.rooms[code] || null : null;
}
function snap(room) {
  const q = roomQuotas(room);
  return {
    code: room.code, sid: sidOf(room.sid), version: room.version, diff: room.diff, boss_units: lineupView(room.diff, nowSec()), open: !!room.open, host: room.host,
    state: room.state, slots: q, min_members: roomNeed(room), solo: !!room.solo, autoAt: room.autoAt || 0, battleId: room.battleId || 0, nextReadyAt: room.nextReadyAt || 0,
    members: room.members.map((m, i) => ({
      pid: m.pid, sid: sidOf(m.sid || room.sid), name: m.name, lv: m.lv, ready: !!m.ready, quota: q[i] || 0, watching: !!m.watching, auto_ready: !!m.autoReady,
      online: !!S.onlineState(m.pid), icon: Number(m.icon) || 0,
      keys: S.onlineState(m.pid) ? turnsOfState(S.onlineState(m.pid)).left : 0,
      reward_left: S.onlineState(m.pid) ? turnsOfState(S.onlineState(m.pid)).rewardLeft : 0,   // J414
      heroes: (m.heroInfo || []).slice(),
    })),
  };
}
function pushRoom(room) {
  if (!room) return 0;
  const data = { room: snap(room) };
  let n = 0;
  for (const m of room.members) n += Number(NOTIFY.sendTo(m.pid, { func_name: "CoBossRoom", data })) || 0;
  return n;
}
function pushAll(room, func, data) {
  let n = 0;
  for (const m of room.members) n += Number(NOTIFY.sendTo(m.pid, { func_name: func, data })) || 0;
  return n;
}
// Mọi thay đổi phòng: version +1 (client bỏ qua gói cũ) rồi đẩy push.
function bump(room, t) {
  room.version = (Number(room.version) || 0) + 1;
  room.touchedAt = Number(t) || nowSec();
  pushRoom(room);
  return room;
}
// J430: khoá "trận trước chưa chiếu xong" CHỈ còn hiệu lực khi CÒN thành viên đang xem thật (m.watching). Ai xem
// xong/bỏ qua (CoBossResult) hoặc bấm sẵn sàng ⇒ hết xem. Hết người xem ⇒ mở khoá ngay, không bắt cả phòng chờ đủ
// thời lượng trận (28/11: cả phòng sẵn sàng vẫn "Đồng đội đang xem trận, chờ 18 giây"). Hạn thời gian vẫn là trần
// dự phòng cho người tắt app giữa trận. Trả số giây còn chờ (0 = không khoá).
function watchWait(room, t) {
  const until = Number(room && room.nextReadyAt) || 0;
  if (!until || t >= until) return 0;
  if (!room.members.some((m) => m.watching)) return 0;
  return Math.ceil(until - t);
}
function watchMsg(room, t) {
  const who = room.members.filter((m) => m.watching).map((m) => m.name || ("#" + m.pid));
  return "Đồng đội đang xem trận" + (who.length ? " (" + who.join(", ") + ")" : "") + ", chờ tối đa " + watchWait(room, t) + " giây";
}
// Một thành viên đã quay lại phòng (xem xong/bỏ qua trận, hoặc tự bấm sẵn sàng).
function doneWatching(room, m) {
  if (!room || !m) return;
  const was = !!m.watching;
  m.watching = false;
  if (was) console.log("[coboss] J430 xem xong pid=" + m.pid + " phòng " + room.code + " còn xem: " + room.members.filter((x) => x.watching).map((x) => x.pid).join(",") );
  if (!room.members.some((x) => x.watching) && room.nextReadyAt) room.nextReadyAt = 0;
}
// J430: trạng thái "result" (vừa chốt trận) KHÔNG còn chặn cả phòng. Prod 27/11 phòng 684624: pid 32 bấm sẵn sàng
// bị "Xem kết quả trận trước rồi sẵn sàng lại" 3 lần dù đã xem xong, người ngoài vào phòng bị "đang mô phỏng".
// Ai thao tác trong phòng (sẵn sàng/đổi đội/đổi mức/vào phòng) ⇒ phòng về "wait"; người đó hết "đang xem".
// Người khác còn đang xem vẫn được tôn trọng qua watchWait (khoá bắt đầu tới khi họ xem xong hoặc hết hạn).
function wake(room, pid, why) {
  if (!room) return;
  if (room.state === "result") {
    console.log("[coboss] J430 mở phòng " + room.code + " khỏi result do " + why + " pid=" + pid);
    clearResult(room);
  }
  const m = pid ? memberOf(room, pid) : null;
  if (m && m.watching) doneWatching(room, m);
}
function reschedule(room) {
  const t = nowSec();
  // J430: "tự sẵn sàng" — mỗi lần phòng bị đặt lại sẵn sàng (sau trận, đổi độ khó, có người vào, đổi ninja) thì
  // người bật tự sẵn sàng được sẵn sàng lại ngay, miễn đã chọn ninja và KHÔNG còn đang xem trận.
  if (room.state === "wait") {
    for (const m of room.members) if (m.autoReady && !m.watching && (m.heroes || []).length && !m.ready) m.ready = true;
  }
  const full = room.members.length >= capOf();
  const allReady = room.members.length > 0 && room.members.every((m) => m.ready) && room.members.every((m) => (m.heroes || []).length > 0);
  // J356c: tự bắt đầu cũng phải tôn trọng khoá "trận trước chưa chiếu xong" (cùng chốt với prepare()).
  const lock = watchWait(room, t) ? Number(room.nextReadyAt) || 0 : 0;   // J430: không còn ai xem ⇒ không chờ
  room.autoAt = full && allReady ? Math.max(t + Math.max(1, Math.round(T("autostart_sec"))), lock) : 0;
}

function bindRoom(sid, room) {
  const b = bag(sid);
  b.rooms[room.code] = room;
  for (const m of room.members) b.byPid[m.pid] = room.code;
}
function unbindRoom(sid, room) {
  const b = bag(sid);
  if (b.rooms[room.code] === room) delete b.rooms[room.code];
  for (const m of room.members) if (b.byPid[m.pid] === room.code) delete b.byPid[m.pid];
}
function newCode(sid) {
  const b = bag(sid);
  for (let i = 0; i < 500; i += 1) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!b.rooms[c]) return c;
  }
  return String(100000 + (b.seq % 900000));
}

// ---------------------------------------------------------------------------------------------
// Lượt: trừ NGAY khi bắt đầu trận (state §3: "bắt đầu = trừ lượt", chống đánh 2 lần khi double-click)
// Chìa sắt: 3 chìa MIỄN PHÍ/ngày (đếm theo ngày, không cần cấp vào túi) + chìa trong TÚI (item 10410)
// mua/tặng/thưởng thêm. Như vậy không phải ghi túi mỗi ngày mà vẫn "không giới hạn lượt/ngày" như
// Odyssey/Shinobi (chỉ giới hạn bởi số chìa).
function turnsOfState(st) {
  const usedH = Number(((st.misc || {}).dayCounts || {}).coboss_help) || 0;
  const usedFree = Number(((st.misc || {}).dayCounts || {}).coboss_reward) || 0;
  const free = Math.max(0, Math.round(T("daily_reward")) - usedFree);
  // J414: trần trận THẮNG NHẬN THƯỞNG/ngày (đếm trận thắng chế độ thưởng, cả lượt free lẫn chìa túi; thua không tính); Trợ giúp không bị trần này.
  const rcap = Math.max(0, Math.round(T("reward_daily_cap")));
  const rleft = Math.max(0, rcap - (Number(((st.misc || {}).dayCounts || {}).coboss_rwin) || 0));
  return { left: keyCount(st) + free, bag: keyCount(st), free: free, rewardCap: rcap, rewardLeft: rleft, help: Math.max(0, Math.round(T("help_daily")) - usedH) };
}

// ---------------------------------------------------------------------------------------------
// Cấp + tên hiển thị: ĐÚNG nguồn của Đấu trường thường (`attr.team_lv` / `attr.team_name`) — state.js:334
// cho thấy object `player` KHÔNG có `lv`/`name` (đọc sai ⇒ mọi người cấp 1, tên rỗng).
const lvOf = (st) => Number((st.attr || {}).team_lv) || 1;
const nameOf = (st) => String((st.attr || {}).team_name || (st.player || {}).user_name || "");

// ---------------------------------------------------------------------------------------------
// Lệnh: CoBossInfo — cổng cấp mở khoá áp cho CẢ Info (client mở màn từ đây)
function info() {
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st;
  const sid = serverId();
  const t = nowSec();
  const lv = lvOf(st);
  const turns = turnsOfState(st);
  const wk = weekInfo(t);
  const b = bag(sid);
  const c = myMisc(st);
  const room = roomOf(sid, st.player.id);
  const invites = (b.invites[st.player.id] || []).filter((x) => Number(x.expireAt) > t && roomByCode(sid, x.code));
  b.invites[st.player.id] = invites;
  const lb = c.last ? b.battles[Number(c.last)] || null : null;
  return {
    now: t, lv, open_lv: Math.round(T("open_lv")), turns,
    keys: turns.left, keys_bag: turns.bag, keys_free: turns.free, reward_left: turns.rewardLeft, reward_cap: turns.rewardCap,
    key_item: KEY_SAT_ITEM, key_cost: Math.max(1, Math.round(T("key_cost"))), key_daily: Math.round(T("daily_reward")),
    week: { boss: wk.boss, heroes: wk.heroes, bonus_pct: wk.bonus_pct, endsAt: wk.endsAt, key: wk.key },
    diffs: diffList().map((d) => ({ id: d, unlocked: unlockedOf(st, d), min_members: minMembers(d), boss: lineupView(d, nowSec()), fixed: !!DIFF_LINEUP[d], hp_mul: diffHp(d), atk_mul: diffAtk(d), reward: rewardView(d) })),
    room: room ? snap(room) : null,
    invites: invites.map((x) => ({ code: x.code, from: x.from, boss: (roomByCode(sid, x.code) || {}).boss || wk.boss.name, diff: x.diff, expireAt: x.expireAt })),
    lastBattle: lb ? { battleId: lb.id, at: lb.at, diff: lb.diff, win: !!lb.win, bossHpPct: lb.bossHpPct, received: !!(lb.claimed || {})[st.player.id], rewards: (lb.rewards || {})[st.player.id] || [] } : null,
    solo: { max_diff: soloMax(), slots: soloSlots(), pct: Math.round(soloPct() * 100) },   // J431
    rules: { lsv: lsvOn() ? 1 : 0, sid: serverId(), slots: Math.round(T("slots")), room_size: Math.round(T("room_size")), play_delay_sec: Math.round(T("play_delay_sec")), help_daily: Math.round(T("help_daily")), key_cost: Math.max(1, Math.round(T("key_cost"))) },
  };
}

// ---------------------------------------------------------------------------------------------
// Lệnh: CoBossList [diff] — phòng đang mở của server
function list(params) {
  const p = Array.isArray(params) ? params : [];
  const sid = serverId();
  const want = Number(p[0]) || 0;
  const b = bag(sid);
  const t = nowSec();
  let me = 0; try { const st0 = S.getState(); me = Number(st0 && st0.player && st0.player.id) || 0; } catch (e) { me = 0; }
  const rooms = [];
  for (const code of Object.keys(b.rooms)) {
    const r = b.rooms[code];
    if (!r || (r.state !== "wait" && r.state !== "result")) continue;   // J430: phòng vừa chốt trận vẫn nhận người
    if (!reach(r, sid)) continue;                                         // J436: tắt liên server ⇒ chỉ phòng server mình
    if (r.solo) continue;                                                 // J431: phòng đánh đơn không hiện ở danh sách
    // J433: phòng RIÊNG chỉ hiện với người vào được (đã đăng chat thế giới / được mời / cùng bang có tin mời) — trước đây
    // hiện cho mọi người kèm nút VÀO rồi bấm lại báo "Phòng đang đóng".
    if (!r.open && !r.linkOpen && !(me && invitedTo(sid, r, me))) continue;
    if (want && Number(r.diff) !== want) continue;
    if (t - (r.touchedAt || 0) > idleSec()) continue;
    rooms.push({
      code: r.code, sid: sidOf(r.sid), diff: r.diff, open: !!r.open, state: r.state, host: r.host,
      host_name: (r.members.find((m) => m.pid === r.host) || {}).name || "",
      members: r.members.length, quota: capOf(),
      slots: quotasOf(r.members.length), version: r.version,
    });
  }
  rooms.sort((a, c) => Number(c.members) - Number(a.members) || a.code.localeCompare(c.code));
  return { rooms, now: t };
}

// ---------------------------------------------------------------------------------------------
// Tạo / vào / chọn ninja / sẵn sàng
const gate = () => {
  const st = S.getState();
  const lv = lvOf(st);
  if (lv < Math.round(T("open_lv"))) return { fail: E.invalidMsg("Huyết Nguyệt Thảo Phạt mở từ cấp " + Math.round(T("open_lv")) + " (bạn đang cấp " + lv + ")") };
  return { st };
};
const memberOf = (room, pid) => (room ? room.members.find((m) => m.pid === Number(pid)) || null : null);

function addMember(room, st) {
  const m = { pid: Number(st.player.id), sid: serverId(), name: nameOf(st), lv: lvOf(st), icon: Number((st.attr || {}).icon) || 0, heroes: [], heroInfo: [], ready: false,
    autoReady: !!myMisc(st).autoReady };   // J430: lựa chọn "tự sẵn sàng" lưu theo người chơi, mang sang mọi phòng
  room.members.push(m);
  return m;
}

function create(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const diff = Math.floor(Number(p[0]) || 1);
  const solo = !!Number(p[2] || 0);
  const open = solo ? false : (p[1] === undefined || p[1] === null ? true : !!Number(p[1]));
  if (solo && !(soloMax() > 0)) return { fail: E.invalidMsg("Chế độ Đánh Đơn đang tắt") };
  if (solo && diff > soloMax()) return { fail: E.invalidMsg("Đánh Đơn chỉ mở ở mức 1–" + soloMax() + " — mức cao hơn cần lập đội") };
  if (diffList().indexOf(diff) < 0) return { fail: E.invalidMsg("Độ khó không hợp lệ (chỉ 1.." + diffList().length + ")") };
  if (!unlockedOf(st, diff)) return { fail: E.invalidMsg("Độ khó " + diff + " chưa mở — phải thắng độ khó " + (diff - 1) + " trước") };
  const turns = turnsOfState(st);
  const keyCost = Math.max(1, Math.round(T("key_cost")));
  if ((turns.left < keyCost || turns.rewardLeft <= 0) && turns.help <= 0) return { fail: E.invalidMsg("Bạn đã hết Chìa sắt và lượt trợ giúp hôm nay (" + Math.round(T("daily_reward")) + " chìa miễn phí/ngày + " + Math.round(T("help_daily")) + " lượt trợ giúp)") };
  const old = roomOf(sid, st.player.id);
  if (old) return { fail: E.invalidMsg("Bạn đang ở phòng " + old.code + " — rời phòng trước khi lập phòng mới") };
  const room = {
    code: newCode(sid), sid, diff, open, solo, host: Number(st.player.id), state: "wait", version: 0,
    members: [], battleId: 0, autoAt: 0, createdAt: nowSec(), touchedAt: nowSec(), lastReq: 0,
    boss: lineupName(diff, nowSec()),   // J371: mức 5/6 có đội boss cố định
  };
  addMember(room, st);
  bindRoom(sid, room);
  bump(room);
  return { room: snap(room) };
}

// J430: phòng ĐÓNG vẫn cho vào nếu (a) có lời mời còn hạn tới đúng phòng này, hoặc (b) chủ phòng đã "MỜI BANG" và
// người vào cùng bang (tin mời đăng ở chat bang "bấm để vào" — trước đây mời bang KHÔNG mở quyền ⇒ "Phòng đang đóng").
function invitedTo(sid, room, pid) {
  const t = nowSec();
  const list = bag(sid).invites[Number(pid)] || [];
  if (list.some((x) => String(x.code) === String(room.code) && Number(x.expireAt || 0) >= t)) return true;
  if (room.guildLink) {
    const ent = G.entryOf(pid);
    if (ent && ent.guild && Number(ent.guild.id) === Number(room.guildLink)) return true;
  }
  return false;
}
function join(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const code = String(p[0] || "").trim();
  const room = roomByCode(sid, code);
  if (!room || !reach(room, sid)) return { fail: E.invalidMsg("Không tìm thấy phòng " + code + " (có thể đã giải tán)") };
  const mine = roomOf(sid, st.player.id);
  if (mine) {
    if (mine === room) return { room: snap(room) };
    return { fail: E.invalidMsg("Bạn đang ở phòng " + mine.code + " — mỗi người chỉ ở MỘT phòng") };
  }
  if (room.state === "result") wake(room, 0, "join");
  if (room.state !== "wait") return { fail: E.invalidMsg("Phòng đang mô phỏng trận, chờ kết quả rồi hãy vào") };
  if (room.solo) return { fail: E.invalidMsg("Phòng " + room.code + " đang Đánh Đơn — không vào được") };
  if (room.members.length >= capOf()) return { fail: E.invalidMsg("Phòng đã đủ " + room.members.length + " người") };
  if (!room.open && !room.linkOpen && !invitedTo(sid, room, st.player.id)) {
    console.log("[coboss] J430 từ chối vào phòng đóng pid=" + st.player.id + " phòng " + room.code + " guildLink=" + (room.guildLink || 0));
    return { fail: E.invalidMsg("Phòng đang đóng (chỉ mời mới vào được)") };
  }
  addMember(room, st);
  const b = bag(sid);
  b.invites[st.player.id] = [];
  bindRoom(sid, room);   // T279a: PHẢI buộc lại chỉ mục người→phòng, thiếu là `roomOf` của người vừa vào = null
  reschedule(room);
  bump(room);
  return { room: snap(room) };
}

function quick(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const want = Math.floor(Number(p[0]) || 0);
  const mine = roomOf(sid, st.player.id);
  if (mine) return { room: snap(mine) };
  const b = bag(sid);
  const cap = capOf();
  const cands = Object.keys(b.rooms).map((k) => b.rooms[k])
    .filter((r) => r && reach(r, sid) && r.state === "wait" && r.open && !r.solo && r.members.length < cap && (!want || Number(r.diff) === want))
    .sort((x, y) => y.members.length - x.members.length || Number(x.createdAt) - Number(y.createdAt));
  if (!cands.length) return create([want || 1, 1]);
  return join([cands[0].code]);
}

function select(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const room = roomOf(sid, st.player.id);
  if (!room) return { fail: E.invalidMsg("Bạn chưa ở phòng nào — hãy lập hoặc vào phòng") };
  wake(room, st.player.id, "select");
  if (room.state !== "wait") return { fail: E.invalidMsg("Phòng đang mô phỏng trận, chờ kết quả") };
  const m = memberOf(room, st.player.id);
  const q = roomQuotas(room)[room.members.indexOf(m)] || 0;
  if (!q) return { fail: E.invalidMsg("Phòng đã hết ô ninja (trần " + Math.max(1, Math.round(T("slots"))) + " ô cho cả phòng) — bớt người rồi chọn lại") };
  const raw = Array.isArray(p[0]) ? p[0] : p;
  const ids = [];
  for (const v of raw) {
    const id = Number(v);
    if (!id) continue;
    if (ids.indexOf(id) >= 0) return { fail: E.invalidMsg("Ninja #" + id + " bị chọn 2 lần — mỗi ninja chỉ đánh 1 lần trong trận") };
    ids.push(id);
  }
  if (!ids.length) return { fail: E.invalidMsg("Hãy chọn ninja cho ô của bạn") };
  if (ids.length > q) return { fail: E.invalidMsg("Ô của bạn chỉ có " + q + " ninja (mỗi người " + perSlotOf() + " ô, trần cả phòng " + Math.max(1, Math.round(T("slots"))) + " ô)") };
  const heroes = st.heroes || {};
  const infos = [];
  // Người dùng 20/11: ninja đang cho thuê / giữ cứ điểm VẪN vào được Huyết Nguyệt — không ràng buộc.
  for (const id of ids) {
    const rec = heroes[id];
    if (!rec) return { fail: E.invalidMsg("Bạn không sở hữu ninja #" + id) };
    for (const other of room.members) {
      if (other === m || T("allow_dup_hero") >= 1) continue;   // J484: cho trùng ninja giữa các thành viên
      if ((other.heroes || []).indexOf(id) >= 0) return { fail: E.invalidMsg("Ninja #" + id + " trùng với ninja " + (other.name || "người khác") + " đã chọn — mỗi ninja chỉ đánh 1 lần trong trận") };
    }
    const s = SNAP.snapshot(rec, (st.misc && st.misc.secrets) || [], st);
    infos.push({ id, power: Math.round(SNAP.power(s) || 0), lv: Number(rec.lv) || 0, q: Number(rec.quality) || 1 });   // q: khung phẩm chất ở ghế
  }
  m.heroes = ids;
  m.heroInfo = infos;
  m.ready = false;
  reschedule(room);
  bump(room);
  return { room: snap(room) };
}

function ready(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const room = roomOf(sid, st.player.id);
  if (!room) return { fail: E.invalidMsg("Bạn chưa ở phòng nào") };
  const verSeen = Number(room.version);   // J430: phiên bản người chơi đang nhìn — wake() tăng phiên bản, không tính là "phòng đổi"
  wake(room, st.player.id, "ready");
  if (room.state !== "wait") return { fail: E.invalidMsg("Phòng đang mô phỏng trận, chờ kết quả") };
  const wantVer = p[1] === undefined || p[1] === null ? 0 : Number(p[1]);
  if (wantVer && wantVer !== Number(room.version) && wantVer !== verSeen) {
    return { fail: E.invalidMsg("Phòng vừa thay đổi (phiên bản " + room.version + " ≠ " + wantVer + ") — xem lại đội hình rồi sẵn sàng lại") };
  }
  const m = memberOf(room, st.player.id);
  const flag = p[0] === undefined || p[0] === null ? true : !!Number(p[0]);
  if (flag && !(m.heroes || []).length) return { fail: E.invalidMsg("Hãy chọn ninja trước khi sẵn sàng") };
  m.ready = flag;
  doneWatching(room, m);   // J430: đang ở màn phòng ⇒ không còn xem trận
  reschedule(room);
  bump(room);
  return { room: snap(room) };
}

// Lệnh: CoBossAutoReady [0/1] — J430 bật/tắt "tự sẵn sàng" (lưu theo người chơi; đang ở phòng thì áp ngay)
function autoReady(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const flag = !!Number(p[0]);
  myMisc(st).autoReady = flag;
  const room = roomOf(sid, st.player.id);
  console.log("[coboss] J430 tự sẵn sàng pid=" + st.player.id + " = " + (flag ? 1 : 0) + (room ? " phòng " + room.code : ""));
  if (!room) return { auto_ready: flag ? 1 : 0 };
  const m = memberOf(room, st.player.id);
  if (m) m.autoReady = flag;
  reschedule(room);
  bump(room);
  return { auto_ready: flag ? 1 : 0, room: snap(room) };
}

// Lệnh: CoBossSetDiff [diff] — chủ phòng đổi độ khó (chỉ độ khó đã mở theo NGƯỜI)
function setDiff(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const room = roomOf(sid, st.player.id);
  if (!room) return { fail: E.invalidMsg("Bạn chưa ở phòng nào") };
  if (Number(room.host) !== Number(st.player.id)) return { fail: E.invalidMsg("Chỉ chủ phòng mới đổi được độ khó") };
  wake(room, st.player.id, "setDiff");
  if (room.state !== "wait") return { fail: E.invalidMsg("Phòng đang mô phỏng trận, chờ kết quả") };
  const diff = Math.floor(Number(p[0]) || 0);
  if (diffList().indexOf(diff) < 0) return { fail: E.invalidMsg("Độ khó chỉ nhận 1.." + diffList().length) };
  if (room.solo && diff > soloMax()) return { fail: E.invalidMsg("Đánh Đơn chỉ mở ở mức 1–" + soloMax() + " — mức cao hơn cần lập đội") };
  if (!unlockedOf(st, diff)) return { fail: E.invalidMsg("Độ khó " + diff + " chưa mở — phải THẮNG độ khó " + (diff - 1) + " trước") };
  if (Number(room.diff) === diff) return { room: snap(room) };
  room.diff = diff;
  room.boss = lineupName(diff, nowSec());   // J371
  for (const m of room.members) m.ready = false;
  reschedule(room);
  bump(room);
  return { room: snap(room) };
}

function leave() {
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const room = roomOf(sid, st.player.id);
  if (!room) return { fail: E.invalidMsg("Bạn chưa ở phòng nào") };
  if (room.state === "sim") return { fail: E.invalidMsg("Phòng đang mô phỏng trận, chờ kết quả rồi hãy rời") };
  const m = memberOf(room, st.player.id);
  removeMember(room, m, "leave");
  return { room: room.members.length ? snap(room) : null };
}

function kick(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const room = roomOf(sid, st.player.id);
  if (!room) return { fail: E.invalidMsg("Bạn chưa ở phòng nào") };
  const target = Number(p[0]) || 0;
  if (!target) return { fail: E.invalidMsg("Chưa chọn người cần mời ra") };
  if (target === Number(st.player.id)) return { fail: E.invalidMsg("Bạn là chủ phòng — dùng \"Rời phòng\" nếu muốn giải tán") };
  if (Number(room.host) !== Number(st.player.id)) return { fail: E.invalidMsg("Chỉ chủ phòng mới được mời người khác ra") };
  if (room.state === "sim") return { fail: E.invalidMsg("Phòng đang mô phỏng trận, chờ kết quả") };
  const m = memberOf(room, target);
  if (!m) return { fail: E.invalidMsg("Người này không ở trong phòng") };
  removeMember(room, m, "kick");
  NOTIFY.sendTo(target, { func_name: "CoBossRoom", data: { room: null, reason: "kick" } });
  return { room: snap(room) };
}

// Rời/đá: chủ phòng rời ⇒ chuyển chủ (người còn lại lâu nhất); hết người ⇒ giải tán + push room:null.
function removeMember(room, m, why) {
  const sid = room.sid;
  const i = room.members.indexOf(m);
  if (i < 0) return;
  room.members.splice(i, 1);
  const b = bag(sid);
  if (b.byPid[m.pid] === room.code) delete b.byPid[m.pid];
  if (!room.members.length) {
    unbindRoom(sid, room);
    mailUnclaimed(sid, room);
    NOTIFY.sendTo(m.pid, { func_name: "CoBossRoom", data: { room: null, reason: why } });
    return;
  }
  if (Number(room.host) === Number(m.pid)) room.host = room.members[0].pid;
  for (const o of room.members) o.ready = false;      // đổi người ⇒ ai cũng phải sẵn sàng lại
  trimQuotas(room);
  reschedule(room);
  bump(room);
  NOTIFY.sendTo(m.pid, { func_name: "CoBossRoom", data: { room: null, reason: why } });
}
// Chủ phòng đổi ⇒ ô của chủ (ô to nhất) đổi người: cắt bớt ninja vượt ô.
function trimQuotas(room) {
  const q = roomQuotas(room);
  room.members.forEach((m, i) => {
    if ((m.heroes || []).length > q[i]) {
      m.heroes = m.heroes.slice(0, q[i]);
      m.heroInfo = (m.heroInfo || []).slice(0, q[i]);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Lời mời (bang hội). KHÔNG có danh sách bạn bè trong game này (work/docs/game_spec/ban_be.md:
// "bạn bè theo người chơi KHÔNG tồn tại"; social_store.js chỉ có danh sách chặn) ⇒ kênh `friend` bị
// từ chối bằng lỗi rõ ràng thay vì im lặng, kênh `guild` chạy đầy đủ.
function invite(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const kind = String(p[0] || "guild").toLowerCase();
  if (kind === "friend" || kind === "friends") {
    return { fail: E.invalidMsg("Bạn bè theo người chơi không tồn tại trong game — hãy mời cả bang hội hoặc đăng lên chat thế giới") };
  }
  // 'guild' (bang), 'world' (chat thế giới của CHÍNH server này) hoặc 'lsv' (J436: kênh Liên SV — chỉ khi bật liên server).
  if (kind !== "guild" && kind !== "world" && kind !== "lsv") return { fail: E.invalidMsg("Kênh mời không hợp lệ (chỉ \"guild\", \"world\" hoặc \"lsv\")") };
  if (kind === "lsv" && !lsvOn()) return { fail: E.invalidMsg("Huyết Nguyệt liên server đang tắt — mời bang hoặc chat thế giới") };
  const room = roomOf(sid, st.player.id);
  if (!room) return { fail: E.invalidMsg("Bạn chưa ở phòng nào — lập phòng rồi mời") };
  if (room.solo) return { fail: E.invalidMsg("Phòng Đánh Đơn không mời được — lập phòng đội để mời") };
  wake(room, st.player.id, "invite");
  if (room.state !== "wait" || room.members.length >= capOf()) return { fail: E.invalidMsg("Phòng không còn nhận thêm người") };
  const cd = Math.max(0, Math.round(T("invite_cd_sec")));
  const b = bag(sid);
  const cdKey = st.player.id + ":" + kind;
  const last = Number(b.inviteAt[cdKey]) || 0;
  const t = nowSec();
  if (cd && t - last < cd) return { fail: E.invalidMsg("Vừa gửi lời mời — chờ " + (cd - (t - last)) + " giây rồi mời lại") };
  const ttl = Math.max(1, Math.round(T("invite_ttl_sec")));
  const text = "[Huyết Nguyệt] Phòng " + room.code + " · " + (room.boss || "") + " ĐK" + room.diff + " · bấm để vào";
  const extra = { coboss_room: String(room.code), coboss_diff: Number(room.diff), coboss_boss: String(room.boss || "") };
  if (kind === "world" || kind === "lsv") {
    let r = null;
    try { r = kind === "lsv" ? CHAT.lsvSay(text, 0, extra) : CHAT.say(CHAT.TYPE.WORLD, text, { extra }); } catch (e) { r = { error: e && e.message }; }
    if (!r || r.error) return { fail: E.invalidMsg("Không đăng được lên chat " + (kind === "lsv" ? "Liên SV" : "thế giới") + (r && r.error ? ": " + r.error : "")) };
    room.linkOpen = true;                       // có mã/đường dẫn ⇒ ai đủ cấp cũng vào được
    b.inviteAt[cdKey] = t;
    return { sent: 1, channel: kind, code: room.code, expireAt: t + ttl };
  }
  const ent = G.entryOf(st.player.id);
  if (!ent) return { fail: E.invalidMsg("Bạn chưa vào bang hội — đăng lên chat thế giới hoặc gửi mã phòng") };
  const cap = capOf();
  const g = ent.guild;
  room.guildLink = Number(g.id) || 0;   // J430: tin "bấm để vào" ở chat bang ⇒ người cùng bang vào được dù phòng đóng
  let sent = 0;
  for (const k of Object.keys(g.members)) {
    const pid = Number(k);
    if (pid === Number(st.player.id)) continue;
    if (!S.onlineState(pid)) continue;                     // chỉ người đang online
    if (room.members.length >= cap) break;
    if (roomOf(sid, pid)) continue;                        // đang ở phòng khác
    const list = b.invites[pid] || (b.invites[pid] = []);
    const filtered = list.filter((x) => x.code !== room.code);
    filtered.push({ code: room.code, from: { pid: Number(st.player.id), name: nameOf(st) }, diff: room.diff, expireAt: t + ttl, at: t });
    b.invites[pid] = filtered.slice(-Math.max(1, Math.round(T("invite_max"))));
    NOTIFY.sendTo(pid, {
      func_name: "CoBossInvited",
      data: { code: room.code, from: { pid: Number(st.player.id), name: nameOf(st) }, diff: room.diff, expireAt: t + ttl, boss: room.boss || "" },
    });
    sent += 1;
  }
  if (!sent) return { fail: E.invalidMsg("Không có thành viên bang nào đang online để mời") };
  b.inviteAt[cdKey] = t;
  try { CHAT.say(CHAT.TYPE.GUILD, text, { extra }); } catch (e) { /* chat lỗi không chặn lời mời */ }
  return { sent, channel: "guild", code: room.code, expireAt: t + ttl };
}

function decline(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const code = String(p[0] || "").trim();
  const b = bag(sid);
  const list = b.invites[st.player.id] || [];
  const left = list.filter((x) => (code ? x.code !== code : false));
  if (code && left.length === list.length) return { fail: E.invalidMsg("Không có lời mời nào từ phòng " + code) };
  b.invites[st.player.id] = left;
  const room = roomByCode(sid, code);
  const owner = room && room.members.find((m) => m.pid === Number(room.host));
  if (owner && S.onlineState(owner.pid)) NOTIFY.sendTo(owner.pid, { func_name: "CoBossRoom", data: { room: snap(room), declined: Number(st.player.id) } });
  return { ok: 1, code };
}

// ---------------------------------------------------------------------------------------------
// Bắt đầu trận
function start(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const room = roomOf(sid, st.player.id);
  if (!room) return { fail: E.invalidMsg("Bạn chưa ở phòng nào") };
  if (Number(room.host) !== Number(st.player.id)) return { fail: E.invalidMsg("Chỉ chủ phòng mới bấm bắt đầu") };
  // Double-click: cùng `requestId` trả ĐÚNG trận đã tạo, không trừ thêm lượt, không mô phỏng lại.
  const reqId = String(p[0] === undefined || p[0] === null ? "" : p[0]);
  const b = bag(sid);
  if (reqId && room.lastReq === reqId && room.battleId && b.battles[room.battleId]) {
    const old = b.battles[room.battleId];
    return { battle: { battleId: old.id, playAt: old.playAt, fightData: old.fightData, diff: old.diff, dup: 1 } };
  }
  if (room.state === "sim") return { fail: E.invalidMsg("Phòng đang mô phỏng trận trước đó, chờ kết quả") };
  wake(room, st.player.id, "start");   // J430
  // J356c: khoá "trận trước CHƯA chiếu xong" nằm trong prepare() — MỘT cửa cho cả bấm tay lẫn tự bắt đầu.
  // Bấm tay: báo khoá này TRƯỚC "chưa sẵn sàng" (sau trận mọi người bị bỏ sẵn sàng ⇒ câu kia che mất lý do thật).
  if (watchWait(room, nowSec())) return { fail: E.invalidMsg(watchMsg(room, nowSec())) };   // J430
  if (!room.members.length) return { fail: E.invalidMsg("Phòng chưa có ai") };
  const noReady = room.members.filter((m) => !m.ready || !(m.heroes || []).length);
  if (noReady.length) return { fail: E.invalidMsg("Chưa sẵn sàng: " + noReady.map((m) => m.name || ("#" + m.pid)).join(", ")) };
  const job = prepare(room, reqId);
  if (job.fail) return job;
  job.sim = (SIM.usable && !SIM.usable()
    ? Promise.resolve({ result: 0, fightData: "", fallback: true })
    : SIM.simulate({ atk: job.atk, def: job.def, seed: job.seed }, {}));
  return {
    __async: job.sim,
    done: (res, err) => {
      const out = finish(job, res, err);
      return out.fail ? out.fail : { battle: { battleId: job.id, playAt: job.playAt, fightData: job.fightData, diff: job.diff } };
    },
  };
}

// Chuẩn bị trận: dựng đội (đọc state từng người), TRỪ LƯỢT, ghi biên bản RAM, đặt phòng sang "sim".
function prepare(room, reqId) {
  const sid = room.sid;
  const t = nowSec();
  // J356c: trận trước CHƯA chiếu xong thì KHÔNG mở trận mới đè lên (mất trận đang xem) — chặn Ở ĐÂY để
  // cả `start()` (bấm tay) lẫn `sweep()` (tự bắt đầu) đi qua cùng một cửa (trước J356c chỉ start() chặn).
  if (watchWait(room, t)) return { fail: E.invalidMsg(watchMsg(room, t)) };   // J430
  const diff = Math.floor(Number(room.diff) || 1);
  const need = roomNeed(room);
  if (room.solo && room.members.length !== 1) return { fail: E.invalidMsg("Phòng Đánh Đơn chỉ 1 người") };
  if (room.solo && diff > soloMax()) return { fail: E.invalidMsg("Đánh Đơn chỉ mở ở mức 1–" + soloMax()) };
  if (room.members.length < need) return { fail: E.invalidMsg("Độ khó " + Math.floor(Number(diff) || 1) + " cần ít nhất " + need + " người (phòng đang có " + room.members.length + ")") };
  const def = bossTeam(diff, t, !!room.solo);
  if (!def.length) return { fail: E.invalidMsg("Chưa dựng được boss tuần này, thử lại sau") };
  const plan = [];
  const flat = [];
  const spans = [];
  for (const m of room.members) {
    if (!S.onlineState(m.pid)) return { fail: E.invalidMsg((m.name || ("#" + m.pid)) + " đã rời mạng — cả phòng phải online mới bắt đầu được") };
    const stx = S.onlineState(m.pid);
    const tt = turnsOfState(stx);
    const keyCost = Math.max(1, Math.round(T("key_cost")));
    const mode = (tt.left >= keyCost && tt.rewardLeft > 0) ? "reward" : (tt.help > 0 ? "help" : "");
    if (!mode && tt.left >= keyCost && tt.rewardLeft <= 0) return { fail: E.invalidMsg("Hôm nay đã đủ " + tt.rewardCap + " trận thắng nhận thưởng — vẫn có thể Trợ giúp (" + m.name + ")") };
    if (!mode) return { fail: E.invalidMsg("Hết chìa sắt và lượt trợ giúp: " + m.name + " hãy nhận chìa ngày mai hoặc nhờ đồng đội") };
    const helpNo = (Number((((stx || {}).misc || {}).dayCounts || {}).coboss_help) || 0) + (mode === "help" ? 1 : 0);
    let winBefore = null;
    const recs = PERSIST.editOther(m.pid, "coboss_start", [room.code], (o) => {
      const hs = o.heroes || {};
      const list = (m.heroes || []).map((id) => hs[id]).filter(Boolean);
      winBefore = Object.assign({}, myMisc(o).win);          // để biết "thắng lần đầu độ khó này"
      return SNAP.snapshotTeam(list, (o.misc && o.misc.secrets) || [], o);
    }) || [];
    if (!recs.length) return { fail: E.invalidMsg("Ninja của " + m.name + " không còn hợp lệ — chọn lại đội hình") };
    // Buff ninja tuần: cộng thẳng chỉ số vào bản ghi gửi engine (không sửa dữ liệu nhân vật).
    const wk = weekInfo(t);
    const k = 1 + Math.max(0, T("week_bonus_pct")) / 100;
    for (const r of recs) {
      if (wk.heroes.indexOf(Number(r.hero_id || r.id)) < 0) continue;
      for (const f of ["hp", "atk", "def", "mp", "mp_def"]) if (Number(r[f])) r[f] = Math.round(Number(r[f]) * k);
    }
    const pay = mode === "reward" ? (tt.free > 0 ? "free" : "bag") : "";
    spans.push({ pid: m.pid, sid: sidOf(m.sid || room.sid), name: m.name, mode, from: flat.length, n: recs.length, winBefore: winBefore || {}, helpNo, pay });
    for (const r of recs) flat.push(r);
    plan.push({ m, mode, pay });
  }
  if (flat.length > 5) return { fail: E.invalidMsg("Tổng ninja một trận vượt trần engine (5) — bớt ninja rồi thử lại") };
  // TRỪ LƯỢT: đồng bộ, ngay trước khi tạo trận ⇒ double-click/2 tab không thể đánh 2 lần.
  for (const pl of plan) {
    PERSIST.editOther(pl.m.pid, "coboss_start", [room.code], () => {
      if (pl.mode === "reward" && pl.pay === "bag") S.addItem(KEY_SAT_ITEM, -Math.max(1, Math.round(T("key_cost"))));
      S.bumpDayCount(pl.mode === "reward" ? "coboss_reward" : "coboss_help");
    });
  }
  const job = {
    id: nextId(sid), sid, code: room.code, diff, at: t, playAt: t + Math.max(1, Math.round(T("play_delay_sec"))),
    room, atk: flat, def, spans, plan, mode: {}, reqId, seed: (t * 7919) % 2147483647, bossHp: def.reduce((x, r) => x + (Number(r.hp) || 0), 0) || 1,   // J356e — TỔNG máu đội boss (2 đơn vị)
    bossName: lineupName(diff, t), fightData: "", win: false, bossHpPct: 0, solo: !!room.solo,
  };
  for (const pl of plan) job.mode[pl.m.pid] = pl.mode;
  // J318: ghi trận đang chạy + số trận (seq) để hoàn chìa nếu máy chủ khởi động lại trước khi chốt.
  bag(sid).inflight[job.id] = { id: job.id, at: t, code: room.code, keys: plan.map((pl) => ({ pid: pl.m.pid, mode: pl.mode, pay: pl.pay || "", cost: pl.mode === "reward" ? Math.max(1, Math.round(T("key_cost"))) : 0 })) };
  dirty(sid);
  room.state = "sim";
  room.battleId = job.id;
  room.lastReq = reqId || "";
  room.autoAt = 0;
  bump(room);
  const b = bag(sid);
  b.battles[job.id] = job;
  const keep = Object.keys(b.battles).map(Number).sort((x, y) => x - y);
  while (keep.length > Math.max(5, Math.round(T("battle_keep")))) delete b.battles[keep.shift()];
  return job;
}

// Sát thương theo TỪNG ĐƠN VỊ đọc từ biên bản engine (`fightData.d`) — không nhận số từ client.
function unitsOf(job, res) {
  const fd = job.fightData || (res && res.fightData) || "";
  let rec = null;
  try { rec = typeof fd === "string" && fd ? JSON.parse(fd) : null; } catch (e) { rec = null; }
  const d = (rec && rec.d) || {};
  const n = job.atk.length;
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(Math.max(0, Math.round(Number(d[String(i + 1)]) || 0)));
  let boss = 0;
  for (let i = n + 1; i <= n + job.def.length; i += 1) boss += Math.max(0, Number(d[String(i)]) || 0);
  return { units: out, boss: Math.round(boss) };
}

function baseCells(diff, win) {
  const d = Math.max(1, Math.min(MAX_DIFF, Math.floor(Number(diff) || 1)));
  const cells = [
    { type: 3, item_id: 0, amount: Math.round(T("reward_gold_base") * rewardFactor(d)) },
    { type: 4, item_id: 0, amount: Math.round(T("reward_stone_base") * rewardFactor(d)) },
    { type: 1, item_id: ROSE, amount: Math.round(T("reward_rose_base") * rewardFactor(d)) },
  ];
  if (win && goldKeys(d) > 0) cells.push({ type: 1, item_id: KEY_ITEM, amount: goldKeys(d) });   // J371: cố định theo mức, mulCells không nhân
  if (win) cells.push({ type: 1, item_id: SILVER_ITEM, amount: Math.round(T("reward_silver_key_" + d)) });   // J335: nhân k rồi làm tròn xuống ở rulesOf
  return cells;
}
function mulCells(cells, k) {
  return cells.map((c) => ({ type: c.type, item_id: c.item_id, amount: Math.max(0, c.item_id === KEY_ITEM ? c.amount : c.item_id === SILVER_ITEM ? Math.max(c.amount > 0 ? 1 : 0, Math.floor(c.amount * k)) : Math.round(c.amount * k)) })).filter((c) => c.amount > 0);
}
const helpCells = () => [
  { type: 3, item_id: 0, amount: Math.round(T("help_reward_gold")) },
  { type: 4, item_id: 0, amount: Math.round(T("help_reward_stone")) },
  { type: 1, item_id: ROSE, amount: Math.round(T("help_reward_rose")) },
].filter((c) => c.amount > 0);


// J371 — THẮNG: quà CỐ ĐỊNH bằng nhau cho mọi người có sát thương > 0 (không cắt min_share_pct, không × cống hiến/MVP);
// vẫn cộng lượt đầu tiên, team bonus, full-room. THUA: giữ nguyên (× cống hiến, dưới min_share_pct ⇒ trợ giúp).
// J318 — LUẬT THƯỞNG THUẦN (test được, không đụng DB). Vào: {win, diff, bossHpPct (% máu boss đã mất),
// rows:[{pid, dmg, mode, winBefore(đã thắng độ khó này), helpNo}]}. Ra: mỗi dòng thêm share/reason/contrib/
// points/unlock/first_win/bonus + `cells` (quà, số hiệu ActiveItem).
// J431: quà Đánh Đơn = solo_reward_pct% (vàng/KC/Hoa Hồng/Chìa bạc ≥ 1), bỏ Chìa vàng; điểm BXH × cùng tỉ lệ.
const soloPct = () => Math.max(0, Math.min(100, T("solo_reward_pct"))) / 100;
function soloCut(o) {
  const k = soloPct();
  o.cells = o.cells.filter((c) => c.item_id !== KEY_ITEM).map((c) => {
    const keep1 = c.item_id === SILVER_ITEM || c.item_id === ROSE;
    return Object.assign({}, c, { amount: Math.max(keep1 ? 1 : 0, Math.floor((Number(c.amount) || 0) * k)) });
  }).filter((c) => c.amount > 0);
  o.points = Math.round(o.points * k);
  o.bonus.solo = true;
}
function rulesOf(inp) {
  const rows = inp.rows;
  const n = rows.length;
  const total = rows.reduce((a, r) => a + Math.max(0, Number(r.dmg) || 0), 0);
  const minPct = Math.max(0, T("min_share_pct"));
  const best = rows.reduce((a, r) => Math.max(a, Number(r.dmg) || 0), -1);
  const out = [];
  let eligibleCount = 0;
  const pre = rows.map((r) => {
    const share = total ? (Number(r.dmg) || 0) / total : 0;
    // J371: THẮNG + thưởng ⇒ chỉ cần có sát thương (không cắt min_share_pct); còn lại giữ luật cũ.
    const ok = inp.win && r.mode === "reward" ? (Number(r.dmg) || 0) > 0 : (Number(r.dmg) || 0) > 0 && (n < 2 || share * 100 >= minPct);
    if (ok) eligibleCount += 1;
    return { share, ok };
  });
  const allDmg = rows.every((r) => (Number(r.dmg) || 0) > 0);
  const fullRoom = n >= capOf() && (inp.win ? allDmg : eligibleCount === n);
  const teamPct = Math.max(0, T("team_bonus_pct")) * Math.max(0, n - 1);
  const fullPct = fullRoom ? Math.max(0, T("full_room_bonus_pct")) : 0;
  const lost = Math.max(0, Math.min(100, Number(inp.bossHpPct) || 0));
  const d = Math.max(1, Math.min(MAX_DIFF, Math.floor(Number(inp.diff) || 1)));
  rows.forEach((r, i) => {
    const { share, ok } = pre[i];
    const o = { pid: r.pid, share: Math.round(share * 1000) / 10, reason: "", contrib: 0, points: 0, unlock: false, first_win: false, cells: [], as_help: false, bonus: { team_pct: 0, full_room: false } };
    out.push(o);
    if (!ok) {
      o.reason = "low_share";
      // J356c: góp dưới min_share_pct / sát thương 0 ở chế độ THƯỞNG = 1 LƯỢT TRỢ GIÚP (không phải quà vô hạn):
      // còn lượt trợ giúp hôm nay (coboss_help < help_daily) ⇒ quà trợ giúp + tính 1 lượt + mốc +1 Chìa sắt mỗi
      // key_help_every như trận trợ giúp thường; HẾT lượt ⇒ KHÔNG quà (finish vẫn hoàn lượt thưởng).
      // Không điểm BXH, không mở độ khó.
      if (r.mode === "reward") asHelp(r, o);
      return;
    }
    if (r.mode === "help") {
      o.cells = helpCells();
      const every = Math.max(1, Math.round(T("key_help_every")));
      if (r.helpNo > 0 && r.helpNo % every === 0) o.cells.push({ type: 1, item_id: KEY_SAT_ITEM, amount: 1 });
      return;                                         // trợ giúp: không điểm BXH, không mở độ khó
    }
    const contrib = Math.min(Math.max(0, T("reward_contrib_max")), Math.max(T("reward_contrib_min"), share * n));
    o.contrib = Math.round(contrib * 100) / 100;
    if (!inp.win && Number(T("loss_free")) > 0) {
      // J492 (người dùng 06/12): THUA chế độ thưởng KHÔNG mất lượt/chìa (finish hoàn như low_share). Bỏ quà thua theo % máu:
      // không tốn chìa mà vẫn có quà thì đánh thua vô hạn để cày. Còn lượt Trợ giúp hôm nay ⇒ tính 1 lượt trợ giúp + quà
      // trợ giúp (trần help_daily/ngày). Không điểm BXH, không mở độ khó (như cũ khi thua).
      o.reason = "loss_free";
      asHelp(r, o);
      return;
    }
    if (!inp.win) {
      if (lost < Math.max(0, T("reward_min_hp_pct"))) { o.reason = "low_hp"; return; }
      o.cells = mulCells(baseCells(d, false), Math.max(0, T("loss_pct")) / 100 * lost / 100 * contrib * (inp.solo ? soloPct() : 1));   // × cống hiến (clamp 0.25–1.5); không đội/MVP/lần đầu/chìa vàng
      return;
    }
    // J371: THẮNG ⇒ mỗi người nhận quà CỐ ĐỊNH như nhau (k = 1: không × cống hiến, không × MVP); MVP chỉ là huy hiệu.
    let k = 1;
    if (Number(r.dmg) === best && n > 1) o.mvp = true;
    if (n === 1) o.mvp = true;
    const first = !r.winBefore;
    if (first) k *= 1 + Math.max(0, T("reward_first_pct")) / 100;
    k *= 1 + (teamPct + fullPct) / 100;
    o.cells = mulCells(baseCells(d, true), k);
    if (first) { const fs = Math.round(T("first_win_silver_mul") * d); if (fs > 0) { const sc = o.cells.find((c) => c.item_id === SILVER_ITEM); if (sc) sc.amount += fs; else o.cells.push({ type: 1, item_id: SILVER_ITEM, amount: fs }); } }
    o.first_win = first;
    o.unlock = true;
    o.points = Math.round(Math.max(0, T("diff_points_" + d)) * contrib);
    o.bonus = { team_pct: teamPct, full_room: fullRoom };
    if (inp.solo) soloCut(o);
  });
  return out;
}

// Ghi điểm BXH: mỗi người mỗi ngày (đổi ngày theo `day_reset_hour`) chỉ giữ N trận thắng điểm cao nhất.
const rankDay = (t) => Math.floor(((Number(t) || nowSec()) + 25200 - Math.round(T("day_reset_hour")) * 3600) / 86400);
function addPoints(board, pid, name, day, pts, diff) {
  if (!board.days) board.days = {};
  const byDay = board.days[pid] || (board.days[pid] = {});
  const list = byDay[day] || (byDay[day] = []);
  list.push(pts);
  list.sort((a, c) => c - a);
  list.length = Math.min(list.length, Math.max(1, Math.round(T("rank_daily_count"))));
  const cur = board.scores[pid] || (board.scores[pid] = { pid, name, score: 0, diff: 0, wins: 0 });
  cur.name = name;
  cur.score = Object.keys(byDay).reduce((a, k) => a + byDay[k].reduce((x, y) => x + y, 0), 0);
  cur.diff = Math.max(Number(cur.diff) || 0, diff);
  cur.wins = (Number(cur.wins) || 0) + 1;
}

// Góp quá ít (low_share) hoặc THUA (loss_free, J492) ở chế độ thưởng: còn lượt trợ giúp hôm nay ⇒ quà trợ giúp + tính 1
// lượt trợ giúp + mốc +1 Chìa sắt mỗi key_help_every (như trận trợ giúp thường); hết lượt ⇒ không quà. finish hoàn lượt/chìa.
function asHelp(r, o) {
  const helpCap = Math.max(0, Math.round(T("help_daily")));
  const usedHelp = Math.max(0, Number(r.helpNo) || 0);
  if (usedHelp >= helpCap) return;
  o.cells = helpCells();
  o.as_help = true;                             // finish: +1 coboss_help (tính là lượt trợ giúp)
  const every = Math.max(1, Math.round(T("key_help_every")));
  if ((usedHelp + 1) % every === 0) o.cells.push({ type: 1, item_id: KEY_SAT_ITEM, amount: 1 });
}
const refundReason = (r) => r.reason === "low_share" || r.reason === "loss_free";
const lossText = (r) => "Thua: hoàn lại lượt/Chìa sắt" + (r.as_help ? " — tính là lượt trợ giúp (quà trợ giúp)" : " — hết lượt trợ giúp hôm nay nên không có quà");

const mailIntro = (job, r, o) => "Huyết Nguyệt Thảo Phạt — " + job.bossName + " độ khó " + job.diff + ": " + (r.mode === "help" ? "trợ giúp" : (job.win ? "thắng" : "thua")) + ". Phần thưởng của bạn:"
  + (r.reason === "loss_free" ? " (" + lossText(r) + ")" : "")
  + (r.reason === "low_share" ? (r.as_help
    ? " (Góp dưới " + T("min_share_pct") + "% — tính là lượt trợ giúp, có hoàn lượt thưởng)"
    : " (Góp dưới " + T("min_share_pct") + "% — đã hết lượt trợ giúp hôm nay, chỉ hoàn lượt thưởng)") : "");

// J328b/J356c: dịch chuyển số lượt (delta âm = hoàn lượt, dương = tính thêm lượt). Online ⇒ sửa state RAM
// (editOther); offline ⇒ sửa thẳng DB (giống saveProgress) — một luật, không rẽ nhánh theo online.
function shiftTurn(pid, field, delta, code, kind) {
  if (S.onlineState(pid)) {
    PERSIST.editOther(pid, kind, [code], () => {
      const dc = ((S.getState().misc || {}).dayCounts) || {};
      dc[field] = Math.max(0, (Number(dc[field]) || 0) + delta);
    });
    return;
  }
  (async () => {
    const c = await dbPool().connect();
    try {
      await c.query("BEGIN");
      const q = await c.query("SELECT data FROM characters WHERE id = $1 FOR UPDATE", [pid]);
      if (q.rows[0]) {
        const cd = q.rows[0].data || {};
        const counts = ((cd.misc || (cd.misc = {})).dayCounts || (cd.misc.dayCounts = {}));
        counts[field] = Math.max(0, (Number(counts[field]) || 0) + delta);
        await c.query("UPDATE characters SET data = $2 WHERE id = $1", [pid, JSON.stringify(cd)]);
      }
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      console.log("[coboss] hoan luot loi: " + (e && e.message));
    } finally { c.release(); }
  })();
}
function refundTurn(pid, field, code) {
  return shiftTurn(pid, field, -1, code, "coboss_turn_refund");
}
function bumpHelpTurn(pid, code) { return shiftTurn(pid, "coboss_help", 1, code, "coboss_help_as"); }
// Hoàn Chìa sắt đã trừ (pay 'bag') bằng THƯ hệ thống — cùng đường với refundStale, nên online/offline đều nhận đúng 1 lần.
function refundKeyMail(pid, id, cost, loss) {
  MAIL.sendSystem(pid, {
    message_type: 3, box_id: 0, attachments: [{ type: 1, item_id: KEY_SAT_ITEM, amount: Math.max(1, Math.round(cost) || 1) }],
    params: { kind: "coboss_refund_" + id + "_" + pid, intro: loss ? "Huyết Nguyệt Thảo Phạt: trận thua không mất chìa — hoàn lại Chìa sắt đã dùng." : "Huyết Nguyệt Thảo Phạt: trận lỗi mô phỏng — hoàn lại Chìa sắt đã dùng." },
    title: "", body: "", send_name: "Hệ thống", source: "coboss_refund",
  }).then(() => { const st = S.onlineState(pid); if (st) MAIL.refresh(st).catch(() => {}); })
    .catch((e) => console.log("[coboss] thu hoan chia loi: " + (e && e.message)));
}
// Chốt trận (chạy sau khi engine trả biên bản): bảng sát thương, MVP, quà từng người, mở độ khó, BXH tuần.
// Độ dài trận (ms) từ fightData: các khoá số là mốc thời gian khung hình. Không đọc được ⇒ 0 (nơi dùng tự lấy trần).
const FIGHT_MS_FALLBACK = 90000;   // trần thời gian trận Huyết Nguyệt (đồng hồ trận 1:30, J347i)
function fightMsOf(fd) {
  try {
    const rec = typeof fd === "string" && fd ? JSON.parse(fd) : (fd || {});
    let mx = 0;
    for (const k of Object.keys(rec)) if (/^\d+$/.test(k)) mx = Math.max(mx, Number(k));
    return mx > 0 ? Math.min(mx, 600000) : 0;
  } catch (e) { return 0; }
}
function finish(job, res, err) {
  const sid = job.sid;
  const room = job.room;
  const b = bag(sid);
  delete b.inflight[job.id];
  dirty(sid);
  if (err || !res || !res.fightData) {
    console.log("[coboss] sim loi " + JSON.stringify({ id: job.id, sid, room: room ? room.code : null, diff: job.diff, pids: job.plan.map((pl) => pl.m.pid), def: (job.def || []).length, err: err ? String(err.message || err).slice(0, 200) : (res ? "khong co fightData" : "khong co ket qua") }));
    // Lỗi mô phỏng: HOÀN LƯỢT (đã trừ ở prepare) rồi trả phòng về trạng thái chờ.
    for (const pl of job.plan) {
      refundTurn(pl.m.pid, pl.mode === "reward" ? "coboss_reward" : "coboss_help", job.code);
      if (pl.mode === "reward" && pl.pay === "bag") refundKeyMail(pl.m.pid, job.id, T("key_cost"));
    }
    backToWait(job);
    return { fail: E.invalidMsg("Máy chủ lỗi khi mô phỏng trận — đã hoàn lại lượt, thử lại") };
  }
  job.fightData = String(res.fightData || "");
  job.win = Number(res.result) === 1 || res.result === true;
  job.ms = Number(res.ms) || 0;   // LƯU Ý: res.ms = thời gian CPU mô phỏng (vài chục ms), KHÔNG phải độ dài trận
  // J356 (21/11): độ dài trận THẬT = khoá số lớn nhất của fightData (ms trên dòng thời gian replay). Khoá nextReadyAt
  // trước đây dùng res.ms ⇒ chỉ khoá ~6 s sau playAt trong khi trận chiếu tới 90 s (trận mới vẫn đè trận đang xem).
  job.battleMs = fightMsOf(job.fightData);
  const u = unitsOf(job, res);
  // `fightData.d[unit]` = TỔNG SÁT THƯƠNG GÂY RA của unit đó (ReplayData.js:215, dmgTotal) ⇒ máu boss mất = tổng của đội công, KHÔNG phải d của boss.
  // J472: % máu boss mất = máu đội boss THỰC MẤT (engine defLost); rec.d thiếu ~5–10% sát thương. Thiếu defLost ⇒ như cũ.
  const lostHp = res && Number.isFinite(Number(res.defLost)) ? Number(res.defLost) : u.units.reduce((a, c) => a + c, 0);
  job.bossHpPct = job.win ? 100 : Math.min(100, Math.round((lostHp / job.bossHp) * 1000) / 10);
  // J476 — MỖI trận Huyết Nguyệt ghi MỘT dòng `[coboss-fight] {json}`: seed + đội từng người + máu boss + số trên màn (recD)
  // / máu thực mất (defLost, đã trừ phần cắt) / cut ⇒ tái hiện đúng trận. flag như [gboss] (ratio/big/cut/nodef). CHỈ GHI.
  try {
    const recD = u.units.reduce((a, c) => a + c, 0), dl = res && Number.isFinite(Number(res.defLost)) ? Number(res.defLost) : -1;
    const cutHp = res && Number(res.defCut) > 0 ? Math.floor(Number(res.defCut)) : 0, flags = [];
    if (dl < 0) flags.push("nodef");
    if (cutHp > 0) flags.push("cut");
    if (!job.win && dl > 3 * recD + 1e6) flags.push("ratio");
    if (!job.win && dl > 0.3 * job.bossHp) flags.push("big");
    const hits = Number(res && res.defHits), heal = Number(res && res.defHeal) || 0;   // J477: đối chứng đếm từng đòn
    if (dl >= 0 && hits >= 0 && Math.abs(dl - (hits - heal)) > Math.max(2, dl * 1e-6)) flags.push("hitmis");
    console.log("[coboss-fight] " + JSON.stringify({ id: job.id, sid, room: room ? room.code : null, diff: job.diff, seed: job.seed,
      team: job.spans.map((sp) => ({ pid: sp.pid, mode: sp.mode, ids: job.atk.slice(sp.from, sp.from + sp.n).map((a) => Number(a && (a.hero_id || a.id)) || 0) })),
      bossHp: job.bossHp, win: job.win ? 1 : 0, recD, defLost: dl, hits: res && res.defHits, cut: cutHp, pct: job.bossHpPct, simMs: Math.round(Number(res && res.ms) || 0),
      flag: flags.join(",") || undefined, hd: FS.heroDamage(job.fightData, job.atk), ...FS.pack(job.atk, job.def) }));   // J490: từng ninja + ảnh đội
  } catch (e) { console.log("[coboss-fight] log lỗi: " + (e && e.message)); }
  const rows = [];
  for (const sp of job.spans) {
    const mine = u.units.slice(sp.from, sp.from + sp.n);
    const dmg = mine.reduce((a, c) => a + c, 0);
    rows.push({ pid: sp.pid, name: sp.name, dmg, mode: sp.mode, heroes: mine.map((d, i) => ({ id: Number(job.atk[sp.from + i] && (job.atk[sp.from + i].hero_id || job.atk[sp.from + i].id)) || 0, dmg: d })) });
  }
  const total = rows.reduce((a, r) => a + r.dmg, 0);
  const outc = rulesOf({
    win: job.win, diff: job.diff, bossHpPct: job.bossHpPct, solo: !!job.solo,
    rows: rows.map((r) => { const sp = job.spans.find((x) => x.pid === r.pid) || {}; return { pid: r.pid, dmg: r.dmg, mode: r.mode, winBefore: !!(sp.winBefore || {})[job.diff], helpNo: Number(sp.helpNo) || 0 }; }),
  });
  const rewards = {};
  rows.forEach((r, i) => {
    const o = outc[i];
    r.pct = o.share; r.share = o.share; r.reason = o.reason; r.contrib = o.contrib; r.points = o.points;
    r.unlock = !!o.unlock; r.first_win = !!o.first_win; r.mvp = !!o.mvp; r.bonus = o.bonus; r.as_help = !!o.as_help;
    rewards[r.pid] = o.cells;
    if (job.win && o.unlock && r.mode === "reward") { const ic = require("./xmas").bossIceCells(bag(sid).ice || (bag(sid).ice = {}), r.pid, job.diff, job.at); o.cells.push(...ic); r.racePt = !!ic.race; }   // J410 Băng Tinh (xmas), hiện trong thư/kết quả
  });
  job.rows = rows;
  job.rewards = rewards;
  // J328b: lượt trợ giúp chỉ tính khi người đó THỰC SỰ nhận quà. Lúc chuẩn bị đã trừ 1 lượt; low_share / dmg 0 ⇒ hoàn lại (không đốt lượt, không tính mốc chìa 3 lượt).
  for (const r of rows) {
    if (r.mode === "help") {
      if (!(rewards[r.pid] || []).length) refundTurn(r.pid, "coboss_help", job.code);
      continue;
    }
    // J356c: chế độ thưởng mà góp dưới min_share_pct (hoặc sát thương 0) ⇒ hoàn lượt; trả bằng túi thì hoàn chìa qua thư.
    // Hôm nay còn lượt trợ giúp thì trận này TÍNH là 1 lượt trợ giúp (rulesOf đã cấp quà trợ giúp + cờ as_help).
    if (refundReason(r)) {   // J492: thua (loss_free) hoàn y như góp quá ít
      const sp = job.spans.find((x) => x.pid === r.pid) || {};
      refundTurn(r.pid, "coboss_reward", job.code);
      if (sp.pay === "bag") refundKeyMail(r.pid, job.id, T("key_cost"), r.reason === "loss_free");
      if (r.as_help) bumpHelpTurn(r.pid, job.code);
    }
  }
  // J414: trận THẮNG chế độ thưởng (có nhận quà, không low_share) tính vào trần trận thắng/ngày; thua/hoàn lượt thì không.
  if (job.win) for (const r of rows) if (r.mode === "reward" && r.reason !== "low_share" && (rewards[r.pid] || []).length) shiftTurn(r.pid, "coboss_rwin", 1, job.code, "coboss_rwin");
  job.claimed = {};
  job.mailDone = {};
  job.mailP = {};
  // Mở độ khó (CHỈ thắng + đủ phần sát thương + không phải trợ giúp) + kỷ lục + trận gần nhất.
  for (const r of rows) saveProgress(r.pid, job, r);
  // BXH tuần: điểm CHỈ từ trận thắng (không trợ giúp, không thua), tối đa N trận/ngày/người.
  // J436: điểm cộng vào BXH server NHÀ của từng người (phòng liên server ⇒ mỗi người một bảng; quà BXH vẫn theo server).
  const homes = new Set([sid]);
  for (const r of rows) {
    if (!(r.points > 0)) continue;
    const hs = sidOf((job.spans.find((x) => x.pid === r.pid) || {}).sid || sid);
    homes.add(hs);
    addPoints(boardOf(hs, job.at), r.pid, r.name, rankDay(job.at), r.points, job.diff);
  }
  for (const hs of homes) dirty(hs);
  // Quà vào THƯ NGAY LÚC CHỐT (bền qua khởi động lại); người online vẫn nhận ở màn kết quả (cùng một thư).
  for (const r of rows) {
    b.last[r.pid] = job.id;
    mailReward(sid, job, r, rewards[r.pid] || []);
  }
  if (room) {
    pushAll(room, "CoBossBattle", { battleId: job.id, playAt: job.playAt, fightData: job.fightData, diff: job.diff, win: !!job.win, bossHpPct: job.bossHpPct });
    pushAll(room, "CoBossResult", { battle: resultOf(job, null) });
  }
  backToWait(job);
  try {
    console.log("[coboss] tran " + JSON.stringify({
      id: job.id, sid, room: room ? room.code : null, diff: job.diff, win: !!job.win, battleMs: job.battleMs, simMs: Math.round(job.ms), nextReadyAt: room ? room.nextReadyAt : 0, bossHp: job.bossHp, bossHpPct: job.bossHpPct,
      boss: (job.def || []).map((d) => d.hero_id), playAt: job.playAt,
      rows: rows.map((r) => ({ pid: r.pid, mode: r.mode, pay: ((job.spans.find((x) => x.pid === r.pid) || {}).pay) || null, heroes: (r.heroes || []).map((h) => h.id), dmg: r.dmg, pct: r.pct, reason: r.reason || "", as_help: !!r.as_help, pts: r.points || 0, cells: (rewards[r.pid] || []).length })),
    }));
  } catch (e) { /* log không được làm hỏng chốt trận */ }
  return { battle: { battleId: job.id, playAt: job.playAt, fightData: job.fightData, diff: job.diff, win: job.win, bossHpPct: job.bossHpPct } };
}

// Tiến độ bền (đã thắng độ khó nào / kỷ lục sát thương / trận gần nhất): online thì qua
// persist.editOther, đã RỚT MẠNG thì sửa JSON characters.data trong transaction như lb_reward.js —
// nếu không, người rớt mạng sẽ không được mở độ khó dù đã thắng.
function saveProgress(pid, job, row) {
  const apply = (misc) => {
    const c = myMisc({ misc });
    if (row.unlock) c.win[job.diff] = 1;
    c.best[job.diff] = Math.max(Number(c.best[job.diff]) || 0, row.dmg);
    c.last = job.id;
    c.played = (Number(c.played) || 0) + 1;
    if (job.win && row.mode === "reward" && row.reason !== "low_share") { require("./xmas").noteBossWin(misc, job.at); if (row.racePt) require("./xmas").noteRaceBoss(misc, job.at); }   // J411 điểm Người Tuyết + nhiệm vụ chặng
  };
  if (S.onlineState(pid)) {
    PERSIST.editOther(pid, "coboss_result", [job.id], (o) => { apply(o.misc || (o.misc = {})); });
    return;
  }
  (async () => {
    const c = await dbPool().connect();
    try {
      await c.query("BEGIN");
      const r = await c.query("SELECT data FROM characters WHERE id = $1 FOR UPDATE", [pid]);
      if (r.rows[0]) {
        const data = r.rows[0].data || {};
        apply(data.misc || (data.misc = {}));
        await c.query("UPDATE characters SET data = $2 WHERE id = $1", [pid, JSON.stringify(data)]);
      }
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      console.log("[coboss] luu tien do loi: " + (e && e.message));
    } finally { c.release(); }
  })();
}

function backToWait(job) {
  const room = job.room;
  if (!room) return;
  if (room.state === "sim") {
    // Chốt xong ⇒ "result" (không phải "wait"): đổi đội hình/bắt đầu lại bị chặn tới khi có người
    // xem kết quả (CoBossResult) hoặc rời phòng ⇒ tránh bấm nhầm đổi tướng khi đang xem bảng sát thương.
    room.state = "result";
    room.battleId = job.id;
    for (const m of room.members) { m.ready = false; m.watching = true; }   // J430: mọi người đang xem trận vừa chốt
    room.autoAt = 0;
    // J356: khoá mở trận mới tới khi trận vừa chốt chiếu xong (playAt + thời lượng trận + 5 giây đệm).
    room.nextReadyAt = Math.round(Number(job.playAt) || nowSec()) + Math.ceil((Number(job.battleMs) || FIGHT_MS_FALLBACK) / 1000) + 12;   // J492: +12 s (web tải màn trận 5–10 s bị hết hạn xem oan)
    room.touchedAt = nowSec();
    bump(room);
  }
}

// Bỏ trạng thái "result" của phòng (một người xem kết quả / rời phòng là đủ)
function clearResult(room) {
  if (!room || room.state !== "result") return;
  room.state = "wait";
  room.battleId = 0;
  room.touchedAt = nowSec();
  bump(room);
}

function resultOf(job, pid) {
  const rows = (job.rows || []).map((r) => ({
    pid: r.pid, name: r.name, dmg: r.dmg, pct: r.pct, mvp: !!r.mvp, first_win: !!r.first_win, mode: r.mode || "reward",
    share: r.share, reason: r.reason === "loss_free" ? lossText(r) : (r.reason || ""), as_help: !!r.as_help, points: r.points || 0, unlock: !!r.unlock, contrib: r.contrib || 0, bonus: r.bonus || { team_pct: 0, full_room: false },
    heroes: (r.heroes || []).map((h) => ({ id: h.id, dmg: h.dmg, pct: r.dmg ? Math.round((h.dmg / r.dmg) * 1000) / 10 : 0 })),
  }));
  const out = {
    battleId: job.id, diff: job.diff, at: job.at, win: !!job.win, ms: job.ms || 0,
    bossHpPct: job.bossHpPct, bossName: job.bossName, rows, rewards: job.rewards || {},
  };
  if (pid) {
    const mine = Number(pid);
    out.self = { pid: mine, claimed: !!(job.claimed || {})[mine], rewards: (job.rewards || {})[mine] || [], dmg: (job.rows || []).filter((r) => r.pid === mine).reduce((a, r) => a + r.dmg, 0) };
  }
  return out;
}

// J318 — thư quà: gửi NGAY khi chốt (kind 'coboss_<trận>_<pid>' chống trùng ở DB). Số hiệu quà trong `cells` đã là
// ActiveItem ⇒ KHÔNG qua RANK.mailItems (nó đổi 4→3 làm kim cương thành vàng).
const plainCells = (cells) => (cells || []).map((c) => ({ type: Number(c.type), item_id: Number(c.item_id) || 0, amount: Number(c.amount) || 0 })).filter((c) => c.amount > 0);
const kindOf = (job, pid) => "coboss_" + job.id + "_" + pid;
function mailReward(sid, job, row, cells) {
  const pid = Number(row.pid);
  if (!cells || !cells.length) { job.claimed[pid] = true; return; }
  const testDelay = Number(process.env.COBOSS_TEST_MAIL_DELAY_MS) || 0;   // chỉ test: làm chậm lần ghi thư để tái hiện đua
  job.mailP[pid] = (testDelay ? new Promise((r) => setTimeout(r, testDelay)) : Promise.resolve()).then(() => MAIL.sendSystem(pid, {
    claimed: !!job.claimed[pid],   // đã nhận ở màn kết quả ⇒ chèn thư ĐÃ nhận ngay trong cùng INSERT (không có khe hở)
    message_type: 3, box_id: 0, attachments: plainCells(cells),
    params: { kind: kindOf(job, pid), intro: mailIntro(job, row), battle: job.id, diff: job.diff, win: !!job.win },
    title: "", body: "", send_name: "Hệ thống", source: "coboss",
  })).then(async () => {
    job.mailDone[pid] = true;
    if (job.claimed[pid]) { await MAIL.markClaimedByKind(pid, kindOf(job, pid)); return; }   // đã nhận ở màn kết quả trước khi thư kịp ghi
    const st = S.onlineState(pid);
    if (st) await MAIL.refresh(st).catch(() => {});
  }).catch((e) => console.log("[coboss] gui thu loi: " + (e && e.message)));
}
// J330: kind 'coboss_<trận>_<pid>' ⇒ trận trong RAM đã nhận ở màn kết quả chưa (ReadMessage dùng để không trao đúp)
function claimedByKind(kind) {
  const mt = /^coboss_(\d+)_(\d+)$/.exec(String(kind || ""));
  if (!mt) return false;
  const j = bag(serverId()).battles[Number(mt[1])];
  return !!(j && (j.claimed || {})[Number(mt[2])]);
}
function mailUnclaimed() { /* J318: thư đã gửi lúc chốt */ }
function socketClosed() { /* J318: thư đã gửi lúc chốt */ }

// ---------------------------------------------------------------------------------------------
// Lệnh: CoBossResult — nhận thưởng (một lần, CÙNG thư đã gửi) + xem bảng sát thương
function result(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const pid = Number(st.player.id);
  const bid = Number(p[0]) || 0;
  const b = bag(sid);
  const id = bid || Number((myMisc(st).last || 0));
  const job = id ? b.battles[id] : null;
  if (!job) return { fail: E.invalidMsg("Không tìm thấy trận " + (id || "") + " (biên bản chỉ giữ trong phiên máy chủ — quà đã nằm trong thư)") };
  if (!(job.rows || []).some((r) => r.pid === pid)) return { fail: E.invalidMsg("Bạn không ở trong trận này") };
  job.claimed = job.claimed || {};
  let granted = false;
  if (!job.claimed[pid]) {
    const kind = kindOf(job, pid);
    const list = Array.isArray(st.mails) ? st.mails : [];
    const mi = list.findIndex((x) => { try { const q = typeof x.params === "string" ? JSON.parse(x.params) : (x.params || {}); return q.kind === kind; } catch (e) { return false; } });
    const m = mi >= 0 ? list[mi] : null;
    job.claimed[pid] = true;
    if (!(m && m.has_read)) {                         // thư đã nhận bằng đường Thư ⇒ không trao lần nữa
      const cells = (job.rewards || {})[pid] || [];
      if (m) { m.has_read = 1; list.splice(mi, 1); }
      if (cells.length) S.grantActive(cells);
      granted = true;
      // luôn xếp SAU lần ghi thư (nếu còn đang chạy) ⇒ thứ tự nào cũng ra thư "đã nhận"; test chờ job.claimP
      job.claimP = job.claimP || {};
      job.claimP[pid] = (job.mailP[pid] || Promise.resolve()).then(() => MAIL.markClaimedByKind(pid, kind)).catch(() => {});
    }
    if (!(b.last[pid] === job.id)) b.last[pid] = job.id;
  }
  const room = roomOf(sid, pid);
  if (room && Number(room.battleId) === Number(job.id)) clearResult(room);
  // J430: gọi CoBossResult = đã xem xong/bỏ qua trận ⇒ hết "đang xem"; bật tự sẵn sàng thì sẵn sàng lại luôn.
  const me = room ? memberOf(room, pid) : null;
  if (me && me.watching) { doneWatching(room, me); reschedule(room); bump(room); }
  const out = resultOf(job, pid);
  out.self.claimed = granted;              // nhận trong LẦN GỌI NÀY (gọi lại ⇒ false, không cộng thêm)
  return out;
}

// ---------------------------------------------------------------------------------------------
// BXH tuần: bảng RAM, chốt 1 lần/kỳ (thư chống trùng theo `kind`), xem tuần này / tuần trước
// Kỳ = số tuần tuyệt đối của mốc chốt (`closeAt`). Số này TĂNG MỘT CHIỀU ⇒ đồng hồ bị đẩy tới/lùi
// (test `__tick`, đổi giờ máy chủ) không sinh kỳ lặp, không chốt lại, không xoá bảng đang chạy.
function periodIdx(t) { return Math.floor(closeAt(t) / 604800); }

function boardOf(sid, t) {
  const b = bag(sid);
  const idx = periodIdx(t);
  if (b.board && idx > Number(b.board.idx)) settle(sid, t);   // sang kỳ mới ⇒ chốt kỳ cũ TRƯỚC khi ghi đè
  if (!b.board) b.board = { idx, key: periodKey(t), scores: {}, days: {} };
  if (idx > Number(b.board.idx)) b.board = { idx, key: periodKey(t), scores: {}, days: {} };
  return b.board;                                            // idx nhỏ hơn ⇒ đồng hồ lùi, giữ nguyên bảng
}
const sortedRows = (board) => Object.keys((board && board.scores) || {}).map((k) => board.scores[k])
  .sort((a, c) => Number(c.score) - Number(a.score) || String(a.name).localeCompare(String(c.name)))
  .map((r, i) => ({ rank: i + 1, pid: r.pid, name: r.name, score: Number(r.score) || 0, diff: Number(r.diff) || 0, wins: Number(r.wins) || 0 }));

function rankView(params) {
  const p = Array.isArray(params) ? params : [];
  const gt = gate();
  if (gt.fail) return gt;
  const st = gt.st, sid = serverId();
  const t = nowSec();
  const which = Number(p[0]) || 0;
  const b = bag(sid);
  const board = which < 0 ? (b.prev || { key: "", scores: {} }) : boardOf(sid, t);
  const rows = sortedRows(board);
  const pid = Number(st.player.id);
  const meRow = rows.find((r) => r.pid === pid) || null;
  return {
    week: which < 0 ? -1 : 0, key: board.key || "", closesAt: which < 0 ? 0 : closeAt(t) + 7 * 86400,
    rows: rows.slice(0, Math.max(10, Math.round(T("rank_band3_to")))),
    total: rows.length,
    self: meRow || { rank: 0, pid, name: nameOf(st), score: 0, diff: 0, wins: 0 },
    bands: { b1: Math.round(T("rank_band1_to")), b2: Math.round(T("rank_band2_to")), b3: Math.round(T("rank_band3_to")) },
  };
}

// J336 — Quà BXH tuần: hạng 1, 2, 3 mỗi hạng một bảng riêng; 4..band2_to chung; ..band3_to chung (tunables
// coboss.rank_r1..r5_{gold,stone,rose,silver}). KHÔNG có Chìa sắt (không phải quà boss).
function rankCells(rank) {
  const b2 = Math.round(T("rank_band2_to")), b3 = Math.round(T("rank_band3_to"));
  const tier = rank <= 3 ? rank : (rank <= b2 ? 4 : (rank <= b3 ? 5 : 0));
  if (!tier || rank < 1) return [];
  const g = (k) => Math.max(0, Math.round(T("rank_r" + tier + "_" + k)));
  const cells = [];
  if (g("gold") > 0) cells.push({ type: 3, item_id: 0, amount: g("gold") });
  if (g("stone") > 0) cells.push({ type: 4, item_id: 0, amount: g("stone") });
  if (g("rose") > 0) cells.push({ type: 1, item_id: ROSE, amount: g("rose") });
  if (g("silver") > 0) cells.push({ type: 1, item_id: SILVER_ITEM, amount: g("silver") });
  return cells;
}

// Chốt BXH của kỳ vừa xong (gọi từ sweep/dueAll). Chống chốt 2 lần: bảng được đẩy sang `prev` + thư
// chống trùng theo `kind` trong mail_store (`coboss_rank_<kỳ>`).
function settle(sid, t) {
  const b = bag(sid);
  const idx = periodIdx(t);
  if (!b.board || idx <= Number(b.board.idx)) return 0;       // đã chốt kỳ này rồi (hoặc đồng hồ lùi)
  const old = b.board;
  const rows = sortedRows(old);
  b.prev = { idx: old.idx, key: old.key, scores: old.scores };
  b.board = { idx, key: periodKey(t), scores: {}, days: {} };
  dirty(sid);
  let n = 0;
  for (const r of rows) {
    const cells = rankCells(r.rank);
    if (!cells.length) continue;
    n += 1;
    MAIL.sendSystem(Number(r.pid), {
      message_type: MAIL_TYPE, box_id: 0, attachments: plainCells(cells),
      params: { kind: "coboss_rank_" + old.key + "_" + r.rank, rank: r.rank, period: old.key },
      title: "", body: "", send_name: "Hệ thống", source: "coboss_rank",
    }).then((id) => {
      const st = S.onlineState(r.pid);
      if (id && st) MAIL.refresh(st).catch(() => {});
    }).catch((e) => console.log("[coboss] thu BXH loi: " + (e && e.message)));
  }
  return n;
}

// ---------------------------------------------------------------------------------------------
// Mốc thời gian: autostart, phòng rảnh, lời mời hết hạn, chốt BXH tuần. Một sweep 1 s cho mọi server
// đang có dữ liệu — KHÔNG dùng polling từ client (push CoBossRoom/CoBossBattle thay thế).
// Ngưỡng "phòng rảnh" theo đúng `coboss.room_idle_sec` (admin đặt được từ 1 s để test/ops).
const idleSec = () => Math.max(1, Math.round(T("room_idle_sec")));

function sweep(sid, t) {
  const now = Number(t) || nowSec();
  const b = bag(sid);
  for (const code of Object.keys(b.rooms)) {
    const room = b.rooms[code];
    if (!room) continue;
    if (sidOf(room.sid) !== sidOf(sid)) continue;   // J436: kho phòng CHUNG ⇒ mỗi phòng chỉ quét ở server chủ lập
    // J430: hết hạn chiếu trận mà có người chưa báo xem xong (rớt mạng/treo app) ⇒ coi như xem xong, mở phòng lại
    // để "tự sẵn sàng" và bắt đầu không bị kẹt bởi một người vắng.
    if ((room.state === "result" || room.state === "wait") && Number(room.nextReadyAt) && now >= Number(room.nextReadyAt) && room.members.some((m) => m.watching)) {
      console.log("[coboss] J430 hết hạn xem phòng " + room.code + " pid chưa xem xong: " + room.members.filter((m) => m.watching).map((m) => m.pid).join(","));
      for (const m of room.members) m.watching = false;
      room.nextReadyAt = 0;
      clearResult(room);
      reschedule(room);
      bump(room);
    }
    if (room.state !== "wait") continue;
    const idle = idleSec();
    if (now - (Number(room.touchedAt) || 0) >= idle) {
      const members = room.members.slice();
      unbindRoom(sid, room);
      mailUnclaimed(sid, room);
      for (const m of members) NOTIFY.sendTo(m.pid, { func_name: "CoBossRoom", data: { room: null, reason: "idle" } });
      continue;
    }
    // J347m: chủ phòng offline quá `host_offline_sec` ⇒ chuyển cho thành viên online vào sớm nhất.
    if (S.onlineState(room.host)) delete room.hostOffAt;
    else {
      room.hostOffAt = room.hostOffAt || now;
      if (now - room.hostOffAt >= T("host_offline_sec")) {
        const nm = room.members.find((m) => Number(m.pid) !== Number(room.host) && S.onlineState(m.pid));
        if (nm) {
          room.host = nm.pid;
          delete room.hostOffAt;
          bump(room, now);
          dirty(sid);
        }
      }
    }
    if (room.autoAt && now >= Number(room.autoAt) && room.members.length && room.members.every((m) => m.ready)) {
      const job = prepare(room, "auto:" + room.version);
      if (!job.fail) {
        job.sim = (SIM.usable && !SIM.usable()
          ? Promise.resolve({ result: 0, fightData: "", fallback: true })
          : SIM.simulate({ atk: job.atk, def: job.def, seed: job.seed }, {}));
        // Không đẩy gói rỗng trước: cả phòng chỉ nhận ĐÚNG MỘT `CoBossBattle` (kèm biên bản) khi có kết quả.
        job.sim.then((res) => { finish(job, res, null); }, (err) => { finish(job, null, err); });
      } else {
        console.log("[coboss] tu_choi " + JSON.stringify({ cmd: "autostart", room: room.code, diff: room.diff, n: room.members.length, msg: String((job.fail && ((job.fail.error && (job.fail.error.msg || job.fail.error.code)) || job.fail.msg || job.fail.code)) || "").slice(0, 160) }));
        room.autoAt = 0;
        bump(room);
      }
    }
  }
  // Lời mời hết hạn: rơi khỏi RAM (CoBossInfo cũng lọc lại theo `expireAt`). Kho chung ⇒ đủ quét 1 lần/nhịp.
  if (sidOf(sid) === Math.min(...Array.from(SIDS).map(sidOf))) for (const k of Object.keys(b.invites)) {
    const list = b.invites[k] || [];
    const keep = list.filter((x) => Number(x.expireAt) > now);
    if (keep.length) b.invites[k] = keep; else delete b.invites[k];
  }
  settle(sid, now);
}
function ensureTimer() {
  if (sweepTimer) return;
  sweepTimer = setInterval(() => {
    for (const sid of SIDS) {
      try { sweep(sid, nowSec()); } catch (e) { console.log("[coboss] sweep loi: " + (e && e.message)); }
    }
  }, 1000);
  if (sweepTimer.unref) sweepTimer.unref();
}
// Hook test/admin: `GET /__tick?now=<epochSec>` gọi hàm này để chốt BXH theo mốc thời gian giả.
function dueAll(t) {
  const now = Number(t) || nowSec();
  const out = [];
  for (const sid of Array.from(SIDS)) out.push({ sid, mailed: settle(sid, now) });
  return out;
}

// Lệnh trả về runtime: hàm trong file dùng `{fail: <lỗi>}` cho gọn, còn giao thức mock nhận THẲNG
// đối tượng lỗi (pkg.error) — xem handlers/zzz_guild_boss.js ("if (job.fail) return job.fail").
// J356 (người dùng 21/11: cần log để bắt lỗi chính xác khi người chơi báo): mọi lệnh bị TỪ CHỐI ghi 1 dòng
// `[coboss] tu_choi` (lệnh, người, phòng, độ khó, lý do) — trước đây chỉ có [trace] thời gian, không biết vì sao lỗi.
const cmd = (fn) => (params) => {
  const o = fn(params);
  if (o && o.fail) {
    try {
      const st = S.getState(); const pid = st && st.player && st.player.id;
      const room = pid ? roomOf(serverId(), pid) : null;
      const f = o.fail || {};
      console.log("[coboss] tu_choi " + JSON.stringify({ cmd: fn.name, pid, room: room ? room.code : null, diff: room ? room.diff : null, n: room ? room.members.length : 0, msg: String((f.error && (f.error.msg || f.error.code)) || f.msg || f.message || f.code || "").slice(0, 160) }));
    } catch (e) { /* log không bao giờ được làm hỏng lệnh */ }
  }
  return o && o.fail ? o.fail : o;
};

module.exports = {
  claimedByKind,
  info: cmd(info), list: cmd(list), create: cmd(create), join: cmd(join), quick: cmd(quick),
  select: cmd(select), ready: cmd(ready), autoReady: cmd(autoReady), setDiff: cmd(setDiff), leave: cmd(leave), kick: cmd(kick),
  invite: cmd(invite), decline: cmd(decline), start: cmd(start), result: cmd(result), rank: cmd(rankView),
  lineupOf, lineupView, lineupName, DIFF_LINEUP,
  ensureLoaded, initAll, idle, dirty, rulesOf, addPoints, rankDay, finish, capOf, diffList, dueAll, sweep, settle, socketClosed, bossTeam, weekInfo, closeAt, periodKey, quotasOf,
  TURN_KEYS: { reward: "coboss_reward", help: "coboss_help" },
  BOSS_NAMES, WEEK_HEROES, DIFFS,
  turnsOfState, goldKeys, rewardView, baseCells,
  _bag: bag, rankCells, _prepare: prepare, minMembers,
};
