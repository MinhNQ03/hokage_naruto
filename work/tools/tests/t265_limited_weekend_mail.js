// T265 — quà ngày CUỐI KỲ (Chủ nhật → 00:00 thứ Hai) của Đấu Trường Giới Hạn không được mất.
// Gốc lỗi: dailyMail tra hạng ở bảng kỳ MỚI (trống) ⇒ rank 0 ⇒ "rank_reward_unknown", và bag() sang ngày mới xoá fights.
process.env.MOCK_TEST = "1";
const path = require("path");
const SRV = path.join(__dirname, "../../server");
const LA = require(SRV + "/limited_arena");
const mail = require(SRV + "/mail_store");
const sent = [];
mail.sendSystem = async (pid, m) => { sent.push({ pid, m }); };
mail.refresh = async () => {};
let pass = 0, fail = 0;
const ck = (c, n) => { (c ? pass++ : fail++); console.log((c ? "PASS " : "FAIL ") + n); };
(async () => {
  const now = Date.now();
  const d = new Date(now); const dow = (d.getDay() + 6) % 7;                 // 0 = thứ Hai
  const sun = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow - 1, 12);   // Chủ nhật tuần trước
  const prevDay = LA.dayKey(sun.getTime()), prevRev = LA.revision(sun.getTime());
  ck(prevRev !== LA.revision(now), "Chủ nhật tuần trước thuộc kỳ khác kỳ hiện tại");
  // bảng kỳ cũ có người chơi 77 hạng 1, rồi rollover sang kỳ mới
  const l0 = LA.ladder(1); l0.revision = prevRev; l0.byRank = { 1: { pid: 77 } };
  const l1 = LA.ladder(1); ck(l1.revision === LA.revision(now) && !LA.rankOf(l1, 77), "bảng kỳ mới trống");
  const mk = (extra) => ({ server_id: 1, player: { id: 77 }, misc: { limitedArena: Object.assign({ day: prevDay, mailDay: prevDay, fights: 5, revision: prevRev, rank: 0 }, extra) } });
  // A: due chạy trước khi mở màn hình
  let st = mk({}); let r = await LA.dailyMail(st, Math.floor(now / 1000));
  ck(r && r.rank === 1 && sent.length === 1, "A: nhận thư hạng 1 của kỳ cũ (rank=" + (r && r.rank) + ")");
  // B: người chơi mở màn hình trước (pend), b.day đã đổi, fights = 0
  sent.length = 0; st = mk({ day: LA.dayKey(now), fights: 0, pend: { day: prevDay, rev: prevRev, rank: 1 } });
  r = await LA.dailyMail(st, Math.floor(now / 1000));
  ck(r && r.rank === 1 && sent.length === 1, "B: mở màn hình trước 00:00 vẫn có thư");
  // C: <3 trận ⇒ không thư; gọi lại không gửi lần hai
  sent.length = 0; st = mk({ fights: 2 }); r = await LA.dailyMail(st, Math.floor(now / 1000));
  ck(!r && !sent.length, "C: <3 trận không có thư");
  st = mk({}); await LA.dailyMail(st, Math.floor(now / 1000)); sent.length = 0; r = await LA.dailyMail(st, Math.floor(now / 1000));
  ck(!r && !sent.length, "D: không gửi lại lần hai");
  console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL lỗi: " + e.stack); process.exit(1); });
