// Bộ đếm "số lần trong ngày" của các lệnh TRẢ PHÍ (làm mới nhiệm vụ bằng vàng, mua lượt loa thế giới).
// Trước đây mỗi file handler tự giữ một bản (zzz_charges.bumpDay dùng `new Date().toDateString()`, tức
// nửa đêm máy) nên cùng một ngày có hai mốc reset khác nhau và handler mới dễ quên reset.
//
// Nay: MỘT khoá `S.misc.chargesCounters` (kiểu "progress" trong live_state.MISC_KINDS) và MỘT mốc reset
// (side_effects.resetDayCounters, chạy trong resetIfDue — 05:00 như `DailyGet 5点刷新`). Ai cần bộ đếm thì
// gọi counters(): nó tự lo việc reset theo ngày trước khi trả số.
const S = require("./state");
const SIDE = require("./side_effects");

const NOW = () => Math.floor(Date.now() / 1000);

function counters() {
  SIDE.resetIfDue(S.getState(), NOW());
  return S.miscGet("chargesCounters", () => ({ taskGold: 0, chat: 0 }));
}

module.exports = { counters };
