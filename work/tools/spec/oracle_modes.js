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

module.exports = {
  CONF, DIFFICULT, TASK_REWARD, BOX_DROP, globalVar,
  chapterCost, starsForDeaths, goldForClear, chapterDrops, extraAttemptRow,
  chapterAttempts, sweepMaxCount, starBoxes, achievementRewards, chapterCounts,
  teamLevelRow, teamExpToNext, maxStamina, staminaRegenSeconds, openLevel,
  towerMaxLayer, towerBoxPrices, towerBoxPrice, towerRankRow, endlessTowerStart,
  endlessTowerChapter, endlessTowerLayers, towerRefreshGoodsId, TH,
  chapter, level, school, towerRank, signIn, achievement,
};
