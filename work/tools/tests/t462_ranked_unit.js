// J462 — Đấu Hạng: luật thuần (bậc, Elo, sàn) + chốt mùa/phát thư (DB + thư giả lập, không cần mock).
// Chạy: node work/tools/tests/t462_ranked_unit.js
process.env.MOCK_TEST = "1";
const path = require("path");
const SRV = path.join(__dirname, "../../server");
const TUNE = require(SRV + "/tunables");
const tv = { "ranked.season_start": 20261201, "ranked.season_days": 14 };
const realGet = TUNE.get;
TUNE.get = (k) => (k in tv ? tv[k] : realGet(k));
const dbcfg = require(SRV + "/db/config");
let stored = null;
dbcfg.pool = { query: async (q, args) => { if (/^SELECT/.test(q)) return { rows: stored ? [{ data: JSON.parse(stored) }] : [] }; stored = args[1]; return { rows: [] }; } };
const mail = require(SRV + "/mail_store");
const sent = [];
mail.sendSystem = async (pid, m) => { sent.push({ pid, m }); return 1; };
const R = require(SRV + "/ranked");
let pass = 0, fail = 0;
const ck = (c, n, d) => { (c ? pass++ : fail++); console.log((c ? "PASS " : "FAIL ") + n + (d !== undefined ? " — " + d : "")); };
const ms = (y, m, d) => new Date(y, m - 1, d).getTime();

(async () => {
  // Bậc + mốc
  ck(R.tierLabel(0) === "Hạ Nhẫn III" && R.tierLabel(149) === "Hạ Nhẫn I" && R.tierLabel(150) === "Trung Nhẫn III", "bậc quanh 150");
  ck(R.tierLabel(1799) === "Kage I" && R.tierLabel(1800) === "Truyền Thuyết" && R.tierLabel(5000) === "Truyền Thuyết", "Truyền Thuyết không chia bậc nhỏ");
  ck(R.nextMark(0) === 50 && R.nextMark(1625) === 1800 && R.nextMark(1800) === null, "mốc kế tiếp");
  ck(R.floorOf(900) === 825 && R.floorOf(100) === 0, "sàn bảo vệ theo bậc cao nhất");
  // Elo
  ck(R.winGain(500, 500) === 24 && R.winGain(500, 1500) === 40 && R.winGain(1500, 0) === 8, "thắng: 24 cân sức, trần 40, sàn 8");
  ck(R.lossCost(100, 100) === Math.round(24 * 0.4) && R.lossCost(2000, 2000) === 24, "thua: hệ số theo bậc (Hạ 0.4, TT 1.0)");
  ck(R.streakBonus(0) === 0 && R.streakBonus(1) === 4 && R.streakBonus(9) === 12, "thưởng chuỗi trần 12");
  ck(R.banCount(7, 2) === 2 && R.banCount(6, 2) === 1 && R.banCount(5, 2) === 0 && R.banCount(3, 2) === 0, "cấm chỉ khi bên bị cấm còn ≥5");
  ck(R.bountyOf({ streak: 4 }) === 0 && R.bountyOf({ streak: 5 }) === 20 && R.bountyOf({ streak: 15 }) === 40, "truy nã: từ chuỗi 5, 4/chuỗi, trần 40");
  // Trôi dương: 60% thắng cân sức ở Thượng Nhẫn ⇒ RP kỳ vọng dương
  const ev = 0.6 * 24 - 0.4 * R.lossCost(600, 600);
  ck(ev > 5, "kỳ vọng 60% thắng ở Thượng Nhẫn dương", ev.toFixed(1));
  ck(Math.round(R.powerAt(0)) === 4000 && Math.round(R.powerAt(1800)) === 900000 && R.powerAt(9999) === 1800000, "lực Ảnh Phân Thân: 4k → 900k, trần 2·p1");
  // Mùa
  ck(R.seasonAt(ms(2026, 11, 30)) === 0 && R.seasonAt(ms(2026, 12, 1)) === 1 && R.seasonAt(ms(2026, 12, 15)) === 2, "số mùa theo mốc 01/12, 14 ngày");

  // Chốt mùa: bảng mùa 1 có 4 người
  await R.ensureLoaded();
  const b = R.board();
  b.season = 1;
  b.entries = {
    11: { pid: 11, sid: 1, rp: 2100, peak: 2100, w: 50, claimed: [1, 2, 3, 4, 5] },
    22: { pid: 22, sid: 2, rp: 1500, peak: 1700, w: 40, claimed: [1] },
    33: { pid: 33, sid: 1, rp: 1300, peak: 1300, w: 30, claimed: [] },
    44: { pid: 44, sid: 3, rp: 20, peak: 20, w: 3, l: 2, claimed: [] },
    55: { pid: 55, sid: 1, rp: 1900, peak: 1900, w: 2, l: 0, claimed: [] },   // treo: 2 trận, RP cao
  };
  R.rollover(ms(2026, 12, 15) + 60000);
  ck(b.season === 2 && b.payout && b.payout.season === 1 && b.payout.queue.join() === "11,55,22,33,44" && b.payout.top.join() === "11,22,33", "sang mùa 2: xếp hàng phát quà mùa 1");
  ck(b.entries[11].rp === 825 && b.entries[22].rp === 750 && b.entries[44].rp === 10 && b.entries[11].claimed.join() === "1,2,3" && b.entries[44].claimed.length === 0, "reset mềm: min(825, ½); bậc mang sang coi như đã nhận", b.entries[11].claimed.join());
  R.rollover(ms(2026, 12, 15) + 120000);
  ck(b.payout.queue.length === 5, "gọi lại cùng mùa không chốt lần hai");
  await R.payout();
  ck(sent.length === 4 && !b.payout && !sent.some((x) => x.pid === 55), "phát 4 thư, người treo (<5 trận) không có thư, xoá hàng", sent.length);
  const kc = (pid) => sent.filter((x) => x.pid === pid).reduce((s, x) => s + x.m.attachments.filter((a) => a.type === 4).reduce((q, a) => q + a.amount, 0), 0);
  ck(kc(11) === 12000 + 10000, "top 1 Truyền Thuyết: 12k mùa + 10k top (quà bậc đã nhận đủ)", kc(11));
  ck(kc(22) === 8000 + 2000 + 3000 + 5000 + 7000, "top 2 (đỉnh Kage, nay 1500): quà mùa theo ĐỈNH + quà bậc chưa nhận 2,3,4 + top2", kc(22));
  ck(kc(33) === 8000 + 1000 + 2000 + 3000 + 5000 + 5000, "top 3 Kage: đủ quà bậc chưa nhận + top3", kc(33));
  ck(kc(44) === 500 && sent.every((x) => /^ranked_s1$/.test(x.m.params.kind)), "Hạ Nhẫn 500 KC; kind thư ranked_s1 (chống trùng)", kc(44));
  // Lưu bền: hàng phát quà sống qua restart (ghi DB trước khi phát)
  ck(stored && JSON.parse(stored).season === 2, "bảng đã ghi DB sau chốt");
  // Mùa không lùi
  R.rollover(ms(2026, 12, 2));
  ck(b.season === 2, "mốc lùi (admin đổi ngày) không đưa mùa lùi lại");
  // Top cần ≥ Kage: top 1 chỉ có 1000 RP ⇒ không nhận quà top
  const fake = { season: 9, top: [7], queue: [7], snap: {} };
  const items = R.seasonItems(fake, 7, { rp: 1000, peak: 1000, claimed: [1, 2, 3], n: 9 });
  ck(items.filter((a) => a.type === 4).reduce((s, a) => s + a.amount, 0) === 5000, "top 1 dưới Kage không nhận quà top", JSON.stringify(items));

  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL ngoại lệ " + e.stack); process.exit(1); });
