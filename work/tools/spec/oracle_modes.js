// Spec oracle — nhóm TSb (chế độ / hằng ngày / sự kiện). Tính giá trị KỲ VỌNG từ config thật
// (work/decoded/res_vn/res/ConfigData.json), để delta_audit và TJ so sánh thay vì tự viết số.
// Mọi hàm trả số/object lấy trực tiếp từ config; nguồn ghi ngay trên hàm (bảng.cột / file:dòng).
const path = require("path");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const by = (rows, key) => {
  const m = {};
  for (const r of rows) m[r[key]] = r;
  return m;
};
const group = (rows, key) => {
  const m = {};
  for (const r of rows) (m[r[key]] = m[r[key]] || []).push(r);
  return m;
};

// ---------------------------------------------------------------------------
// Bảng tra
// ---------------------------------------------------------------------------
const chapter = by(CONF.chapter, "id"); // ConfigData.chapter
const level = by(CONF.level, "level"); // ConfigData.level (cấp đội)
const boxDrop = group(CONF.box_drop, "box_id"); // ConfigData.box_drop
const achievement = by(CONF.achievement, "id"); // ConfigData.achievement
const school = by(CONF.school, "id"); // ConfigData.school
const towerRank = CONF.tower.slice(); // ConfigData.tower (35 dòng: hạng → rương tháp vô hạn)
const signIn = CONF.sign_in.slice(); // ConfigData.sign_in
const globalVar = {};
for (const g of CONF.global_var) globalVar[g.k] = g.v_string; // ConfigData.global_var.k → v_string

// Chapter.js:9-34 — mã độ khó dùng chung cho mọi chế độ.
const DIFFICULT = {
  normal: 1, // ải thường
  elite: 2, // ải elite
  hero: 3, // ải anh hùng
  trial: 4, // Thí luyện (忍者试炼)
  hunt: 5, // Săn bắt (狩猎森林)
  crusade: 6, // Tranh Bá (忍者争霸)
  mission: 7, // Nhiệm vụ
  tails: 8, // Chinh phục / Vĩ thú (尾兽讨伐)
  school: 9, // Học viện
  endless10: 10, // Tháp vô hạn 1
  endless11: 11,
  endless12: 12,
  endless13: 13,
  endless14: 14,
  worldBoss: 15, // Boss thế giới
  nightmare: 16, // ải ác mộng
};

// RewardPopup.js:45-56 — TaskReward dùng cho thành tựu / điểm danh / thư (KHÁC ActiveItem của sự kiện).
const TASK_REWARD = {
  1: "item", 2: "equip", 3: "team_exp", 4: "gold", 5: "stone",
  6: "soul", 7: "equip_debris", 8: "sp", 9: "group_coin", 10: "vip_exp",
};
// ConfigBoxDrop.js:6-20 — kiểu rơi trong box_drop.
const BOX_DROP = {
  1: "item", 2: "equip", 3: "hero", 4: "gold", 5: "stone", 6: "soul", 7: "equip_debris",
  8: "crusade_point", 9: "arena_point", 10: "sp", 11: "shadow_coin", 12: "vip_exp", 13: "ninja_tool",
};

const numRows = (difficult, from, to) =>
  CONF.chapter.filter((r) => r.difficult === difficult && r.id >= from && r.id <= to).length;

// ---------------------------------------------------------------------------
// Cốt truyện / ải
// ---------------------------------------------------------------------------
// chapter.cost_sp / team_exp / hero_exp / coin — giá và thưởng của 1 ải.
function chapterCost(id) {
  const r = chapter[id];
  if (!r) return null;
  return { sp: r.cost_sp || 0, teamExp: r.team_exp || 0, heroExp: r.hero_exp || 0, gold: r.coin || 0 };
}

// FightScene.js:575-576 — 3 sao trừ 1 mỗi ninja mình tử trận, tối thiểu 1.
function starsForDeaths(deadUnits) {
  return Math.max(1, 3 - Math.max(0, Number(deadUnits) || 0));
}

// FightEndView.js:129 — lần đầu 3 sao nhân 3 vàng, chỉ cho ải có id < 55000.
function goldForClear(id, stars, isFirst3Star) {
  const r = chapter[id];
  if (!r) return 0;
  const triple = isFirst3Star && Number(stars) >= 3 && id < 55000;
  return (r.coin || 0) * (triple ? 3 : 1);
}

// chapter.min_box_drop / max_box_drop + box_drop của box (chapterId - 40000).
function chapterDrops(id) {
  const r = chapter[id];
  if (!r) return null;
  return {
    boxId: id - 40000,
    min: r.min_box_drop || 0,
    max: r.max_box_drop || 0,
    pool: (boxDrop[id - 40000] || []).map((d) => ({
      kind: BOX_DROP[d.type] || d.type, item_id: d.item_id, amount: d.amount, weight: d.weight,
    })),
  };
}

// goods2 9201 dòng resetCount+1 — giá mua thêm lượt đánh ải (FightGoView.js:739-745).
function extraAttemptRow(resetCount) {
  const rows = CONF.goods2.filter((r) => r.id === 9201);
  return rows[(Number(resetCount) || 0) + 1] || null;
}

// FightGoView.js:692 — lượt hiển thị = per_day_count * (multi + 1).
function chapterAttempts(id, multi) {
  const r = chapter[id];
  if (!r) return 0;
  return (r.per_day_count || 0) * ((Number(multi) || 0) + 1);
}

// FightGoView.js:699-727 — số lượt càn quét tối đa client cho chọn.
function sweepMaxCount(remaining, tickets, cap) {
  const c = cap === undefined ? 10 : cap;
  const r = Math.max(0, Number(remaining) || 0);
  const t = Math.max(0, Number(tickets) || 0);
  if (r < t) return Math.min(r, c);
  return Math.min(t > 0 ? t : r, c);
}

// achievement target_type 8 + target_quality = trang bản đồ; target_count = mốc sao (MapMain.js:825-835).
function starBoxes(page) {
  return CONF.achievement
    .filter((r) => r.target_type === 8 && (page === undefined || r.target_quality === Number(page)))
    .sort((a, b) => a.target_quality - b.target_quality || a.target_count - b.target_count);
}

// Thưởng của 1 dòng achievement theo TaskReward (RewardPopup.js:45-56).
function achievementRewards(id) {
  const r = achievement[id];
  if (!r) return [];
  const out = [];
  const push = (type, itemId, count) => {
    if (type > 0) out.push({ kind: TASK_REWARD[type] || type, item_id: itemId, amount: count });
  };
  push(r.item1_type, r.item1_id, r.item1_count);
  push(r.item2_type, r.item2_id, r.item2_count);
  push(r.item3_type, r.item3_id, r.item_3_count);
  return out;
}

// Số ải mỗi độ khó (id như client: Thường 50011..50168, Elite 51011..51168, Anh Hùng 52011..52168,
// Ác Mộng 53011..53168).
function chapterCounts() {
  return {
    normal: numRows(DIFFICULT.normal, 50011, 50999),
    elite: numRows(DIFFICULT.elite, 51011, 51999),
    hero: numRows(DIFFICULT.hero, 52011, 52999),
    nightmare: numRows(DIFFICULT.nightmare, 53011, 53999),
  };
}

// ---------------------------------------------------------------------------
// Cấp đội / thể lực
// ---------------------------------------------------------------------------
// ConfigData.level: upg_exp = exp cần để lên cấp kế, init_sp = trần thể lực của cấp.
function teamLevelRow(lv) {
  return level[lv] || null;
}
function teamExpToNext(lv) {
  const r = level[lv];
  return r ? r.upg_exp : null;
}
function maxStamina(lv) {
  const r = level[lv];
  return r ? r.init_sp : null;
}
// global_var.INTERVAL_SP / PER_SP_ADD — hồi thể lực.
function staminaRegenSeconds(missing) {
  const per = Number(globalVar.PER_SP_ADD) || 1;
  const sec = Number(globalVar.INTERVAL_SP) || 60;
  return Math.max(0, Number(missing) || 0) * (sec / per);
}
function openLevel(name) {
  return Number(globalVar[name]);
}

// ---------------------------------------------------------------------------
// Tháp Thất Lạc / Tháp vô hạn
// ---------------------------------------------------------------------------
const TH = {
  maxLayer: 35, // LostTowerView.js:373 chặn cứng tầng 35
  // global_var TOWER_BOX_1..4_STONE — giá mở rương 1..4 của tháp thường (kim cương).
  boxPrices: [1, 2, 3, 4].map((i) => Number(globalVar["TOWER_BOX_" + i + "_STONE"])),
  // TOWER_OPEN_LV, NOEND_TOWER_SKIP_COST_COIN, NOEND_TOWER_EXTRA_BONUS, OTHER_NOEND_TOWER_LEVEL_LIMIT
  openLv: Number(globalVar.TOWER_OPEN_LV),
  skipCost: Number(globalVar.NOEND_TOWER_SKIP_COST_COIN),
  extraBonus: Number(globalVar.NOEND_TOWER_EXTRA_BONUS),
  otherLevelLimit: Number(globalVar.OTHER_NOEND_TOWER_LEVEL_LIMIT),
};
const towerMaxLayer = () => TH.maxLayer;
const towerBoxPrices = () => TH.boxPrices.slice();
// Rương thứ index (1..4) giá theo TOWER_BOX_<index>_STONE — LostTowerRewardBoxItem.js:95.
const towerBoxPrice = (index) => TH.boxPrices[(Number(index) || 1) - 1];

// Chapter.js:37-57 — id ải đầu tiên của tháp vô hạn theo độ khó (10..14).
function endlessTowerStart(difficult) {
  const d = Number(difficult);
  return { 10: 85000, 11: 90000, 12: 95000, 13: 100000, 14: 105000 }[d] || null;
}
// Tầng N của tháp = ải startId + N (NOEndTowerView.js:262-263).
function endlessTowerChapter(difficult, layer) {
  const start = endlessTowerStart(difficult);
  return start === null ? null : start + (Number(layer) || 0);
}
// Số tầng của 1 tháp = số ải của difficult đó trong chapter.
function endlessTowerLayers(difficult) {
  const d = Number(difficult);
  return CONF.chapter.filter((r) => r.difficult === d).length;
}
// Bảng tower: hạng rank thuộc dòng nào (rank_start..end_start).
function towerRankRow(rank) {
  const r = Number(rank) || 0;
  return towerRank.find((row) => r >= row.rank_start && r <= row.end_start) || null;
}
// Chapter.js:59-75 — mã goods2 dùng để làm mới tháp (1 lần/tháng).
function towerRefreshGoodsId(difficult) {
  const d = Number(difficult);
  return { 10: 17001, 11: 19001, 12: 19002, 13: 19003, 14: 19004 }[d] || null;
}

// ---------------------------------------------------------------------------
// Phần thưởng theo box — dùng chung cho mọi chế độ (hạng đấu trường, nhiệm vụ,
// học viện, bang hội). box_drop[boxId] + BOX_DROP (ConfigBoxDrop.js:6-20).
// ---------------------------------------------------------------------------
function boxRewards(boxId, multi) {
  const m = (Number(multi) || 0) + 1;
  return (boxDrop[boxId] || []).map((d) => ({
    kind: BOX_DROP[d.type] || d.type, item_id: d.item_id, amount: (d.amount || 0) * m, weight: d.weight,
  }));
}

// ---------------------------------------------------------------------------
// Chế độ theo ải: mỗi chế độ = một `difficult` trong bảng chapter
// (4 Thí luyện, 5 Săn bắt, 6 Tranh bá, 8 Chinh phục, 9 Học viện, 15 Boss thế giới).
// ---------------------------------------------------------------------------
// chapter.open_weekday dạng "1/4/7"; 1 = thứ Hai … 7 = Chủ Nhật, 0/rỗng = mở hằng ngày
// (TrainMain.js:112-140, TrialsMain.js:137-139).
function openWeekdays(difficult) {
  const d = Number(difficult);
  const out = new Set();
  for (const r of CONF.chapter) {
    if (r.difficult !== d) continue;
    for (const w of String(r.open_weekday || "").split("/")) if (w.trim() !== "") out.add(Number(w));
  }
  return [...out].sort((a, b) => a - b);
}
// Số ải / khoảng id / thể lực / lượt ngày / cấp tối thiểu của một độ khó.
function modeChapters(difficult) {
  const d = Number(difficult);
  const rows = CONF.chapter.filter((r) => r.difficult === d);
  if (!rows.length) return null;
  const ids = rows.map((r) => r.id);
  return {
    difficult: d, count: rows.length,
    firstId: Math.min.apply(null, ids), lastId: Math.max.apply(null, ids),
    sp: [...new Set(rows.map((r) => r.cost_sp || 0))],
    perDay: [...new Set(rows.map((r) => r.per_day_count || 0))],
    lvLimit: Math.min.apply(null, rows.map((r) => r.lv_limit || 1)),
    weekdays: openWeekdays(d),
  };
}
// Lịch mở của MỘT ải: chapter.open_weekday = "1/4/7" (1 = thứ Hai … 7 = Chủ Nhật; 0 = hằng ngày).
function chapterOpenWeekdays(chapterId) {
  const r = chapter[chapterId];
  if (!r) return null;
  const out = new Set();
  for (const w of String(r.open_weekday || "").split("/")) if (w.trim() !== "") out.add(Number(w));
  return [...out].sort((a, b) => a - b);
}
// Ải có mở vào (weekday, hour) không. Mốc reset 05:00: cửa sổ của thứ X chạy từ 05:00 thứ X
// tới 05:00 hôm sau (TrainMain.js:112-140, TrialsMain.js:137-139).
function chapterOpenAt(chapterId, weekday, hour) {
  const wd = chapterOpenWeekdays(chapterId);
  if (!wd || !wd.length || wd.includes(0)) return true;
  const w = Number(weekday) || 1;
  const h = hour === undefined ? 12 : Number(hour);
  if (h >= 5) return wd.includes(w);
  return wd.includes(w === 1 ? 7 : w - 1); // trước 5h sáng vẫn tính cửa sổ của hôm trước
}

// ---------------------------------------------------------------------------
// Đấu trường / Tranh Bá / Boss / Bang hội — thưởng theo hạng (bảng *_rank_box)
// ---------------------------------------------------------------------------
const rankRow = (rows, rank) => {
  const r = Number(rank) || 0;
  return rows.find((row) => r >= row.rank_start && r <= row.rank_end) || null;
};
// arena_rank_box 17 dòng: hạng 1..200 → box_id (thưởng chính), box_id2, box_id_3 (0 = không có).
function arenaRankBox(rank) {
  return rankRow(CONF.arena_rank_box, rank);
}
function arenaRankRewards(rank) {
  const r = arenaRankBox(rank);
  if (!r) return null;
  return {
    main: boxRewards(r.box_id),
    extra: boxRewards(r.box_id2),
    third: r.box_id_3 ? boxRewards(r.box_id_3) : [],
  };
}
// war_rank_box 29 dòng: hạng 1..15000 của BANG CHIẾN (WarRankView) → box_id. Tranh Bá không có
// bảng xếp hạng riêng trong config (thưởng đi qua rương type 8 trong box_drop).
function warRankBox(rank) {
  return rankRow(CONF.war_rank_box, rank);
}
// arenateam_rank_box 17 dòng: hạng đấu nhóm → point (điểm nhận, không phải box).
function arenaTeamPoint(rank) {
  const r = rankRow(CONF.arenateam_rank_box, rank);
  return r ? r.point : null;
}
// cs_group_fight_season_rank_box 20 dòng: hạng mùa đấu bang → box_id.
function groupFightSeasonBox(rank) {
  return rankRow(CONF.cs_group_fight_season_rank_box, rank);
}
// cs_arena_rank_box / cs_world_boss_rank_box: 81 dòng = 9 tier cấp (70..230, bước 20) × 9 dải hạng.
// Cấp dùng tier cao nhất mà cấp người chơi đạt tới (Config.csArenaRankBox, cs_world_boss_rank_box).
function crossRankRow(rows, level, rank) {
  const lv = Number(level) || 0;
  const tiers = [...new Set(rows.map((r) => r.level))].sort((a, b) => a - b);
  let tier = null;
  for (const t of tiers) if (lv >= t) tier = t;
  if (tier === null) return null;
  return rankRow(rows.filter((r) => r.level === tier), rank);
}
function csArenaRankBox(level, rank) {
  return crossRankRow(CONF.cs_arena_rank_box, level, rank);
}
function csWorldBossRankBox(level, rank) {
  return crossRankRow(CONF.cs_world_boss_rank_box, level, rank);
}

// ---------------------------------------------------------------------------
// Cấp đội mở từng chế độ (global_var.*_OPEN_LV — chính client dùng để chặn)
// ---------------------------------------------------------------------------
const MODE_OPEN_LV = {
  arena: "ARENA_OPEN_LV", darkArena: "DARK_ARENA_OPEN_LV", csArena: "CS_ARENA_OPEN_LV",
  csDarkArena: "CS_DARK_ARENA_OPEN_LV", school: "SCHOOL_OPEN_LV", task: "TASK_OPEN_LV",
  group: "GROUP_OPEN_LV", ninjaFight: "NINJA_FIGHT_OPEN_LV", hunt: "SHOULIE_OPEN_LV",
  trial: "RENZHE_SHILIAN_OPEN_LV", beast: "BEAST_FIGHT_OPEN_LV", treasure: "TREASURE_OPEN_LV",
  tower: "TOWER_OPEN_LV", war: "WAR_OPEN_LV", gem: "GEM_OPEN_LV",
};
// Cấp đội tối thiểu để mở chế độ; không có trong global_var → null.
function modeOpenLevel(name) {
  const key = MODE_OPEN_LV[name] || name;
  const v = globalVar[key];
  return v === undefined || v === "" ? null : Number(v);
}
function modeOpenLevels() {
  const out = {};
  for (const k of Object.keys(MODE_OPEN_LV)) out[k] = modeOpenLevel(k);
  return out;
}

// ---------------------------------------------------------------------------
// Học viện — bảng `school` (49 dòng = 49 ải difficult 9) + chapter tương ứng
// ---------------------------------------------------------------------------
// school.training_cost + cost_type (1 = vàng, 2 = kim cương — TrainItemRender.js:159-167);
// quick_complete_stone = kim cương để xong ngay; need_fight 1 = phải đánh ải, trừ khi
// vip_lv ≥ global_var.SCHOOL_NOT_FIGHT_VIP_LV (TrainItemRender.js:199).
function schoolRow(id) {
  return school[id] || null;
}
function schoolCost(id) {
  const r = school[id];
  if (!r) return null;
  return {
    gold: r.cost_type === 1 ? r.training_cost : 0,
    stone: r.cost_type === 2 ? r.training_cost : 0,
    quickStone: r.quick_complete_stone || 0,
    needFight: Number(r.need_fight) === 1,
    chapterId: r.chapter_id,
    advIds: String(r.adv_id || "").split(";").map(Number).filter(Boolean),
    advWeights: String(r.adv_weight || "").split(";").filter((s) => s !== "").map(Number),
  };
}
// Chương trình học rẻ nhất / đắt nhất (vàng) — kỳ vọng cho "Học viện mở ở cấp 52".
function schoolCostRange() {
  const costs = CONF.school.map((r) => r.training_cost || 0);
  return { min: Math.min.apply(null, costs), max: Math.max.apply(null, costs), count: CONF.school.length };
}

// ---------------------------------------------------------------------------
// Nhiệm vụ Ninja — bảng `task` (337 dòng, chuỗi qua next_id, thưởng vàng + team exp + box)
// ---------------------------------------------------------------------------
const task = by(CONF.task, "id"); // ConfigData.task
function taskRow(id) {
  return task[id] || null;
}
// Một nhiệm vụ: vàng, team exp, thể lực phải trả, box thưởng (box_drop), ải phải đánh.
function taskRewards(id) {
  const r = task[id];
  if (!r) return null;
  return {
    gold: r.gold || 0, teamExp: r.team_exp || 0, sp: r.cost_sp || 0,
    chapterId: r.chapter_id, nextId: r.next_id || 0,
    box: boxRewards(r.box_id),
  };
}
// Số chuỗi nhiệm vụ (dòng không là next_id của ai) — 143 đầu chuỗi trong config.
function taskChainHeads() {
  const nexts = new Set(CONF.task.map((r) => r.next_id).filter(Boolean));
  return CONF.task.filter((r) => !nexts.has(r.id)).map((r) => r.id);
}

// Box thưởng THẬT của một ải: bảng `chapter_box` (chapter_id → box_id), rồi `box_drop`.
// Không suy theo "chapterId - 40000": ải đặc biệt (55001..60215) trỏ box 40001../60012.. theo bảng.
const chapterBox = {};
for (const r of CONF.chapter_box) chapterBox[r.chapter_id] = r.box_id; // ConfigData.chapter_box
function chapterBoxId(chapterId) {
  const b = chapterBox[chapterId];
  return b === undefined ? null : b;
}
function chapterBoxRewards(chapterId) {
  const b = chapterBoxId(chapterId);
  return b === null ? null : boxRewards(b);
}

// Nhiệm vụ theo bậc: task.lv 1..5 = D/C/B/A/S (MissionRes.js:41-45, ExplainView_02).
const TASK_GRADE = { 1: "D", 2: "C", 3: "B", 4: "A", 5: "S" };
function taskGradeCounts() {
  const out = {};
  for (const r of CONF.task) {
    const g = TASK_GRADE[r.lv] || String(r.lv);
    out[g] = (out[g] || 0) + 1;
  }
  return out;
}
// Nhiệm vụ Thức Tỉnh = các id trong hero.awake_task_ids của ninja can_awake = 1 (hero.awake_task_ids).
function awakeTaskIds() {
  const ids = new Set();
  for (const h of CONF.hero) {
    if (Number(h.can_awake) !== 1) continue;
    for (const s of String(h.awake_task_ids || "").split(";")) {
      const t = s.trim();
      if (/^\d+$/.test(t) && Number(t) > 0) ids.add(Number(t));
    }
  }
  return [...ids].sort((a, b) => a - b);
}
function canAwakeHeroCount() {
  return CONF.hero.filter((h) => Number(h.can_awake) === 1).length;
}

// ---------------------------------------------------------------------------
// Hoạt động (activities) — docs/game_spec/hoat_dong.md mục 1/6
// ---------------------------------------------------------------------------
// global_var.ACTIVITI_TITLE chia theo ";" thành 4 nhóm kind (thẻ 1..4); kind ngoài 4 nhóm -> thẻ 99.
function activityKindGroups() {
  return String(globalVar.ACTIVITI_TITLE || "").split(";").map((g) => g.split(",").map(Number).filter(Boolean));
}
// Thẻ (1..4) của một kind; 99 = "Hoạt Động Khác".
function activityCardOf(kind) {
  const groups = activityKindGroups();
  for (let i = 0; i < 4; i++) if (groups[i] && groups[i].indexOf(Number(kind)) >= 0) return i + 1;
  return 99;
}
// Tiến độ kỳ vọng của tài khoản mới: mọi sự kiện 0, riêng types 7 (đăng nhập tích luỹ) = 1 sau lần đầu.
function newAccountProcess(types, loggedIn) {
  return Number(types) === 7 && loggedIn ? 1 : 0;
}

module.exports = {
  activityKindGroups, activityCardOf, newAccountProcess,
  CONF, DIFFICULT, TASK_REWARD, BOX_DROP, globalVar, MODE_OPEN_LV, TASK_GRADE,
  boxRewards, openWeekdays, modeChapters, chapterOpenWeekdays, chapterOpenAt,
  chapterBoxId, chapterBoxRewards, taskGradeCounts, awakeTaskIds, canAwakeHeroCount,
  schoolRow, schoolCost, schoolCostRange, taskRow, taskRewards, taskChainHeads,
  arenaRankBox, arenaRankRewards, warRankBox, arenaTeamPoint, groupFightSeasonBox,
  csArenaRankBox, csWorldBossRankBox, modeOpenLevel, modeOpenLevels,
  chapterCost, starsForDeaths, goldForClear, chapterDrops, extraAttemptRow,
  chapterAttempts, sweepMaxCount, starBoxes, achievementRewards, chapterCounts,
  teamLevelRow, teamExpToNext, maxStamina, staminaRegenSeconds, openLevel,
  towerMaxLayer, towerBoxPrices, towerBoxPrice, towerRankRow, endlessTowerStart,
  endlessTowerChapter, endlessTowerLayers, towerRefreshGoodsId, TH,
  chapter, level, school, towerRank, signIn, achievement,
};
