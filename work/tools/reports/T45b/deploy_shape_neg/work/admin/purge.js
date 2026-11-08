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

// ---------------------------------------------------------------------------- J71 #147: ledger phình
// Ledger ghi MỌI thay đổi của mọi lệnh (T5b) nên lớn dần mãi; bảng tra Lịch sử chỉ cần cửa sổ gần.
// Luật (người dùng chốt ở J71):
//   · source='player', kind là EXP/CẤP (không phải tiền/vật phẩm) → giữ 14 ngày;
//   · source='player', còn lại (tiền, vật phẩm, ninja...)            → giữ 90 ngày;
//   · error_log                                                      → giữ 30 ngày.
// KHÔNG BAO GIỜ xoá source='admin' (dấu vết GM sửa tiền/đồ) và KHÔNG BAO GIỜ đụng admin_audit_log.
// Ngày giữ là HẰNG SỐ ở đây, đè được bằng biến môi trường (test dùng để không phải chờ 14 ngày).
function envInt(name, def) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 ? Math.trunc(v) : def;
}
const LEDGER_EXP_DAYS = envInt("LEDGER_EXP_DAYS", 14);
const LEDGER_MONEY_DAYS = envInt("LEDGER_MONEY_DAYS", 90);
const ERROR_LOG_DAYS = envInt("ERROR_LOG_DAYS", 30);
const PURGE_BATCH = Math.max(1, envInt("LEDGER_PURGE_BATCH", 5000));       // 5000 dòng/lô
const PURGE_SLEEP_MS = envInt("LEDGER_PURGE_SLEEP_MS", 100);               // nghỉ ngắn giữa các lô

// Đúng tên `kind` do work/server/db/persist.js ghi (ledgerSnap/diff): LEDGER_ATTR + hero_lv/hero_exp.
// Chỉ nhóm exp/cấp — tiền (gold/stone/sp), điểm, và mọi loại vật phẩm đi đường "giữ 90 ngày".
const EXP_KINDS = ["hero_exp", "hero_lv", "team_exp", "team_lv", "vip_exp", "vip_lv"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Xoá theo LÔ, mỗi lô một câu DELETE riêng (autocommit) ⇒ không giữ khoá lâu, không nghẽn người chơi
// đang ghi ledger. Trả số dòng đã xoá của từng nhóm.
async function cleanup(opts) {
  const o = Object.assign({
    expDays: LEDGER_EXP_DAYS, moneyDays: LEDGER_MONEY_DAYS, errorDays: ERROR_LOG_DAYS,
    batch: PURGE_BATCH, sleepMs: PURGE_SLEEP_MS, dryRun: false, log: () => {},
  }, opts || {});
  // Mốc cắt lấy từ ĐỒNG HỒ POSTGRES (cùng nguồn với ts do DEFAULT now() ghi), không dùng giờ máy.
  const q = await pool.query(
    `SELECT now() - ($1::text || ' days')::interval AS exp_cut,
            now() - ($2::text || ' days')::interval AS money_cut,
            now() - ($3::text || ' days')::interval AS err_cut`,
    [String(o.expDays), String(o.moneyDays), String(o.errorDays)]);
  const { exp_cut: expCut, money_cut: moneyCut, err_cut: errCut } = q.rows[0];
  const out = {
    exp_cut: expCut, money_cut: moneyCut, err_cut: errCut,
    exp_deleted: 0, money_deleted: 0, error_deleted: 0,
    batches: 0,
  };
  const jobs = [
    {
      key: "exp_deleted", args: [EXP_KINDS, expCut],
      del: "DELETE FROM ledger WHERE id IN (SELECT id FROM ledger WHERE source = 'player' AND kind = ANY($1::text[]) AND ts < $2 ORDER BY ts LIMIT $3)",
      count: "SELECT count(*)::int AS n FROM ledger WHERE source = 'player' AND kind = ANY($1::text[]) AND ts < $2",
    },
    {
      key: "money_deleted", args: [EXP_KINDS, moneyCut],
      del: "DELETE FROM ledger WHERE id IN (SELECT id FROM ledger WHERE source = 'player' AND NOT (kind = ANY($1::text[])) AND ts < $2 ORDER BY ts LIMIT $3)",
      count: "SELECT count(*)::int AS n FROM ledger WHERE source = 'player' AND NOT (kind = ANY($1::text[])) AND ts < $2",
    },
    {
      key: "error_deleted", args: [errCut],
      del: "DELETE FROM error_log WHERE id IN (SELECT id FROM error_log WHERE ts < $1 ORDER BY ts LIMIT $2)",
      count: "SELECT count(*)::int AS n FROM error_log WHERE ts < $1",
    },
  ];
  for (const job of jobs) {
    if (o.dryRun) {
      // --dry-run: CHỈ ĐẾM, không xoá gì.
      const c = await pool.query(job.count, job.args);
      out[job.key] = Number(c.rows[0].n) || 0;
      continue;
    }
    for (;;) {
      const args = job.args.concat([o.batch]);
      const { rowCount } = await pool.query(job.del, args);
      out.batches += 1;
      out[job.key] += rowCount;
      if (rowCount) {
        o.log("[purge] " + job.key.replace("_deleted", "") + ": -" + rowCount +
          " dòng/lô (tổng " + out[job.key] + ")");
      }
      // Lô chưa đầy = đã hết dòng đủ điều kiện.
      if (rowCount < o.batch) break;
      if (o.sleepMs) await sleep(o.sleepMs);
    }
  }
  return out;
}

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

async function main(argv) {
  let args;
  try {
    args = parseArgs(argv);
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

    // J71 #147: dọn ledger/error_log chạy Ở MỌI lượt (kể cả --dry-run, khi đó chỉ đếm) — cùng nhịp
    // 04:00 với tự xoá tài khoản, nên một timer lo cả hai việc.
    const cleanupLog = args.json ? () => {} : (m) => console.log(m);
    const tidy = await cleanup({ dryRun: args.dryRun, log: cleanupLog });
    if (args.dryRun) {
      if (args.json) {
        console.log(JSON.stringify({
          dry_run: true, days: args.days, cutoff, reason, will_delete: plan, total: plan.length,
          ledger: tidy,
        }, null, 2));
      } else {
        console.log("[purge] (dry-run) mốc: deleted_at < " + dmy(cutoff) + " (quá " + args.days + " ngày)");
        for (const p of plan) {
          console.log("  #" + p.id + " " + p.username + " — xoá mềm " + dmy(p.deleted_at) +
            ", tự xoá vĩnh viễn " + dmy(p.purge_at));
        }
        console.log("[purge] dọn bảng (sẽ xoá): ledger exp " + tidy.exp_deleted + " dòng (cũ hơn " +
          LEDGER_EXP_DAYS + " ngày), ledger còn lại " + tidy.money_deleted + " dòng (cũ hơn " +
          LEDGER_MONEY_DAYS + " ngày), error_log " + tidy.error_deleted + " dòng (cũ hơn " + ERROR_LOG_DAYS + " ngày)");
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
        planned: plan.length, deleted, skipped, failed, ledger: tidy,
      }, null, 2));
    } else {
      for (const s of skipped) console.log("[purge] bỏ qua #" + s.id + " " + s.username + ": " + s.why);
      for (const f of failed) console.error("[purge] LỖI #" + f.id + " " + f.username + ": " + f.why);
      console.log("[purge] dọn bảng: ledger exp -" + tidy.exp_deleted + " dòng, ledger còn lại -" +
        tidy.money_deleted + " dòng, error_log -" + tidy.error_deleted + " dòng");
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
}

if (require.main === module) main(process.argv.slice(2));

module.exports = {
  cleanup, main, EXP_KINDS,
  LEDGER_EXP_DAYS, LEDGER_MONEY_DAYS, ERROR_LOG_DAYS, PURGE_BATCH, PURGE_SLEEP_MS,
};
