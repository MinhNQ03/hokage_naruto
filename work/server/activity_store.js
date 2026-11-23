// Hoạt động (activities/events): ONE module for the list the client draws (GetAllEvents), the
// per-character progress rows (GetAllEventsProcess) and the only place progress advances
// (index.js calls advance() once per command / per login).
//
// Đặc tả: work/docs/game_spec/hoat_dong.md. Ba lỗi người chơi thấy được sửa ở đây:
//  · #42 "Hoạt động thiếu sự kiện": 4 thẻ chính (Ưu Đãi Nạp / Phúc Lợi Ngày / Đổi Thưởng / Thử Thách)
//    chỉ hiện khi có sự kiện cùng `kind`. Kind hợp lệ nằm trong global_var.ACTIVITI_TITLE (4 nhóm,
//    54 kind) — không bịa kind 1..4 như mock cũ (client dồn hết vào thẻ "Hoạt Động Khác").
//  · #43 "process gán sẵn": tiến độ bắt đầu 0, riêng types 7 (đăng nhập tích luỹ) = số ngày đã đăng
//    nhập (1 sau lần đầu), has_received = 0.
//  · #44 "process không tăng": advance() là chỗ DUY NHẤT cộng tiến độ, gọi từ index.js sau mỗi lệnh
//    (tiêu vàng/kim cương đọc từ chênh lệch attr) và mỗi lần Login (đăng nhập).
//
// T7b — nội dung sự kiện sửa được từ web admin KHÔNG cần restart: file `work/server/data/events.json`
// là nguồn duy nhất, `reloadIfChanged()` so mtime+size ở mỗi lần client hỏi (GetAllEvents/
// GetAllEventsProcess/ReceivedEventAward, và advance() sau mỗi lệnh), `reload()` ép nạp ngay khi
// admin NOTIFY kênh `ninja_admin`. Luật dữ liệu nằm ở events_schema.js (admin kiểm TRƯỚC khi ghi);
// file hỏng thì GIỮ danh sách đang chạy và ghi lỗi ra console, không làm sập server.
// #142: đồng hồ server là giờ VN (VPS chạy UTC) — pin TZ trước mọi phép đọc giờ.
require("./vn_time");
const fs = require("fs");
const path = require("path");
const S = require("./state");
const RECHARGE = require("./recharge_gifts");
const SCHEMA = require("./events_schema");

const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;
const T0 = NOW() - DAY;
const T1 = NOW() + 30 * DAY;

// GAME_EVENTS_FILE: đổi được để test/console chạy trên bản sao (mặc định là file của game).
const DATA_FILE = process.env.GAME_EVENTS_FILE || path.join(__dirname, "data/events.json");

// Kind theo thẻ: client chia thẻ bằng ACTIVITI_TITLE (ActiveView.js:50-70), thẻ 99 "Sự Kiện Khác" cho
// kind ngoài chuỗi (Táo Đấu Trường, các Roulette, VIP Nạp Lần Đầu trong ảnh).
const GROUPS = SCHEMA.GROUPS;
const CARDS = [1, 2, 3, 4, 99];
function kindOf(kind) {
  return SCHEMA.cardOf(kind);
}

function itemsString(rewards) {
  return (rewards || []).map((r) => [Number(r.type), Number(r.item_id) || 0, Number(r.amount) || 1].join(",")).join("-");
}

// ---------- nạp file (một chỗ dựng danh sách; nạp lại cũng đi qua đây) ----------
const EVENTS = { 1: [], 2: [], 3: [], 4: [], 99: [] };
const ALL = [];
let DATA = {};
let RESET_HOUR = 0;
// Sự kiện VÒNG QUAY (types 101 = ActiveView.TYPE_ZUAN_PAN): client vẽ icon bánh xe và mở màn quay
// (`LuckyInfo`), nên MỌI sự kiện types 101 phải có một vòng quay cùng id (ảnh: Gold/Diamond/Medal
// Roulette). LOTTERY_ID giữ lại cho chỗ cũ (id đầu tiên), LOTTERY_IDS cho màn vòng quay.
let LOTTERY_ID = 0;
let LOTTERY_IDS = [];
let stamp = "";        // "mtimeMs:size" của file đã nạp
let loadError = null;  // lỗi của lần nạp lại gần nhất (giữ danh sách cũ)

function fileStamp() {
  try {
    const st = fs.statSync(DATA_FILE);
    return st.mtimeMs + ":" + st.size;
  } catch (e) {
    return null;
  }
}

// Dựng danh sách từ tài liệu đã kiểm. GHI VÀO chính mảng/đối tượng đang export để mọi module đã
// require thấy dữ liệu mới (không tạo mảng mới rồi bỏ mất tham chiếu cũ).
function build(doc) {
  const check = SCHEMA.validate(doc);
  if (check.errors.length) throw new Error("events.json: " + check.errors.join("; "));
  const next = { 1: [], 2: [], 3: [], 4: [], 99: [] };
  for (const ev of doc.events) {
    if (ev.off === true) continue; // T53: sự kiện tạm tắt = không tồn tại với người chơi (tiến độ vẫn giữ bên dưới)
    const card = kindOf(ev.kind);
    next[card].push({
      id: Number(ev.id), types: Number(ev.types), kind: Number(ev.kind),
      // `sort` = thứ tự mục trong menu nhóm (lớn trước, ActiveView.js:175-179). File ghi rõ thì dùng
      // đúng số đó (thứ tự menu chép từ ảnh); không ghi thì giữ cách cũ theo id.
      sort: ev.sort !== undefined ? Number(ev.sort) : 100 - Number(ev.id) % 100,
      from: Number(ev.from) || 0, to: Number(ev.to) || 0,
      is_global: 0, title: ev.title, content: ev.content || "", conditions: String(ev.conditions || "0"),
      items: itemsString(ev.rewards), rewards: ev.rewards || [], cycle: ev.cycle || "forever", why: ev.why || "",
      pack_usd: Number(ev.pack_usd) || 0, pack_days: Number(ev.pack_days) || 0, // T218 gói mua bằng ví
      // J283: mốc có `grant_frame` (vd $800 "Nạp Mỗi Ngày" ⇒ khung động 903) — zz_events.ReceivedEventAward
      // đọc trường này để mở VĨNH VIỄN khung. build() chỉ chép trường có tên ở đây ⇒ thiếu dòng này là quà KHÔNG cấp.
      grant_frame: Number(ev.grant_frame) || 0,
      // J287: như grant_frame nhưng cho AVATAR ĐỘNG (9001..9004) — mở vĩnh viễn misc.headsOwned.
      grant_head: Number(ev.grant_head) || 0,
      card,
    });
  }
  for (const card of CARDS) {
    EVENTS[card].length = 0;
    EVENTS[card].push(...next[card]);
  }
  ALL.length = 0;
  for (const card of CARDS) ALL.push(...EVENTS[card]);
  DATA = doc;
  RESET_HOUR = Number(doc.reset_hour) || 0;
  LOTTERY_IDS = ALL.filter((e) => Number(e.types) === 101).map((e) => e.id);
  LOTTERY_ID = LOTTERY_IDS[0] || 0;
  // Tiến độ của sự kiện đã bị xoá khỏi file thì bỏ (không để rác trong S.misc và không đếm sai).
  const live = new Set(doc.events.map((e) => Number(e.id))); // gồm cả sự kiện đang tắt: giữ tiến độ
  for (const bag of [progress(), received()]) for (const k of Object.keys(bag)) if (!live.has(Number(k))) delete bag[k];
  return ALL.length;
}

function loadFromDisk() {
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  const doc = JSON.parse(raw);
  build(doc);
  stamp = fileStamp() || "";
  loadError = null;
  return ALL.length;
}

// Nạp lại khi file đổi (mtime hoặc dung lượng). Rẻ: một statSync mỗi lần client hỏi.
function reloadIfChanged() {
  const now = fileStamp();
  if (now === null || now === stamp) return false;
  try {
    loadFromDisk();
    console.log("[activity] nạp lại lịch sự kiện: " + ALL.length + " sự kiện (" + DATA_FILE + ")");
    return true;
  } catch (e) {
    // File đang sửa dở / sai luật: giữ danh sách cũ, nhớ lỗi, không ném vào handler của người chơi.
    stamp = now;
    loadError = e.message;
    console.log("[activity] KHÔNG nạp được " + DATA_FILE + ": " + e.message);
    return false;
  }
}

// Ép nạp (admin NOTIFY ngay sau khi ghi file) — trả {ok, count, error} cho cầu admin_notify.
function reload() {
  try {
    const n = loadFromDisk();
    return { ok: true, count: n, error: null };
  } catch (e) {
    loadError = e.message;
    return { ok: false, count: ALL.length, error: e.message };
  }
}

function data() { return DATA; }

// Thời gian của chu kỳ: mốc ngày đổi lúc RESET_HOUR (05:00 giờ server, chinh_phuc.md:61); chu kỳ
// "week" bắt đầu thứ Hai. Tính LẠI mỗi lần client hỏi GetAllEvents, không đóng băng lúc khởi động
// (server chạy dài ngày vẫn có sự kiện đúng tuần hiện tại).
// Cửa sổ đang chạy của một sự kiện: from/to THẬT trong file (giờ VN), chu kỳ lặp lại đúng độ dài đã
// ghi. Luật tính ở MỘT chỗ: events_schema.windowOf (admin cũng dùng để xem trước).
function windowOf(activity, nowSec) {
  return SCHEMA.windowOf(activity, nowSec === undefined ? NOW() : nowSec);
}

// types 1 "1,<usd>" ⇒ gửi client "<usd>": client (ActivityItemRender.js:76) đọc mốc ở conditions[0]; server nhận cả 2 dạng (zz_events.js:303).
function clientConditions(e) { const s = String(e.conditions == null ? "" : e.conditions); if (Number(e.types) !== 1) return e.conditions; const p = s.split(","); return p.length === 2 ? p[1] : e.conditions; }

// Bản gửi client: thêm from_time/to_time của chu kỳ hiện tại (không gửi `why`, chỉ để người đọc file).
function eventsForClient(nowSec) {
  reloadIfChanged();
  const out = {};
  for (const card of Object.keys(EVENTS)) {
    out[card] = EVENTS[card].map((e) => {
      const w = windowOf(e, nowSec);
      return {
        id: e.id, types: e.types, kind: e.kind, sort: e.sort, is_global: e.is_global,
        from_time: w.from, to_time: w.to, title: e.title, content: e.content,
        // #182 (J118): `ActiveView.js:918` đọc `data.intro` và `:930`/`:961` gọi `data.intro2.replace(...)`
        // ngay khi mở chi tiết hoạt động (nhánh `items` áp cho MỌI hoạt động có quà) ⇒ thiếu trường là
        // TypeError ⇒ toast "Có lỗi khi hiển thị dữ liệu". Thêm RỖNG NHƯNG CÓ MẶT: intro dùng `content`
        // có sẵn (cùng ý nghĩa mô tả), intro2 = "" (client tự nối chuỗi, không cần nội dung).
        intro: e.intro !== undefined ? e.intro : e.content,
        intro2: e.intro2 !== undefined ? e.intro2 : "",
        conditions: clientConditions(e), items: e.items,
        // J396: client (ActiveView) xếp mốc Single Recharge theo giá gói thay vì id ⇒ thêm mốc mới bằng id mới
        // (không dịch id mốc đã nhận như J310). Mốc không phải gói ⇒ không gửi.
        ...(packUsdOf(e) > 0 ? { pack_usd: packUsdOf(e) } : {}),
      };
    });
  }
  for (const k of Object.keys(out)) if (!out[k].length) delete out[k];
  return out;
}

// Per-character progress, keyed by event id (0 = chưa làm gì). Stored in S.misc so T5b persists it.
// Mọi hàm nhận `st` (state bundle) TUỲ CHỌN: mặc định là nhân vật đang chạy lệnh; vòng tick hằng ngày
// truyền state của từng nhân vật (side_effects.due) nên không phải đổi con trỏ state toàn cục — đổi con
// trỏ trong một hàm async sẽ rò tiến độ sang nhân vật khác (đã xảy ra khi viết T3q4).
const bagOf = (st, key, factory) => {
  const s = st || S.getState();
  if (!s.misc[key]) s.misc[key] = factory();
  return s.misc[key];
};
const progress = (st) => bagOf(st, "evProgress", () => ({}));
const received = (st) => bagOf(st, "evReceived", () => ({}));
// Số ngày đã đăng nhập (types 7) + ngày của lần đếm cuối.
const login = (st) => bagOf(st, "evLogin", () => ({ day: "", days: 0 }));
// Mốc đầu chu kỳ đã cấp tiến độ ({day, week, month} = giây đầu chu kỳ) — đổi chu kỳ thì tiến độ của
// các sự kiện thuộc chu kỳ đó về 0 (sự kiện tuần không được giữ tiến độ sang tuần sau).
const cycleStart = (st) => bagOf(st, "evCycle", () => ({}));

function activityById(id) {
  reloadIfChanged();
  return ALL.find((a) => a.id === Number(id)) || null;
}
// Tiến độ của MỘT sự kiện (client chỉ hiểu đúng nghĩa này):
//  · types 13 (mốc VIP): cấp VIP hiện tại — ảnh VIP Pack hiện thanh "13/1" = <VIP>/<mốc 1>;
//  · types 1 (tổng nạp đạt mốc): TỔNG $ đã nạp TRONG khoảng [from,to] của sự kiện — đọc sổ nạp theo
//    thời điểm đơn `misc.recharge.log` (recharge_gifts.rechargeUsdOf), không phải bộ đếm trong chu kỳ:
//    resetIfNewCycle không xoá được tiền đã nạp ngoài khung, và đơn cũ vẫn phải nằm ngoài tiến độ mới;
//  · types 15 (đổi thưởng): SỐ LẦN đã đổi trong chu kỳ (zz_events.ReceivedEventAward cộng 1 mỗi lượt);
//  · còn lại: bộ đếm trong S.misc.evProgress (side_effects.bumpType cộng).
// T218/T220/J296 Single Recharge (người dùng chốt 17/11, thay luật 30 ngày của T220): dòng có `pack_usd`
// = mốc NHẬN MIỄN PHÍ khi TỔNG đơn gói KC lẻ CÙNG NGÀY đạt mốc (J350 20/11; trước là MỘT đơn) mua gói KC lẻ (sổ misc.wallet.log, chỉ goods 3001-3007 — T225),
// đơn nằm trong khung sự kiện và SAU lần nhận trước của mốc đó. Một đơn mở MỌI mốc ≤ giá đơn. "Đã nhận"
// = đã nhận cho ĐƠN HIỆN TẠI (đơn cuối ≤ lần nhận cuối); mua đơn mới ⇒ mốc mở lại ngay, KHÔNG chờ ngày
// (gói KC đã bị J282 giới hạn 1 lần/ngày nên không sợ cày trong ngày; `pack_days` giữ trong file nhưng
// KHÔNG còn tác dụng). S.misc.packBuys {event_id: giây} = lần nhận cuối. Không trừ ví.
const packUsdOf = (a) => Number(a && a.pack_usd) || 0;

// J350 (người dùng chốt 20/11, thay "một đơn" của T218/J296): CỘNG DỒN các đơn gói KC lẻ trong CÙNG
// MỘT NGÀY server (side_effects.dayKey, mốc 05:00 — cùng ngày với giới hạn 1 lần/ngày/gói J282), chỉ
// đơn trong khung sự kiện và SAU `after` (= lần nhận cuối của mốc, 0 = xét mọi đơn). Ngày có tổng ≥ mốc
// ⇒ trả giây của đơn CUỐI ngày đó (mốc thời điểm của "đơn hiện tại"); nhiều ngày đạt ⇒ ngày mới nhất.
// Ví dụ Linh1902 id25: $28 + $128 cùng ngày = $156 ⇒ mở mốc $149.99. 0 = chưa đạt.
function lastPackOrder(st, a, after) {
  const s = st || S.getState();
  const w = windowOf(a, NOW());
  const need = Math.round(packUsdOf(a) * 100);
  const since = Number(after) || 0;
  const wl = s.misc && s.misc.wallet && Array.isArray(s.misc.wallet.log) ? s.misc.wallet.log : [];
  const SE = require("./side_effects");
  const days = {};
  for (const e of wl) {
    if (!e || String(e.kind) !== "buy" || !DIAMOND_PACK_GOODS.has(Number(e.goods_id))) continue;
    const t = Number(e.t) || 0;
    if (t < w.from || t > w.to || t <= since) continue;
    const k = SE.dayKey(t);
    const d = days[k] || (days[k] = { cents: 0, last: 0 });
    d.cents += Math.round(-(Number(e.usd) || 0) * 100);
    if (t > d.last) d.last = t;
  }
  let best = 0;
  for (const k of Object.keys(days)) if (days[k].cents >= need && days[k].last > best) best = days[k].last;
  return best;
}
// Đã nhận cho đơn hiện tại: lần nhận cuối KHÔNG CŨ hơn đơn đủ mốc cuối cùng ⇒ không còn gì để nhận.
function packActive(st, a) {
  const s = st || S.getState();
  migratePackBuys(s);   // J310: dịch id mốc cũ TRƯỚC khi đọc "đã nhận"
  const last = Number((s.misc.packBuys || {})[a.id]) || 0;
  if (!last) return false;
  const o = lastPackOrder(s, a);
  return o > 0 && last >= o;
}
// T225 (người dùng 14/11): CHỈ đơn mua GÓI KIM CƯƠNG LẺ mới mở mốc — goods 3001-3007 ("2.500 Kim cương"
// … "375.000 Kim cương", ConfigData goods); THẺ (3101-3105), gói "Siêu giảm giá" 1001-1007 và admin cấp
// gói KHÔNG tính. Nguồn đơn = sổ VÍ misc.wallet.log dòng kind "buy" (wallet.createOrder ghi goods_id +
// usd âm = giá thật, không làm tròn).
const DIAMOND_PACK_GOODS = new Set([3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3009]);
// J396 (người dùng 23/11): thêm gói LẺ 3009 "$200" (20.000 KC) bằng ghi đè admin, như 3008.
// J310 (người dùng chốt 18/11): thêm gói LẺ 3008 "$800" tạo bằng ghi đè admin (ConfigData không có).
// Điều kiện để một gói mở mốc ở đây là ID đã biết (danh sách trên), không phải sự tồn tại trong
// ConfigData — nên gói chỉ có trong goods_override vẫn mở mốc như gói cũ.

// J310: dải mốc nay có 8 mốc đầu ($0.99…$799.99) rồi $1.252/$2.500/$3.752. Mốc $800 mới lấy id
// 1830108 cũ của $1.252 nên 3 mốc cuối đổi id: 1830108/109/110 → 1830109/110/111. Trạng thái "đã nhận"
// của người chơi CŨ (misc.packBuys) phải DỊCH theo id MỚI, nếu không họ mất mốc đã nhận hoặc nhận trùng
// ($1.252 cũ đã trả 52k KC = $800 mới 22k + $1.252 mới 30k). Chạy LƯỜI một lần khi nạp state
// (misc.packBuysV = 2) và TRƯỚC mọi processOf; người chưa nhận gì ⇒ không đổi. Idempotent nhờ cờ
// phiên bản, vì sau khi dịch, id 1830109 có thể là mốc $1.252 mới (không được dịch tiếp lần nữa).
const PACK_BUYS_V = 2;
function migratePackBuys(st) {
  const s = st || S.getState();
  if (!s || !s.misc) return;
  if (Number(s.misc.packBuysV) >= PACK_BUYS_V) return;
  // Review J310: CHỈ dịch khi file sự kiện đã là dải 11 mốc (mốc 1830111 có pack_usd). Code lên VPS
  // trước khi áp single_recharge.json mới ⇒ chưa dịch (dịch sớm thì cờ V=2 khoá lại, id lệch vĩnh viễn).
  const top = activityById(1830111);
  if (!top || !(packUsdOf(top) > 0)) return;
  const old = s.misc.packBuys || {};
  const next = {};
  for (const k of Object.keys(old)) {
    const id = Number(k), t = Number(old[k]) || 0;
    if (!t) continue;
    if (id === 1830108) { next[1830108] = t; next[1830109] = t; } // $1.252 cũ = $800 mới + $1.252 mới
    else if (id === 1830109) next[1830110] = t;
    else if (id === 1830110) next[1830111] = t;
    else next[id] = t;                                            // mốc không đổi id (6 mốc nhỏ)
  }
  s.misc.packBuys = next;
  s.misc.packBuysV = PACK_BUYS_V;
}

function packQualified(st, a) {
  const s = st || S.getState();
  migratePackBuys(s);   // J310: dịch id mốc cũ TRƯỚC khi đọc "đã nhận"
  const last = Number((s.misc.packBuys || {})[a.id]) || 0;
  const o = lastPackOrder(s, a, last);   // J350: chỉ cộng đơn SAU lần nhận cuối
  return o > 0 && o > last;      // có ĐƠN MỚI sau lần nhận cuối ⇒ mốc mở lại (không phụ thuộc thời gian)
}
function processOf(a, p, st) {
  migratePackBuys(st);           // J310: một đường cho mọi lần nạp state, kể cả người OFFLINE
  if (packUsdOf(a) > 0) return packQualified(st, a) ? 1 : 0;
  if (Number(a.types) === 13) return Number((st || S.getState()).attr.vip_lv) || 0;
  if (Number(a.types) === 1) {
    const w = windowOf(a, NOW());
    return RECHARGE.rechargeUsdOf(st || S.getState(), w.from, w.to);
  }
  // Mốc cùng kind + types + cửa sổ chu kỳ là MỘT chỉ số: mốc thêm giữa chu kỳ lấy tiến độ của mốc cũ.
  // types 15 (đổi thưởng) là các MỤC ĐỘC LẬP, mỗi mục đếm lượt riêng ⇒ không gộp.
  if (Number(a.types) === 15) return Number(p[a.id]) || 0;
  const w = windowOf(a, NOW());
  let best = Number(p[a.id]) || 0;
  for (const x of ALL) {
    if (x.id === a.id || x.kind !== a.kind || Number(x.types) !== Number(a.types)) continue;
    const wx = windowOf(x, NOW());
    if (wx.from === w.from && wx.to === w.to) best = Math.max(best, Number(p[x.id]) || 0);
  }
  return best;
}

function processList() {
  reloadIfChanged();
  const st = S.getState();
  migratePackBuys(st);   // J310: dịch id mốc cũ trước khi tính tiến độ/đã nhận
  resetIfNewCycle(Math.floor(Date.now() / 1000), st);
  const pid = S.currentPlayerId();
  const p = progress(st), r = received(st);
  return ALL.map((a) => ({
    event_id: a.id, player_id: pid, process: processOf(a, p, st), has_received: (packUsdOf(a) > 0 ? packActive(st, a) : r[a.id]) ? 1 : 0,
  }));
}

// Lệnh nào làm tiến độ kiểu nào tăng nằm ở MỘT chỗ: server/side_effects.js (bảng TABLE). Ở đây chỉ giữ
// phần dữ liệu: cộng tiến độ theo types của sự kiện đang chạy.
function bumpType(type, n, st) {
  if (!n) return;
  const p = progress(st);
  for (const a of ALL) if (Number(a.types) === Number(type)) p[a.id] = (Number(p[a.id]) || 0) + n;
}

// Đếm "đăng nhập tích luỹ" (types 7): đúng MỘT lần mỗi ngày, mốc ngày 05:00 giờ server (cùng mốc với
// nhiệm vụ ngày). Trả true khi hôm nay là lần đăng nhập đầu tiên.
function noteLoginDay(nowSec, st) {
  const now = Number(nowSec) || Math.floor(Date.now() / 1000);
  const d = new Date((now - RESET_HOUR * 3600) * 1000);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  const today = d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  const l = login(st);
  if (l.day === today) return false;
  l.day = today;
  l.days = (Number(l.days) || 0) + 1;
  return true;
}

// Sang chu kỳ mới thì tiến độ + "đã nhận" của CHÍNH sự kiện đó về 0 (sự kiện tuần 23:00 không giữ tiến
// độ sang tuần sau; sự kiện vĩnh viễn không bao giờ reset). Mốc so sánh = from của cửa sổ đang chạy
// (events_schema.windowOf), lưu theo TỪNG sự kiện trong S.misc.evCycle. Không cần timer: gọi ở chỗ
// đọc/ghi tiến độ và ở vòng tick hằng ngày (side_effects.due).
function resetIfNewCycle(nowSec, st) {
  reloadIfChanged();
  const now = Number(nowSec) || Math.floor(Date.now() / 1000);
  const marks = cycleStart(st);
  // Mốc cũ (day/week/month dùng chung) không còn nghĩa: mỗi sự kiện có cửa sổ riêng.
  for (const k of ["day", "week", "month"]) if (marks[k] !== undefined) delete marks[k];
  const p = progress(st), r = received(st);
  let n = 0, loginRolled = false;
  for (const a of ALL) {
    const w = windowOf(a, now);
    if (marks[a.id] === undefined) { marks[a.id] = w.from; continue; }
    // Chỉ sang chu kỳ MỚI HƠN mới xoá tiến độ (đồng hồ lùi không xoá tiến độ người chơi).
    if (w.from > marks[a.id]) {
      marks[a.id] = w.from;
      delete p[a.id];
      delete r[a.id];
      if (Number(a.types) === 7) loginRolled = true;
      n += 1;
    }
  }
  // Đăng nhập tích luỹ (types 7) đếm trong chu kỳ: chu kỳ mới thì đếm lại từ lần đăng nhập tới.
  if (loginRolled) { const l = login(st); l.day = ""; l.days = 0; }
  return n;
}

// Nạp lần đầu. File hỏng ngay lúc khởi động là lỗi cấu hình: dừng server để không chạy với lịch rỗng.
loadFromDisk();

module.exports = {
  EVENTS, ALL, GROUPS, DATA_FILE, windowOf, eventsForClient, kindOf, progress, received, login,
  activityById, processList, processOf, packUsdOf, packActive, bumpType, noteLoginDay, resetIfNewCycle, reload, reloadIfChanged, data,
  migratePackBuys, DIAMOND_PACK_GOODS,
  // Giá trị đọc từ file: dùng getter để nơi đã require thấy số mới sau khi nạp lại.
  get DATA() { return DATA; },
  get RESET_HOUR() { return RESET_HOUR; },
  get LOTTERY_ID() { return LOTTERY_ID; },
  get LOTTERY_IDS() { return LOTTERY_IDS; },
  get loadError() { return loadError; },
};
