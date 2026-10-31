// "Chu kỳ" (T7b): lịch sự kiện + mốc reset.
//
// NGUỒN SỰ THẬT của lịch sự kiện: file `work/server/data/events.json` do nhánh T4a đưa vào. File đó
// CHƯA có trên master, và đúng luật "không tự tạo hệ sự kiện thứ hai" nên trang này:
//   * nếu file có -> đọc/ghi file đó (ghi nguyên tử: tmp + rename), có audit;
//   * nếu file chưa có -> báo rõ `present:false` + đường dẫn, KHÔNG tự tạo file, KHÔNG ghi vào bảng
//     khác để thay thế; phần "Sự kiện trong config" chỉ ĐỌC bảng `server_activity` của ConfigData.
// Đường dẫn đổi được bằng GAME_EVENTS_FILE (test dùng file tạm trong work/tools/reports/T7b/).
const fs = require("fs");
const path = require("path");
const { pool } = require("../lib/db");
const { writeAudit } = require("../lib/audit");
const { httpError, bodyText } = require("../lib/http");
const CONS = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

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

// Đọc file lịch sự kiện. Không có file -> {present:false, note} (không tạo file).
function readEvents() {
  if (!fs.existsSync(EVENTS_FILE)) {
    return {
      present: false, path: EVENTS_FILE, events: [], count: 0, mtime: null,
      note: "Chưa có file lịch sự kiện trên nhánh này (T4a sẽ đưa work/server/data/events.json vào). " +
        "Trang này không tự tạo file và không ghi lịch sự kiện vào bảng khác để tránh hệ sự kiện thứ hai.",
    };
  }
  let raw;
  try {
    raw = fs.readFileSync(EVENTS_FILE, "utf8");
  } catch (e) {
    return { present: true, path: EVENTS_FILE, events: [], count: 0, mtime: null, error: "Không đọc được file: " + e.message };
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return { present: true, path: EVENTS_FILE, events: [], count: 0, mtime: mtimeOf(), error: "File không phải JSON hợp lệ: " + e.message };
  }
  const arrayShape = Array.isArray(parsed);
  const events = arrayShape ? parsed : (parsed && Array.isArray(parsed.events) ? parsed.events : null);
  if (!events) {
    return { present: true, path: EVENTS_FILE, events: [], count: 0, mtime: mtimeOf(), error: "File phải là mảng sự kiện hoặc {events:[...]}" };
  }
  return { present: true, path: EVENTS_FILE, events, count: events.length, mtime: mtimeOf(), shape: arrayShape ? "array" : "object" };
}

// Tài liệu gốc của file (giữ các khoá phụ khi file là {events:[...], ...}).
function readDoc() {
  try {
    const parsed = JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (e) { return {}; }
}

function mtimeOf() {
  try { return fs.statSync(EVENTS_FILE).mtime; } catch (e) { return null; }
}

async function overview() {
  const file = readEvents();
  const { rows } = await pool.query(
    `SELECT s.id, s.name, s.status, s.open_at, s.created_at,
            (SELECT count(*) FROM characters c WHERE c.server_id = s.id)::int AS characters
       FROM servers s ORDER BY s.id`
  );
  return {
    events_file: { path: file.path, present: file.present, count: file.count, mtime: file.mtime, error: file.error, note: file.note },
    events: file.events,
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

// Kiểm một dòng lịch sự kiện: đủ id/tên/thời gian, thời gian đọc được, không trùng id.
function checkEvent(e, i) {
  const where = "sự kiện #" + (i + 1) + ": ";
  if (!e || typeof e !== "object") return where + "không phải đối tượng";
  if (e.id === undefined || e.id === null || String(e.id).trim() === "") return where + "thiếu id";
  const name = e.name || e.title;
  if (!name || String(name).trim().length < 2) return where + "thiếu tên sự kiện (name/title)";
  for (const k of ["from", "to", "from_time", "to_time"]) {
    if (!(k in e)) continue;
    const t = Number(e[k]);
    if (!Number.isFinite(t) || t <= 0) return where + k + " phải là số giây > 0";
  }
  return null;
}

async function writeEvents(ctx) {
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const list = ctx.body.events;
  if (!Array.isArray(list)) throw httpError(400, "events phải là mảng");
  if (list.length > 200) throw httpError(400, "Tối đa 200 sự kiện");
  const seen = new Set();
  for (let i = 0; i < list.length; i += 1) {
    const bad = checkEvent(list[i], i);
    if (bad) throw httpError(400, bad);
    const key = String(list[i].id).trim();
    if (seen.has(key)) throw httpError(400, "Trùng id sự kiện: " + key);
    seen.add(key);
  }
  const before = readEvents();
  if (!before.present) {
    // Không tạo file: lịch sự kiện là của T4a, xem ghi chú ở đầu file.
    throw httpError(409, "Chưa có " + EVENTS_FILE + " trên nhánh này — không ghi (tránh tạo hệ sự kiện thứ hai). " +
      "Đặt GAME_EVENTS_FILE để trỏ tới file lịch sự kiện khác.");
  }
  // Giữ dạng tài liệu như file đang có (mảng trần hoặc {events:[...]}), chỉ thay danh sách.
  const doc = before.shape === "object" ? Object.assign({}, readDoc(), { events: list }) : list;
  // Ghi nguyên tử: file tạm cùng thư mục rồi rename, để game không bao giờ đọc phải file dở.
  const tmp = EVENTS_FILE + ".tmp-" + process.pid + "-" + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, EVENTS_FILE);
  const { tx } = require("../lib/db");
  return tx(async (client) => {
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "cycle_events_write", targetType: "file",
      targetId: null,
      before: { count: before.count, ids: before.events.map((e) => e.id).slice(0, 50) },
      after: { count: list.length, ids: list.map((e) => e.id).slice(0, 50), path: EVENTS_FILE },
      reason,
    });
    return { events_file: { path: EVENTS_FILE, present: true, count: list.length, mtime: mtimeOf() }, events: list, audit };
  });
}

module.exports = { overview, writeEvents, readEvents, resets, EVENTS_FILE };
