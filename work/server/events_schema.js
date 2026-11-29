// LUẬT của file lịch sự kiện `work/server/data/events.json` — MỘT chỗ định nghĩa, ba nơi dùng:
//   · server/activity_store.js   — nạp lúc chạy và nạp lại khi file đổi;
//   · admin/api/cycle.js        — kiểm TRƯỚC khi ghi, để file trên đĩa không bao giờ làm chết game
//                                 (activity_store ném lỗi lúc nạp nếu kind lạ / thiếu thẻ);
//   · admin/api/cycle.js trả `meta()` cho trang Chu kỳ (ô chọn kind/types/chu kỳ/quà).
//
// Nguồn của từng luật (không đoán):
//   · kind: `global_var.ACTIVITI_TITLE` — 4 nhóm = 4 thẻ của màn Hoạt động (ActiveView.js:49-70,
//     work/docs/game_spec/hoat_dong.md mục 3). Kind ngoài chuỗi bị client dồn vào thẻ 99 "Hoạt Động Khác".
//   · types: hằng TYPE_* của client (work/client/src/modules/active/ActiveView.js:1247-1271).
//   · quà: numbering ActiveItem (work/client/src/modules/active/ActiveItem.js:184-195) — CÙNG numbering
//     mà client vẽ quà (Activity.js:92-106) và handler trao quà dùng (state.grantActive).
const path = require("path");

// Trần số sự kiện trong events.json: trần an toàn do server đặt, KHÔNG có giới hạn từ client.
// 12/11 VPS đã có 244 sự kiện (sau Đổi Thưởng Stamp/Doll/Medal Exchange) — trần cũ 200 làm game từ chối cả file.
const MAX_EVENTS = 500;
const CONF = require(path.join(__dirname, "./config_patched")); // J445c: đã vá (21070…) bất kể thứ tự nạp
// J287: bảng id ĐỘNG (khung động 901..903, avatar động 9001..9004) — CÙNG nguồn với game server
// (state.ownDynamic) và console admin (admin/lib/catalog.js), không chép tay tên/id ở đây.
const LB_IDS = require(path.join(__dirname, "./lb_ids"));

// Tên 5 nhóm ĐÚNG như ảnh game thật (work/docs/game_spec/events_screens_20261101.md mục "Menu trái").
// Thứ tự menu = thứ tự thẻ client vẽ (`ActiveView._labelOrder = [1,2,3,4,99]`, ActiveView.js:51), nên
// nhóm 2 = Đổi Thưởng (kind 110..240), nhóm 3 = Phúc Lợi Ngày (kind 1000..1080 + 3035..3056),
// nhóm 4 = Nạp Tích Lũy (kind 1810..1840), nhóm 99 = Sự Kiện Khác (kind ngoài ACTIVITI_TITLE).
// (Chuỗi LANSTR activity_tab_2/3/4 trong res/language/*.json là chuỗi CHẾT: màn Hoạt động vẽ ảnh
// `act_bar_title_<nhãn>.png` trong res_vn/act_common.plist chứ không dùng LANSTR — xem báo cáo T12b.)
const CARD_TITLES = { 1: "Ưu Đãi Nạp", 2: "Đổi Thưởng", 3: "Phúc Lợi Ngày", 4: "Nạp Tích Lũy", 99: "Sự Kiện Khác" };
const TEXT = { 1: "activity_tab_1", 2: "activity_tab_2", 3: "activity_tab_3", 4: "activity_tab_4", 99: "activity_tab_99" };

// TYPES: số = nhãn người chơi hiểu (dịch từ comment của client), `advance` = mock có đường cộng tiến độ.
const TYPES = {
  1: { label: "Tổng nạp đạt mốc", advance: false, derived: true }, // T82: tiến độ = tổng $ nạp trong khung (recharge_gifts.rechargeUsdOf), mốc = conditions[1]
  2: { label: "Nạp đủ 3 ngày liên tiếp", advance: false },
  3: { label: "Nạp 3 lần liên tiếp trên mức tối thiểu", advance: false },
  4: { label: "Tổng số ngày nạp", advance: false },
  5: { label: "Tiêu kim cương", advance: true },
  6: { label: "Tiêu vàng", advance: true },
  7: { label: "Đăng nhập tích luỹ (ngày)", advance: true },
  8: { label: "Quay 10 lần bằng kim cương", advance: true }, // BuyBox [2,10] — side_effects.js
  9: { label: "Quay hộp hồn", advance: false },
  10: { label: "Tiêu vật phẩm", advance: true }, // UseItem — side_effects.js
  11: { label: "Nhận vật phẩm", advance: false },
  12: { label: "Đấu trường (trận)", advance: true },
  // types 13 = mốc VIP: thanh tiến độ hiện "<VIP hiện tại>/<mốc>" (ảnh VIP Pack: "13/1"), mốc chặn
  // nằm ở conditions[1] ("1;14"); tiến độ KHÔNG lưu, đọc thẳng cấp VIP của nhân vật.
  13: { label: "Mốc VIP (tiến độ = cấp VIP hiện tại)", advance: false, byVip: true },
  14: { label: "Nạp n lần", advance: false },
  // types 15 = đổi thưởng: conditions "lượt;VIP;type,item,amount-type,item,amount" (Activity.js:60-87).
  // Tiến độ = SỐ LẦN đã đổi (activity_store), mỗi lượt trừ vật phẩm trong `items` rồi trao `rewards`.
  15: { label: "Đổi thưởng (lượt;VIP;vật phẩm cần)", advance: false, exchange: true },
  16: { label: "Mua thể lực", advance: true },
  17: { label: "Mua vàng", advance: true },
  18: { label: "Đấu trường bóng tối (trận)", advance: false },
  19: { label: "Quay vòng quay may mắn", advance: true },
  20: { label: "Cướp mỏ", advance: true },
  21: { label: "Học viện (khoá học)", advance: true },
  // 100/101 KHÔNG có bộ đếm riêng nên `advance` phải là false: cờ này = "mock có đường cộng tiến độ"
  // và trang Chu kỳ của admin in "(chưa có đường tăng)" theo nó. Tiến độ của hai loại này là DẪN XUẤT
  // ⇒ đánh dấu `derived` để phép kiểm không đòi lệnh cộng (trước đây để advance:true nên lỗi "types
  // không có lệnh tăng" bị che, không bao giờ được báo).
  100: { label: "Chỉ hiển thị (không có tiến độ)", advance: false, derived: true },
  101: { label: "Vòng quay (mở màn Lucky)", advance: false, derived: true },
  102: { label: "Lắc cây", advance: false },
};

// Chỉ những loại quà mà state.grantActive THẬT SỰ trao được (bảng ACTIVE_TO_DROP của state.js):
// ActiveItem 9 (điểm bang) / 10 (exp đội) / 11 (điểm CS bóng tối) không có trong bảng BoxDrop của mock
// nên khai ở đây sẽ "hiện quà mà không trao gì" — chặn ngay từ lúc ghi file.
const REWARD_TYPES = {
  1: { label: "vật phẩm", table: "item" },
  2: { label: "trang bị", table: "equip" },
  3: { label: "vàng", table: null },
  4: { label: "kim cương", table: null },
  5: { label: "thể lực", table: null },
  6: { label: "điểm đấu trường", table: null },
  7: { label: "điểm bóng tối", table: null },
  8: { label: "điểm ninja", table: null },
  12: { label: "ninja tool", table: "ninja_tool" },
};

// cycle = NHÃN của kiểu lặp; khoảng thời gian THẬT nằm ở `from`/`to` của từng sự kiện (giây epoch,
// giờ VN) — cửa sổ lặp lại đúng độ dài đã ghi, bắt đầu từ `from` (ảnh: 2026.10.25 23:00 – 2026.11.1
// 22:59 = chu kỳ tuần 23:00; Nạp Mỗi Ngày = chu kỳ ngày 23:00). "forever" = giữ nguyên khoảng.
const CYCLES = {
  week: "Lặp theo tuần (độ dài = khoảng from/to đã ghi, vd 7 ngày)",
  day: "Lặp theo ngày (độ dài = khoảng from/to đã ghi, vd 24 giờ)",
  month: "Lặp theo tháng (độ dài = khoảng from/to đã ghi)",
  forever: "Vĩnh viễn (giữ nguyên from/to)",
};

// ---------- thời gian: MỘT chỗ tính cửa sổ đang chạy (activity_store + admin dùng chung) ----------
const DAY = 86400;
const str = (v) => String(v === undefined || v === null ? "" : v).trim();

// `to` trong file là phút CUỐI của chu kỳ (ảnh ghi 22:59 cho chu kỳ 23:00) ⇒ độ dài một chu kỳ =
// to - from + 60 giây. Nhờ vậy cửa sổ lặp không trôi và hiển thị đúng như ảnh.
function periodOf(e) {
  const from = Number(e && e.from) || 0, to = Number(e && e.to) || 0;
  if (!from || !to || to <= from) return 0;
  return to - from + 60;
}

// Cửa sổ đang chạy của một sự kiện ở thời điểm nowSec. Trả {from, to} (epoch giây).
//  · cycle "forever"  → đúng khoảng trong file;
//  · cycle lặp        → dời về chu kỳ chứa nowSec (cùng độ dài, cùng giờ bắt đầu);
//  · chưa tới chu kỳ đầu → trả chu kỳ ĐẦU (nowSec < from ⇒ handler coi là "chưa mở").
function windowOf(e, nowSec) {
  const now = Math.floor(Number(nowSec) || Date.now() / 1000);
  const from0 = Number(e && e.from) || 0, to0 = Number(e && e.to) || 0;
  // Thiếu thời gian (file cũ / admin thêm mới): coi như vĩnh viễn để không ẩn sự kiện của người chơi.
  if (!from0 || !to0 || to0 <= from0) return { from: now - DAY, to: now + 3650 * DAY };
  if (String((e && e.cycle) || "forever") === "forever") return { from: from0, to: to0 };
  const len = periodOf(e);
  if (!len) return { from: from0, to: to0 };
  const k = Math.max(0, Math.floor((now - from0) / len));
  const from = from0 + k * len;
  return { from, to: from + len - 60 };
}

// Chuỗi "YYYY-MM-DD HH:mm" theo giờ VN (UTC+7) — để admin đọc/sửa và để ghi tài liệu.
function vnText(sec) {
  const d = new Date((Number(sec) || 0) * 1000 + 7 * 3600 * 1000);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()) + " " +
    p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
}
// Ngược lại: "YYYY-MM-DD HH:mm" (hoặc "YYYY-MM-DD") giờ VN → epoch giây; "" / sai → 0.
function vnParse(text) {
  const m = str(text).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!m) return 0;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0)) - 7 * 3600 * 1000;
  return Math.floor(ms / 1000);
}

const GV = (k) => {
  const row = (CONF.global_var || []).find((r) => r.k === k);
  return row ? String(row.v_string || "") : "";
};
// Nhóm kind theo thẻ: ACTIVITI_TITLE ngăn bằng ";" — nhóm i (1..4) là thẻ i.
const GROUPS = GV("ACTIVITI_TITLE").split(";").map((g) => g.split(",").map(Number).filter((n) => n > 0));
const KIND_CARD = {};
GROUPS.forEach((kinds, i) => { for (const k of kinds) KIND_CARD[k] = i + 1; });

const IDS = {
  item: new Set(CONF.item.map((r) => Number(r.id))),
  equip: new Set(CONF.equip.map((r) => Number(r.id))),
  ninja_tool: new Set(CONF.ninja_tool.map((r) => Number(r.id))),
};

function cardOf(kind) {
  return KIND_CARD[Number(kind)] || 99;
}

// Dữ liệu cho trang Chu kỳ (ô chọn + nhãn) — một nguồn với luật kiểm bên dưới.
function meta() {
  return {
    cards: [1, 2, 3, 4, 99].map((c) => ({
      card: c, title: CARD_TITLES[c], text_key: TEXT[c],
      kinds: Object.keys(KIND_CARD).map(Number).filter((k) => KIND_CARD[k] === c).sort((a, b) => b - a),
      free_kind: c === 99,
    })),
    kinds: Object.keys(KIND_CARD).map(Number).sort((a, b) => a - b)
      .map((k) => ({ kind: k, card: KIND_CARD[k], card_title: CARD_TITLES[KIND_CARD[k]] || TEXT[99] })),
    types: Object.keys(TYPES).map(Number).map((t) => ({
      types: t, label: TYPES[t].label, advance: !!TYPES[t].advance,
      exchange: !!TYPES[t].exchange, by_vip: !!TYPES[t].byVip, derived: !!TYPES[t].derived,
      unsupported: TYPES[t].unsupported || null,
    })),
    reward_types: Object.keys(REWARD_TYPES).map(Number).map((t) => ({ type: t, label: REWARD_TYPES[t].label, needs_item: !!REWARD_TYPES[t].table })),
    cycles: Object.keys(CYCLES).map((c) => ({ cycle: c, label: CYCLES[c] })),
    reset_hour_hint: "Mốc đổi ngày của bộ đếm ngày (05:00). Thời gian sự kiện KHÔNG dùng mốc này nữa: mỗi sự kiện có from/to riêng (giây epoch, giờ VN).",
    time_hint: "from/to = khoảng của chu kỳ ĐẦU, giờ VN, dạng YYYY-MM-DD HH:mm; cycle khác forever thì chu kỳ lặp lại đúng độ dài đó (to là phút cuối: 22:59 nghĩa là chu kỳ sau bắt đầu 23:00).",
  };
}

const isInt = (v) => Number.isInteger(Number(v)) && String(v).trim() !== "";

// LUẬT 1 (J164): MỘT SỰ KIỆN = MỘT KIND — client gom menu theo kind nên mọi dòng cùng kind phải dùng
// CHUNG cycle/from/to; lệch thì mỗi mốc hiện một khung giờ khác nhau (ảnh 12/11: "3 Days Recharge" hiện
// 1 ngày vì từng mốc chép from/to 24 giờ của vỏ). CHỈ admin writeEvents gọi hàm này (từ chối 400) —
// KHÔNG đưa vào validate: game server build() dùng validate, file lệch trên VPS không được làm sập lịch.
function groupTimeErrors(doc) {
  const list = Array.isArray(doc) ? doc : (doc && Array.isArray(doc.events) ? doc.events : []);
  const byKind = new Map();
  list.forEach((e) => {
    if (!e || typeof e !== "object" || Array.isArray(e)) return;
    const kind = Number(e.kind);
    if (!Number.isFinite(kind)) return;
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind).push({ id: Number(e.id) || 0, cycle: str(e.cycle) || "forever",
      from: Number(e.from) || 0, to: Number(e.to) || 0 });
  });
  const errors = [];
  Array.from(byKind.keys()).sort((a, b) => a - b).forEach((kind) => {
    const rows = byKind.get(kind);
    if (rows.length < 2) return;                       // một dòng thì không thể lệch
    const ref = rows[0];
    const bad = rows.slice(1).filter((r) => r.cycle !== ref.cycle || r.from !== ref.from || r.to !== ref.to);
    if (!bad.length) return;
    errors.push("kind " + kind + ": các dòng khác thời gian/chu kỳ (id " + bad.map((r) => r.id).join(", ") + ")");
  });
  return errors;
}

// Kiểm một tài liệu lịch sự kiện. Trả {errors, warnings}: errors = KHÔNG được ghi (game sẽ lỗi),
// warnings = ghi được nhưng người chơi khó nhận (vd types chưa có đường cộng tiến độ trong mock).
// J445: luật MỘT ô quà (type/item_id/amount, id có thật trong ConfigData) — dùng chung cho sự kiện
// (validate) và ô vòng quay (lucky_store.validate), vì cả hai đều trao qua state.grantActive.
function rewardErrors(r, atR, errors) {
  if (!r || typeof r !== "object") { errors.push(atR + "không phải đối tượng"); return; }
  const t = Number(r.type);
  if (!REWARD_TYPES[t]) { errors.push(atR + "type " + r.type + " không có trong ActiveItem hoặc mock chưa trao được (1 vật phẩm, 2 trang bị, 3 vàng, 4 kim cương, 5 thể lực, 6/7/8 điểm, 12 ninja tool)"); return; }
  if (!isInt(r.item_id) || Number(r.item_id) < 0) errors.push(atR + "item_id phải là số nguyên >= 0");
  if (!isInt(r.amount) || Number(r.amount) < 1) errors.push(atR + "amount phải là số nguyên >= 1");
  const table = REWARD_TYPES[t].table;
  if (table) {
    const id = Number(r.item_id);
    if (!id) errors.push(atR + REWARD_TYPES[t].label + " phải có item_id");
    else if (!IDS[table].has(id)) {
      // J288: id ĐỘNG (khung 901..903 / avatar 9001..9004 — server/lb_ids.js) LÀ quà hợp lệ của sự
      // kiện, y như vật phẩm: client vẽ ô quà bằng ẢNH ALIAS của LbReward (#item_903.png /
      // #head_9004.jpg — Activity.getItemIcon), lúc nhận `state.addItem` rẽ sang `ownDynamic` ⇒ mở
      // quyền VĨNH VIỄN (misc.framesOwned/headsOwned), KHÔNG vào túi. Số lượng phải đúng 1: đây là
      // quyền sở hữu, không nhân bản được (J287 đã chặn hẳn id động trong rewards — nay cho hiện).
      if (table === "item" && LB_IDS.cfg(id)) {
        if (Number(r.amount) !== 1) {
          errors.push(atR + LB_IDS.title(id) + " (#" + id + ") là quyền sở hữu vĩnh viễn — amount phải là 1");
        }
      } else if (table === "item" && LB_IDS.isFrameId(id)) {
        errors.push(atR + "id " + id + " nằm trong dải khung động 901..999 nhưng không có trong bảng khung " +
          "(chỉ 901..903 và avatar động 9001..9004)");
      } else {
        errors.push(atR + "id " + id + " không có trong ConfigData." + table + " (không bịa id)");
      }
    }
  } else if (Number(r.item_id)) {
    errors.push(atR + REWARD_TYPES[t].label + " là tiền/điểm, item_id phải là 0");
  }
}

function validate(doc) {
  const errors = [];
  const warnings = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return { errors: ["File phải là object {events: [...]} — activity_store đọc doc.events"], warnings };
  }
  if (doc.reset_hour !== undefined && doc.reset_hour !== null) {
    if (!isInt(doc.reset_hour) || Number(doc.reset_hour) < 0 || Number(doc.reset_hour) > 23) {
      errors.push("reset_hour phải là số giờ 0..23 (mốc đổi ngày của chu kỳ)");
    }
  }
  const list = doc.events;
  if (!Array.isArray(list)) return { errors: errors.concat("events phải là mảng sự kiện"), warnings };
  if (!list.length) errors.push("events rỗng — màn Hoạt động sẽ không có gì");
  if (list.length > MAX_EVENTS) errors.push("tối đa " + MAX_EVENTS + " sự kiện (đang có " + list.length + ")");

  const seen = new Set();
  const perCard = { 1: 0, 2: 0, 3: 0, 4: 0 };
  list.forEach((e, i) => {
    const at = "sự kiện #" + (i + 1) + (e && e.id !== undefined ? " (id " + e.id + ")" : "") + ": ";
    if (!e || typeof e !== "object" || Array.isArray(e)) { errors.push(at + "không phải đối tượng"); return; }
    if (!isInt(e.id) || Number(e.id) <= 0) errors.push(at + "id phải là số nguyên > 0");
    else if (seen.has(Number(e.id))) errors.push(at + "trùng id với sự kiện trước");
    else seen.add(Number(e.id));

    const title = String(e.title === undefined ? "" : e.title).trim();
    if (title.length < 2) errors.push(at + "thiếu tên sự kiện (title, ít nhất 2 ký tự)");
    else if (title.length > 200) errors.push(at + "title quá dài (tối đa 200 ký tự)");
    if (e.content !== undefined && String(e.content).length > 1000) errors.push(at + "content quá dài (tối đa 1000 ký tự)");

    if (!isInt(e.kind)) errors.push(at + "kind phải là số (mã loại sự kiện)");
    else if (!KIND_CARD[Number(e.kind)]) {
      // kind ngoài ACTIVITI_TITLE = thẻ 99 "Sự Kiện Khác" (ActiveView._getActivityLabel trả 99) — đây
      // LÀ nhóm thật của game (Táo Đấu Trường, các Roulette, VIP Nạp Lần Đầu trong ảnh), không phải lỗi.
      warnings.push(at + "kind " + e.kind + " không có trong ACTIVITI_TITLE → thẻ 99 (" + CARD_TITLES[99] + ")");
    } else {
      const c = KIND_CARD[Number(e.kind)];
      perCard[c] += 1;
      if (e.card !== undefined && Number(e.card) !== c) {
        errors.push(at + "card ghi " + e.card + " nhưng kind " + e.kind + " thuộc thẻ " + c + " (" + CARD_TITLES[c] + ")");
      }
    }

    // from/to = khoảng thời gian THẬT của chu kỳ đầu (giây epoch, giờ VN). Bắt buộc: màn Hoạt động
    // hiện "Thời gian sự kiện" lấy từ đây (ActiveView.onSelect:764-800 đọc from_time/to_time).
    const tFrom = Number(e.from) || 0, tTo = Number(e.to) || 0;
    if (!isInt(e.from) || tFrom <= 0) errors.push(at + "from phải là số giây epoch > 0 (bắt đầu chu kỳ)");
    else if (!isInt(e.to) || tTo <= tFrom) errors.push(at + "to phải là số giây epoch > from (kết thúc chu kỳ)");
    else if (e.cycle !== "forever") {
      const len = periodOf(e);
      if (len < 60 || len > 400 * DAY) errors.push(at + "độ dài chu kỳ phải trong 1 phút .. 400 ngày");
      else if (len % 60 !== 0) errors.push(at + "độ dài chu kỳ phải tròn phút (from/to cách nhau chẵn phút)");
      // Nhãn chu kỳ phải khớp ĐỘ DÀI thật: "day" = BỘI SỐ của 24 giờ, "week" = bội số của 7 ngày (ảnh:
      // 23:00 → 22:59). Nếu lệch, cửa sổ lặp lại sẽ trôi dần (windowOf dời theo đúng độ dài đã ghi) và
      // người chơi thấy giờ sai. J164: bội số được phép vì "3 Days Recharge" (3 ngày) / "Weekly Recharge"
      // (7 ngày) là chu kỳ dài hơn 1 ngày nhưng vẫn lặp đúng mốc 23:00 (không trôi) — xem data/events.json.
      else if (String(e.cycle) === "day" && len % DAY !== 0) {
        errors.push(at + "cycle \"day\" nhưng độ dài chu kỳ là " + Math.round(len / 60) + " phút (phải là bội số của 1440 phút = 24 giờ)");
      } else if (String(e.cycle) === "week" && len % (7 * DAY) !== 0) {
        errors.push(at + "cycle \"week\" nhưng độ dài chu kỳ là " + Math.round(len / 3600) + " giờ (phải là bội số của 168 giờ = 7 ngày)");
      }
    }
    if (e.off !== undefined && typeof e.off !== "boolean") errors.push(at + "off phải là true hoặc false (tạm tắt sự kiện)");
    if (e.sort !== undefined && (!isInt(e.sort) || Number(e.sort) < 0)) {
      errors.push(at + "sort phải là số nguyên >= 0 (thứ tự mục trong menu nhóm)");
    }

    if (!isInt(e.types)) errors.push(at + "types phải là số");
    else if (!TYPES[Number(e.types)]) errors.push(at + "types " + e.types + " không có trong client (ActiveView.js:1247-1271)");
    else {
      if (TYPES[Number(e.types)].unsupported) errors.push(at + TYPES[Number(e.types)].unsupported);
      if (!(Number(e.pack_usd) > 0) && !TYPES[Number(e.types)].advance && !TYPES[Number(e.types)].exchange && !TYPES[Number(e.types)].byVip
        && !TYPES[Number(e.types)].derived) {
        warnings.push(at + "types " + e.types + " (" + TYPES[Number(e.types)].label + ") chưa có đường cộng tiến độ trong mock: sự kiện sẽ đứng ở 0");
      }
    }

    const cond = String(e.conditions === undefined ? "" : e.conditions).trim();
    if (!cond) errors.push(at + "conditions rỗng (mốc nhận thưởng, vd \"100\" hoặc \"3,1\")");
    else if (isInt(e.types) && TYPES[Number(e.types)] && TYPES[Number(e.types)].exchange) {
      // types 15: "lượt;VIP;type,item,amount-type,item,amount" — client Activity.js:60-87 đọc đúng 3 phần.
      const parts = cond.split(";");
      if (parts.length !== 3) errors.push(at + "types 15 cần conditions \"lượt;VIP;vật phẩm\" (đang có \"" + cond + "\")");
      else if (!/^\d+$/.test(parts[0].trim()) || !/^\d+$/.test(parts[1].trim())) {
        errors.push(at + "types 15: lượt (phần 1) và VIP (phần 2) phải là số (đang có \"" + cond + "\")");
      } else {
        for (const need of parts[2].split("-")) {
          const f = need.split(",");
          if (f.length !== 3 || !f.every((x) => /^\d+$/.test(x.trim()))) {
            errors.push(at + "types 15: vật phẩm phải dạng \"type,item,amount\" ngăn bằng \"-\" (đang có \"" + parts[2] + "\")");
            break;
          }
          const t = Number(f[0]);
          if (!REWARD_TYPES[t]) { errors.push(at + "types 15: loại vật phẩm cần " + t + " không có trong ActiveItem"); break; }
        }
      }
    } else {
      // Các types khác: mốc dạng số ngăn bằng dấu phẩy ("100", "3,1"). types 100 = chỉ hiển thị ⇒ "0".
      const fields = cond.split(",").map((s) => s.trim());
      for (const f of fields) {
        if (!/^\d+$/.test(f)) { errors.push(at + "conditions phải là các số ngăn bằng dấu phẩy (đang có \"" + cond + "\")"); break; }
      }
    }

    if (e.cycle === undefined) warnings.push(at + "thiếu cycle — activity_store coi là \"week\"");
    else if (!CYCLES[String(e.cycle)]) errors.push(at + "cycle \"" + e.cycle + "\" không hợp lệ (chọn: " + Object.keys(CYCLES).join(", ") + ")");

    if (e.rewards === undefined) warnings.push(at + "thiếu rewards — sự kiện không trao gì");
    else if (!Array.isArray(e.rewards)) errors.push(at + "rewards phải là mảng [{type,item_id,amount}]");
    else {
      if (e.rewards.length > 10) errors.push(at + "tối đa 10 phần thưởng một sự kiện");
      e.rewards.forEach((r, j) => rewardErrors(r, at + "phần thưởng #" + (j + 1) + ": ", errors));
    }
    if (e.pack_usd !== undefined || e.pack_days !== undefined) {
      // T218: gói mua bằng ví $ (types 14). J296: pack_days KHÔNG còn tác dụng (mốc mở lại theo ĐƠN MỚI);
      // giữ cho tương thích file cũ — client không đọc trường này.
      if (Number(e.types) !== 14) errors.push(at + "pack_usd/pack_days chỉ dùng cho types 14");
      if (typeof e.pack_usd !== "number" || !(e.pack_usd > 0)) errors.push(at + "pack_usd phải là số $ > 0 (vd 0.99)");
      if (e.pack_days !== undefined && (!isInt(e.pack_days) || Number(e.pack_days) < 1)) errors.push(at + "pack_days phải là số nguyên >= 1");
    }
    if (e.why !== undefined && String(e.why).length > 500) errors.push(at + "why quá dài (tối đa 500 ký tự)");
    if (e.grant_frame !== undefined) {
      // J283: dòng quà có `grant_frame` = MỞ VĨNH VIỄN khung động <id> khi nhận (misc.framesOwned).
      // KHÔNG phải một loại quà: quà hiện trên UI vẫn là `rewards`; đây chỉ là hiệu ứng mở khoá.
      if (!isInt(e.grant_frame) || Number(e.grant_frame) < 901 || Number(e.grant_frame) > 999) {
        errors.push(at + "grant_frame phải là id khung động 901..999 (đang có \"" + e.grant_frame + "\")");
      } else if (!LB_IDS.cfg(e.grant_frame)) {
        warnings.push(at + "grant_frame " + e.grant_frame + " chưa có trong bảng khung của client (901..903) — nhận thưởng không mở được khung nào");
      }
    }
    if (e.grant_head !== undefined) {
      // J287: như grant_frame nhưng cho AVATAR ĐỘNG (9001..9004) — mở vĩnh viễn misc.headsOwned.
      // CHỈ nhận id có ảnh trong client (LbReward.CFG: 9001..9004); id 9000..9099 khác không có ảnh.
      if (!isInt(e.grant_head) || !LB_IDS.isHeadId(e.grant_head)) {
        errors.push(at + "grant_head phải là id avatar động " + LB_IDS.LIST.filter((x) => LB_IDS.cfg(x).kind === "head").join("/") + " (đang có \"" + e.grant_head + "\")");
      }
    }
  });

  for (const c of [1, 2, 3, 4]) {
    if (!perCard[c]) errors.push("thẻ " + c + " (" + CARD_TITLES[c] + ") không có sự kiện nào — client ẩn cả thẻ");
  }
  return { errors, warnings };
}

module.exports = { MAX_EVENTS, CARD_TITLES, GROUPS, KIND_CARD, TYPES, REWARD_TYPES, CYCLES, IDS, cardOf, meta, validate, rewardErrors,
  groupTimeErrors, windowOf, periodOf, vnText, vnParse };
