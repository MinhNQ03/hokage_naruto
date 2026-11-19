#!/usr/bin/env node
// BÙ THƯ HẠNG LSV 1v1 (J340, người dùng chốt 19/11): thư 1v1 20:00 đang trao nhầm Chìa bạc + Xu Kage;
// nay thư đúng = CHỈ Hoa Hồng (item 10120) theo hạng + dải cấp. Script gửi 1 thư "Bù thưởng hạng" cho
// người thật trong ẢNH CHỤP hạng 1v1 của ngày --day (mặc định 2026-11-19 = ngày xảy ra lỗi).
// Số Hoa Hồng lấy từ ĐÚNG hàm thư dùng: cross_arena.mailJob("1v1", hạng, dải cấp) ⇒ không thể lệch.
// KHÔNG thu hồi Chìa bạc / Xu đã nhận. Chạy lại an toàn: params.kind "cross_1v1_comp_<day>" đã chống
// trùng ở DB (mail_kind_uniq) + ghi dấu đã bù vào server_state (name cs1RoseComp) ⇒ lần 2 gửi 0 thư.
// Mặc định CHỈ IN; --apply mới ghi. Ảnh chụp phải còn (server giữ 3 kỳ gần nhất) — thiếu thì báo rõ.
// PHẢI TẮT server game trước:
//   systemctl stop ninja-game
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/send_cs1_rose_comp.js'
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/send_cs1_rose_comp.js --apply'
//   systemctl start ninja-game
// Tuỳ chọn: --day 2026-11-19, --port 8899 (kiểm server đã tắt)
const path = require("path");
const net = require("net");
const ROOT = path.join(__dirname, "..");
const DAY_DEFAULT = "2026-11-19";
const STATE_ID = 0;
const STATE_NAME = "cs1RoseComp";

function portOpen(port) {
  return new Promise((res) => {
    const s = net.connect({ host: "127.0.0.1", port: Number(port) }, () => { s.destroy(); res(true); });
    s.on("error", () => res(false));
    s.setTimeout(1500, () => { s.destroy(); res(false); });
  });
}

async function readMarker(pool) {
  const q = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [STATE_ID, STATE_NAME]);
  const d = (q.rows[0] && q.rows[0].data) || {};
  return d && typeof d === "object" ? d : {};
}

// day: "19/11" cho tiêu đề; pids: { "<pid>": số Hoa Hồng đã gửi }
async function writeMarker(pool, day, pids) {
  const cur = await readMarker(pool);
  cur[day] = { at: new Date().toISOString(), pids };
  await pool.query(
    "INSERT INTO server_state (server_id, name, data) VALUES ($1, $2, $3::jsonb) "
    + "ON CONFLICT (server_id, name) DO UPDATE SET data = $3::jsonb, updated_at = now()",
    [STATE_ID, STATE_NAME, JSON.stringify(cur)]
  );
}

// opt: { day, apply } — trả { day, rows, total, applied, tried }.
// ĐỘC LẬP với code J340 (chạy được cả trên server CHƯA deploy J340): số Hoa Hồng tính thẳng từ
// ConfigData — dòng cs_arena_rank_box đúng dải cấp + hạng ⇒ box_id ⇒ dòng box_drop item 10120 (rương
// 81951.. = 89/55/34/21/13/8/5/3/2), y hệt cross_arena.mailJob("1v1") của J340 khi không có ghi đè admin.
const FLOWER_ID = 10120;
function rosesFor(CONF, level, rank) {
  const r = Number(rank) || 0;
  const row = (CONF.cs_arena_rank_box || []).find((b) => Number(b.level) === Number(level) && Number(b.box_id)
    && r >= Number(b.rank_start) && r <= Number(b.rank_end));
  if (!row) return 0;
  const f = (CONF.box_drop || []).find((x) => Number(x.box_id) === Number(row.box_id) && Number(x.type) === 1 && Number(x.item_id) === FLOWER_ID);
  return f ? Number(f.amount) || 0 : 0;
}
async function run(opt) {
  const CA = require(path.join(ROOT, "server/cross_arena"));
  const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
  const MAIL = require(path.join(ROOT, "server/mail_store"));
  const { pool } = require(path.join(ROOT, "server/db/config"));
  const day = String(opt.day || DAY_DEFAULT);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("--day phải là YYYY-MM-DD");
  await CA.ensureLoaded();
  const d = CA.data();
  const snap = ((d.snap || {})["1v1"] || {})[day];
  if (!snap) {
    const have = Object.keys((d.snap || {})["1v1"] || {}).sort().join(", ") || "không có ngày nào";
    throw new Error("Chưa có ảnh chụp hạng 1v1 ngày " + day + " (đang giữ: " + have + ") — không gửi gì.");
  }
  const rankOf = new Map();
  for (const [pid, r] of Object.entries(snap)) {
    const id = Number(pid), rank = Number(r);
    if (id > 0 && rank >= 1 && (!rankOf.has(id) || rank < rankOf.get(id))) rankOf.set(id, rank);
  }
  const ids = Array.from(rankOf.keys());
  const real = new Map();                          // chỉ NGƯỜI THẬT (NPC không có dòng characters)
  if (ids.length) {
    const q = await pool.query("SELECT id, coalesce(name, '') AS name, coalesce(level, 1) AS level FROM characters WHERE id = ANY($1::bigint[])", [ids]);
    for (const x of q.rows) real.set(Number(x.id), { name: x.name, level: CA.levelOf(Number(x.level)) });
  }
  const marker = await readMarker(pool);
  const done = (marker[day] && marker[day].pids) || {};
  const rows = [];
  for (const [pid, rank] of rankOf) {
    const ch = real.get(pid);
    if (!ch) continue;
    const rose = rosesFor(CONF, ch.level, rank);
    if (!(rose > 0)) continue;
    const job = { items: [{ type: 1, item_id: FLOWER_ID, amount: rose }], bonusPoint: 0 };
    rows.push({ pid, name: ch.name, rank, level: ch.level, amount: rose, job, done: done[pid] !== undefined });
  }
  rows.sort((a, b) => a.rank - b.rank);
  const dm = day.slice(8, 10) + "/" + day.slice(5, 7);
  let total = 0, applied = 0, tried = 0;
  for (const r of rows) {
    if (!opt.apply) { total += r.amount; continue; }
    tried += 1;
    const id = await MAIL.sendSystem(r.pid, {
      message_type: CA.KINDS["1v1"].mailType, box_id: 0, attachments: r.job.items,
      params: { rank: r.rank, kind: "cross_1v1_comp_" + day, bonus_point: r.job.bonusPoint },
      title: "Bù thưởng hạng Liên server 1v1 ngày " + dm + ": hạng " + r.rank, body: "",
      send_name: "Hệ thống", source: "cross_1v1",
    });
    if (!id) { r.skip = "đã có thư bù " + day; continue; }
    total += r.amount; applied += 1;
    done[r.pid] = r.amount;
  }
  if (opt.apply && applied > 0) await writeMarker(pool, day, done);
  return { day, rows, total, applied, tried };
}

module.exports = { run, DAY_DEFAULT, STATE_NAME };

if (require.main === module) {
  const A = process.argv.slice(2), opt = {};
  for (let i = 0; i < A.length; i++) if (A[i].startsWith("--")) opt[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith("--") ? A[++i] : true;
  if (opt.day && !/^\d{4}-\d{2}-\d{2}$/.test(String(opt.day))) { console.error("Cần --day YYYY-MM-DD"); process.exit(2); }
  (async () => {
    if (await portOpen(opt.port || process.env.MOCK_PORT || 8899)) {
      console.error("Server game ĐANG CHẠY (cổng " + (opt.port || 8899) + ") — tắt trước: systemctl stop ninja-game");
      process.exit(3);
    }
    const r = await run({ day: opt.day, apply: opt.apply === true });
    for (const x of r.rows) console.log(`  hạng ${x.rank} pid ${x.pid} ${x.name} (cấp ${x.level}) ⇒ +${x.amount} Hoa Hồng${x.done ? " (đã bù trước đó)" : ""}${x.skip ? " (" + x.skip + ")" : ""}`);
    console.log(`${r.rows.length} người · ngày ${r.day} · tổng ${r.total} Hoa Hồng · ${opt.apply ? "ĐÃ GỬI " + r.applied + " thư" : "CHỈ IN (thêm --apply để gửi)"}`);
    process.exit(0);
  })().catch((e) => { console.error("LỖI: " + (e && e.message || e)); process.exit(1); });
}
