// MỘT chỗ duy nhất cho mọi "hiệu ứng phụ" của hành động người chơi: nhiệm vụ ngày, Hoạt động
// (activity_store), battle pass, chấm đỏ, thư thưởng hạng Đấu trường và điểm danh.
//
// Loại lỗi (NGUYÊN TẮC SỐ 1 — work/tools/dsh/LESSONS.md): "Hành động người chơi lẽ ra phải để lại một
// hiệu ứng phụ (tiến độ nhiệm vụ ngày, tiến độ Hoạt động, thành tựu, thư thưởng hạng, chấm đỏ) nhưng
// không có gì tăng." Người chơi thật gặp: mở khoá/nâng Vĩ thú không tính nhiệm vụ (#4), quay Động lực
// không tính nhiệm vụ (#5), thắng Đấu trường không có quà trong Thư (#6), và tài khoản mới đã "đủ" mọi
// nhiệm vụ ngày để nhận thưởng ngay. Nguyên nhân: mỗi hệ thống tự có (hoặc không có) hook riêng, vài
// chỗ gán sẵn tiến độ, chỗ khác chỉ hook một nửa (chỉ Hoạt động, không hook nhiệm vụ ngày).
//
// Bảng TABLE dưới đây là nơi DUY NHẤT khai báo "lệnh nào làm bộ đếm nào tăng". index.js gọi advance()
// đúng một lần sau mỗi lệnh thành công (và một lần cho Login) — thêm lệnh mới chỉ phải thêm một dòng,
// không sửa handler của hệ thống nào. work/tools/side_effect_audit.js đọc chính TABLE này để kiểm.
//
// Đặc tả: work/docs/game_spec/nhiem_vu_ngay.md (bảng task_type + "Hiệu ứng phụ"), hoat_dong.md mục 3
// (bảng types), thanh_tuu.md, battle_pass.md, thu.md (thư loại 2 — thưởng hạng Đấu trường 20:00, thư loại 15 — Lôi Đài 21:00),
// diem_danh.md; config: ConfigData.daily_task, arena_rank_box, global_var.
// #142: đồng hồ server là giờ VN (VPS chạy UTC) — pin TZ trước mọi phép đọc giờ.
require("./vn_time");
// J441: Huấn luyện ×N (CompleteSchoolWithoutFight tham số 2) tính N lượt cho sự kiện/nhiệm vụ ngày (client cũ ⇒ 1).
const SCHOOL_TIMES = (p) => Math.max(1, Math.min(50, Math.floor(Number((p || [])[1]) || 1)));
const S = require("./state");
const TUNE = require("./tunables");
const ACTIVITY = require("./activity_store");
const mailStore = require("./mail_store");
// Bang hội: state chung của server (guild_store.js) — tài nguyên bang + lượt trong ngày.
const GUILD = require("./guild_store");
// J338: bảng id goods2 có reset_type 1 (làm mới tháp theo THÁNG) — dùng ở resetDayCounters.
const TR = require("./tower_refresh");
// Lôi Đài: hạng của nhân vật (server/dark_arena.js) — nguồn duy nhất của thư hạng Lôi Đài.
const DARK = require("./dark_arena");
// J159: quà xếp hạng do admin sửa (server_state 'rankRewards') — hỏi TRƯỚC khi đọc rương ConfigData.
const RANKR = require("./rank_rewards");

const CONF = S.CONFIG;
const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;

// Mốc ngày đổi 05:00 giờ server (client chú thích `DailyGet 5点刷新`: Command.js:173;
// chinh_phuc.md:61). activity_store đọc CÙNG mốc từ data/events.json (reset_hour) nên chỉ có một nguồn.
const RESET_HOUR = ACTIVITY.RESET_HOUR;

// Thư thưởng hạng Đấu trường (thường) hằng ngày: LUẬT CHỦ GAME 2/11 (giờ Việt Nam) — chốt hạng và phát
// thư lúc **20:00**. Hằng số này là MỘT nguồn giờ, dùng cho cả kỳ lẫn mốc tick (J81).
// T31 #176: giá trị dưới đây là MẶC ĐỊNH của tunable `arena.mail_hour` / `dark_arena.mail_hour`;
// `arenaMailDay`/`darkMailDay` đọc qua TUNE để đổi ở console có tác dụng ngay.
const ARENA_MAIL_HOUR = 20;

// Lôi Đài Kage (Shadow Arena): phát thư hạng lúc **21:00** giờ Việt Nam (luật chủ game 2/11). Kỳ dùng
// CHUNG hàm `mailDayAt` với Đấu trường, chỉ truyền giờ khác — không chép lại công thức.
const DARK_MAIL_HOUR = 21;

// Đấu trường GIỚI HẠN (cấm chọn): J422 — chốt hạng + phát thư theo `arena.mail_hour` (cùng giờ Đấu trường, prod 21) trong limited_arena.dailyMail; hằng số dưới chỉ còn để tương thích. Chế độ
// này CHƯA model (không có handler `Limited*`) nên chưa ai đọc hằng số; giữ sẵn để lúc mở chỉ nối một chỗ.
const ARENA_LIMITED_MAIL_HOUR = 20;

// ---------------------------------------------------------------------------------------------
// BẢNG: lệnh -> bộ đếm phải tăng.
//   daily    : task_type của ConfigData.daily_task (nhiệm vụ ngày — "Nhiệm vụ" ở menu thả xuống); số, hoặc hàm (params)=>số như activity
//   activity : types của bảng sự kiện (hoạt động, hoat_dong.md mục 3; tiến độ do activity_store giữ)
//   win      : chỉ tính khi params[1] = thắng
//   fight    : độ khó lấy từ phiên trận vừa kết thúc (After*Fight không gửi kèm ải)
//   chapter  : độ khó lấy từ bảng chapter theo params[0] (càn quét ải)
// ---------------------------------------------------------------------------------------------
// chapter.difficult -> task_type nhiệm vụ ngày (Mission.js: 3 普通副本, 4 精英副本, 5 英雄副本,
// 6 忍者试炼, 9 狩猎森林, 18 尾兽讨伐). difficult 7 (nhiệm vụ Ninja) / 9 (Học viện) / 16 (ải ác mộng)
// không có dòng daily_task tương ứng ⇒ không tính.
const DIFFICULT_DAILY = { 1: 3, 2: 4, 3: 5, 4: 6, 5: 9, 8: 18 };

// Vòng quay = mọi sự kiện types 101 trong events.json (Medal 4004001, Vàng 9101 kind 4002,
// Kim cương 4003001 kind 4003). Đọc ACTIVITY.LOTTERY_IDS lúc gọi (mảng này gán lại khi nạp events).
// Lucky của tính năng khác (vd TreeView.js:192 gửi id hoạt động cây) KHÔNG nằm trong danh sách ⇒ không tính.
function isRoulette(params) {
  const id = Number((params || [])[0]);
  return ACTIVITY.LOTTERY_IDS.map(Number).includes(id);
}

const TABLE = [
  // --- đăng nhập / điểm danh / nhiệm vụ ngày tự nhận ---
  { cmd: "Login", key: "Login", activity: { 7: 1 }, why: "đăng nhập tích luỹ (types 7) đếm mỗi ngày một lần", src: "hoat_dong.md mục 3 types 7" },

  // --- shop / rương ---
  // Type 2 "Mua 5 bí kíp tại cửa hàng bí kíp": mỗi lượt quay tính 1, quay 10 tính 10 (cả Thiên Đường 1 và Động Lực 2).
  { cmd: "BuyBox", daily: { 2: (p) => (Number((p || [])[1]) === 10 ? 10 : 1) }, key: "BuyBox/open", why: "mở rương ở Shop Bí Kíp (type 2 = 宝箱), quay 10 tính 10", src: "daily_task type 2 intro \"Mua 5 bí kíp\"; nhiem_vu_ngay.md bảng type 2" },
  // Rương 10 lần bằng kim cương = chiêu mộ ×10 (types 8); đánh 1 lượt thì không tính.
  { cmd: "BuyBox", when: (p) => Number((p || [])[0]) === 2 && Number((p || [])[1]) === 10, key: "BuyBox/ten", activity: { 8: 1 }, why: "chiêu mộ ×10 bằng kim cương", src: "hoat_dong.md mục 3 types 8" },
  // Dùng vật phẩm = tiêu hao vật phẩm (types 10), cộng theo SỐ LƯỢNG đã dùng.
  { cmd: "UseItem", key: "UseItem", activity: { 10: (p) => Math.max(1, Number((p || [])[2]) || 1) }, why: "tiêu hao vật phẩm trong túi", src: "hoat_dong.md mục 3 types 10" },
  { cmd: "BuyGoods2", when: (p) => Number((p || [])[0]) === 2001, key: "BuyGoods2/gold", daily: { 14: 1 }, activity: { 17: 1 }, why: "mua vàng bằng kim cương (goods2 2001)", src: "nhiem_vu_ngay.md type 14; hoat_dong.md types 17" },
  { cmd: "BuyGoods2", when: (p) => Number((p || [])[0]) === 1001, key: "BuyGoods2/sp", activity: { 16: 1 }, why: "mua thể lực (goods2 1001)", src: "hoat_dong.md types 16" },

  // --- chế độ chiến đấu ---
  // Types 18 "Đấu Trường Bóng Tối" (Lôi Đài): khiêu chiến một trận, thắng hay thua. Chỉ cộng khi lệnh
  // THÀNH CÔNG (index.js gọi advance() sau reply không lỗi; DarkArenaFight lỗi hết lượt/CD ⇒ không cộng).
  { cmd: "DarkArenaFight", key: "DarkArenaFight", activity: { 18: 1 }, why: "khiêu chiến Lôi Đài (thắng hay thua)", src: "hoat_dong.md types 18; zzz_dark_arena.js:43" },
  { cmd: "ArenaFight", key: "ArenaFight", daily: { 8: 1 }, activity: { 12: 1 }, why: "khiêu chiến đấu trường", src: "nhiem_vu_ngay.md type 8; hoat_dong.md types 12; dau_truong.md" },
  // Types 19 "Spin N Roulette" tính lượt quay ở CẢ 3 vòng quay (Medal, Vàng, Kim cương — tab nào cũng tính,
  // quay 10 = +10). Lucky params[0] = id vòng quay = id sự kiện types 101 (zz_events.js Lucky).
  // Chốt 12/11 (người dùng). Id không phải vòng quay ⇒ không tính.
  { cmd: "Lucky", key: "Lucky", when: isRoulette, activity: { 19: (p) => Math.max(1, Number((p || [])[2]) || 1) }, why: "quay vòng quay (Medal/Vàng/Kim cương, tính cả quay 10)", src: "hoat_dong.md types 19; chốt 12/11 (mọi vòng types 101)" },
  // Type 11 "Tranh bá": mô tả config là "Tham gia Tranh bá 1 lần" (`daily_task` task_type 11 `intro`,
  // vn.json) — chữ "tham gia", KHÔNG phải "thắng" ⇒ đánh THUA cũng tính; dòng cũ đặt `win: true` nên
  // người chơi đánh thua lượt đầu ngày không được tính (cùng loại lỗi "làm đúng hành động mà bộ đếm
  // đứng im"). `SweepNinja` cũng là một lượt Tranh Bá: càn quét nốt các đợt CHƯA thắng của lượt đang
  // chơi (`zz_modes.js` SweepNinja; client `modules/map/MopupView.js:39-44`), tốn 5 thẻ 40010 hoặc 50
  // kim cương — người chơi làm đúng hành động của chế độ thì phải tính.
  { cmd: "AfterNinjaFight", key: "AfterNinjaFight", daily: { 11: 1 }, why: "tham gia một lượt Tranh Bá (thắng hay thua)", src: "nhiem_vu_ngay.md type 11; daily_task type 11 intro \"Tham gia Tranh bá 1 lần\"" },
  { cmd: "SweepNinja", key: "SweepNinja", daily: { 11: 1 }, why: "càn quét nốt các đợt của lượt Tranh Bá đang chơi", src: "nhiem_vu_ngay.md type 11; MopupView.js:39-44; zz_modes.js SweepNinja" },
  // 占领据点 (nhiệm vụ ngày type 16) = CHIẾM cứ điểm bằng nút "占领" → `DugTreasure`, KHÔNG phải cướp:
  // client `baseModel/Mission.js:113` ghi "16: 占领据点", và nút "Đi tới" của dòng này mở Cứ Điểm
  // (`HonorItemRender.js:305-312`, kho_bau.md mục "Lối vào thứ 2"). Trước đây dòng này không có hook nào
  // nên chiếm mỏ xong nhiệm vụ vẫn 0/2 ⇒ bấm "Nhận" báo chưa hoàn thành (bug #131).
  { cmd: "DugTreasure", key: "DugTreasure", daily: { 16: 1 }, why: "chiếm một cứ điểm (占领据点)", src: "nhiem_vu_ngay.md type 16; Mission.js:113" },
  // 掠夺次数 (Hoạt động types 20) = SỐ LẦN CƯỚP, đếm MỌI lượt thắng hay thua: `ActiveView.js:1266`
  // `TYPE_PLUNDER_COUNT = 20 // 掠夺次数`, và lượt cướp mất cả khi thua (`LANSTR.MineralExplain_4`;
  // zz_modes.AfterPlunderTreasure cộng `minerals.plunder` TRƯỚC khi xét thắng). Dòng cũ đặt `win: true`
  // nên cướp thua không tính — cùng loại "làm đúng hành động mà bộ đếm đứng im".
  { cmd: "AfterPlunderTreasure", key: "AfterPlunderTreasure", activity: { 20: 1 }, why: "cướp cứ điểm (mỗi lượt, thắng hay thua)", src: "hoat_dong.md types 20 (ActiveView.js:1266); kho_bau.md mục 4" },
  // Type 20 "Tháp vô tận": `daily_task` task_type 20 `intro` = "Khiêu chiến Tháp vô tận 1 lần mỗi
  // ngày" — "khiêu chiến" (tham gia lượt), KHÔNG phải "thắng"; cùng chữ với type 8 "Khiêu chiến đấu
  // trường 2 lần" mà `ArenaFight` vốn tính MỌI lượt. Dòng cũ đặt `win: true` nên lượt thua (rất hay
  // gặp ở tầng cao) không được tính — cùng loại lỗi "làm đúng hành động mà bộ đếm đứng im".
  { cmd: "AfterNoEndTowerFight", key: "AfterNoEndTowerFight", daily: { 20: 1 }, why: "khiêu chiến một lượt Tháp vô tận (thắng hay thua)", src: "nhiem_vu_ngay.md type 20; daily_task type 20 intro \"Khiêu chiến Tháp vô tận 1 lần mỗi ngày\"" },
  { cmd: "AfterSchoolFight", key: "AfterSchoolFight", win: true, activity: { 21: 1 }, extraDaily: { school: 1 }, why: "xong một khoá Học viện (đánh)", src: "hoat_dong.md types 21; nhiệm vụ ngày Battle Pass \"Thí luyện Học viện\" (battle_pass.md)" },
  { cmd: "CompleteSchoolWithoutFight", key: "CompleteSchoolWithoutFight", activity: { 21: SCHOOL_TIMES }, extraDaily: { school: SCHOOL_TIMES }, why: "xong một khoá Học viện (không đánh)", src: "hoat_dong.md types 21; nhiệm vụ ngày Battle Pass \"Thí luyện Học viện\" (battle_pass.md)" },
  { cmd: "SchoolSweep", key: "SchoolSweep", activity: { 21: 1 }, extraDaily: { school: 1 }, why: "xong một khoá Học viện (càn quét)", src: "hoat_dong.md types 21; nhiệm vụ ngày Battle Pass \"Thí luyện Học viện\" (battle_pass.md)" },

  // --- ải / chế độ theo ải: task_type theo độ khó ---
  // Ải: mô tả trong config là "Vượt/Hoàn thành/Chinh phục …" ⇒ phải THẮNG mới tính. Hai dòng này
  // trước đây thiếu `win: true` nên đánh THUA vẫn +1 nhiệm vụ ngày (đối chứng âm ở
  // tests/t29b_daily_tasks.js: "ải thường/tinh anh THUA không tăng").
  { cmd: "AfterFight", key: "AfterFight", fight: true, win: true, why: "thắng ải theo độ khó (thường/tinh anh/anh hùng/Thí luyện/Săn bắt/Chinh phục)", src: "nhiem_vu_ngay.md type 3/4/5/6/9/18 (Vượt/Hoàn thành/Chinh phục)" },
  { cmd: "AfterSpecialFight", key: "AfterSpecialFight", fight: true, win: true, why: "như AfterFight (client chế độ đặc biệt dùng AfterFight)", src: "nhiem_vu_ngay.md" },
  { cmd: "Sweep", key: "Sweep", chapter: true, why: "càn quét ải đã qua = thắng lại ải đó", src: "nhiem_vu_ngay.md type 3/4/5/6/9/18" },
  { cmd: "SweepSpecial", key: "SweepSpecial", chapter: true, why: "càn quét chế độ đặc biệt", src: "nhiem_vu_ngay.md" },

  // --- ninja / vĩ thú ---
  { cmd: "UpgradeSkill", key: "UpgradeSkill", daily: { 7: 1 }, why: "nâng một kỹ năng", src: "nhiem_vu_ngay.md type 7" },
  { cmd: "UnlockBreast", key: "UnlockBreast", daily: { 10: 1 }, why: "mở khoá Vĩ thú (người chơi #4)", src: "nhiem_vu_ngay.md type 10" },
  { cmd: "UpgradeBeastByEquip", key: "UpgradeBeastByEquip", daily: { 10: 1 }, why: "nâng Vĩ thú bằng trang bị (người chơi #4)", src: "nhiem_vu_ngay.md type 10" },
  { cmd: "UpgradeBeastByStone", key: "UpgradeBeastByStone", daily: { 10: 1 }, why: "nâng Vĩ thú bằng đá (người chơi #4)", src: "nhiem_vu_ngay.md type 10" },

  // --- bang hội ---
  // Type 15 "Cử lính đánh thuê": "Cử 1 ninja đến trại lính đánh thuê của bang hội" (`daily_task`
  // task_type 15 `intro`; client `baseModel/Mission.js:86` 派遣佣兵, mở ở cấp đội GROUP_OPEN_LV). Lệnh
  // người chơi bấm là "Phái Lính" `SetHire [hero_id]` (`handlers/zzz_guild_hires.js`,
  // `DispatchHiresView.js:128-146`) — trước dòng này nhiệm vụ ngày type 15 KHÔNG BAO GIỜ tăng nên
  // người chơi cử lính mà nhiệm vụ vẫn 0/1.
  { cmd: "SetHire", key: "SetHire", daily: { 15: 1 }, why: "cử một ninja tới trại lính đánh thuê của bang", src: "nhiem_vu_ngay.md type 15; Mission.js:86; zzz_guild_hires.js SetHire" },
];

// Battle pass vẫn KHÔNG có dòng nào trong bảng trên và mọi lệnh (kể cả BattlePassInfo/Claim/Redeem) KHÔNG
// được ghi vào bp.xp/bp.claims: handler Battle Pass tự đọc bộ đếm ngày ở đây rồi cộng XP LƯỜI một
// lần/ngày (battle_pass.md mục "Nhiệm vụ ngày"; battlepass_state.js). Ngoại lệ duy nhất nằm ở BA dòng
// Học viện phía trên: `extraDaily: { school: 1 }` là bộ đếm ngày RIÊNG (ConfigData không có dòng
// `daily_task` nào cho Học viện nên không dùng được task_type số) cho nhiệm vụ "Thí luyện Học viện".
// Vì vậy nó được cộng vào `extra` chứ không vào `daily`: mọi khoá của `daily` phải là task_type số của
// ConfigData và được đối chiếu với `PLAYER_DIALY_TASK_<type>` ở DailyInfo (side_effect_audit bung kỳ
// vọng theo đúng các type đó). `advance()` vẫn cộng `extra` vào CÙNG bảng bộ đếm ngày, nên
// `dailyProgress(st).school` là con số thật mà nhiệm vụ Battle Pass đọc.

// ---------------------------------------------------------------------------------------------
// Trạng thái theo nhân vật (nằm trong S.misc nên T5b lưu vào characters.data).
// ---------------------------------------------------------------------------------------------
const stateOf = (st) => st || S.getState();

// Ngày theo mốc RESET_HOUR (05:00): "2026-11-01" cho tới 04:59 ngày 02/11.
function dayKey(nowSec) {
  const d = new Date(((Number(nowSec) || NOW()) - RESET_HOUR * 3600) * 1000);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

function dailyBag(st) {
  const s = stateOf(st);
  if (!s.misc.sideDaily) s.misc.sideDaily = { day: "", progress: {}, done: {}, sp: {} };
  return s.misc.sideDaily;
}
const dailyProgress = (st) => dailyBag(st).progress;
const dailyDone = (st) => dailyBag(st).done;
const dailyWindows = (st) => dailyBag(st).sp;

// Reset hằng ngày (nhiệm vụ ngày + cờ khung thể lực + MỌI bộ đếm "hôm nay" khác). Trả true khi vừa reset.
// Chỉ reset khi sang ngày MỚI HƠN: đồng hồ bị lùi (chỉnh giờ server, test tua giờ) không được xoá tiến
// độ người chơi vừa làm.
//
// Vì sao các bộ đếm kia ở đây (T3q3): số lượt Đấu Trường đã đánh (`arena.fight_count`), số lượt mua
// goods2 (`goods2Count`) và các mục đã bán của shop (`shopSold`) trước đây KHÔNG BAO GIỜ reset, nên sau
// khi dùng hết, client chặn nút mãi mãi ("Số lần dùng hết", "Đã mua hết lượt hôm nay", "đã bán") —
// người chơi coi như không vào được chế độ đó nữa. Một chỗ duy nhất reset chúng, cùng mốc 05:00.
function resetDayCounters(st) {
  if (st.arena) st.arena.fight_count = 0;
  // Lôi Đài (J63/#137): 5 lượt miễn phí/ngày, "5h sáng sẽ làm mới" — ShadowExplain_rule điều 9.
  // Hạng + Xu Kage đã tích là TIẾN ĐỘ nên KHÔNG reset.
  if (st.misc && st.misc.darkArena) st.misc.darkArena.fightCount = 0;
  // J338: 5 id goods2 có reset_type 1 (làm mới Tháp Vô Cực 17001 / Tháp Mở rộng 19001-19004) là hạn
  // mức THEO THÁNG, không phải theo ngày — xoá ở mốc 05:00 thì mỗi NGÀY lại có lượt mới (sai luật
  // tháng). Bản ghi CŨ (count > 0, chưa có thời điểm) được đóng dấu thời điểm ở đây (đường GHI) để
  // "coi như đã dùng trong tháng hiện tại" mà tháng sau vẫn trả lại lượt.
  if (st.goods2Count) for (const k of Object.keys(st.goods2Count)) if (!TR.isMonthly(k)) st.goods2Count[k] = 0;
  TR.adoptLegacy(st);
  // shopSold KHÔNG reset ở mốc 05:00: shop tự làm mới theo giờ riêng (zzz_shop.js ensureFresh) và xoá "đã bán" lúc đó.
  // Cứ Điểm: lượt chiếm / lượt cướp trong ngày (MineralExplain_5 "làm mới mỗi ngày").
  if (st.misc && st.misc.minerals) { st.misc.minerals.dug = 0; st.misc.minerals.plunder = 0; }
  // Ải Săn Bắt / Thí Luyện: lượt/ngày + mốc hồi reset mỗi ngày (TrainChooseView.js:54-59).
  if (st.misc) st.misc.specialFight = {};
  // Bộ đếm ngày dùng chung (state.dayCount: "Bắt đầu lại" Tranh Bá…).
  if (st.misc) st.misc.dayCounts = {};
  // T308 (người dùng 19/11): "Số rút thưởng" của vòng quay vàng / kim cương / vật phẩm (PlayerLuckyInfo,
  // zz_events.js luckyUsed) là lượt quay TRONG NGÀY — trước đây không reset nên cộng dồn mãi (401…).
  if (st.misc) st.misc.evLuckyUsed = {};
  // Bộ đếm của các lệnh trả phí trong ngày (làm mới nhiệm vụ bằng vàng — TASK_GOLD_REFRESH_PER_DAY_COUNT,
  // mua lượt loa thế giới) — work/server/day_counters.js.
  if (st.misc && st.misc.chargesCounters) { st.misc.chargesCounters.taskGold = 0; st.misc.chargesCounters.chat = 0; }
  // Lượt đánh ải + số lần mua thêm lượt (chapter_count.js) cũng là bộ đếm "hôm nay".
  if (st.misc) st.misc.chapterCount = {};
  // Nhiệm vụ Ninja: LƯỢT ĐÁNH nhiệm vụ trong ngày (misc.task.today — bug #150: VIP ≤ 8 = 14 lượt, mỗi
  // bậc VIP trên 8 thêm 2, luật chủ game 2/11). Tiến độ chuỗi `misc.task.done` là TIẾN ĐỘ, không reset.
  if (st.misc && st.misc.task) st.misc.task.today = 0;
  // Bang hội: lượt quyên góp (vàng/KC) + lượt lễ bái trong ngày (guild_store.js progress()). Trước đây
  // hai bộ đếm này không có chỗ reset nên dùng hết là khoá vĩnh viễn (cùng loại lỗi #39/#61).
  if (st.misc && st.misc.guild) {
    st.misc.guild.used = { gold: 0, diamond: 0 };
    st.misc.guild.worship = 0;
  }
}

// Thứ trong tuần của NGÀY GAME (mốc 05:00): 1 = Thứ Hai … 7 = Chủ Nhật — đúng cách client đọc
// `chapter.open_weekday` dạng "2/4/6/7" (san_bat_thi_luyen.md mục "open_weekday",
// chinh_phuc.md:49-59; NumUnit.numToWeek = số 1..7). Dùng chung cho mọi chỗ kiểm lịch mở ải.
function weekday(nowSec) {
  const d = new Date(((Number(nowSec) || NOW()) - RESET_HOUR * 3600) * 1000);
  return ((d.getDay() + 6) % 7) + 1;
}

function resetIfDue(st, nowSec) {
  const bag = dailyBag(st);
  const key = dayKey(nowSec);
  if (bag.day === key) return false;
  if (bag.day && key < bag.day) return false;
  bag.day = key;
  bag.progress = {};
  bag.done = {};
  bag.sp = {};
  resetDayCounters(st);
  return true;
}

function addDaily(st, type, n) {
  if (!n) return;
  const p = dailyProgress(st);
  p[type] = (Number(p[type]) || 0) + n;
}

// Khung nhận thể lực (MissionMain.js:195-247): 12h ⇒ 120, 18h ⇒ 60, 21h ⇒ 60; mỗi khung một cờ
// `PLAYER_COMPLETE_DAILT_TASK_12_<mốc>`. Ngoài khung ⇒ null (chưa nhận được).
function staminaWindow(nowSec) {
  const hour = new Date((Number(nowSec) || NOW()) * 1000).getHours();
  if (hour >= 12 && hour < 14) return { key: "12", sp: 120 };
  if (hour >= 18 && hour < 20) return { key: "18", sp: 60 };
  if (hour >= 21) return { key: "21", sp: 60 };
  return null;
}

// ---------------------------------------------------------------------------------------------
// resolve(): TÍNH (không ghi) các bộ đếm mà một lệnh phải cộng, từ bảng TABLE. Hàm thuần để audit
// work/tools/side_effect_audit.js dùng đúng bộ luật của server làm kỳ vọng (không chép lại bảng).
// ctx = {cmd, params, fight: {kind, chapterId, difficult} | null, goldSpent, stoneSpent}
// ---------------------------------------------------------------------------------------------
function resolve(ctx = {}) {
  const bumped = { daily: {}, activity: {}, extra: {} };
  const params = ctx.params;
  const win = Number((params || [])[1]) === 1 || (params || [])[1] === true;

  // Độ khó của ải: After*Fight không gửi kèm ải (client chỉ gửi sign + thắng + sao) nên side_effects
  // đọc phiên trận do index.js chụp lại TRƯỚC khi handler tiêu nó; càn quét thì tra bảng chapter theo
  // params[0] (Sweep [chapterId, difficult, count]).
  const fightDifficult = ctx.fight ? Number(ctx.fight.difficult) || 0 : 0;
  const swept = CONF.chapter.find((c) => Number(c.id) === Number((params || [])[0]));
  const sweepCount = Math.max(1, Number((params || [])[2]) || 1);

  const add = (bag, type, n) => {
    if (!n) return;
    bag[type] = (bag[type] || 0) + n;
  };
  for (const row of TABLE) {
    if (row.cmd !== ctx.cmd) continue;
    if (row.when && !row.when(params)) continue;
    if (row.win && !win) continue;
    if (row.daily) for (const [t, n] of Object.entries(row.daily)) add(bumped.daily, t, typeof n === "function" ? n(params) : n);
    // Bộ đếm ngày KHÔNG phải task_type (Thí luyện Học viện — `school`), xem chú thích cuối TABLE.
    if (row.extraDaily) for (const [t, n] of Object.entries(row.extraDaily)) add(bumped.extra, t, typeof n === "function" ? n(params) : n);
    if (row.activity) {
      for (const [t, n] of Object.entries(row.activity)) add(bumped.activity, t, typeof n === "function" ? n(params) : n);
    }
    if (row.fight || row.chapter) {
      const difficult = row.fight ? fightDifficult : (swept ? Number(swept.difficult) || 0 : 0);
      const count = row.fight ? 1 : sweepCount;
      const t = DIFFICULT_DAILY[difficult];
      if (t) add(bumped.daily, t, count);
    }
  }

  // Tiêu vàng / kim cương (types 6 / 5): đọc chênh lệch attr trước-sau lệnh, nên đúng với MỌI lệnh
  // tiêu tiền (mua, nâng cấp, quay, làm mới) chứ không phải sửa từng handler.
  if (ctx.goldSpent > 0) add(bumped.activity, 6, ctx.goldSpent);
  if (ctx.stoneSpent > 0) add(bumped.activity, 5, ctx.stoneSpent);
  return bumped;
}

// advance(): chỗ DUY NHẤT CỘNG bộ đếm. index.js gọi một lần cho mỗi lệnh thành công;
// trả bảng bộ đếm vừa cộng để test/audit đối chiếu.
function advance(ctx = {}) {
  const st = S.getState();
  const now = NOW();
  resetIfDue(st, now);
  // Tài nguyên bang: thành viên tiêu hao 1 thể lực ⇒ +1 tài nguyên bang (DeclareWarRuleView_03) — đây
  // là nguồn DUY NHẤT của con số HUD tài nguyên bang, nên nó phải nằm ở chỗ này chứ không ở handler.
  if (Number(ctx.spSpent) > 0) {
    // J425b: bộ đếm Thể lực đã tiêu trong ngày (Cây Thông: 6 SP = 1 Nước). dayCounts reset cùng sideDaily (resetIfDue ở trên).
    const dc = S.miscGet("dayCounts", () => ({}));
    dc.sp_spent = (Number(dc.sp_spent) || 0) + Number(ctx.spSpent);
    const entry = GUILD.myEntry();
    if (entry) {
      GUILD.addResource(entry.guild, ctx.spSpent);
      GUILD.save();
    }
  }
  ACTIVITY.resetIfNewCycle(now, st);
  // Đăng nhập chỉ đếm một lần mỗi ngày (mở hai tab / đăng nhập lại không cộng thêm ngày): kiểm TRƯỚC
  // khi cộng, vì noteLoginDay có ghi trạng thái.
  const skipLogin = ctx.cmd === "Login" && !ACTIVITY.noteLoginDay(now, st);
  const bumped = skipLogin ? { daily: {}, activity: {}, extra: {} } : resolve(ctx);
  // J366: Lễ Hội Tuyết Trắng đếm NGÀY ĐĂNG NHẬP trong mùa (ô lịch thứ n mở sau n ngày) — cùng chốt 1 lần/ngày.
  if (ctx.cmd === "Login" && !skipLogin) require("./xmas").noteLogin(st);
  for (const [t, n] of Object.entries(bumped.daily)) addDaily(st, t, n);
  for (const [t, n] of Object.entries(bumped.extra || {})) addDaily(st, t, n);
  for (const [t, n] of Object.entries(bumped.activity)) ACTIVITY.bumpType(t, n, st);
  return bumped;
}

// ---------------------------------------------------------------------------------------------
// Thư thưởng hạng Đấu trường hằng ngày (người chơi #6). Nguồn: bảng `arena_rank_box` (hạng →
// box_id), thư loại 2 (Mail.TYPE_PK). Phát bằng cách ghi một dòng vào bảng `mail` — hòm thư của game
// đọc chính bảng đó (T7b) nên thư hiện ngay trong game và còn nguyên sau restart.
// Chạy theo nhân vật (mỗi state biết lần phát gần nhất) nên người chơi offline vẫn nhận được ở lần
// đăng nhập kế tiếp, và mốc phát (20:00 Đấu trường / 21:00 Lôi Đài) không phụ thuộc việc server có ai
// online hay không.
// ---------------------------------------------------------------------------------------------
const arenaBag = (st) => {
  const s = stateOf(st);
  if (!s.misc.sideArena) s.misc.sideArena = { mailDay: "" };
  return s.misc.sideArena;
};

// Lôi Đài (J81): cờ chống trùng theo nhân vật, CÙNG dạng với `misc.sideArena` của Đấu trường.
const darkBag = (st) => {
  const s = stateOf(st);
  if (!s.misc.sideDark) s.misc.sideDark = { mailDay: "" };
  return s.misc.sideDark;
};

// Ngày của kỳ thưởng đang tới hạn cho MỘT mốc giờ: trước <hour>:00 thì vẫn là kỳ của hôm qua.
// Hàm DÙNG CHUNG cho hai thư hằng ngày (Đấu trường 20:00, Lôi Đài 21:00) — giờ là tham số.
function mailDayAt(nowSec, hour) {
  const d = new Date((Number(nowSec) || NOW()) * 1000);
  if (d.getHours() < Number(hour)) d.setDate(d.getDate() - 1);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

const arenaMailDay = (nowSec) => mailDayAt(nowSec, TUNE.get("arena.mail_hour"));
const darkMailDay = (nowSec) => mailDayAt(nowSec, TUNE.get("dark_arena.mail_hour"));

function arenaRankBox(rank) {
  const r = Number(rank) || 0;
  return CONF.arena_rank_box.find((b) => r >= Number(b.rank_start) && r <= Number(b.rank_end)) || null;
}

// Hạng đấu trường: bảng xếp hạng CHUNG của server (arena_ladder.js) là nguồn — người bị khiêu chiến lúc
// offline có hạng mới trong bảng dù bản sao arena.rank trong state của họ chưa kịp đổi.
const arenaRank = (st) => {
  const s = stateOf(st);
  const fromLadder = s && s.player ? require("./arena_ladder").rankOf(s.player.id, s.server_id) : 0;
  return fromLadder || Number(s.arena.rank) || 0;
};

// Thư hạng tới hạn mà chưa phát -> {rank, boxId} (null khi chưa tới hạn / hạng ngoài bảng).
function pendingArenaMail(st, nowSec) {
  const day = arenaMailDay(nowSec);
  const bag = arenaBag(st);
  // Nhân vật MỚI: kỳ đang chạy chưa kết thúc nên chưa có thư nào để phát — ghi mốc kỳ hiện tại rồi thôi
  // (thu.md "Kỳ vọng cho tài khoản mới": hòm thư rỗng, không nhận thưởng hạng của ngày trước khi tạo
  // nhân vật). Thư đầu tiên tới ở mốc phát của kỳ kế tiếp.
  if (!bag.mailDay) { bag.mailDay = day; return null; }
  // Chỉ phát kỳ MỚI hơn kỳ đã phát (ngày dạng YYYY-MM-DD so sánh chuỗi được): đồng hồ test lùi về kỳ
  // cũ thì không gửi lại kỳ đã gửi.
  if (day <= bag.mailDay) return null;
  const rank = arenaRank(st);
  // J159: admin đặt quà cho mốc hạng (server_state 'rankRewards') ⇒ thư mang ĐÚNG danh sách quà đó,
  // KHÔNG đụng rương `box_drop` dùng chung (80001 = Đấu trường hạng 1 VÀ Guild chiến hạng 1).
  // Không có khoá cho hạng này ⇒ `null` ⇒ đường cũ y nguyên.
  const ov = RANKR.rewardFor("arena", rank);
  if (Array.isArray(ov)) return { day, rank, boxId: 0, items: RANKR.mailItems(ov) };
  const row = arenaRankBox(rank);
  if (!row) return null;
  return { day, rank, boxId: Number(row.box_id) };
}

// Thư hạng Lôi Đài tới hạn mà chưa phát -> {rank, boxId} (null khi chưa tới hạn / chưa vào Lôi Đài /
// hạng ngoài bảng). Cùng cơ chế `pendingArenaMail`, chỉ khác mốc giờ và cột rương.
function pendingDarkMail(st, nowSec) {
  const day = darkMailDay(nowSec);
  // Hạng Lôi Đài = `misc.darkArena.rank` do server/dark_arena.js đặt (`ensureRank`, chạy ở mọi lệnh mở
  // màn Lôi Đài). Chưa có hạng = CHƯA TỪNG vào Lôi Đài ⇒ không có gì để thưởng, không phát thư.
  const rank = DARK.rankIn(stateOf(st));
  if (!(rank > 0)) return null;
  const bag = darkBag(st);
  if (!bag.mailDay) { bag.mailDay = day; return null; }
  if (day <= bag.mailDay) return null;
  // Rương của Lôi Đài là cột `box_id2` của ĐÚNG dải hạng trong `arena_rank_box` (81001…81017 = xu bóng
  // tối + KC); dải không có `box_id2` (hạng ngoài bảng) ⇒ không phát.
  // J159: admin đặt quà hạng Lôi Đài ⇒ thư mang danh sách quà đó thay cho rương `box_id2`.
  const ov = RANKR.rewardFor("dark_arena", rank);
  if (Array.isArray(ov)) return { day, rank, boxId: 0, items: RANKR.mailItems(ov) };
  const row = arenaRankBox(rank);
  if (!row || !Number(row.box_id2)) return null;
  return { day, rank, boxId: Number(row.box_id2) };
}

// Ghi thư vào bảng `mail` + nạp lại hòm thư của nhân vật. Đánh dấu "đã phát" TRƯỚC khi await để hai
// lần tick chồng nhau không gửi hai thư (mỗi nhân vật chỉ một nơi ghi state của mình).
// `params.kind` là khoá chống trùng ở TẦNG DB (unique index `mail_kind_uniq`, migration 007).
// T57: hạng 1 lúc chốt kỳ ⇒ thư riêng trao khung avatar Quán quân (ConfigData item 30 Đấu Trường /
// 40 Lôi Đài, item_type 10, quality 2 = khung theo hoạt động: ChangeFrame cần có vật phẩm trong túi).
// Chỉ khi chưa có khung đó (tránh dồn nhiều khung) và chưa có thư khung nào cho kỳ này (`params.kind`
// theo kỳ + unique index `mail_kind_uniq`). Thư loại 3 (TYPE_SYS) hiện `params.intro` + quà attachments.
async function sendChampionFrame(st, job, itemId, label) {
  if (!job || Number(job.rank) !== 1) return null;
  const s = stateOf(st);
  if ((Number(s.items && s.items[itemId]) || 0) > 0) return null;
  const prefix = "champion_frame_" + (itemId === 30 ? "arena_" : "dark_");
  if (await mailStore.hasUnclaimedKind(st.player.id, prefix)) return null;   // thư khung cũ chưa nhận
  await mailStore.sendSystem(st.player.id, {
    message_type: 3, box_id: 0, attachments: [{ type: 1, item_id: itemId, amount: 1 }],
    params: { kind: prefix + job.day, rank: 1,
      intro: "Chúc mừng Quán quân " + label + "! Nhận khung avatar." },
    title: "", body: "", send_name: "Hệ thống", source: "champion_frame",
  });
  return job;
}

async function sendArenaMail(st, job) {
  arenaBag(st).mailDay = job.day;
  await mailStore.sendSystem(st.player.id, {
    message_type: 2, box_id: job.boxId, attachments: job.items || [],
    params: { rank: job.rank, kind: "arena_daily_" + job.day },
    title: "", body: "", send_name: "Hệ thống", source: "arena_rank",
  });
  await sendChampionFrame(st, job, 30, "Đấu Trường");
  await mailStore.refresh(st);
  return job;
}

async function sendDarkMail(st, job) {
  darkBag(st).mailDay = job.day;
  await mailStore.sendSystem(st.player.id, {
    // 15 = Mail.TYPE_SHADOW: client MailReward.js đọc `params.rank` cho câu "Xếp hạng Đấu trường Bóng tối".
    message_type: 15, box_id: job.boxId, attachments: job.items || [],
    params: { rank: job.rank, kind: "dark_daily_" + job.day },
    title: "", body: "", send_name: "Hệ thống", source: "dark_rank",
  });
  await sendChampionFrame(st, job, 40, "Lôi Đài");
  await mailStore.refresh(st);
  return job;
}

// Tick một nhân vật: reset bộ đếm theo ngày + phát các thư hạng còn thiếu (Đấu trường 20:00, Lôi Đài
// 21:00). Async vì phải ghi DB. Trả danh sách thư vừa gửi.
// ACTIVITY giữ tiến độ trong S.misc của NHÂN VẬT ĐANG CHỌN (S.miscGet), nên phải trỏ state vào đúng
// nhân vật rồi trả lại như cũ — nếu không, vòng tick sẽ reset tiến độ của nhân vật khác.
async function due(st, nowSec) {
  resetIfDue(st, nowSec);
  ACTIVITY.resetIfNewCycle(nowSec, st);
  const sent = [];
  const arenaJob = pendingArenaMail(st, nowSec);
  if (arenaJob) sent.push(await sendArenaMail(st, arenaJob));
  const darkJob = pendingDarkMail(st, nowSec);
  if (darkJob) sent.push(await sendDarkMail(st, darkJob));
  // J120: quà ngày của Đấu Trường Giới Hạn (00:00 UTC+7, ≥3 trận, hạng 1). State đã trỏ đúng nhân vật.
  const laJob = await require("./limited_arena").dailyMail(st, nowSec);
  if (laJob) sent.push(laJob);
  // J138: quà hạng Boss liên server (00:00 UTC+7; rương `cs_world_boss_rank_box` theo dải cấp; ngày
  // đó không đánh trận nào thì không có thư). State vẫn đang trỏ đúng nhân vật.
  const cbJob = await require("./cs_boss").dailyMail(st, nowSec);
  if (cbJob) sent.push(cbJob);
  // T185: quà tuần top 1 BXH Nạp/Lực chiến (chốt + đối chiếu quà của nhân vật này; online/offline một đường).
  await require("./lb_reward").due(st, nowSec).catch((e) => console.log("[lb_reward] " + e.message));
  // J366: chốt quà Đua Tuyết (tuần Lễ Hội đã hết; sổ `paid` chặn phát hai lần; mùa tắt thì bỏ qua).
  await require("./xmas_race").due(st).catch((e) => console.log("[xmas_race] " + e.message));
  // T183a: thư Boss Guild (hạ boss + hạng tuần) — một đường cho online/offline; thư không đổi `sent` của hạng.
  await require("./guild_boss").dueMail(st, nowSec).catch((e) => console.log("[guild_boss] thư quà: " + e.message));
  return sent;
}

// ---------------------------------------------------------------------------------------------
// Hai thư mốc của Đấu trường — LUẬT CỦA CHỦ GAME 2/11 (bug #133 sửa lại, J60b):
//  · loại 6 (`Mail.TYPE_ARENA_FIRST_IN_2K`, MailReward_pkfirst2k) = "Lần đầu vào top 2000 Đấu Trường";
//  · loại 7 (`Mail.TYPE_ARENA_BEST_RANK_CHANGE`, MailReward_pkbestrankchange) = KC LEO HẠNG.
// KHÔNG dùng `arena_rank_box` cho hai thư này: bảng đó là thưởng hạng HẰNG NGÀY (thư loại 2, 20:00)
// và vẫn dùng ở đây cho đúng thư loại 2 (`pendingArenaMail`).
//
// 1) LEO HẠNG: đạt hạng cao nhất MỚI ⇒ KC = số bậc vừa vượt so với hạng cao nhất CŨ
//    (best_cũ - hạng_mới). Đánh lại trong vùng đã từng đạt ⇒ hạng mới không cao hơn ⇒ 0 KC.
//    Lần đầu vào bảng (chưa có hạng cao nhất cũ) ⇒ chỉ ghi nhận hạng, KHÔNG có KC leo hạng.
// 2) MỐC LẦN ĐẦU: top 2000 / top 1000 / top 100, mỗi mốc 1000 KC, đúng MỘT lần mỗi nhân vật.
//    CHỈ trao khi TRẬN NÀY thật sự vượt mốc: `best_cũ > mốc >= hạng_mới` (một trận vượt nhiều mốc thì
//    đủ từng mốc). Lần đầu vào bảng (best_cũ = 0): mọi mốc mà hạng đạt được đều nhận, nhưng KHÔNG có
//    KC leo hạng. KHÔNG trao bù cho nhân vật cũ (best đã thuộc mốc mà chưa có cờ) — chủ game chốt
//    lại 2/11: chỉ trận vượt mốc mới có thư.
//    Mỗi nhân vật theo TỪNG SERVER tính riêng (state + cờ của nhân vật, mỗi (tài khoản × server) một
//    nhân vật) nên cùng tài khoản sang server khác đánh lần đầu vẫn nhận theo luật.
// 3) Thư loại 6 cho top 2000; top 1000/top 100 không có loại riêng trong `baseModel/Mail.js` (loại 3
//    = TYPE_SYS đọc `params.intro`, MailReward.js:47) ⇒ dùng loại 3 với intro tiếng Việt tương ứng.
// 4) Quà = KC đính kèm qua `params.items` (numbering ActiveItem: 4 = kim cương,
//    modules/active/ActiveItem.js:163): MailReward.js:424-428 vẽ icon KC và ReadMessage trao qua
//    `S.giveRewards(items, "active")` — nhận đúng MỘT lần (claimed_at), thư loại 6/7 hiện quà.
// 5) Chống trùng: cờ bền `misc.sideArena.milestones` (+ `mail_kind_uniq` trên `params.kind`).
const ARENA_MILESTONES = [
  { rank: 2000, amount: 1000, type: 6, kind: "arena_first_top2000", intro: "" },
  { rank: 1000, amount: 1000, type: 3, kind: "arena_first_top1000", intro: "Lần đầu vào top 1000 Đấu Trường." },
  { rank: 100, amount: 1000, type: 3, kind: "arena_first_top100", intro: "Lần đầu vào top 100 Đấu Trường." },
];

// Quà KC của thư mốc/leo hạng: dạng `params.items` numbering ActiveItem (4 = kim cương).
const kcItems = (amount) => (Number(amount) > 0 ? [{ type: 4, item_id: 0, amount: Number(amount) }] : []);

function sendRankMail(st, message_type, params, amount) {
  if (!st || !st.player || !st.player.id) return Promise.resolve(null);
  return mailStore.sendSystem(st.player.id, {
    message_type, box_id: 0, attachments: kcItems(amount), params, title: "", body: "", send_name: "Hệ thống",
    source: message_type === 6 ? "arena_first_2k" : "arena_best_rank",
  }).catch((e) => {
    console.log("[arena-mail] không gửi được thư loại " + message_type + ": " + e.message);
    return null;
  });
}

// Thư KC LEO HẠNG (loại 7): CHỈ phần hạng cao nhất mới vừa vượt (best_cũ - hạng_mới).
// `before` = hạng cao nhất TRƯỚC trận (0 = chưa từng có ⇒ chỉ ghi nhận, không có KC).
async function arenaClimbMail(st, before, after) {
  const s = stateOf(st);
  if (!s || !s.player || !s.player.id) return null;
  const b = Number(before) || 0, a = Number(after) || 0;
  if (!(b > 0) || !(a > 0) || !(a < b)) return null;
  const steps = b - a;
  if (!(steps > 0)) return null;
  const params = { kind: "arena_best_rank_" + a, rank: a, best_rank: a, steps: steps };
  await sendRankMail(st, 7, params, steps);
  await mailStore.refresh(st);
  return { message_type: 7, rank: a, amount: steps };
}

// Thư MỐC của trận vừa đổi hạng cao nhất — chỉ mốc TRẬN NÀY vượt qua.
// `before` = hạng cao nhất TRƯỚC trận (0 = lần đầu vào bảng), `after` = hạng hiện tại sau trận:
//   · before > 0 : trao mốc `m` khi `before > m.rank >= after` (thật sự vượt mốc trong trận này);
//   · before = 0 : lần đầu vào bảng ⇒ trao mọi mốc mà hạng đạt được (`after <= m.rank`).
// Cờ bền `bag.milestones` + `params.kind` (unique index `mail_kind_uniq`) chặn phát trùng.
async function arenaMilestoneMails(st, before, after) {
  const s = stateOf(st);
  if (!s || !s.player || !s.player.id) return [];
  const b = Number(before) || 0, a = Number(after) || 0;
  if (!(a > 0)) return [];
  const bag = arenaBag(st);
  if (!bag.milestones || typeof bag.milestones !== "object" || Array.isArray(bag.milestones)) bag.milestones = {};
  const sent = [];
  for (const m of ARENA_MILESTONES) {
    // Vượt mốc = hạng ĐI LÊN (số nhỏ hơn). Phải tính cả trường hợp hạng cũ ĐÚNG BẰNG mốc: người khởi
    // đầu đúng hạng 2000 rồi leo lên 1999 vẫn phải nhận mốc top 2000 ⇒ `a < b && b >= m.rank && m.rank >= a`
    // (điều kiện cũ `b > m.rank` bỏ sót đúng ca đó — t11e_arena_mail đỏ ngẫu nhiên khi bốc trúng hạng 2000).
    const crossed = b > 0 ? (a < b && b >= m.rank && m.rank >= a) : (a <= m.rank);
    if (!crossed) continue;
    const key = String(m.rank);
    if (bag.milestones[key]) continue;
    bag.milestones[key] = 1;
    const params = m.intro
      ? { kind: m.kind, rank: a, best_rank: a, milestone: m.rank, intro: m.intro }
      : { kind: m.kind, rank: a, best_rank: a, milestone: m.rank };
    await sendRankMail(st, m.type, params, m.amount);
    sent.push({ message_type: m.type, milestone: m.rank, amount: m.amount });
  }
  if (sent.length) await mailStore.refresh(st);
  return sent;
}

// Một trận vừa đổi hạng cao nhất: thư KC leo hạng (loại 7) + các mốc lần đầu còn thiếu.
// `before` = hạng cao nhất TRƯỚC trận, `after` = hạng hiện tại sau trận (state đã cập nhật best_rank).
async function arenaRankMails(st, before, after) {
  const out = [];
  const climb = await arenaClimbMail(st, before, after);
  if (climb) out.push(climb);
  return out.concat(await arenaMilestoneMails(st, before, after));
}

// Tick mọi nhân vật đang online (dùng cho endpoint test /__tick và vòng 60 s của server).
async function dueAll(nowSec) {
  const out = [];
  for (const st of S.onlineStates()) {
    try {
      const r = await due(st, nowSec);
      for (const job of r || []) {
        out.push({ character_id: Number(st.player.id), rank: job.rank, box_id: job.boxId, day: job.day });
      }
    } catch (e) {
      console.log("[side_effects] không phát được thư hạng: " + e.message);
    }
  }
  return out;
}

// Tick rẻ cho mỗi lệnh: chỉ reset bộ đếm (không ghi DB). Thư hạng do due()/dueAll() phát.
function tick(st, nowSec) {
  resetIfDue(st, nowSec);
  ACTIVITY.resetIfNewCycle(nowSec, st);
}

module.exports = {
  TABLE, RESET_HOUR, ARENA_MAIL_HOUR, DARK_MAIL_HOUR, ARENA_LIMITED_MAIL_HOUR, DIFFICULT_DAILY,
  dayKey, weekday, staminaWindow, mailDayAt, arenaMailDay, darkMailDay, arenaRankBox, arenaRank,
  dailyBag, dailyProgress, dailyDone, dailyWindows, resetIfDue, resetDayCounters, addDaily,
  advance, resolve, tick, due, dueAll, pendingArenaMail, pendingDarkMail,
  ARENA_MILESTONES, arenaMilestoneMails, arenaClimbMail, arenaRankMails,
  // Lệnh có trong bảng (audit đối chiếu: lệnh mới phải thuộc một nhóm, xem side_effect_audit.js).
  COMMANDS: Array.from(new Set(TABLE.map((r) => r.cmd))),
};
