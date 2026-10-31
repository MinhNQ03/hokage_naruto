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
const CONF = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));

const CARD_TITLES = { 1: "Ưu Đãi Nạp", 2: "Phúc Lợi Ngày", 3: "Đổi Thưởng", 4: "Thử Thách" };
const TEXT = { 1: "activity_tab_1", 2: "activity_tab_2", 3: "activity_tab_3", 4: "activity_tab_4", 99: "Hoạt Động Khác" };

// TYPES: số = nhãn người chơi hiểu (dịch từ comment của client), `advance` = mock có đường cộng tiến độ.
const TYPES = {
  1: { label: "Tổng nạp đạt mốc", advance: false },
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
  13: { label: "Mốc VIP", advance: false },
  14: { label: "Nạp n lần", advance: false },
  15: { label: "Đổi thưởng (conditions dạng khác)", advance: false, unsupported: "types 15 có dạng conditions riêng (lượt;VIP;vật phẩm) mà mock chưa model" },
  16: { label: "Mua thể lực", advance: true },
  17: { label: "Mua vàng", advance: true },
  18: { label: "Đấu trường bóng tối (trận)", advance: false },
  19: { label: "Quay vòng quay may mắn", advance: true },
  20: { label: "Cướp mỏ", advance: true },
  21: { label: "Học viện (khoá học)", advance: true },
  100: { label: "Chỉ hiển thị (không có tiến độ)", advance: true },
  101: { label: "Vòng quay (mở màn Lucky)", advance: true },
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

const CYCLES = {
  week: "Tuần (bắt đầu 00:00 thứ Hai, mốc ngày đổi 05:00)",
  day: "Ngày (05:00)",
  month: "Tháng (ngày 1)",
  forever: "Vĩnh viễn",
};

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
    cards: [1, 2, 3, 4].map((c) => ({
      card: c, title: CARD_TITLES[c], text_key: TEXT[c],
      kinds: Object.keys(KIND_CARD).map(Number).filter((k) => KIND_CARD[k] === c).sort((a, b) => b - a),
    })),
    kinds: Object.keys(KIND_CARD).map(Number).sort((a, b) => a - b)
      .map((k) => ({ kind: k, card: KIND_CARD[k], card_title: CARD_TITLES[KIND_CARD[k]] || TEXT[99] })),
    types: Object.keys(TYPES).map(Number).map((t) => ({ types: t, label: TYPES[t].label, advance: !!TYPES[t].advance, unsupported: TYPES[t].unsupported || null })),
    reward_types: Object.keys(REWARD_TYPES).map(Number).map((t) => ({ type: t, label: REWARD_TYPES[t].label, needs_item: !!REWARD_TYPES[t].table })),
    cycles: Object.keys(CYCLES).map((c) => ({ cycle: c, label: CYCLES[c] })),
    reset_hour_hint: "Mốc đổi ngày của chu kỳ (giờ server); data/events.json: reset_hour",
  };
}

const isInt = (v) => Number.isInteger(Number(v)) && String(v).trim() !== "";

// Kiểm một tài liệu lịch sự kiện. Trả {errors, warnings}: errors = KHÔNG được ghi (game sẽ lỗi),
// warnings = ghi được nhưng người chơi khó nhận (vd types chưa có đường cộng tiến độ trong mock).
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
  if (list.length > 200) errors.push("tối đa 200 sự kiện (đang có " + list.length + ")");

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
      errors.push(at + "kind " + e.kind + " không có trong global_var.ACTIVITI_TITLE (client sẽ dồn vào thẻ 99)");
    } else {
      const c = KIND_CARD[Number(e.kind)];
      perCard[c] += 1;
      if (e.card !== undefined && Number(e.card) !== c) {
        errors.push(at + "card ghi " + e.card + " nhưng kind " + e.kind + " thuộc thẻ " + c + " (" + CARD_TITLES[c] + ")");
      }
    }

    if (!isInt(e.types)) errors.push(at + "types phải là số");
    else if (!TYPES[Number(e.types)]) errors.push(at + "types " + e.types + " không có trong client (ActiveView.js:1247-1271)");
    else {
      if (TYPES[Number(e.types)].unsupported) errors.push(at + TYPES[Number(e.types)].unsupported);
      if (!TYPES[Number(e.types)].advance) {
        warnings.push(at + "types " + e.types + " (" + TYPES[Number(e.types)].label + ") chưa có đường cộng tiến độ trong mock: sự kiện sẽ đứng ở 0");
      }
    }

    const cond = String(e.conditions === undefined ? "" : e.conditions).trim();
    if (!cond) errors.push(at + "conditions rỗng (mốc nhận thưởng, vd \"100\" hoặc \"3,1\")");
    else {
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
      e.rewards.forEach((r, j) => {
        const atR = at + "phần thưởng #" + (j + 1) + ": ";
        if (!r || typeof r !== "object") { errors.push(atR + "không phải đối tượng"); return; }
        const t = Number(r.type);
        if (!REWARD_TYPES[t]) { errors.push(atR + "type " + r.type + " không có trong ActiveItem hoặc mock chưa trao được (1 vật phẩm, 2 trang bị, 3 vàng, 4 kim cương, 5 thể lực, 6/7/8 điểm, 12 ninja tool)"); return; }
        if (!isInt(r.item_id) || Number(r.item_id) < 0) errors.push(atR + "item_id phải là số nguyên >= 0");
        if (!isInt(r.amount) || Number(r.amount) < 1) errors.push(atR + "amount phải là số nguyên >= 1");
        const table = REWARD_TYPES[t].table;
        if (table) {
          const id = Number(r.item_id);
          if (!id) errors.push(atR + REWARD_TYPES[t].label + " phải có item_id");
          else if (!IDS[table].has(id)) errors.push(atR + "id " + id + " không có trong ConfigData." + table + " (không bịa id)");
        } else if (Number(r.item_id)) {
          errors.push(atR + REWARD_TYPES[t].label + " là tiền/điểm, item_id phải là 0");
        }
      });
    }
    if (e.why !== undefined && String(e.why).length > 500) errors.push(at + "why quá dài (tối đa 500 ký tự)");
  });

  for (const c of [1, 2, 3, 4]) {
    if (!perCard[c]) errors.push("thẻ " + c + " (" + CARD_TITLES[c] + ") không có sự kiện nào — client ẩn cả thẻ");
  }
  return { errors, warnings };
}

module.exports = { CARD_TITLES, GROUPS, KIND_CARD, TYPES, REWARD_TYPES, CYCLES, IDS, cardOf, meta, validate };
