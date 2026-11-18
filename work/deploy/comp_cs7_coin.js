#!/usr/bin/env node
// BÙ XU LSV 7v7 (người dùng 18/11). Trước J304, server trên VPS chỉ cho nhận xu 7v7 MỘT lần/ngày, mỗi lần
// đúng 1 giờ xu (`receivePoint` cũ: m.pointDay), trong khi luật là tích MỖI GIỜ trong khung 12h–23h
// (dark_arena.js ACCRUE_FROM/TO = 11 giờ/ngày; RuleText CS_ShadowExplain_rule điều 8-10). Mỗi ngày người
// trong top 200 thiếu (11 − 1) = 10 giờ × tốc độ theo hạng (cross_arena.hourRate "7v7": bảng
// cs_arenateam_rank_box hoặc bảng admin 'rankRewards' cross_7v7).
//
// Cách bù: cộng vào Ô XU TÍCH LUỸ của 7v7 (cross_arena data().points[pid].bank, J304) — người chơi bấm
// "Nhận" trong màn LSV 7v7 như bình thường (claimPoint → grantActive type 11 → attr.cs_dark_arena_point).
// KHÔNG gửi xu qua thư: box_drop type 11 của thư là xu Lôi Đài (state.js:826), không phải xu LSV.
// Mỗi người một thư CHỮ báo số bù; thư có params.kind riêng ⇒ chạy lại không bù lần 2 (mail_store
// ON CONFLICT (character_id, kind)).
// Hạng dùng = hạng HIỆN TẠI (server không lưu hạng từng ngày).
//
// PHẢI TẮT server game trước (server giữ bảng hạng trong RAM và ghi đè server_state):
//   systemctl stop ninja-game
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/comp_cs7_coin.js --from 2026-11-12'           # chỉ in
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/comp_cs7_coin.js --from 2026-11-12 --apply'
//   systemctl start ninja-game
// Tuỳ chọn: --to YYYY-MM-DD (mặc định hôm nay, tính CẢ ngày này) · --hours 10 (giờ thiếu mỗi ngày)
//           --tag cs7comp_20261118 (khoá chống bù lặp) · --port 8899 (kiểm server đã tắt)
const path = require("path");
const net = require("net");

const ROOT = path.join(__dirname, "..");
const VN = 7 * 3600;
const dayStart = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000 - VN : NaN;   // 00:00 giờ VN của ngày đó (giây)
};
const todayVN = () => new Date(Date.now() + VN * 1000).toISOString().slice(0, 10);

function portOpen(port) {
  return new Promise((res) => {
    const s = net.connect({ host: "127.0.0.1", port: Number(port) }, () => { s.destroy(); res(true); });
    s.on("error", () => res(false));
    s.setTimeout(1500, () => { s.destroy(); res(false); });
  });
}

// opt: { from, to, hours, tag, apply } — trả { days, rows, total, applied }.
async function run(opt) {
  const CA = require(path.join(ROOT, "server/cross_arena"));
  const DL = require(path.join(ROOT, "server/dark_arena"));
  const RR = require(path.join(ROOT, "server/rank_rewards"));
  const MAIL = require(path.join(ROOT, "server/mail_store"));
  const { pool } = require(path.join(ROOT, "server/db/config"));
  const from = dayStart(opt.from), to = dayStart(opt.to || todayVN());
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) throw new Error("--from/--to phải là YYYY-MM-DD, to ≥ from");
  const days = Math.round((to - from) / 86400) + 1;
  const hours = Number.isFinite(Number(opt.hours)) ? Number(opt.hours) : 10;
  const tag = String(opt.tag || "cs7comp_" + String(opt.to || todayVN()).replace(/-/g, ""));
  await RR.load(true).catch(() => null);         // tốc độ admin sửa (rankRewards cross_7v7) nếu có
  await CA.ensureLoaded();
  const d = CA.data();
  const cand = [];
  for (const [lv, b] of Object.entries(d.boards["7v7"] || {})) {
    for (const [r, pid] of Object.entries((b && b.byRank) || {})) {
      const rank = Number(r);
      if (rank >= 1 && rank <= 200 && Number(pid) > 0) cand.push({ level: Number(lv), rank, pid: Number(pid) });
    }
  }
  // Chỉ NGƯỜI THẬT (đối thủ NPC lấp bảng không có dòng characters).
  const ids = Array.from(new Set(cand.map((c) => c.pid)));
  const real = new Map();
  if (ids.length) {
    const q = await pool.query("SELECT id, coalesce(name, '') AS name FROM characters WHERE id = ANY($1::bigint[])", [ids]);
    for (const x of q.rows) real.set(Number(x.id), x.name);
  }
  const max = DL.maxPoint();
  const rows = [];
  for (const c of cand) {
    if (!real.has(c.pid)) continue;
    const rate = Number(CA.hourRate("7v7", c.rank)) || 0;
    const owe = days * hours * rate;
    if (owe > 0) rows.push(Object.assign({ name: real.get(c.pid), rate, owe }, c));
  }
  rows.sort((a, b) => a.level - b.level || a.rank - b.rank);
  let total = 0, applied = 0;
  for (const r of rows) {
    const rec = (d.points[String(r.pid)] = d.points[String(r.pid)] || { at: 0, bank: 0 });
    r.give = Math.max(0, Math.min(max, (Number(rec.bank) || 0) + r.owe) - (Number(rec.bank) || 0));
    total += r.give;
    if (!opt.apply || !(r.give > 0)) continue;
    const mailId = await MAIL.sendSystem(r.pid, {
      message_type: 3, box_id: 0, attachments: [],
      title: "Bù xu Liên server 7v7",
      body: "Hệ thống bù " + r.give.toLocaleString("vi-VN") + " Xu LSV 7v7 (" + days + " ngày × " + hours +
        " giờ × " + rate0(r.rate) + " xu/giờ, hạng " + r.rank + "). Vào Liên server 7v7 bấm Nhận để lấy xu.",
      params: { kind: tag }, send_name: "Hệ thống", source: "cs7_comp",
    });
    if (!mailId) { r.skip = "đã bù (thư " + tag + " có sẵn)"; total -= r.give; r.give = 0; continue; }
    rec.bank = (Number(rec.bank) || 0) + r.give;
    applied += 1;
  }
  if (opt.apply && applied) await CA.save();
  return { days, hours, tag, rows, total, applied };
}
const rate0 = (n) => Number(n).toLocaleString("vi-VN");

module.exports = { run, dayStart };

if (require.main === module) {
  const A = process.argv.slice(2), opt = {};
  for (let i = 0; i < A.length; i++) if (A[i].startsWith("--")) opt[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith("--") ? A[++i] : true;
  if (!opt.from) { console.error("Cần --from YYYY-MM-DD (ngày LSV 7v7 mở cho người chơi)"); process.exit(2); }
  (async () => {
    if (await portOpen(opt.port || process.env.MOCK_PORT || 8899)) {
      console.error("Server game ĐANG CHẠY (cổng " + (opt.port || 8899) + ") — tắt trước: systemctl stop ninja-game");
      process.exit(3);
    }
    const r = await run({ from: opt.from, to: opt.to, hours: opt.hours, tag: opt.tag, apply: opt.apply === true });
    for (const x of r.rows) console.log(`  dải ${x.level} hạng ${x.rank} pid ${x.pid} ${x.name} · ${x.rate}/giờ ⇒ +${x.give}${x.skip ? " (" + x.skip + ")" : ""}`);
    console.log(`${r.rows.length} người · ${r.days} ngày × ${r.hours} giờ · tổng +${r.total} xu · ${opt.apply ? "ĐÃ GHI " + r.applied + " người (" + r.tag + ")" : "CHỈ IN (thêm --apply để ghi)"}`);
    process.exit(0);
  })().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
}
