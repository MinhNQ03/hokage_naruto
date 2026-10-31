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
const fs = require("fs");
const path = require("path");
const S = require("./state");
const SCHEMA = require("./events_schema");

const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;
const T0 = NOW() - DAY;
const T1 = NOW() + 30 * DAY;

// GAME_EVENTS_FILE: đổi được để test/console chạy trên bản sao (mặc định là file của game).
const DATA_FILE = process.env.GAME_EVENTS_FILE || path.join(__dirname, "data/events.json");

// Kind theo 4 thẻ: client chia thẻ bằng ACTIVITI_TITLE (ActiveView.js:50-70), thẻ 99 cho kind lạ.
const GROUPS = SCHEMA.GROUPS;
function kindOf(kind) {
  return SCHEMA.cardOf(kind);
}

function itemsString(rewards) {
  return (rewards || []).map((r) => [Number(r.type), Number(r.item_id) || 0, Number(r.amount) || 1].join(",")).join("-");
}

// ---------- nạp file (một chỗ dựng danh sách; nạp lại cũng đi qua đây) ----------
const EVENTS = { 1: [], 2: [], 3: [], 4: [] };
const ALL = [];
let DATA = {};
let RESET_HOUR = 0;
let LOTTERY_ID = 0;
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
  const next = { 1: [], 2: [], 3: [], 4: [] };
  for (const ev of doc.events) {
    const card = kindOf(ev.kind);
    next[card].push({
      id: Number(ev.id), types: Number(ev.types), kind: Number(ev.kind), sort: 100 - Number(ev.id) % 100,
      is_global: 0, title: ev.title, content: ev.content || "", conditions: String(ev.conditions || "0"),
      items: itemsString(ev.rewards), rewards: ev.rewards || [], cycle: ev.cycle || "week", why: ev.why || "",
      card,
    });
  }
  for (const card of [1, 2, 3, 4]) {
    EVENTS[card].length = 0;
    EVENTS[card].push(...next[card]);
  }
  ALL.length = 0;
  for (const card of [1, 2, 3, 4]) ALL.push(...EVENTS[card]);
  DATA = doc;
  RESET_HOUR = Number(doc.reset_hour) || 0;
  LOTTERY_ID = (ALL.find((e) => Number(e.types) === 101) || {}).id || 0;
  // Tiến độ của sự kiện đã bị xoá khỏi file thì bỏ (không để rác trong S.misc và không đếm sai).
  const live = new Set(ALL.map((e) => e.id));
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
function windowOf(cycle, nowSec) {
  const now = Number(nowSec) || Math.floor(Date.now() / 1000);
  if (cycle === "forever" || cycle === "none") return { from: now - 86400, to: now + 3650 * 86400 };
  const shifted = new Date((now - RESET_HOUR * 3600) * 1000);
  let start;
  if (cycle === "day") {
    start = new Date(shifted.getFullYear(), shifted.getMonth(), shifted.getDate(), RESET_HOUR, 0, 0);
  } else if (cycle === "month") {
    start = new Date(shifted.getFullYear(), shifted.getMonth(), 1, RESET_HOUR, 0, 0);
  } else { // week: thứ Hai
    const dow = (shifted.getDay() + 6) % 7;
    start = new Date(shifted.getFullYear(), shifted.getMonth(), shifted.getDate() - dow, RESET_HOUR, 0, 0);
  }
  const from = Math.floor(start.getTime() / 1000);
  const len = cycle === "day" ? 86400 : cycle === "month" ? 31 * 86400 : 7 * 86400;
  return { from, to: from + len };
}

// Bản gửi client: thêm from_time/to_time của chu kỳ hiện tại (không gửi `why`, chỉ để người đọc file).
function eventsForClient(nowSec) {
  reloadIfChanged();
  const out = {};
  for (const card of Object.keys(EVENTS)) {
    out[card] = EVENTS[card].map((e) => {
      const w = windowOf(e.cycle, nowSec);
      return {
        id: e.id, types: e.types, kind: e.kind, sort: e.sort, is_global: e.is_global,
        from_time: w.from, to_time: w.to, title: e.title, content: e.content,
        conditions: e.conditions, items: e.items,
      };
    });
  }
  for (const k of Object.keys(out)) if (!out[k].length) delete out[k];
  return out;
}

// Per-character progress, keyed by event id (0 = chưa làm gì). Stored in S.misc so T5b persists it.
const progress = () => S.miscGet("evProgress", () => ({}));
const received = () => S.miscGet("evReceived", () => ({}));
// Số ngày đã đăng nhập (types 7) + ngày của lần đếm cuối.
const login = () => S.miscGet("evLogin", () => ({ day: "", days: 0 }));

function activityById(id) {
  reloadIfChanged();
  return ALL.find((a) => a.id === Number(id)) || null;
}
function processList() {
  reloadIfChanged();
  const pid = S.currentPlayerId();
  return ALL.map((a) => ({
    event_id: a.id, player_id: pid, process: Number(progress()[a.id]) || 0, has_received: received()[a.id] ? 1 : 0,
  }));
}

// Lệnh nào làm tiến độ kiểu nào tăng (ActiveView.js:1245-1269). Lệnh không có ở đây vẫn có thể tăng
// types 5/6 qua chênh lệch vàng/kim cương mà index.js truyền vào.
const ACTION_TYPES = {
  ArenaFight: { type: 12, n: 1 },
  Lucky: { type: 19, n: (params) => Math.max(1, Number(params && params[2]) || 1) },
  AfterPlunderTreasure: { type: 20, n: 1 },
  AfterSchoolFight: { type: 21, n: 1 },
  CompleteSchoolWithoutFight: { type: 21, n: 1 },
  SchoolSweep: { type: 21, n: 1 },
};
// BuyGoods2 [goodsId]: 1001 = mua thể lực (types 16), 2001 = mua vàng (types 17).
const BUY_GOODS_TYPES = { 1001: 16, 2001: 17 };

function bump(type, n) {
  if (!n) return;
  const p = progress();
  for (const a of ALL) if (Number(a.types) === type) p[a.id] = (Number(p[a.id]) || 0) + n;
}

// Called by index.js: once per Login and once per command, with the gold/stone the command really spent.
function advance(ctx = {}) {
  reloadIfChanged();
  if (ctx.cmd === "Login") {
    const today = new Date().toISOString().slice(0, 10);
    const l = login();
    if (l.day !== today) {
      l.day = today;
      l.days = (Number(l.days) || 0) + 1;
      bump(7, 1);
    }
  } else {
    const hit = ACTION_TYPES[ctx.cmd];
    if (hit) bump(hit.type, typeof hit.n === "function" ? hit.n(ctx.params) : hit.n);
    if (ctx.cmd === "BuyGoods2") {
      const t = BUY_GOODS_TYPES[Number((ctx.params || [])[0])];
      if (t) bump(t, 1);
    }
  }
  // Tích luỹ tiêu vàng / kim cương (types 6 / 5) — đọc từ chênh lệch attr, đúng mọi lệnh.
  if (ctx.goldSpent > 0) bump(6, ctx.goldSpent);
  if (ctx.stoneSpent > 0) bump(5, ctx.stoneSpent);
}

// Nạp lần đầu. File hỏng ngay lúc khởi động là lỗi cấu hình: dừng server để không chạy với lịch rỗng.
loadFromDisk();

module.exports = {
  EVENTS, ALL, GROUPS, DATA_FILE, windowOf, eventsForClient, kindOf, progress, received, login,
  activityById, processList, advance, reload, reloadIfChanged, data,
  // Giá trị đọc từ file: dùng getter để nơi đã require thấy số mới sau khi nạp lại.
  get DATA() { return DATA; },
  get RESET_HOUR() { return RESET_HOUR; },
  get LOTTERY_ID() { return LOTTERY_ID; },
  get loadError() { return loadError; },
};
