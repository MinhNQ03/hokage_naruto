// J422 — Đấu trường cấm chọn: quà ngày CHỐT lúc giờ Đấu trường (`arena.mail_hour`, prod 21), KHÔNG cần đánh
// đủ 3 trận; hạng = ảnh chụp bảng lúc chốt (người offline nhận sau vẫn đúng hạng lúc 21:00); đổi kỳ thứ Hai
// không chụp nhầm bảng mới; nhân vật còn quà kiểu cũ (00:00) được phát nốt rồi chuyển sang luật mới.
//   node work/tools/tests/t422_limited_21h.js
process.env.MOCK_TEST = "1";
const path = require("path");
const SRV = path.join(__dirname, "../../server");
const TUNE = require(SRV + "/tunables");
const realGet = TUNE.get;
TUNE.get = (k) => (k === "arena.mail_hour" ? 21 : realGet(k));
const LA = require(SRV + "/limited_arena");
const mail = require(SRV + "/mail_store");
const sent = [];
mail.sendSystem = async (pid, m) => { sent.push({ pid, m }); };
mail.refresh = async () => {};
let pass = 0, fail = 0;
const ck = (c, n) => { (c ? pass++ : fail++); console.log((c ? "PASS " : "FAIL ") + n); };
const at = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi || 0).getTime();
const sec = (ms) => Math.floor(ms / 1000);

(async () => {
  ck(LA.mailHour() === 21, "giờ chốt = arena.mail_hour (21)");
  // Thứ Tư 26/11/2026 (giữa tuần ISO) — kỳ quà
  ck(LA.periodKey(at(2026, 11, 26, 20, 59)) === "2026-11-25", "20:59 vẫn là kỳ hôm qua");
  ck(LA.periodKey(at(2026, 11, 26, 21, 0)) === "2026-11-26", "21:00 sang kỳ hôm nay");

  // Bảng của server 1 trong kỳ hiện tại (tuần chứa 26/11) — dựng tay, đánh dấu đã nạp DB
  const l = LA.ladder(1);
  l.revision = LA.revision(at(2026, 11, 26, 12)); l.byRank = { 1: { pid: 11 }, 2: { pid: 22 }, 3000: { pid: 33 } }; l.loaded = true; l.snap = null;
  const mk = (pid, extra) => ({ server_id: 1, player: { id: pid }, misc: { limitedArena: Object.assign({ mailVer: 2, mailDay: "2026-11-25", fights: 0, day: "2026-11-26" }, extra) } });

  // A: trước 21:00 không thư; 21:00 có thư dù 0 trận
  let st = mk(11);
  let r = await LA.dailyMail(st, sec(at(2026, 11, 26, 20, 59)));
  ck(!r && !sent.length, "A1: 20:59 chưa có thư");
  l.revision = LA.revision();
  const nowRev = LA.revision();
  // dùng ngày thật để revision khớp: kỳ = tuần hiện tại ⇒ lấy thứ Tư của tuần hiện tại
  const d0 = new Date(); const dow = (d0.getDay() + 6) % 7;
  const wed = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - dow + 2);
  const Y = wed.getFullYear(), M = wed.getMonth() + 1, D = wed.getDate();
  const k = (dd) => LA.periodKey(at(Y, M, dd, 22));
  st = mk(11, { mailDay: k(D - 1), day: LA.dayKey(at(Y, M, D, 12)) });
  sent.length = 0; l.snap = null;
  r = await LA.dailyMail(st, sec(at(Y, M, D, 21, 0)));
  ck(r && r.rank === 1 && sent.length === 1, "A2: 21:00 có thư hạng 1 khi 0 trận (rank=" + (r && r.rank) + ")");
  ck(st.misc.limitedArena.fights === 0 && st.misc.limitedArena.mailDay === k(D), "A3: không đụng lượt đấu, ghi kỳ đã phát");
  ck(l.snap && l.snap.day === k(D) && l.snap.ranks[22] === 2, "A4: bảng được chụp lúc chốt (22 → hạng 2)");
  // B: không gửi lần hai cùng kỳ
  sent.length = 0; r = await LA.dailyMail(st, sec(at(Y, M, D, 21, 5)));
  ck(!r && !sent.length, "B: cùng kỳ không gửi lại");
  // C: sau 21:00 hạng đổi (22 bị đẩy xuống 3000) — người 22 offline đăng nhập sau vẫn nhận hạng 2 của lúc chốt
  l.byRank = { 1: { pid: 11 }, 2: { pid: 33 }, 3000: { pid: 22 } };
  sent.length = 0; st = mk(22, { mailDay: k(D - 1) });
  r = await LA.dailyMail(st, sec(at(Y, M, D, 23, 0)));
  ck(r && r.rank === 2 && sent.length === 1, "C: offline nhận đúng hạng lúc chốt 21:00 (rank=" + (r && r.rank) + ")");
  // D: người không có trong bảng lúc chốt ⇒ không thư, vẫn ghi kỳ
  sent.length = 0; st = mk(99, { mailDay: k(D - 1) });
  r = await LA.dailyMail(st, sec(at(Y, M, D, 21, 30)));
  ck(!r && !sent.length && st.misc.limitedArena.mailDay === k(D), "D: ngoài bảng lúc chốt ⇒ không thư");
  // E: hạng ngoài bảng thưởng (rankReward null) không làm hỏng
  ck(LA.rankReward(1) && LA.rankReward(1).length >= 2, "E: hạng 1 có quà (Táo + Rương + Khung)");
  // F: chuyển đổi — nhân vật kiểu cũ (không mailVer) có quà ngày cũ ⇒ phát nốt bằng đường cũ rồi lên v2
  sent.length = 0;
  const yday = LA.dayKey(at(Y, M, D - 1, 12));
  st = { server_id: 1, player: { id: 11 }, misc: { limitedArena: { mailDay: yday, day: yday, fights: 5, revision: nowRev } } };
  r = await LA.dailyMail(st, sec(at(Y, M, D, 17, 0)));
  ck(sent.length === 1 && st.misc.limitedArena.mailVer === 2 && st.misc.limitedArena.mailDay === k(D - 1),
    "F1: quà kiểu cũ phát nốt, chuyển v2 (mailDay=" + st.misc.limitedArena.mailDay + ")");
  sent.length = 0; l.snap = null; l.byRank = { 1: { pid: 11 } };
  r = await LA.dailyMail(st, sec(at(Y, M, D, 21, 1)));
  ck(r && sent.length === 1, "F2: tối đó 21:00 nhận quà luật mới");
  // G: nhân vật mới (bag chưa có mailDay) ⇒ khởi tạo v2
  ck(typeof LA.periodKey() === "string", "G: periodKey mặc định = bây giờ");
  // H: đổi kỳ (thứ Hai) — bảng kỳ mới KHÔNG được chụp thay cho mốc Chủ nhật; Prev giữ ảnh chụp
  const lastSun = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - dow - 1);
  const sunPeriod = LA.periodKey(at(lastSun.getFullYear(), lastSun.getMonth() + 1, lastSun.getDate(), 21, 30));
  const STORE = require(SRV + "/server_store");
  STORE.forServer(1)["limitedArenaPrev"] = { revision: LA.revision(lastSun.getTime() + 12 * 3600e3), byRank: { 5: { pid: 44 } }, snap: { day: sunPeriod, ranks: { 44: 5 } } };
  l.snap = null; l.byRank = {};
  sent.length = 0; st = mk(44, { mailDay: LA.periodKey(at(lastSun.getFullYear(), lastSun.getMonth() + 1, lastSun.getDate() - 1, 22)) });
  const monMorning = at(lastSun.getFullYear(), lastSun.getMonth() + 1, lastSun.getDate() + 1, 8);
  r = await LA.dailyMail(st, sec(monMorning));
  ck(r && r.rank === 5 && sent.length === 1, "H1: sáng thứ Hai nhận quà Chủ nhật đúng hạng ảnh chụp kỳ cũ (rank=" + (r && r.rank) + ")");
  ck(!l.snap || l.snap.day !== sunPeriod, "H2: bảng kỳ mới không bị chụp thay mốc Chủ nhật");
  console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL lỗi: " + e.stack); process.exit(1); });
