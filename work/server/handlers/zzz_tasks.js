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

// task().done: ids the player finished (awake chains read it back through GetHeroAwakeTasks).
// Per character (S.miscGet): a module-level object here made one player's mission progress show up
// in another player's mission screen (isolation_audit).
// misc.task = null (dữ liệu cũ trong characters.data) vẫn phải dựng lại được: miscGet chỉ tạo khi khoá
// CHƯA có, nên một null đã lỡ ghi sẽ làm TaskInfo/AfterTaskFight ném lỗi "Máy chủ đang gặp sự cố".
const fresh = () => ({ id: firstTask.id, done: {} });
const task = () => S.miscGet("task", fresh) || (S.misc.task = fresh());

function awakeChain(heroId) {
  const h = heroById[heroId];
  return String((h && h.awake_task_ids) || "").split("/").map(Number).filter((id) => taskById[id]);
}

// The screen shows "Nhiệm vụ: done/total" (LANSTR.MissionView_complete), so total is the length of
// the chain the current mission belongs to (next_id links) and done is how much of it is finished.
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
  const chain = chainOf[task().id] || [task().id];
  return {
    task_id: task().id,
    today_count: chain.filter((id) => task().done[id]).length,
    total_count: chain.length,
    // Bộ đếm làm mới bằng vàng trong ngày (MissionView.js:139 hiện "L.Mới: n/20"); trước đây hằng 0 nên
    // trừ 50.000 vàng xong màn hình vẫn ghi 0.
    gold_refresh_count: Number(counters().taskGold) || 0,
  };
}

// Chuỗi nhiệm vụ đã xong hết: không còn bước nào để "Hoàn thành nhanh"/đánh tiếp (MissionView.js:265-269
// tự chặn bằng today_count >= total_count — server phải chặn cùng luật, nếu không bấm hai lần vẫn trả thưởng).
function chainDone() {
  const chain = chainOf[task().id] || [task().id];
  return chain.filter((id) => task().done[id]).length >= chain.length;
}

// Cost and rewards of the current mission come from its config row, never from constants.
// Used by both the instant sweep and the mission battle's AfterTaskFight (same payout, same chain).
function complete() {
  const t = taskById[task().id];
  if (!t) return E.taskMissing();
  if (chainDone()) return E.invalid("nhiệm vụ này đã hoàn thành hết — hãy bấm Làm mới để nhận nhiệm vụ khác");
  const pl = global.__player;
  const cost = Number(t.cost_sp) || 0;
  if (pl && (pl.sp || 0) < cost) return E.sp(cost);
  if (pl) {
    pl.sp -= cost;
    // Thưởng vàng đi qua MỘT hàm trao thưởng (state.giveRewards, numbering TaskReward: 4 = vàng) để T5b
    // ghi ledger + đẩy PlayerAttr như mọi khoản thưởng khác.
    S.giveRewards([{ type: 4, item_id: 0, amount: Number(t.gold) || 0 }], "task");
  }
  S.addTeamExp(Number(t.team_exp) || 0);
  // Rơi đồ: MỌI dòng `box_drop` của `task.box_id` (config `task` KHÔNG có cột số món; client vẽ cả danh
  // sách dòng của box — MissionView.js:143-167 — nên con số cũ `Math.max(1, min_box_drop || 1)` = 1 món là
  // bịa, và người chơi chỉ nhận 1 trong 3 món mà màn hình liệt kê).
  const items = S.boxDropRows(t.box_id);
  items.forEach((r) => S.grant(r));
  task().done[t.id] = 1;
  const next = Number(t.next_id);
  if (next && taskById[next]) task().id = next;
  return { items, gold: Number(t.gold) || 0, exp: Number(t.team_exp) || 0 };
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
    const fail = chargeRefresh(kind);
    if (fail) return fail;
    task().id = nextMissionId();
    return taskView();
  },
  // Mission battle result. The listener reads data.is_win to choose the reward or the failure
  // screen (FightScene.js:582-631); it used to be hard-coded to 1, so a lost fight paid out.
  AfterTaskFight: (params = []) => {
    if (!SESSION.take(S.currentPlayerId(), params[0], "task")) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    if (!win) return { is_win: 0, exp: 0, gold: 0, items: [] };
    const r = complete();
    if (r && r.error) return { is_win: 1, exp: 0, gold: 0, items: [] };
    return { is_win: 1, exp: r.exp, gold: r.gold, items: r.items };
  },
  // "Hoàn thành nhanh" (MissionView.js:258-319 oneKeyComptele): cần VIP ≥ TASK_SWEEP_VIP_LIMIT = 7, còn
  // bước để làm (today_count < total_count) và đủ 50 KC + thể lực của bước. Trước đây là `complete` trần:
  // ai gọi lặp vẫn được trả vàng/exp/rơi (và mất 0 KC).
  TaskSweep: () => {
    const needVip = Number(GV.TASK_SWEEP_VIP_LIMIT) || 0;
    if (Number(S.attr.vip_lv) < needVip) return E.noVip(needVip);
    if (chainDone()) return E.invalid("nhiệm vụ này đã hoàn thành hết — hãy bấm Làm mới để nhận nhiệm vụ khác");
    const t = taskById[task().id];
    if (!t) return E.taskMissing();
    const cost = Number(t.cost_sp) || 0;
    if (Number(S.attr.sp) < cost) return E.sp(cost);
    const fail = S.charge(2, Number(GV.TASK_SEEEP_STONE_COST));
    if (fail) return fail;
    return complete();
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
