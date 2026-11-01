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
const { httpError, bodyText } = require("../lib/http");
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
const FIELDS = ["title", "kind", "types", "conditions", "cycle", "from", "to", "sort", "rewards", "content", "why"];
function diffEvents(before, after) {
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
  return out.slice(0, 30);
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

module.exports = { overview, writeEvents, readEvents, resets, EVENTS_FILE };
