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
const S = require("./state");

const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;
const T0 = NOW() - DAY;
const T1 = NOW() + 30 * DAY;

// Kind theo 4 thẻ: client chia thẻ bằng ACTIVITI_TITLE (ActiveView.js:50-70), thẻ 99 cho kind lạ.
const GROUPS = String(S.GV.ACTIVITI_TITLE || "")
  .split(";")
  .map((g) => g.split(",").map(Number).filter(Boolean));
// kind(card, i): kind thứ i của thẻ `card` (1..4) trong config.
function kind(card, i = 0) {
  const g = GROUPS[card - 1] || [];
  return g.length ? g[i % g.length] : 0;
}

// Vật phẩm thưởng (ActiveItem numbering: 1 item, 2 equip, 3 vàng, 4 kim cương, 5 thể lực).
const rewardItems = S.CONFIG.item.filter((r) => Number(r.item_type) === 1).map((r) => Number(r.id));
const item = (i) => rewardItems[i % Math.max(1, rewardItems.length)] || 0;

// Id của sự kiện vòng quay (zluan/ActivityDataManager đọc types 101 và mở LuckyView theo id này).
const LOTTERY_ID = 9101;

// Mỗi thẻ 1..4 phải có ít nhất 1 sự kiện (mục 6 của đặc tả). `types` là kiểu server client hiểu
// (ActiveView.js:1245-1269), `conditions` là mốc hiển thị/nhận thưởng.
const EVENTS = {
  1: [
    { id: 9001, types: 1, kind: kind(1, 0), sort: 50, is_global: 0, from_time: T0, to_time: T1,
      title: "Tích nạp;Nạp tích luỹ 100", content: "Nạp đủ 100 để nhận quà.",
      conditions: "100", items: `3,0,200000-4,0,300` },
  ],
  2: [
    { id: 9111, types: 7, kind: kind(2, 0), sort: 45, is_global: 0, from_time: T0, to_time: T1,
      title: "Đăng nhập;Đăng nhập 3 ngày", content: "Đăng nhập đủ 3 ngày để nhận thưởng.",
      conditions: "3,1", items: `4,0,200-1,${item(0)},5` },
    { id: 9112, types: 6, kind: kind(2, 1), sort: 44, is_global: 0, from_time: T0, to_time: T1,
      title: "Tiêu vàng;Tiêu 100.000 vàng", content: "Tiêu đủ 100.000 vàng để nhận thưởng.",
      conditions: "100000", items: `4,0,100-1,${item(1)},3` },
    { id: 9113, types: 5, kind: kind(2, 2), sort: 43, is_global: 0, from_time: T0, to_time: T1,
      title: "Tiêu kim cương;Tiêu 200 kim cương", content: "Tiêu đủ 200 kim cương để nhận thưởng.",
      conditions: "200", items: `3,0,100000-1,${item(2)},2` },
    { id: LOTTERY_ID, types: 101, kind: kind(2, 3), sort: 40, is_global: 0, from_time: T0, to_time: T1,
      title: "Vòng quay may mắn;Vòng quay may mắn", content: "Quay để nhận quà ngẫu nhiên.",
      conditions: "0", items: "" },
  ],
  3: [
    { id: 9201, types: 16, kind: kind(3, 0), sort: 42, is_global: 0, from_time: T0, to_time: T1,
      title: "Mua thể lực;Mua thể lực 1 lần", content: "Mua thể lực 1 lần để nhận thưởng.",
      conditions: "1", items: `4,0,100` },
    { id: 9202, types: 17, kind: kind(3, 1), sort: 41, is_global: 0, from_time: T0, to_time: T1,
      title: "Mua vàng;Mua vàng 1 lần", content: "Mua vàng 1 lần để nhận thưởng.",
      conditions: "1", items: `4,0,100` },
  ],
  4: [
    { id: 9301, types: 12, kind: kind(4, 0), sort: 49, is_global: 0, from_time: T0, to_time: T1,
      title: "Đấu trường;Khiêu chiến 1 trận", content: "Khiêu chiến đấu trường 1 trận.",
      conditions: "1", items: `4,0,150-1,${item(3)},3` },
    { id: 9302, types: 20, kind: kind(4, 1), sort: 48, is_global: 0, from_time: T0, to_time: T1,
      title: "Cướp mỏ;Cướp mỏ 1 lần", content: "Cướp mỏ của người chơi khác 1 lần.",
      conditions: "1", items: `3,0,50000` },
    { id: 9303, types: 21, kind: kind(4, 2), sort: 47, is_global: 0, from_time: T0, to_time: T1,
      title: "Học viện;Xong 1 khoá học", content: "Hoàn thành 1 khoá học ở Học viện.",
      conditions: "1", items: `4,0,150` },
  ],
};
const ALL = Object.values(EVENTS).reduce((a, b) => a.concat(b), []);

// Per-character progress, keyed by event id (0 = chưa làm gì). Stored in S.misc so T5b persists it.
const progress = () => S.miscGet("evProgress", () => ({}));
const received = () => S.miscGet("evReceived", () => ({}));
// Số ngày đã đăng nhập (types 7) + ngày của lần đếm cuối.
const login = () => S.miscGet("evLogin", () => ({ day: "", days: 0 }));

function activityById(id) {
  return ALL.find((a) => a.id === Number(id)) || null;
}
function processList() {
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

module.exports = { EVENTS, ALL, GROUPS, LOTTERY_ID, progress, received, login, activityById, processList, advance, kind };
