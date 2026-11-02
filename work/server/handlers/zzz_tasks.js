// Ninja missions (nhiệm vụ) and the awake-task entry. Config.task is the whole mission table:
// chapter_id (the fight to play), box_id (drops), gold, team_exp, cost_sp, next_id (the chain).
// Config.hero.awake_task_ids is the per-hero awake chain (e.g. "16461/16462/16463").
// Shapes from the listeners: MissionView reads {task_id, today_count, total_count,
// gold_refresh_count} (MissionView.js:116-140) and AwakenView iterates GetHeroAwakeTasks as a map
// {task_id: 0|1} where 0 = not done yet (AwakenView.js:77-104).
// Before this file TaskInfo answered {} and GenerateAwakeTask answered an error, so "Nhận nhiệm vụ
// thức tỉnh" closed nothing and the mission screen stayed empty: a button that did nothing.
// Loads after zzz_charges.js and before zzz_unmodeled.js. RefreshTask/TaskSweep ở ĐÂY (bug #75/#76): hai
// lệnh này phải đổi nhiệm vụ + kiểm VIP/thể lực nên cần state nhiệm vụ, không chỉ trừ tiền.
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const S = require("../state");
const { E } = require("../errors");
const { counters } = require("../day_counters");

const GV = S.GV;
// BeforeTaskFight (z_seed_fight.js) opens the battle session; this file owns the mission side of it.
const SESSION = require("../fight_session");

const taskById = {};
CONF.task.forEach((t) => { taskById[t.id] = t; });
const heroById = {};
CONF.hero.forEach((h) => { heroById[h.id] = h; });
// Một dòng là BƯỚC NỐI của chuỗi khác khi có dòng trỏ tới nó bằng next_id.
const hasPrevTask = (id) => CONF.task.some((t) => Number(t.next_id) === Number(id));
// A mission chain starts at a row with weight > 0 (weight 0 marks a chain follower).
const firstTask = CONF.task.find((t) => Number(t.weight) > 0) || CONF.task[0];
// "Làm mới" đổi sang MỘT chuỗi khác (ExplainView_03): các chuỗi có weight > 0 là 33 dòng đầu chuỗi mà
// config đánh dấu chọn được (nhiem_vu.md mục 5); chuỗi weight 0 là bước nối của chuỗi khác.
const refreshable = CONF.task.filter((t) => Number(t.weight) > 0 && !hasPrevTask(t.id)).map((t) => t.id);
// Bug #151: nút "L.Mới" BẰNG KIM CƯƠNG chỉ ra nhiệm vụ bậc A hoặc S — dòng chữ ngay dưới nút là
// `LANSTR.MissionView_onlylevelAS` (MissionView.js:95). Bậc lấy từ client, không đoán:
// `resource/MissionRes.js:41-45` MISSIONLEVEL_A = 4, MISSIONLEVEL_S = 5 (getMissionIconByLevel
// MissionView.js:174-190 xếp A=4, B=3, C=2, D=1, S=5). Ứng viên = dòng ĐẦU chuỗi có weight > 0 ở
// đúng bậc đó (12 dòng: 4 bậc A 14071/14081/14091/14101 + 8 bậc S 15011..15101) — cùng luật chọn chuỗi
// của config `task.weight` như "Làm mới" bằng vàng, chỉ khác bậc (nhiem_vu.md mục 7).
const REFRESH_AS_LEVELS = [4, 5];
const refreshableAS = CONF.task.filter((t) => Number(t.weight) > 0 && !hasPrevTask(t.id) && REFRESH_AS_LEVELS.indexOf(Number(t.lv)) >= 0);
// Bậc S = `MISSIONLEVEL_S` của client (`resource/MissionRes.js:41-45`). Nhiệm vụ bậc S (gồm cả S thức
// tỉnh) KHÔNG được "H.T nhanh" — luật chủ game 2/11, bug #152.
const MISSION_LEVEL_S = 5;

// task().done: ids the player finished (awake chains read it back through GetHeroAwakeTasks).
// Per character (S.miscGet): a module-level object here made one player's mission progress show up
// in another player's mission screen (isolation_audit).
// misc.task = null (dữ liệu cũ trong characters.data) vẫn phải dựng lại được: miscGet chỉ tạo khi khoá
// CHƯA có, nên một null đã lỡ ghi sẽ làm TaskInfo/AfterTaskFight ném lỗi "Máy chủ đang gặp sự cố".
// `today` = SỐ LƯỢT ĐÁNH nhiệm vụ đã dùng HÔM NAY (bug #150). Tách hẳn khỏi `done` (tiến độ chuỗi):
// trước đây `today_count` đếm số bước đã xong trong chuỗi nên màn hình "Nhiệm vụ: x/y" là độ dài chuỗi.
const fresh = () => ({ id: firstTask.id, done: {}, today: 0 });
function task() {
  const t = S.miscGet("task", fresh) || (S.misc.task = fresh());
  // Dữ liệu cũ (trước #150) không có `today`: mặc định 0, không để NaN làm màn hình hỏng.
  if (!Number.isFinite(Number(t.today))) t.today = 0;
  if (!t.done) t.done = {};
  return t;
}

// LUẬT CHỦ GAME 2/11 (bug #150): `total_count` = số LƯỢT ĐÁNH nhiệm vụ trong NGÀY, không phải độ dài
// chuỗi. VIP ≤ 8 = 14 lượt; mỗi bậc VIP trên 8 thêm 2 lượt (VIP 9 = 16, VIP 10 = 18). Bộ đếm `today`
// reset lúc 05:00 qua side_effects.resetDayCounters (cùng mốc DailyGet "5点刷新").
const TASK_DAY_BASE = 14;
const TASK_DAY_VIP_FROM = 8;
const TASK_DAY_VIP_STEP = 2;
function dayLimit() {
  const vip = Number(S.attr.vip_lv) || 0;
  return TASK_DAY_BASE + Math.max(0, vip - TASK_DAY_VIP_FROM) * TASK_DAY_VIP_STEP;
}

function awakeChain(heroId) {
  const h = heroById[heroId];
  return String((h && h.awake_task_ids) || "").split("/").map(Number).filter((id) => taskById[id]);
}

// Mỗi bước nhiệm vụ thuộc MỘT chuỗi theo `next_id` (chuỗi nhiệm vụ thường và chuỗi thức tỉnh của từng
// ninja — `awake_task_ids` "16461/16462/16463" đúng là một chuỗi next_id). `done` = bước đã xong (tiến
// độ chuỗi), KHÔNG phải bộ đếm lượt/ngày (bug #150).
const chainOf = {};
// A chain starts at a row no other row points to with next_id (mission chains and the per-hero awake
// chains alike: awake_task_ids "16461/16462/16463" is exactly a next_id chain).
const hasPrev = {};
CONF.task.forEach((t) => { if (Number(t.next_id)) hasPrev[Number(t.next_id)] = true; });
CONF.task.filter((t) => !hasPrev[t.id]).forEach((t) => {
  const ids = [];
  let cur = t.id;
  while (cur && taskById[cur] && ids.indexOf(cur) < 0) { ids.push(cur); cur = Number(taskById[cur].next_id) || 0; }
  ids.forEach((id) => { chainOf[id] = ids; });
});

function taskView() {
  // Hết chuỗi mà còn lượt ⇒ màn hình phải hiện nhiệm vụ KẾ (không kẹt ở bước cuối đã xong).
  ensureActive();
  return {
    task_id: task().id,
    // Lượt ĐÁNH đã dùng hôm nay / số lượt của ngày (không phải tiến độ chuỗi — bug #150).
    today_count: Number(task().today) || 0,
    total_count: dayLimit(),
    // Bộ đếm làm mới bằng vàng trong ngày (MissionView.js:139 hiện "L.Mới: n/20"); trước đây hằng 0 nên
    // trừ 50.000 vàng xong màn hình vẫn ghi 0.
    gold_refresh_count: Number(counters().taskGold) || 0,
  };
}

// Chuỗi nhiệm vụ đã xong hết: không còn bước nào để "Hoàn thành nhanh"/đánh tiếp.
function chainDone() {
  const chain = chainOf[task().id] || [task().id];
  return chain.filter((id) => task().done[id]).length >= chain.length;
}

// Hết chuỗi nhưng CÒN LƯỢT ⇒ tự sang nhiệm vụ mới bằng đúng đường "Làm mới" hiện có (nextMissionId),
// không bắt người chơi trả tiền làm mới và cũng không kẹt ở bước cuối (bug #150). Khi MỌI chuỗi
// đều đã xong thì mở lại chính chuỗi vừa chọn (vẫn bị chặn bởi lượt/ngày nên không cày thêm được).
function ensureActive() {
  if (!chainDone()) return;
  task().id = nextMissionId();
  if (!chainDone()) return;
  const bag = task().done;
  (chainOf[task().id] || [task().id]).forEach((id) => { delete bag[id]; });
}

// Kiểm MỌI điều kiện của một bước TRƯỚC khi trừ bất cứ thứ gì (kim cương/thể lực) để lệnh lỗi không
// bao giờ mất tiền (bug #152). Trả { t } hoặc { error }.
function prepare() {
  if ((Number(task().today) || 0) >= dayLimit()) return { error: E.noUses("đánh nhiệm vụ") };
  ensureActive();
  const t = taskById[task().id];
  if (!t) return { error: E.taskMissing() };
  const cost = Number(t.cost_sp) || 0;
  if (Number((global.__player || S.attr).sp) < cost) return { error: E.sp(cost) };
  return { t };
}

// Trao thưởng cho MỘT bước: trừ `cost_sp`, +vàng +exp đội + đồ rơi, đánh dấu bước đã xong, tính MỘT
// lượt/ngày và sang bước kế. Dùng chung cho thắng trận (AfterTaskFight) và "Hoàn thành nhanh" (TaskSweep).
function settle(prep) {
  const t = prep.t;
  const pl = global.__player;
  if (pl) {
    pl.sp -= Number(t.cost_sp) || 0;
    // Thưởng vàng đi qua MỘT hàm trao thưởng (state.giveRewards, numbering TaskReward: 4 = vàng) để T5b
    // ghi ledger + đẩy PlayerAttr như mọi khoản thưởng khác.
    S.giveRewards([{ type: 4, item_id: 0, amount: Number(t.gold) || 0 }], "task");
  }
  S.addTeamExp(Number(t.team_exp) || 0);
  // Rơi đồ: MỌI dòng `box_drop` của `task.box_id` (config `task` KHÔNG có cột số món; client vẽ cả danh
  // sách dòng của box — MissionView.js:143-167).
  const items = S.boxDropRows(t.box_id);
  items.forEach((r) => S.grant(r));
  task().done[t.id] = 1;
  task().today = (Number(task().today) || 0) + 1;
  const next = Number(t.next_id);
  if (next && taskById[next]) task().id = next;
  // Vừa xong bước CUỐI của chuỗi ⇒ chuẩn bị nhiệm vụ mới ngay (client gửi TaskInfo tiếp theo).
  ensureActive();
  return { items, gold: Number(t.gold) || 0, exp: Number(t.team_exp) || 0 };
}

// Giữ hàm complete() cũ làm lối vào duy nhất cho "thắng trận" (AfterTaskFight).
function complete() {
  const prep = prepare();
  if (prep.error) return prep.error;
  return settle(prep);
}

// "Làm mới" = BỎ nhiệm vụ đang làm và nhận MỘT CHUỖI KHÁC (ExplainView_03). Chọn chuỗi kế tiếp trong
// danh sách chuỗi weight > 0 (vòng tròn), ưu tiên chuỗi chưa làm bước nào; tiến độ các chuỗi khác giữ
// nguyên ("làm mới không đụng tới tiến độ chuỗi khác" — nhiem_vu.md "Hiệu ứng phụ").
function nextMissionId() {
  const list = refreshable;
  if (!list.length) return Number(firstTask.id);
  const cur = Number(task().id);
  const base = list.indexOf(cur);
  const done = task().done;
  const at = (k) => list[base < 0 ? (k - 1) % list.length : (base + k) % list.length];
  for (let k = 1; k <= list.length; k++) {
    const id = at(k);
    if ((chainOf[id] || [id]).every((x) => !done[x])) return id;
  }
  for (let k = 1; k <= list.length; k++) if (at(k) !== cur) return at(k);
  return cur;
}

// Bug #151: "L.Mới" bằng KIM CƯƠNG chỉ được ra nhiệm vụ bậc A/S (MissionView_onlylevelAS). Chọn theo
// cột `weight` của config trong 12 dòng đầu chuỗi bậc A/S (refreshableAS); bỏ chính nhiệm vụ đang làm
// để một lần trả 30 KC luôn ĐỔI nhiệm vụ. Trả 0 khi không có dòng nào đủ điều kiện (caller báo lỗi
// TRƯỚC khi trừ tiền).
function nextMissionIdAS() {
  const list = refreshableAS.filter((t) => Number(t.id) !== Number(task().id));
  if (!list.length) return 0;
  const total = list.reduce((a, r) => a + (Number(r.weight) || 0), 0);
  if (!(total > 0)) return Number(list[0].id);
  let roll = Math.random() * total;
  for (const r of list) if ((roll -= Number(r.weight) || 0) < 0) return Number(r.id);
  return Number(list[list.length - 1].id);
}

// Giá + điều kiện của "Làm mới" (nhiem_vu.md mục 7): vàng 50.000 (tối đa 20 lần/ngày) hoặc 30 KC
// (cần VIP ≥ TASK_STONE_REFRESH_VIP_LIMIT = 5). Trả về lỗi hoặc null.
function chargeRefresh(kind) {
  if (kind === 1) {
    if (Number(counters().taskGold) >= Number(GV.TASK_GOLD_REFRESH_PER_DAY_COUNT)) return E.refreshLimit();
    const fail = S.charge(1, Number(GV.TASK_GOLD_REFRESH_COST));
    if (fail) return fail;
    counters().taskGold += 1;
    return null;
  }
  const needVip = Number(GV.TASK_STONE_REFRESH_VIP_LIMIT) || 0;
  if (Number(S.attr.vip_lv) < needVip) return E.noVip(needVip);
  return S.charge(2, Number(GV.TASK_STONE_REFRESH_COST));
}

module.exports = {
  TaskInfo: taskView,
  // Làm mới nhiệm vụ: trừ đúng giá rồi ĐỔI nhiệm vụ, trả state mới cùng dạng TaskInfo (client
  // MissionView.js:205-234 gọi thẳng setData(data.data) nên reply phải là TaskInfo, không phải {}).
  RefreshTask: (params = []) => {
    const kind = Number((params || [])[0]);
    if (kind !== 1 && kind !== 2) return E.invalid("kiểu làm mới nhiệm vụ phải là 1 (vàng) hoặc 2 (kim cương)");
    // #151: chọn nhiệm vụ bậc A/S TRƯỚC khi trừ tiền — không có dòng đủ điều kiện thì trả lỗi, không
    // mất kim cương.
    let picked = 0;
    if (kind === 2) {
      picked = nextMissionIdAS();
      if (!picked) return E.invalid("chưa có nhiệm vụ bậc A hoặc S để làm mới");
    }
    const fail = chargeRefresh(kind);
    if (fail) return fail;
    task().id = kind === 2 ? picked : nextMissionId();
    // Chuỗi vừa chọn đã xong hết (chơi lại chuỗi cũ) ⇒ mở lại đúng chuỗi đó. KHÔNG để ensureActive()
    // nhảy sang chuỗi khác bậc: nút L.Mới bằng KC phải giữ bậc A/S (#151).
    if (chainDone()) (chainOf[task().id] || [task().id]).forEach((id) => { delete task().done[id]; });
    return taskView();
  },
  // Mission battle result. The listener reads data.is_win to choose the reward or the failure
  // screen (FightScene.js:582-631); it used to be hard-coded to 1, so a lost fight paid out.
  AfterTaskFight: (params = []) => {
    if (!SESSION.take(S.currentPlayerId(), params[0], "task")) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    if (!win) return { is_win: 0, exp: 0, gold: 0, items: [] };
    const r = complete();
    // Lỗi (hết lượt/thiếu thể lực) phải hiện câu tiếng Việt: listener đọc `error_<code>` rồi về làng
    // (FightScene.js:586-598). Trước đây trả `is_win:1` với 0 thưởng ⇒ người chơi thấy màn thắng mà
    // không được gì (bug #150).
    if (r && r.error) return r;
    return { is_win: 1, exp: r.exp, gold: r.gold, items: r.items };
  },
  // "Hoàn thành nhanh" (MissionView.js:258-319 oneKeyComptele): cần VIP ≥ TASK_SWEEP_VIP_LIMIT = 7, còn
  // LƯỢT trong ngày (today_count < total_count), đủ 50 KC + thể lực của bước.
  // LUẬT CHỦ GAME 2/11 (bug #152): "H.T nhanh" **KHÔNG** dùng được cho nhiệm vụ bậc **S** (lv 5, kể cả
  // nhiệm vụ S thức tỉnh lấy qua GenerateAwakeTask) — bậc D/C/B/A vẫn quét bình thường. Kiểm bậc TRƯỚC
  // khi trừ bất cứ gì (KC/thể lực/lượt) nên lệnh lỗi không mất tiền; hết chuỗi thì tự sang nhiệm vụ mới.
  TaskSweep: () => {
    const needVip = Number(GV.TASK_SWEEP_VIP_LIMIT) || 0;
    if (Number(S.attr.vip_lv) < needVip) return E.noVip(needVip);
    // Chuỗi đã xong thì nhiệm vụ đang làm được đổi sang nhiệm vụ mới TRƯỚC khi xét bậc (đúng như
    // taskView/prepare vẫn làm), để bậc xét là bậc của nhiệm vụ thật sự sẽ bị quét.
    ensureActive();
    const cur = taskById[task().id];
    if (cur && Number(cur.lv) === MISSION_LEVEL_S) return E.taskSweepLevel();
    const prep = prepare();
    if (prep.error) return prep.error;
    const fail = S.charge(2, Number(GV.TASK_SEEEP_STONE_COST));
    if (fail) return fail;
    return settle(prep);
  },
  // The awake entry picks the first unfinished mission of that hero chain; the client then asks
  // TaskInfo and opens the mission screen on it.
  GenerateAwakeTask: (params = []) => {
    const chain = awakeChain(Number(params[0]) || 0);
    const next = chain.find((id) => !task().done[id]) || chain[chain.length - 1];
    if (next) task().id = next;
    return {};
  },
  GetHeroAwakeTasks: (params = []) => {
    const out = {};
    awakeChain(Number(params[0]) || 0).forEach((id) => { out[id] = task().done[id] ? 1 : 0; });
    return out;
  },
};
