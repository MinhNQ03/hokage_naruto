// "Chu kỳ" (T7b): sửa lịch sự kiện + xem mốc reset.
//
// NGUỒN SỰ THẬT của lịch sự kiện: file `work/server/data/events.json` (nhánh T4a đưa vào, nhánh T7b
// nối vào console). Trang này:
//   * đọc file đó và trả về đúng các trường người chơi thấy: title/kind/types/conditions/rewards/cycle;
//   * sửa = ghi lại CHÍNH file đó, nguyên tử (file tạm cùng thư mục + rename) nên game không bao giờ
//     đọc phải file dở; phần "Sự kiện trong config" chỉ ĐỌC bảng `server_activity` của ConfigData;
//   * kiểm LUẬT (work/server/events_schema.js — cùng module activity_store dùng lúc nạp) TRƯỚC khi
//     ghi: file sai luật làm activity_store ném lỗi lúc nạp, nên console không được phép tạo ra nó;
//   * ghi xong NOTIFY kênh `ninja_admin` {type:'events'} để game nạp lại ngay (không cần restart);
//     activity_store cũng tự so mtime+size ở mỗi lệnh của người chơi nên kể cả mất NOTIFY vẫn đúng;
//   * mọi lần ghi có `admin_audit_log` (trước/sau + danh sách trường đã đổi + lý do).
// Đường dẫn đổi được bằng GAME_EVENTS_FILE (test chạy trên bản sao, không đụng file của game).
const fs = require("fs");
const path = require("path");
const { pool } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText, bodyInt } = require("../lib/http");
const CONS = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const SCHEMA = require(path.join(__dirname, "../../server/events_schema"));

const EVENTS_FILE = process.env.GAME_EVENTS_FILE ||
  path.join(__dirname, "../../server/data/events.json");

// Mốc reset mà mock thật sự dùng: ngày/tháng tính theo giờ máy (Date), nên reset ngày là 00:00 và
// reset tuần là thứ Hai 00:00. Không có bảng cấu hình riêng — nói đúng như code đang chạy.
function resets(now) {
  const t = now || new Date();
  const nextDaily = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 0, 0, 0, 0);
  const dow = (t.getDay() + 6) % 7;                        // 0 = thứ Hai
  const nextWeekly = new Date(t.getFullYear(), t.getMonth(), t.getDate() - dow + 7, 0, 0, 0, 0);
  const nextMonthly = new Date(t.getFullYear(), t.getMonth() + 1, 1, 0, 0, 0, 0);
  return {
    tz_offset_min: -t.getTimezoneOffset(),
    daily: "00:00 mỗi ngày (nhiệm vụ ngày, điểm danh, lượt ải)",
    weekly: "00:00 thứ Hai",
    monthly: "00:00 ngày 1",
    next_daily: nextDaily.toISOString(),
    next_weekly: nextWeekly.toISOString(),
    next_monthly: nextMonthly.toISOString(),
  };
}

function mtimeOf() {
  try { return fs.statSync(EVENTS_FILE).mtime; } catch (e) { return null; }
}

// Đọc + kiểm file lịch sự kiện. Không có file -> {present:false, note} (không tự tạo file).
function readEvents() {
  if (!fs.existsSync(EVENTS_FILE)) {
    return {
      present: false, path: EVENTS_FILE, events: [], count: 0, mtime: null,
      errors: [], warnings: [],
      note: "Chưa có file lịch sự kiện của game (" + EVENTS_FILE + "). Trang này không tự tạo file để " +
        "tránh dựng hệ sự kiện thứ hai; hãy trỏ GAME_EVENTS_FILE tới file lịch sự kiện cần sửa.",
    };
  }
  let raw;
  try {
    raw = fs.readFileSync(EVENTS_FILE, "utf8");
  } catch (e) {
    return { present: true, path: EVENTS_FILE, events: [], count: 0, mtime: null, errors: ["Không đọc được file: " + e.message], warnings: [] };
  }
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch (e) {
    return { present: true, path: EVENTS_FILE, events: [], count: 0, mtime: mtimeOf(), errors: ["File không phải JSON hợp lệ: " + e.message], warnings: [] };
  }
  const check = SCHEMA.validate(doc);
  const events = doc && Array.isArray(doc.events) ? doc.events : [];
  return {
    present: true, path: EVENTS_FILE, events, count: events.length, mtime: mtimeOf(),
    reset_hour: doc && doc.reset_hour !== undefined ? Number(doc.reset_hour) : null,
    errors: check.errors, warnings: check.warnings,
  };
}

// Tài liệu gốc của file (giữ _doc/_sources/các khoá phụ khi ghi lại).
function readDoc() {
  try {
    const parsed = JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (e) { return {}; }
}

async function overview() {
  const file = readEvents();
  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.status, s.open_at, s.created_at,
            (SELECT count(*) FROM characters c WHERE c.server_id = s.id)::int AS characters
       FROM servers s ORDER BY s.id`
  );
  return {
    events_file: {
      path: file.path, present: file.present, count: file.count, mtime: file.mtime,
      reset_hour: file.reset_hour, errors: file.errors, warnings: file.warnings, note: file.note,
    },
    events: file.events,
    // Ô chọn/nhãn cho trang (kind theo 4 thẻ, types, chu kỳ, loại quà) — cùng nguồn với luật kiểm.
    schema: SCHEMA.meta(),
    // Sự kiện trong config game (bảng server_activity) — chỉ để đối chiếu, KHÔNG ghi.
    config_events: CONS.server_activity.map((r) => ({
      activity_id: Number(r.activity_id), name: r.name, desc: r.desc, from_day: r.from_day, to_day: r.to_day,
      from_hour: r.from_hour, to_hour: r.to_hour, condition: r.condition, condition_value1: r.condition_value1,
      condition_value2: r.condition_value2, box_id: r.box_id, award_desc: r.award_desc,
    })),
    resets: resets(),
    servers: rows.map((r) => ({
      id: Number(r.id), name: r.name, status: r.status, open_at: r.open_at,
      created_at: r.created_at, characters: Number(r.characters),
    })),
  };
}

// Trường thay đổi giữa hai sự kiện (để nhật ký GM đọc được "sửa gì", không chỉ "đổi danh sách").
const FIELDS = ["title", "kind", "types", "conditions", "cycle", "from", "to", "sort", "rewards", "content", "why", "off"];
function diffAll(before, after) {
  const byId = {};
  for (const e of before) if (e && e.id !== undefined) byId[Number(e.id)] = e;
  const out = [];
  for (const e of after) {
    const old = byId[Number(e && e.id)];
    if (!old) { out.push({ id: Number(e.id), action: "add" }); continue; }
    const changed = FIELDS.filter((f) => JSON.stringify(old[f]) !== JSON.stringify(e[f]));
    if (changed.length) {
      out.push({
        id: Number(e.id), action: "edit", fields: changed,
        before: changed.reduce((o, f) => (o[f] = old[f], o), {}),
        after: changed.reduce((o, f) => (o[f] = e[f], o), {}),
      });
    }
  }
  const afterIds = new Set(after.map((e) => Number(e && e.id)));
  for (const e of before) if (e && e.id !== undefined && !afterIds.has(Number(e.id))) out.push({ id: Number(e.id), action: "remove" });
  return out;
}
// Audit chỉ giữ 30 dòng đầu; xem trước (dry_run) cần đủ tất cả.
function diffEvents(before, after) {
  return diffAll(before, after).slice(0, 30);
}

// Ghi danh sách sự kiện: kiểm luật trước, ghi nguyên tử, NOTIFY cho game, ghi nhật ký — một chiều.
async function writeEvents(ctx) {
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const list = ctx.body.events;
  if (!Array.isArray(list)) throw httpError(400, "events phải là mảng sự kiện");
  if (!fs.existsSync(EVENTS_FILE)) {
    // Không tạo file: lịch sự kiện là file của game, xem ghi chú ở đầu file.
    throw httpError(409, "Chưa có " + EVENTS_FILE + " — không tạo file mới trên đường dẫn này. " +
      "Đặt GAME_EVENTS_FILE để trỏ tới file lịch sự kiện cần sửa.");
  }
  const before = readEvents();
  if (!Array.isArray(before.events)) throw httpError(409, "Không đọc được lịch sự kiện hiện tại: " + (before.errors || []).join("; "));

  // Giữ nguyên các khoá phụ của file (_doc, _sources...) và reset_hour nếu client gửi lên.
  const doc = Object.assign({}, readDoc(), { events: list });
  if (ctx.body.reset_hour !== undefined && ctx.body.reset_hour !== null && ctx.body.reset_hour !== "") {
    doc.reset_hour = Number(ctx.body.reset_hour);
  }
  // KIỂM LUẬT TRƯỚC KHI GHI: activity_store ném lỗi lúc nạp nếu kind lạ / thiếu thẻ / quà sai numbering.
  const check = SCHEMA.validate(doc);
  if (check.errors.length) {
    throw httpError(400, "Lịch sự kiện không hợp lệ (" + check.errors.length + " lỗi): " +
      check.errors.slice(0, 5).join("; ") + (check.errors.length > 5 ? " …" : ""));
  }

  // LUẬT 1 (J164): mọi dòng cùng kind phải CHUNG cycle/from/to (client gom menu theo kind). Chỉ admin
  // kiểm ở đây — KHÔNG đưa vào SCHEMA.validate để file lệch trên VPS không làm sập lịch sự kiện.
  const timeErrs = SCHEMA.groupTimeErrors(doc);
  if (timeErrs.length) {
    throw httpError(400, "Mỗi sự kiện (kind) phải có MỘT khung thời gian (" + timeErrs.length + " lỗi): " +
      timeErrs.slice(0, 5).join("; ") + (timeErrs.length > 5 ? " …" : ""));
  }

  // CHỐNG NHẬN 2 LẦN: activity_store.resetIfNewCycle xoá tiến độ + "đã nhận" khi cửa sổ ĐANG CHẠY của
  // một kind có from TĂNG (dời giờ bắt đầu sang sau). Kéo dài/rút ngắn `to` mà giữ `from` thì không cảnh báo.
  const nowSec = Math.floor(Date.now() / 1000);
  const oldWinFrom = new Map();
  (before.events || []).forEach((e) => {
    const k = Number(e && e.kind);
    if (!Number.isFinite(k) || oldWinFrom.has(k)) return;
    oldWinFrom.set(k, { from: Number(e.from) || 0, win: Number(SCHEMA.windowOf(e, nowSec).from) || 0 });
  });
  const shiftedKinds = [], seenKind = new Set();
  list.forEach((e) => {
    const k = Number(e && e.kind);
    if (!Number.isFinite(k) || seenKind.has(k)) return;
    seenKind.add(k);
    const old = oldWinFrom.get(k);
    if (!old) return;
    if ((Number(SCHEMA.windowOf(e, nowSec).from) || 0) > old.win) shiftedKinds.push(k);
  });
  // XEM TRƯỚC: trả diff đầy đủ, KHÔNG ghi file / NOTIFY / nhật ký; không đòi confirm_new_cycle.
  if (ctx.body.dry_run === true) {
    return { dry_run: true, changes: diffAll(before.events, list), shifted_kinds: shiftedKinds };
  }
  if (shiftedKinds.length && ctx.body.confirm_new_cycle !== true) {
    throw httpError(409, "Đổi giờ bắt đầu ⇒ người chơi sang chu kỳ mới: tiến độ và 'Đã nhận' về 0, " +
      "nhận lại quà được (kind " + shiftedKinds.join(", ") + "). Gửi kèm confirm_new_cycle:true nếu đã xác nhận.");
  }

  // Ghi nguyên tử: file tạm cùng thư mục rồi rename, để game không bao giờ đọc phải file dở.
  const tmp = EVENTS_FILE + ".tmp-" + process.pid + "-" + Date.now();
  try {
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + "\n", "utf8");
    fs.renameSync(tmp, EVENTS_FILE);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* chưa tạo */ }
    throw httpError(500, "Không ghi được file lịch sự kiện: " + e.message);
  }

  const changes = diffEvents(before.events, list);
  const { tx } = require("../lib/db");
  return tx(async (client) => {
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "cycle_events_write", targetType: "file",
      targetId: null,
      before: { count: before.count, ids: before.events.map((e) => Number(e.id)).slice(0, 50) },
      after: { count: list.length, ids: list.map((e) => Number(e.id)).slice(0, 50), path: EVENTS_FILE, changes },
      reason,
    });
    // Game nạp lại ngay (activity_store.reload) — không cần restart; gửi trong transaction nên chỉ tới
    // tay game khi COMMIT.
    await notify(client, {
      type: "events", audit_id: audit.id, admin_id: ctx.admin.id,
      count: list.length, changes: changes.length,
    });
    return {
      events_file: { path: EVENTS_FILE, present: true, count: list.length, mtime: mtimeOf(), reset_hour: doc.reset_hour, errors: [], warnings: check.warnings },
      events: list, changes, warnings: check.warnings, audit,
    };
  });
}

// ---------- T31 (#177): TẠO CHUỖI MỐC + NHÂN BẢN — vẫn chỉ một đường ghi ----------
// Người chơi thấy MỖI MỐC là MỘT sự kiện (cùng tên/kind/giờ, khác `conditions` + quà): xem chuỗi
// "2026 - 7D Login" (108001..108007), "Nạp Mỗi Ngày" (184001..184010), "VIP Pack" (206001..206012).
// Vì vậy hai lời gọi dưới đây chỉ là lớp DỰNG DANH SÁCH rồi chuyển nguyên cho `writeEvents`: kiểm luật
// (events_schema), ghi file nguyên tử, nhật ký GM và NOTIFY vẫn đúng một đường như sửa tay.
const CHAIN_MAX = 50;

// ID kế tiếp theo ĐÚNG quy ước id đang có trong file cho cùng kind. Quy ước của file: id = kind +
// hậu tố thứ tự bắt đầu từ 1 (1080 -> 108001, 220 -> 220001, 4003 -> 4003001), nên id mới là id LỚN
// NHẤT của kind đó + 1 (giữ nguyên số chữ số đang dùng, không đụng id của kind khác). Kind chưa có
// sự kiện nào thì lấy 6 chữ số — quy ước của 24/25 kind trong file (hai ngoại lệ 1000/4003 dùng 7
// chữ số; chưa xác định được quy tắc nào khác ngoài "kind + hậu tố", xem báo cáo).
function nextIds(events, kind, count) {
  const same = events.filter((e) => Number(e && e.kind) === Number(kind))
    .map((e) => Number(e.id)).filter((n) => Number.isInteger(n) && n > 0);
  let id = same.length ? Math.max.apply(null, same) + 1
    : Number(kind) * Math.pow(10, Math.max(1, 6 - String(Number(kind)).length)) + 1;
  const used = new Set(events.map((e) => Number(e && e.id)));
  const out = [];
  while (out.length < count) {
    if (!used.has(id)) { out.push(id); used.add(id); }
    id += 1;
  }
  return out;
}

// Quà từ form -> đúng shape ActiveItem. Giá trị rác vẫn để nguyên cho events_schema báo lỗi tiếng Việt
// (không tự bịa id / không tự bỏ dòng sai của GM).
function normRewards(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => ({
    type: Number(r && r.type),
    item_id: Number((r && r.item_id) || 0),
    amount: Number((r && r.amount) || 0),
  }));
}

// Tên đầy đủ của một mốc: "Tên chuỗi;Nhãn mốc" — client tách dòng phụ bằng ";" (cùng quy ước file game,
// vd "2026 - 7D Login;Day 1").
function milestoneTitle(base, label, index) {
  const sub = String(label === undefined || label === null ? "" : label).trim();
  return base + ";" + (sub || "Mốc " + (index + 1));
}

// 1) Tạo chuỗi: một form (tên/kind/types/chu kỳ/from/to/nội dung) + N dòng mốc (conditions + quà riêng)
//    -> N sự kiện id liên tiếp, lưu MỘT lần (một lần kiểm luật + một dòng nhật ký + một NOTIFY).
async function chain(ctx) {
  const b = ctx.body || {};
  const reason = bodyText(b, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const base = b.base || {};
  const title = bodyText(base, "title", 200);
  if (title.length < 2) throw httpError(400, "Nhập tên chuỗi (ít nhất 2 ký tự)");
  const kind = Number(base.kind);
  if (!Number.isInteger(kind) || kind <= 0) throw httpError(400, "Chọn loại sự kiện (kind)");
  const types = Number(base.types);
  if (!Number.isInteger(types) || types <= 0) throw httpError(400, "Chọn kiểu tiến trình (types)");
  const cycle = String(base.cycle || "week");
  const from = Number(base.from) || 0;
  const to = Number(base.to) || 0;
  if (from <= 0 || to <= 0) throw httpError(400, "Nhập thời gian bắt đầu và kết thúc của chuỗi");
  if (to <= from) throw httpError(400, "Thời gian kết thúc phải sau thời gian bắt đầu");
  const rows = Array.isArray(b.milestones) ? b.milestones : [];
  if (!rows.length) throw httpError(400, "Chuỗi phải có ít nhất một mốc");
  if (rows.length > CHAIN_MAX) throw httpError(400, "Mỗi chuỗi tối đa " + CHAIN_MAX + " mốc (đang nhập " + rows.length + ")");
  const cur = readEvents();
  if (!cur.present) {
    throw httpError(409, "Chưa có " + EVENTS_FILE + " — không tạo file mới trên đường dẫn này. " +
      "Đặt GAME_EVENTS_FILE để trỏ tới file lịch sự kiện cần sửa.");
  }
  const ids = nextIds(cur.events, kind, rows.length);
  const created = rows.map((r, i) => ({
    id: ids[i], kind, types, sort: Number(base.sort) || 0, cycle, from, to,
    title: milestoneTitle(title, r && r.label, i),
    content: bodyText(base, "content", 1000),
    conditions: String((r && r.conditions) === undefined ? "" : r.conditions).trim(),
    rewards: normRewards(r && r.rewards),
    why: bodyText(base, "why", 500),
  }));
  const out = await writeEvents(Object.assign({}, ctx, {
    body: { events: cur.events.concat(created), reason, reset_hour: b.reset_hour },
  }));
  return Object.assign(out, { created });
}

// 2) Nhân bản sang khoảng thời gian khác / kind khác, id mới tự cấp. `mode` = "event" (đúng các id đã
//    chọn) hoặc "chain" (mọi sự kiện CÙNG kind + CÙNG tên chính của sự kiện mẫu — đúng cách người chơi
//    thấy một chuỗi mốc). Nội dung/quà giữ nguyên, chỉ đổi id + from/to + kind (nếu chọn).
async function duplicate(ctx) {
  const b = ctx.body || {};
  const reason = bodyText(b, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const mode = String(bodyText(b, "mode", 10) || "event") === "chain" ? "chain" : "event";
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) throw httpError(400, "Chọn sự kiện cần nhân bản");
  const from = Number(b.from) || 0;
  const to = Number(b.to) || 0;
  if (from <= 0 || to <= 0) throw httpError(400, "Nhập khoảng thời gian MỚI (bắt đầu và kết thúc)");
  if (to <= from) throw httpError(400, "Thời gian kết thúc phải sau thời gian bắt đầu");
  const kindRaw = b.kind;
  const kind = kindRaw === undefined || kindRaw === null || kindRaw === "" ? null : Number(kindRaw);
  if (kind !== null && (!Number.isInteger(kind) || kind <= 0)) throw httpError(400, "kind mới phải là số nguyên > 0");
  const cur = readEvents();
  if (!cur.present) {
    throw httpError(409, "Chưa có " + EVENTS_FILE + " — không tạo file mới trên đường dẫn này. " +
      "Đặt GAME_EVENTS_FILE để trỏ tới file lịch sự kiện cần sửa.");
  }
  const byId = new Map(cur.events.map((e) => [Number(e.id), e]));
  let src;
  if (mode === "chain") {
    const seed = byId.get(ids[0]);
    if (!seed) throw httpError(404, "Không tìm thấy sự kiện #" + ids[0]);
    const key = (e) => Number(e.kind) + "|" + String(e.title || "").split(";")[0].trim();
    src = cur.events.filter((e) => key(e) === key(seed));
  } else {
    src = ids.map((id) => byId.get(id)).filter(Boolean);
    if (src.length !== ids.length) throw httpError(404, "Có sự kiện không tồn tại trong lịch hiện tại");
  }
  if (!src.length) throw httpError(400, "Không có sự kiện nào để nhân bản");
  if (src.length > CHAIN_MAX) throw httpError(400, "Mỗi lần nhân bản tối đa " + CHAIN_MAX + " sự kiện (đang chọn " + src.length + ")");
  const newKind = kind === null ? Number(src[0].kind) : kind;
  const newIds = nextIds(cur.events, newKind, src.length);
  const created = src.map((e, i) => Object.assign({}, e, {
    id: newIds[i], kind: newKind, from, to,
  }));
  const out = await writeEvents(Object.assign({}, ctx, {
    body: { events: cur.events.concat(created), reason, reset_hour: b.reset_hour },
  }));
  return Object.assign(out, { created, mode, kind: newKind });
}

// ---------- J147: bật/tắt SỰ KIỆN NẠP ngay trên trang "Nạp & các gói" ----------
// KHÔNG phải cơ chế thứ hai: đúng field `off` mà activity_store.build() đã bỏ qua (sự kiện tạm tắt =
// không tồn tại với người chơi, tiến độ vẫn giữ bên dưới — T53), và vẫn đi qua writeEvents nên có kiểm
// luật + nhật ký GM + notify game nạp lại.
// Types NẠP của events_schema: 1 tổng nạp đạt mốc, 2 nạp đủ 3 ngày liên tiếp, 3 nạp 3 lần liên tiếp
// trên mức tối thiểu, 4 tổng số ngày nạp, 14 nạp n lần.
const RECHARGE_TYPES = [1, 2, 3, 4, 14];

async function rechargeEvents() {
  const file = readEvents();
  // `types` trong events.json có thể là mảng hoặc chuỗi "1,2" (SCHEMA cho phép cả hai) — chuẩn hoá.
  const typesOf = (e) => (Array.isArray(e.types) ? e.types
    : String(e.types === undefined || e.types === null ? "" : e.types).split(","))
    .map(Number).filter((n) => n > 0);
  const events = (file.events || []).filter((e) => typesOf(e).some((t) => RECHARGE_TYPES.includes(t)));
  return {
    events_file: { path: file.path, present: file.present, errors: file.errors },
    types: (SCHEMA.meta().types || []).filter((t) => RECHARGE_TYPES.includes(Number(t.types)))
      .map((t) => ({ type: Number(t.types), label: t.label })),
    events: events.map((e) => ({
      id: Number(e.id), title: e.title, kind: Number(e.kind), types: typesOf(e),
      from: e.from, to: e.to, off: e.off === true, rewards: e.rewards,
    })),
  };
}

async function setEventOff(ctx) {
  const id = bodyInt(ctx.body, "id", 1e9);
  const off = ctx.body.off === undefined ? null : !!ctx.body.off;
  if (!id) throw httpError(400, "Chưa chọn sự kiện");
  const cur = readEvents();
  if (!Array.isArray(cur.events) || !cur.events.length) {
    throw httpError(409, "Không đọc được lịch sự kiện: " + (cur.errors || []).join("; "));
  }
  const one = cur.events.find((e) => Number(e.id) === id);
  if (!one) throw httpError(404, "Không có sự kiện id " + id + " trong lịch hiện tại");
  const next = off === null ? !(one.off === true) : off;
  // Chỉ đổi field `off` của ĐÚNG một sự kiện; mọi dữ liệu tiến độ/quà/mốc giữ nguyên.
  const list = cur.events.map((e) => (Number(e.id) === id ? Object.assign({}, e, { off: next }) : e));
  const out = await writeEvents(Object.assign({}, ctx, {
    body: {
      events: list,
      reset_hour: cur.reset_hour === undefined ? undefined : cur.reset_hour,
      reason: "Bật/tắt sự kiện nạp #" + id + " (" + String(one.title || "") + ") từ trang Nạp & các gói",
    },
  }));
  return Object.assign(out, { id, off: next, title: one.title });
}

module.exports = { overview, writeEvents, readEvents, resets, chain, duplicate, nextIds, EVENTS_FILE, rechargeEvents, setEventOff, RECHARGE_TYPES };
