#!/usr/bin/env node
// BÙ THƯ TOP LSV 7v7 theo NGÀY (J311). Gửi thư thưởng hạng ngày --day cho người thật hạng 1..200 (mọi dải
// cấp): Duel Coin = cross_arena.bonusPoint7(hạng) (bảng gốc/giờ × bonus_rate; admin cross_7v7 ưu tiên).
// Hạng = ảnh chụp của ngày đó (data().snap["7v7"][day]) nếu có, không thì hạng HIỆN TẠI.
// Thư dùng ĐÚNG kind "cross_7v7_"+day của thư thường ⇒ mail_store ON CONFLICT: không bao giờ trùng, chạy lại
// an toàn, và thư thường tới sau cũng bị chặn. Mặc định CHỈ IN; --apply mới ghi.
// PHẢI TẮT server game trước:
//   systemctl stop ninja-game
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/send_cs7_topmail.js --day 2026-11-17'
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/send_cs7_topmail.js --day 2026-11-17 --apply'
//   systemctl start ninja-game
// Tuỳ chọn: --port 8899 (kiểm server đã tắt)
const path = require("path");
const net = require("net");
const ROOT = path.join(__dirname, "..");

function portOpen(port) {
  return new Promise((res) => {
    const s = net.connect({ host: "127.0.0.1", port: Number(port) }, () => { s.destroy(); res(true); });
    s.on("error", () => res(false));
    s.setTimeout(1500, () => { s.destroy(); res(false); });
  });
}

// opt: { day, apply } — trả { day, rows, total, applied }.
async function run(opt) {
  const CA = require(path.join(ROOT, "server/cross_arena"));
  const RR = require(path.join(ROOT, "server/rank_rewards"));
  const MAIL = require(path.join(ROOT, "server/mail_store"));
  const { pool } = require(path.join(ROOT, "server/db/config"));
  const day = String(opt.day || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("--day phải là YYYY-MM-DD");
  await RR.load(true).catch(() => null);
  await CA.ensureLoaded();
  const d = CA.data();
  const snap = ((d.snap || {})["7v7"] || {})[day];
  const rankOf = new Map();                       // pid -> hạng tốt nhất
  if (snap) {
    for (const [pid, r] of Object.entries(snap)) rankOf.set(Number(pid), Number(r));
  } else {
    for (const b of Object.values((d.boards || {})["7v7"] || {})) {
      for (const [r, pid] of Object.entries((b && b.byRank) || {})) {
        const rank = Number(r), id = Number(pid);
        if (id > 0 && (!rankOf.has(id) || rank < rankOf.get(id))) rankOf.set(id, rank);
      }
    }
  }
  const ids = Array.from(rankOf.keys());
  const real = new Map();                         // chỉ NGƯỜI THẬT (NPC không có dòng characters)
  if (ids.length) {
    const q = await pool.query("SELECT id, coalesce(name, '') AS name FROM characters WHERE id = ANY($1::bigint[])", [ids]);
    for (const x of q.rows) real.set(Number(x.id), x.name);
  }
  const rows = [];
  for (const [pid, rank] of rankOf) {
    if (!real.has(pid) || !(rank >= 1 && rank <= 200)) continue;
    const amount = CA.bonusPoint7(rank);
    if (amount > 0) rows.push({ pid, name: real.get(pid), rank, amount });
  }
  rows.sort((a, b) => a.rank - b.rank);
  let total = 0, applied = 0;
  for (const r of rows) {
    r.source = snap ? "ảnh chụp" : "hạng hiện tại";
    if (!opt.apply) { total += r.amount; continue; }
    const id = await MAIL.sendSystem(r.pid, {
      message_type: CA.KINDS["7v7"].mailType, box_id: 0, attachments: [],
      params: { rank: r.rank, kind: "cross_7v7_" + day, bonus_point: r.amount },
      title: "", body: "", send_name: "Hệ thống", source: "cross_7v7",
    });
    if (!id) { r.skip = "đã có thư " + day; continue; }
    total += r.amount; applied += 1;
  }
  return { day, rows, total, applied, snap: !!snap };
}

module.exports = { run };

if (require.main === module) {
  const A = process.argv.slice(2), opt = {};
  for (let i = 0; i < A.length; i++) if (A[i].startsWith("--")) opt[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith("--") ? A[++i] : true;
  if (!opt.day) { console.error("Cần --day YYYY-MM-DD"); process.exit(2); }
  (async () => {
    if (await portOpen(opt.port || process.env.MOCK_PORT || 8899)) {
      console.error("Server game ĐANG CHẠY (cổng " + (opt.port || 8899) + ") — tắt trước: systemctl stop ninja-game");
      process.exit(3);
    }
    const r = await run({ day: opt.day, apply: opt.apply === true });
    for (const x of r.rows) console.log(`  hạng ${x.rank} pid ${x.pid} ${x.name} (${x.source}) ⇒ +${x.amount} Duel Coin${x.skip ? " (" + x.skip + ")" : ""}`);
    console.log(`${r.rows.length} người · ngày ${r.day} · tổng ${r.total} · ${opt.apply ? "ĐÃ GỬI " + r.applied + " thư" : "CHỈ IN (thêm --apply để gửi)"}`);
    process.exit(0);
  })().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
}
