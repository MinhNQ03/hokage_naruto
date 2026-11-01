#!/usr/bin/env node
// T12n — TỰ XOÁ VĨNH VIỄN tài khoản đã xoá mềm quá hạn (hằng ngày, sau bản sao lưu).
//
// Luật (người dùng chốt ở J39): xoá mềm giữ 30 ngày để khôi phục; HẾT 30 NGÀY thì TỰ XOÁ VĨNH VIỄN,
// không chờ owner bấm tay. Owner vẫn có nút "Xoá vĩnh viễn" sớm trên trang Tài khoản.
//
// KHÔNG có đường xoá thứ hai: mỗi tài khoản đi qua `hardDeleteAccount()` của work/admin/api/accounts.js
// — đúng lõi mà nút "Xoá vĩnh viễn" của J38 dùng (DELETE accounts + kiểm 0 dòng ở MỌI bảng tham chiếu,
// trong MỘT transaction). Ở đây chỉ khác người gọi: actor='system', không cần gõ lại tên, và mốc cắt
// `deleted_at < now() - <days> ngày` được truyền vào lõi để lần kiểm lại trong transaction cũng đúng.
//
// Mỗi tài khoản bị xoá ghi MỘT dòng admin_audit_log: actor='system', action='account_hard_delete',
// reason='tự xoá sau 30 ngày' (migration 010 nới admin_id để không phải tạo tài khoản quản trị giả).
//
// Idempotent: chạy lại lần hai không còn tài khoản nào đủ điều kiện ⇒ 0 xoá, exit 0. Tài khoản vừa được
// KHÔI PHỤC (deleted_at = NULL) hoặc chưa quá hạn không bao giờ bị xoá.
//
// Chạy tay:
//   node work/admin/purge.js --dry-run          # IN danh sách sẽ xoá, không ghi gì
//   node work/admin/purge.js --json --dry-run   # dạng JSON cho test
//   node work/admin/purge.js                    # xoá thật (trên VPS: qua work/deploy/purge.sh)
//   node work/admin/purge.js --days 30 --json
const { pool, tx } = require("./lib/db");
const { hardDeleteAccount, RESTORE_DAYS } = require("./api/accounts");

const DAY_MS = 86400000;

function usage() {
  console.log("Dùng: node work/admin/purge.js [--dry-run] [--json] [--days N]");
  console.log("  --dry-run  in danh sách tài khoản SẼ bị xoá vĩnh viễn, không xoá gì");
  console.log("  --json     in kết quả dạng JSON (cho test/script)");
  console.log("  --days N   hạn giữ sau khi xoá mềm (mặc định " + RESTORE_DAYS + ")");
}

function parseArgs(argv) {
  const out = { dryRun: false, json: false, days: RESTORE_DAYS };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dry-run") out.dryRun = true;
    else if (a === "--json") out.json = true;
    else if (a === "--days") { out.days = Number(argv[i + 1]); i += 1; }
    else if (a === "-h" || a === "--help") { out.help = true; }
    else throw new Error("tham số lạ: " + a);
  }
  if (!Number.isInteger(out.days) || out.days < 1 || out.days > 3650) {
    throw new Error("--days phải là số nguyên 1..3650");
  }
  return out;
}

function dmy(v) {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (x) => String(x).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
}

(async () => {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error("[purge] " + e.message);
    process.exit(2);
  }
  if (args.help) { usage(); process.exit(0); }

  const reason = "tự xoá sau " + args.days + " ngày";
  let code = 0;
  try {
    // Mốc cắt lấy từ ĐỒNG HỒ CỦA POSTGRES (cùng nguồn với deleted_at), không dùng giờ máy chạy script.
    const meta = await pool.query("SELECT now() - ($1::text || ' days')::interval AS cutoff", [String(args.days)]);
    const cutoff = meta.rows[0].cutoff;
    const { rows } = await pool.query(
      `SELECT id, username, deleted_at
         FROM accounts
        WHERE deleted_at IS NOT NULL AND deleted_at < $1
        ORDER BY deleted_at, id`, [cutoff]);
    const plan = rows.map((r) => ({
      id: Number(r.id),
      username: r.username,
      deleted_at: r.deleted_at,
      purge_at: new Date(new Date(r.deleted_at).getTime() + args.days * DAY_MS),
    }));

    if (args.dryRun) {
      if (args.json) {
        console.log(JSON.stringify({
          dry_run: true, days: args.days, cutoff, reason, will_delete: plan, total: plan.length,
        }, null, 2));
      } else {
        console.log("[purge] (dry-run) mốc: deleted_at < " + dmy(cutoff) + " (quá " + args.days + " ngày)");
        for (const p of plan) {
          console.log("  #" + p.id + " " + p.username + " — xoá mềm " + dmy(p.deleted_at) +
            ", tự xoá vĩnh viễn " + dmy(p.purge_at));
        }
        console.log("[purge] TỔNG: " + plan.length + " tài khoản SẼ bị xoá vĩnh viễn (dry-run, KHÔNG xoá gì)");
      }
      return;
    }

    const deleted = [];
    const skipped = [];
    const failed = [];
    for (const p of plan) {
      try {
        const out = await tx((client) => hardDeleteAccount(client, {
          id: p.id, reason, actor: "system", adminId: null, ip: null, expiredBefore: cutoff,
        }));
        deleted.push({
          id: p.id, username: p.username, deleted_at: p.deleted_at, purge_at: p.purge_at,
          character_ids: out.character_ids, audit_id: out.audit.id, leftovers: out.leftovers,
        });
        if (!args.json) {
          console.log("[purge] đã xoá vĩnh viễn #" + p.id + " " + p.username +
            " (" + out.character_ids.length + " nhân vật, audit #" + out.audit.id + ")");
        }
      } catch (e) {
        // 404/409 = dòng đã bị owner xoá tay hoặc vừa được khôi phục giữa lúc chạy ⇒ bỏ qua, KHÔNG lỗi.
        const rec = { id: p.id, username: p.username, why: e.message, status: e.status || null };
        if (e.status === 404 || e.status === 409) skipped.push(rec);
        else failed.push(rec);
      }
    }

    if (args.json) {
      console.log(JSON.stringify({
        dry_run: false, days: args.days, cutoff, reason,
        planned: plan.length, deleted, skipped, failed,
      }, null, 2));
    } else {
      for (const s of skipped) console.log("[purge] bỏ qua #" + s.id + " " + s.username + ": " + s.why);
      for (const f of failed) console.error("[purge] LỖI #" + f.id + " " + f.username + ": " + f.why);
      console.log("[purge] TỔNG: " + deleted.length + " xoá vĩnh viễn, " + skipped.length +
        " bỏ qua, " + failed.length + " lỗi (hạn " + args.days + " ngày)");
    }
    if (failed.length) code = 1;
  } catch (e) {
    console.error("[purge] LỖI: " + e.message);
    code = 1;
  } finally {
    try { await pool.end(); } catch (e) { /* đã đóng */ }
  }
  process.exit(code);
})();
