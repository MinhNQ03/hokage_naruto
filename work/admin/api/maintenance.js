// T31 (#178) — BẢO TRÌ TOÀN BỘ server (chỉ owner), dùng lại ba đường đã có:
//   * chữ chạy: bảng `announcements` (kind 'marquee') — api/announcements.create đẩy `LanternInfo` cho
//     người chơi đang online và nhắc lại mỗi phút (NOTIFY {type:'announcement'});
//   * đổi trạng thái: api/servers.setStatus (servers.status = 'maintenance'/'open') — Login từ chối mã 7
//     như cũ (work/server/index.js handleLogin đọc đúng cột này), mỗi server MỘT dòng nhật ký GM;
//   * ngắt socket: NOTIFY {type:'maintenance_kick'} -> work/server/admin_notify.js: persist.flush() chờ
//     mọi thay đổi đã trả lời ghi xong, rồi gửi Login lỗi 7 kèm câu tiếng Việt và đóng socket.
//
// Lượt bảo trì sống trong BỘ NHỚ của tiến trình console (đủ cho một lần bấm; console khởi động lại giữa
// lúc đếm ngược thì mất lịch — các server đã chuyển 'maintenance' vẫn nằm trong DB, dùng "Mở lại tất cả").
const { pool, tx } = require("../lib/db");
const { writeAudit, notify } = require("../lib/audit");
const { httpError, bodyText, bodyInt } = require("../lib/http");
const servers = require("./servers");
const announcements = require("./announcements");

const MIN_MAX = 1440;
const STATE = { job: null };

const nowMs = () => Date.now();

// Câu mặc định đúng như form gợi ý: "Máy chủ bảo trì sau N phút" (N = 0 ⇒ ngay bây giờ).
function defaultNotice(minutes) {
  return minutes > 0 ? "Máy chủ bảo trì sau " + minutes + " phút" : "Máy chủ bảo trì ngay bây giờ";
}

function publicJob(job) {
  if (!job) return null;
  const left = job.phase === "scheduled" ? Math.max(0, Math.ceil((job.end_at - nowMs()) / 1000)) : 0;
  return {
    id: job.id, phase: job.phase, notice: job.notice, minutes: job.minutes,
    started_at: new Date(job.started_at).toISOString(), end_at: new Date(job.end_at).toISOString(),
    remaining_sec: left, announcement_id: job.announcement_id,
    servers_changed: job.servers_changed || 0, kicked_notified: !!job.kicked_notified,
  };
}

async function overview() {
  const { rows } = await pool.query(
    "SELECT status, count(*)::int AS n FROM servers GROUP BY status ORDER BY status");
  const byStatus = {};
  for (const r of rows) byStatus[r.status] = Number(r.n);
  return {
    job: publicJob(STATE.job),
    servers: { total: rows.reduce((s, r) => s + Number(r.n), 0), by_status: byStatus },
    default_notice_now: defaultNotice(0),
  };
}

// Một dòng nhật ký GM cho từng bước (đếm ngược / bắt đầu / ngắt / huỷ / mở lại). Không gộp: người soát
// nhật ký phải thấy đúng lúc nào việc gì xảy ra.
async function audit(ctx, action, before, after) {
  return tx((client) => writeAudit(client, {
    adminId: ctx.admin.id, ip: ctx.ip, action, targetType: "servers_all", targetId: null,
    before: before || null, after: after || null, reason: ctx.reason,
  }));
}

// Bước (b): hết giờ — MỌI server sang 'maintenance' (setStatus có sẵn: audit + NOTIFY từng server), rồi
// MỘT NOTIFY bảo game ghi xong dữ liệu và ngắt mọi socket.
async function begin(job, ctx) {
  if (!job || job.phase !== "scheduled") return null;
  job.phase = "maintenance";
  clearTimers(job);
  const changed = [];
  try {
    const { rows } = await pool.query("SELECT id, name, status FROM servers ORDER BY id");
    for (const r of rows) {
      if (r.status === "maintenance") continue;
      const r2 = await servers.setStatus({
        admin: ctx.admin, ip: ctx.ip, params: [Number(r.id)],
        body: { status: "maintenance", notice: job.notice, reason: ctx.reason },
      });
      changed.push({ id: Number(r.id), from: r.status, audit_id: r2.audit.id });
    }
    job.servers_changed = changed.length;
    // Ngắt socket SAU khi cột status đã COMMIT: người chơi đăng nhập lại bị từ chối mã 7 ngay, không lọt
    // vào khoảng giữa "đã ngắt" và "chưa ghi status".
    const a = await tx(async (client) => {
      const row = await writeAudit(client, {
        adminId: ctx.admin.id, ip: ctx.ip, action: "maintenance_kick", targetType: "servers_all", targetId: null,
        before: { phase: "scheduled", servers: changed },
        after: { phase: "maintenance", notice: job.notice, servers: changed.length },
        reason: ctx.reason,
      });
      await notify(client, { type: "maintenance_kick", notice: job.notice, audit_id: row.id });
      return row;
    });
    job.kicked_notified = true;
    return a;
  } catch (e) {
    // Không nuốt lỗi: ghi nhật ký GM để owner biết bước nào hỏng (server có thể chỉ đổi một phần).
    try {
      await audit(ctx, "maintenance_error", { phase: "maintenance", servers: changed },
        { error: String((e && e.message) || e).slice(0, 300) });
    } catch (e2) { /* không ghi được audit: vẫn ném lỗi cho người bấm */ }
    throw e;
  }
}

// Nhắc lại mỗi phút: đẩy lại đúng dòng marquee đã tạo (game nạp snapshot rồi push `LanternInfo`), KHÔNG
// tạo thông báo mới mỗi phút (bảng announcements không phình, người vào sau vẫn thấy đúng một tin).
async function reminder(job) {
  if (!job || job.phase !== "scheduled" || !job.announcement_id) return;
  try {
    await tx((client) => notify(client, {
      type: "announcement", server_id: null,
      announcement: { id: job.announcement_id, kind: "marquee", text: job.notice, enabled: true },
    }));
  } catch (e) {
    console.log("[maintenance] không đẩy lại được chữ chạy: " + e.message);
  }
}

function clearTimers(job) {
  if (!job) return;
  if (job.timer) { clearTimeout(job.timer); job.timer = null; }
  if (job.ticker) { clearInterval(job.ticker); job.ticker = null; }
}

// POST /api/maintenance/start {notice, minutes, reason}
async function start(ctx) {
  const b = ctx.body || {};
  const reason = bodyText(b, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const minutes = bodyInt(b, "minutes", MIN_MAX);
  if (minutes < 0) throw httpError(400, "Số phút đếm ngược không được âm");
  if (minutes > MIN_MAX) throw httpError(400, "Số phút đếm ngược tối đa " + MIN_MAX);
  if (STATE.job && (STATE.job.phase === "scheduled" || STATE.job.phase === "maintenance")) {
    throw httpError(409, "Đang có lượt bảo trì toàn bộ (" + STATE.job.phase + "). Huỷ hoặc Mở lại tất cả trước.");
  }
  const notice = bodyText(b, "notice", 300) || defaultNotice(minutes);
  const started = nowMs();
  const job = {
    id: "m" + started.toString(36), notice, minutes, started_at: started,
    end_at: started + minutes * 60000, announcement_id: null, servers_changed: 0,
    kicked_notified: false, phase: "scheduled", timer: null, ticker: null,
  };
  STATE.job = job;
  ctx.reason = reason;

  // (a) Chữ chạy tới MỌI người đang online, hiện ngay từ lúc bấm. Hết hạn = lúc bảo trì + 1 giờ để người
  // vào lại trong lúc bảo trì vẫn đọc được lý do; "Mở lại tất cả" sẽ tắt nó.
  const an = await announcements.create({
    admin: ctx.admin, ip: ctx.ip,
    body: {
      kind: "marquee", title: "Bảo trì toàn bộ", text: notice, server_id: 0, interval_sec: 60,
      starts_at: new Date(started).toISOString(),
      ends_at: new Date(job.end_at + 3600 * 1000).toISOString(),
      reason,
    },
  });
  job.announcement_id = Number(an.announcement.id);
  await audit(ctx, "maintenance_start", { phase: "none" },
    { phase: "scheduled", notice, minutes, end_at: new Date(job.end_at).toISOString(), announcement_id: job.announcement_id });

  if (minutes === 0) {
    // 0 = ngay: chạy luôn trong request, để người bấm thấy kết quả (và test không phải chờ).
    await begin(job, ctx);
  } else {
    job.ticker = setInterval(() => reminder(job).catch(() => {}), 60000);
    job.timer = setTimeout(() => { begin(job, ctx).catch((e) => console.log("[maintenance] bắt đầu bảo trì lỗi: " + e.message)); }, minutes * 60000);
  }
  return { job: publicJob(job) };
}

// POST /api/maintenance/cancel {reason} — huỷ khi CÒN đang đếm ngược (chưa ai bị ngắt).
async function cancel(ctx) {
  const b = ctx.body || {};
  const reason = bodyText(b, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const job = STATE.job;
  if (!job) throw httpError(400, "Không có lượt bảo trì nào đang chạy");
  if (job.phase !== "scheduled") {
    throw httpError(409, "Bảo trì đã bắt đầu — không huỷ được nữa, dùng \"Mở lại tất cả\"");
  }
  clearTimers(job);
  STATE.job = null;
  ctx.reason = reason;
  // Tắt chữ chạy vừa phát: người chơi không thấy "bảo trì sau N phút" khi lịch đã huỷ.
  let disabled = null;
  if (job.announcement_id) {
    try {
      const r = await announcements.disable({
        admin: ctx.admin, ip: ctx.ip, params: [job.announcement_id], body: { reason },
      });
      disabled = r.audit.id;
    } catch (e) { disabled = null; }
  }
  const a = await audit(ctx, "maintenance_cancel", { phase: "scheduled", notice: job.notice, minutes: job.minutes },
    { phase: "none", announcement_disabled: disabled });
  return { job: null, audit: a };
}

// POST /api/maintenance/reopen {reason} — (c) mọi server về 'open' (setStatus có sẵn: audit + NOTIFY).
async function reopen(ctx) {
  const b = ctx.body || {};
  const reason = bodyText(b, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");
  const job = STATE.job;
  if (job) clearTimers(job);
  STATE.job = null;
  ctx.reason = reason;
  const changed = [];
  const { rows } = await pool.query("SELECT id, name, status FROM servers ORDER BY id");
  for (const r of rows) {
    if (r.status === "open") continue;
    const out = await servers.setStatus({
      admin: ctx.admin, ip: ctx.ip, params: [Number(r.id)],
      body: { status: "open", reason },
    });
    changed.push({ id: Number(r.id), from: r.status, audit_id: out.audit.id });
  }
  let disabled = null;
  if (job && job.announcement_id) {
    try {
      const r = await announcements.disable({ admin: ctx.admin, ip: ctx.ip, params: [job.announcement_id], body: { reason } });
      disabled = r.audit.id;
    } catch (e) { disabled = null; }
  }
  const a = await audit(ctx, "maintenance_reopen", { phase: job ? job.phase : "none", servers: changed },
    { phase: "open", servers_changed: changed.length, announcement_disabled: disabled });
  return { job: null, servers: changed, audit: a };
}

module.exports = { overview, start, cancel, reopen, defaultNotice, STATE };
