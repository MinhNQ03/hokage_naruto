// Ninja missions (nhiệm vụ) and the awake-task entry. Config.task is the whole mission table:
// chapter_id (the fight to play), box_id (drops), gold, team_exp, cost_sp, next_id (the chain).
// Config.hero.awake_task_ids is the per-hero awake chain (e.g. "16461/16462/16463").
// Shapes from the listeners: MissionView reads {task_id, today_count, total_count,
// gold_refresh_count} (MissionView.js:116-140) and AwakenView iterates GetHeroAwakeTasks as a map
// {task_id: 0|1} where 0 = not done yet (AwakenView.js:77-104).
// Before this file TaskInfo answered {} and GenerateAwakeTask answered an error, so "Nhận nhiệm vụ
// thức tỉnh" closed nothing and the mission screen stayed empty: a button that did nothing.
// Loads after zzz_charges.js (RefreshTask keeps its charge logic there) and before zzz_unmodeled.js.
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const S = require("../state");
const { E } = require("../errors");
// BeforeTaskFight (z_seed_fight.js) opens the battle session; this file owns the mission side of it.
const SESSION = require("../fight_session");

const taskById = {};
CONF.task.forEach((t) => { taskById[t.id] = t; });
const heroById = {};
CONF.hero.forEach((h) => { heroById[h.id] = h; });
// A mission chain starts at a row with weight > 0 (weight 0 marks a chain follower).
const firstTask = CONF.task.find((t) => Number(t.weight) > 0) || CONF.task[0];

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
    gold_refresh_count: 0,
  };
}

// Cost and rewards of the current mission come from its config row, never from constants.
// Used by both the instant sweep and the mission battle's AfterTaskFight (same payout, same chain).
function complete() {
  const t = taskById[task().id];
  if (!t) return E.taskMissing();
  const pl = global.__player;
  const cost = Number(t.cost_sp) || 0;
  if (pl && (pl.sp || 0) < cost) return E.sp(cost);
  if (pl) {
    pl.sp -= cost;
    pl.gold = (pl.gold || 0) + (Number(t.gold) || 0);
  }
  S.addTeamExp(Number(t.team_exp) || 0);
  const items = [];
  const n = Math.max(1, Number(t.min_box_drop) || 1);
  for (let i = 0; i < n; i++) {
    const r = S.drawFrom(t.box_id);
    if (r) { S.grant(r); items.push(r); }
  }
  task().done[t.id] = 1;
  const next = Number(t.next_id);
  if (next && taskById[next]) task().id = next;
  return { items, gold: Number(t.gold) || 0, exp: Number(t.team_exp) || 0 };
}

module.exports = {
  TaskInfo: taskView,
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
  TaskSweep: complete,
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
