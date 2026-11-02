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
// (bảng types), thanh_tuu.md, battle_pass.md, thu.md (thư loại 2 — thưởng hạng Đấu trường 21:00),
// diem_danh.md; config: ConfigData.daily_task, arena_rank_box, global_var.
const S = require("./state");
const ACTIVITY = require("./activity_store");
const mailStore = require("./mail_store");
// Bang hội: state chung của server (guild_store.js) — tài nguyên bang + lượt trong ngày.
const GUILD = require("./guild_store");

const CONF = S.CONFIG;
const NOW = () => Math.floor(Date.now() / 1000);
const DAY = 86400;

// Mốc ngày đổi 05:00 giờ server (client chú thích `DailyGet 5点刷新`: Command.js:173;
// chinh_phuc.md:61). activity_store đọc CÙNG mốc từ data/events.json (reset_hour) nên chỉ có một nguồn.
const RESET_HOUR = ACTIVITY.RESET_HOUR;

// Thư thưởng hạng Đấu trường hằng ngày gửi lúc 21:00 (thu.md "Thưởng hạng Đấu Trường";
// client Command.js chú thích lệnh GMSendArenaReward "九点发送竞技场奖励"). Chuỗi vn ghi "8 giờ tối
// (GMT+8)" — hai nguồn lệch nhau, chọn 21:00 giờ server theo chú thích lệnh.
const ARENA_MAIL_HOUR = 21;

// ---------------------------------------------------------------------------------------------
// BẢNG: lệnh -> bộ đếm phải tăng.
//   daily    : task_type của ConfigData.daily_task (nhiệm vụ ngày — "Nhiệm vụ" ở menu thả xuống)
//   activity : types của bảng sự kiện (hoạt động, hoat_dong.md mục 3; tiến độ do activity_store giữ)
//   win      : chỉ tính khi params[1] = thắng
//   fight    : độ khó lấy từ phiên trận vừa kết thúc (After*Fight không gửi kèm ải)
//   chapter  : độ khó lấy từ bảng chapter theo params[0] (càn quét ải)
// ---------------------------------------------------------------------------------------------
// chapter.difficult -> task_type nhiệm vụ ngày (Mission.js: 3 普通副本, 4 精英副本, 5 英雄副本,
// 6 忍者试炼, 9 狩猎森林, 18 尾兽讨伐). difficult 7 (nhiệm vụ Ninja) / 9 (Học viện) / 16 (ải ác mộng)
// không có dòng daily_task tương ứng ⇒ không tính.
const DIFFICULT_DAILY = { 1: 3, 2: 4, 3: 5, 4: 6, 5: 9, 8: 18 };

const TABLE = [
  // --- đăng nhập / điểm danh / nhiệm vụ ngày tự nhận ---
  { cmd: "Login", key: "Login", activity: { 7: 1 }, why: "đăng nhập tích luỹ (types 7) đếm mỗi ngày một lần", src: "hoat_dong.md mục 3 types 7" },

  // --- shop / rương ---
  { cmd: "BuyBox", daily: { 2: 1 }, key: "BuyBox/open", why: "mở rương ở Shop Bí Kíp (type 2 = 宝箱)", src: "nhiem_vu_ngay.md bảng type 2" },
  // Rương 10 lần bằng kim cương = chiêu mộ ×10 (types 8); đánh 1 lượt thì không tính.
  { cmd: "BuyBox", when: (p) => Number((p || [])[0]) === 2 && Number((p || [])[1]) === 10, key: "BuyBox/ten", activity: { 8: 1 }, why: "chiêu mộ ×10 bằng kim cương", src: "hoat_dong.md mục 3 types 8" },
  // Dùng vật phẩm = tiêu hao vật phẩm (types 10), cộng theo SỐ LƯỢNG đã dùng.
  { cmd: "UseItem", key: "UseItem", activity: { 10: (p) => Math.max(1, Number((p || [])[2]) || 1) }, why: "tiêu hao vật phẩm trong túi", src: "hoat_dong.md mục 3 types 10" },
  { cmd: "BuyGoods2", when: (p) => Number((p || [])[0]) === 2001, key: "BuyGoods2/gold", daily: { 14: 1 }, activity: { 17: 1 }, why: "mua vàng bằng kim cương (goods2 2001)", src: "nhiem_vu_ngay.md type 14; hoat_dong.md types 17" },
  { cmd: "BuyGoods2", when: (p) => Number((p || [])[0]) === 1001, key: "BuyGoods2/sp", activity: { 16: 1 }, why: "mua thể lực (goods2 1001)", src: "hoat_dong.md types 16" },

  // --- chế độ chiến đấu ---
  { cmd: "ArenaFight", key: "ArenaFight", daily: { 8: 1 }, activity: { 12: 1 }, why: "khiêu chiến đấu trường", src: "nhiem_vu_ngay.md type 8; hoat_dong.md types 12; dau_truong.md" },
  { cmd: "Lucky", key: "Lucky", activity: { 19: (p) => Math.max(1, Number((p || [])[2]) || 1) }, why: "quay vòng quay (tính cả quay 10)", src: "hoat_dong.md types 19" },
  { cmd: "AfterNinjaFight", key: "AfterNinjaFight", win: true, daily: { 11: 1 }, why: "Tranh Bá thắng một đợt", src: "nhiem_vu_ngay.md type 11 (忍者争霸)" },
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
  { cmd: "AfterNoEndTowerFight", key: "AfterNoEndTowerFight", win: true, daily: { 20: 1 }, why: "thắng một tầng Tháp vô tận", src: "nhiem_vu_ngay.md type 20" },
  { cmd: "AfterSchoolFight", key: "AfterSchoolFight", win: true, activity: { 21: 1 }, why: "xong một khoá Học viện (đánh)", src: "hoat_dong.md types 21" },
  { cmd: "CompleteSchoolWithoutFight", key: "CompleteSchoolWithoutFight", activity: { 21: 1 }, why: "xong một khoá Học viện (không đánh)", src: "hoat_dong.md types 21" },
  { cmd: "SchoolSweep", key: "SchoolSweep", activity: { 21: 1 }, why: "xong một khoá Học viện (càn quét)", src: "hoat_dong.md types 21" },

  // --- ải / chế độ theo ải: task_type theo độ khó ---
  { cmd: "AfterFight", key: "AfterFight", fight: true, why: "thắng ải theo độ khó (thường/tinh anh/anh hùng/Thí luyện/Săn bắt/Chinh phục)", src: "nhiem_vu_ngay.md type 3/4/5/6/9/18" },
  { cmd: "AfterSpecialFight", key: "AfterSpecialFight", fight: true, why: "như AfterFight (client chế độ đặc biệt dùng AfterFight)", src: "nhiem_vu_ngay.md" },
  { cmd: "Sweep", key: "Sweep", chapter: true, why: "càn quét ải đã qua = thắng lại ải đó", src: "nhiem_vu_ngay.md type 3/4/5/6/9/18" },
  { cmd: "SweepSpecial", key: "SweepSpecial", chapter: true, why: "càn quét chế độ đặc biệt", src: "nhiem_vu_ngay.md" },

  // --- ninja / vĩ thú ---
  { cmd: "UpgradeSkill", key: "UpgradeSkill", daily: { 7: 1 }, why: "nâng một kỹ năng", src: "nhiem_vu_ngay.md type 7" },
  { cmd: "UnlockBreast", key: "UnlockBreast", daily: { 10: 1 }, why: "mở khoá Vĩ thú (người chơi #4)", src: "nhiem_vu_ngay.md type 10" },
  { cmd: "UpgradeBeastByEquip", key: "UpgradeBeastByEquip", daily: { 10: 1 }, why: "nâng Vĩ thú bằng trang bị (người chơi #4)", src: "nhiem_vu_ngay.md type 10" },
  { cmd: "UpgradeBeastByStone", key: "UpgradeBeastByStone", daily: { 10: 1 }, why: "nâng Vĩ thú bằng đá (người chơi #4)", src: "nhiem_vu_ngay.md type 10" },
];

// Battle pass KHÔNG nằm trong bảng trên: tính năng dev-only, không có bảng config nào (battle_pass.md)
// và đặc tả chốt "XP chỉ tăng bằng BattlePassRedeem", không liên kết nhiệm vụ/thành tựu/thư. Hành động
// nào cũng KHÔNG được đụng tới XP/claim của battle pass — side_effect_audit kiểm đúng điều đó.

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
  if (st.goods2Count) for (const k of Object.keys(st.goods2Count)) st.goods2Count[k] = 0;
  if (st.misc) st.misc.shopSold = {};
  // Cứ Điểm: lượt chiếm / lượt cướp trong ngày (MineralExplain_5 "làm mới mỗi ngày").
  if (st.misc && st.misc.minerals) { st.misc.minerals.dug = 0; st.misc.minerals.plunder = 0; }
  // Ải Săn Bắt / Thí Luyện: lượt/ngày + mốc hồi reset mỗi ngày (TrainChooseView.js:54-59).
  if (st.misc) st.misc.specialFight = {};
  // Bộ đếm ngày dùng chung (state.dayCount: "Bắt đầu lại" Tranh Bá…).
  if (st.misc) st.misc.dayCounts = {};
  // Bộ đếm của các lệnh trả phí trong ngày (làm mới nhiệm vụ bằng vàng — TASK_GOLD_REFRESH_PER_DAY_COUNT,
  // mua lượt loa thế giới) — work/server/day_counters.js.
  if (st.misc && st.misc.chargesCounters) { st.misc.chargesCounters.taskGold = 0; st.misc.chargesCounters.chat = 0; }
  // Lượt đánh ải + số lần mua thêm lượt (chapter_count.js) cũng là bộ đếm "hôm nay".
  if (st.misc) st.misc.chapterCount = {};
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
  const bumped = { daily: {}, activity: {} };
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
    if (row.daily) for (const [t, n] of Object.entries(row.daily)) add(bumped.daily, t, n);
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
  const bumped = skipLogin ? { daily: {}, activity: {} } : resolve(ctx);
  for (const [t, n] of Object.entries(bumped.daily)) addDaily(st, t, n);
  for (const [t, n] of Object.entries(bumped.activity)) ACTIVITY.bumpType(t, n, st);
  return bumped;
}

// ---------------------------------------------------------------------------------------------
// Thư thưởng hạng Đấu trường hằng ngày (người chơi #6). Nguồn: bảng `arena_rank_box` (hạng →
// box_id), thư loại 2 (Mail.TYPE_PK). Phát bằng cách ghi một dòng vào bảng `mail` — hòm thư của game
// đọc chính bảng đó (T7b) nên thư hiện ngay trong game và còn nguyên sau restart.
// Chạy theo nhân vật (mỗi state biết lần phát gần nhất) nên người chơi offline vẫn nhận được ở lần
// đăng nhập kế tiếp, và mốc 21:00 không phụ thuộc việc server có ai online hay không.
// ---------------------------------------------------------------------------------------------
const arenaBag = (st) => {
  const s = stateOf(st);
  if (!s.misc.sideArena) s.misc.sideArena = { mailDay: "" };
  return s.misc.sideArena;
};

// Ngày của kỳ thưởng đang tới hạn: trước 21:00 thì vẫn là kỳ của hôm qua.
function arenaMailDay(nowSec) {
  const d = new Date((Number(nowSec) || NOW()) * 1000);
  if (d.getHours() < ARENA_MAIL_HOUR) d.setDate(d.getDate() - 1);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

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
  // nhân vật). Thư đầu tiên tới ở mốc 21:00 của kỳ kế tiếp.
  if (!bag.mailDay) { bag.mailDay = day; return null; }
  // Chỉ phát kỳ MỚI hơn kỳ đã phát (ngày dạng YYYY-MM-DD so sánh chuỗi được): đồng hồ test lùi về kỳ
  // cũ thì không gửi lại kỳ đã gửi.
  if (day <= bag.mailDay) return null;
  const rank = arenaRank(st);
  const row = arenaRankBox(rank);
  if (!row) return null;
  return { day, rank, boxId: Number(row.box_id) };
}

// Ghi thư vào bảng `mail` + nạp lại hòm thư của nhân vật. Đánh dấu "đã phát" TRƯỚC khi await để hai
// lần tick chồng nhau không gửi hai thư (mỗi nhân vật chỉ một nơi ghi state của mình).
async function sendArenaMail(st, job) {
  arenaBag(st).mailDay = job.day;
  await mailStore.sendSystem(st.player.id, {
    message_type: 2, box_id: job.boxId, params: { rank: job.rank },
    title: "", body: "", send_name: "Hệ thống", source: "arena_rank",
  });
  await mailStore.refresh(st);
  return job;
}

// Tick một nhân vật: reset bộ đếm theo ngày + phát thư hạng còn thiếu. Async vì phải ghi DB.
// ACTIVITY giữ tiến độ trong S.misc của NHÂN VẬT ĐANG CHỌN (S.miscGet), nên phải trỏ state vào đúng
// nhân vật rồi trả lại như cũ — nếu không, vòng tick sẽ reset tiến độ của nhân vật khác.
async function due(st, nowSec) {
  resetIfDue(st, nowSec);
  ACTIVITY.resetIfNewCycle(nowSec, st);
  const job = pendingArenaMail(st, nowSec);
  if (!job) return null;
  return sendArenaMail(st, job);
}

// ---------------------------------------------------------------------------------------------
// Hai thư MỐC của Đấu trường (bug #48, sửa lại ở bug #133): loại 6 = "Lần đầu vào top 2000 Đấu Trường"
// (Mail.TYPE_ARENA_FIRST_IN_2K, MailReward_pkfirst2k) và loại 7 = "Thưởng xếp hạng đấu trường vượt
// cấp" (Mail.TYPE_ARENA_BEST_RANK_CHANGE, MailReward_pkbestrankchange). Tên gốc của loại 7 là
// "竞技场历史最高排名奖励" = "thưởng hạng cao nhất từng đạt" ⇒ đây là thư THƯỞNG, phải có quà.
//
// NGUỒN SỐ KC: mốc hạng = MỘT dòng bảng `arena_rank_box` — client hiện đúng bảng này ở màn Quy tắc
// (`PkExplain.js:23-26` lấy `Config.pkReward[].box_id`, `mainCtrl/Config.js:886-896` nạp cột `box_id`),
// nội dung rương = `box_drop[box_id]` (vàng type 4, KC type 5, điểm đấu trường type 9). Không có bảng
// config nào khác cho thư mốc hạng: cột `box_id2` là rương Lôi Đài (`box` 81001 "影之竞技场-1-1") và
// `box_id_3` là rương liên server (`box` 81101 "跨服宝箱1"). Vì vậy:
//   · loại 7 = mỗi mốc hạng vượt qua trong trận ⇒ MỘT thư, mang rương của chính mốc đó (leo nhiều mốc
//     trong một trận thì đủ từng mốc, không phát trùng: cờ `bag.tiers` + `params.kind` + unique index
//     `mail_kind_uniq` migration 007);
//   · loại 6 = lần ĐẦU vào top 2000, đúng MỘT lần, mang rương của mốc hạng mà hạng mới rơi vào.
// Hạng 201..2000 KHÔNG có dòng nào trong `arena_rank_box` ⇒ không có nguồn KC (thu.md: "hạng > 200
// không có dòng ⇒ không có thưởng"), khi đó thư loại 6 vẫn phát nhưng `box_id` = 0 — ghi rõ "chưa xác
// định" thay vì bịa số.
const ARENA_TOP_2000 = 2000;

const arenaTiers = () => CONF.arena_rank_box
  .map((r) => ({ start: Number(r.rank_start), end: Number(r.rank_end), boxId: Number(r.box_id) }))
  .filter((t) => t.start > 0 && t.end >= t.start && t.boxId > 0);

// Mốc hạng chứa `rank` (null khi hạng ngoài mọi dòng).
function arenaTierOf(rank) {
  const r = Number(rank) || 0;
  return arenaTiers().find((t) => r >= t.start && r <= t.end) || null;
}

// Các mốc hạng mà hạng cao nhất vừa VƯỢT QUA khi đi từ `before` xuống `after` (số hạng nhỏ hơn = cao
// hơn): mốc nằm trọn trong [after, before-1].
function arenaTiersCrossed(before, after) {
  const b = Number(before) || 0, a = Number(after) || 0;
  if (!(a > 0 && b > a)) return [];
  return arenaTiers().filter((t) => t.start >= a && t.end <= b - 1);
}

function sendRankMail(st, message_type, params, boxId) {
  if (!st || !st.player || !st.player.id) return null;
  return mailStore.sendSystem(st.player.id, {
    message_type, box_id: Math.max(0, Number(boxId) || 0), params, title: "", body: "", send_name: "Hệ thống",
    source: message_type === 6 ? "arena_first_2k" : "arena_best_rank",
  }).then(() => mailStore.refresh(st))
    .catch((e) => console.log("[arena-mail] không gửi được thư loại " + message_type + ": " + e.message));
}

// Thư mốc hạng của MỘT trận vừa đổi hạng cao nhất: loại 6 (lần đầu top 2000) + loại 7 cho từng mốc
// vượt qua. `before` = hạng cao nhất TRƯỚC trận (0 = chưa từng có), `after` = hạng hiện tại sau trận.
function arenaRankMails(st, before, after) {
  if (!st || !st.player || !st.player.id) return [];
  const bag = arenaBag(st);
  const a = Number(after) || 0;
  if (!(a > 0)) return [];
  const sent = [];
  // Mốc đã trả qua thư loại 6 — không phát lại bằng thư loại 7 (chống nhân đôi phần thưởng).
  let paidTier = null;
  if (!bag.first2k && a <= ARENA_TOP_2000) {
    const tier = arenaTierOf(a);
    bag.first2k = 1;
    sendRankMail(st, 6, { kind: "arena_first_2k", rank: a }, tier ? tier.boxId : 0);
    if (tier) paidTier = tier.start;
    sent.push({ message_type: 6, rank: a, box_id: tier ? tier.boxId : 0 });
  }
  if (!bag.tiers || typeof bag.tiers !== "object" || Array.isArray(bag.tiers)) bag.tiers = {};
  for (const t of arenaTiersCrossed(before, a)) {
    const key = String(t.start);
    if (bag.tiers[key]) continue;
    bag.tiers[key] = 1;
    if (paidTier === t.start) continue; // mốc này đã trả ở thư loại 6 của cùng trận
    sendRankMail(st, 7, { kind: "arena_best_rank_tier_" + t.start, rank: a, best_rank: a, tier: t.start }, t.boxId);
    sent.push({ message_type: 7, rank: t.start, box_id: t.boxId });
  }
  return sent;
}

// Tick mọi nhân vật đang online (dùng cho endpoint test /__tick và vòng 60 s của server).
async function dueAll(nowSec) {
  const out = [];
  for (const st of S.onlineStates()) {
    try {
      const r = await due(st, nowSec);
      if (r) out.push({ character_id: Number(st.player.id), rank: r.rank, box_id: r.boxId, day: r.day });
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
  TABLE, RESET_HOUR, ARENA_MAIL_HOUR, DIFFICULT_DAILY,
  dayKey, weekday, staminaWindow, arenaMailDay, arenaRankBox, arenaRank,
  dailyBag, dailyProgress, dailyDone, dailyWindows, resetIfDue, resetDayCounters, addDaily,
  advance, resolve, tick, due, dueAll, pendingArenaMail,
  arenaTierOf, arenaTiersCrossed, arenaRankMails,
  // Lệnh có trong bảng (audit đối chiếu: lệnh mới phải thuộc một nhóm, xem side_effect_audit.js).
  COMMANDS: Array.from(new Set(TABLE.map((r) => r.cmd))),
};
