// Game modes that used to return empty or wrong data: school (training courses), ninja campaign
// (expedition / NinjaFight*), lost tower, endless tower, treasure mining/plunder, FiveStar reward.
// Shapes come from the client listeners and the views they feed (SchoolRewardView, ExpeditionMain,
// Hegemony.rander, LostTowerView, NOEndTowerView, PlunderVo). Battles get their sign/seed here or from
// z_seed_fight.js; the After* replies below advance each mode's progress.
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const NOW = () => Math.floor(Date.now() / 1000);
const S = require("../state");
const { E } = require("../errors");
// Hạn tự huỷ của cờ trạng thái tạm (mỏ khai thác quá hạn) — một bảng ở live_state.js.
const LIVE = require("../live_state");
// Every Before*/After* fight pair shares one session table (server/fight_session.js), so an
// After* can only settle the battle it was opened for, exactly once.
const SESSION = require("../fight_session");

const dropsByBox = {};
CONF.box_drop.forEach((r) => { (dropsByBox[r.box_id] = dropsByBox[r.box_id] || []).push(r); });
const schoolById = {};
CONF.school.forEach((s) => { schoolById[s.id] = s; });
const chapterIds = new Set(CONF.chapter.map((c) => c.id));
const heroIds = CONF.hero.map((h) => h.id);

// Weighted draw of n drops from the first candidate box that exists (falls back to chapter 1-1 drops).
function drops(boxCandidates, n) {
  const pool = boxCandidates.map((b) => dropsByBox[b]).find((p) => p && p.length) || dropsByBox[10011] || [];
  if (!pool.length) return [];
  const total = pool.reduce((a, r) => a + (r.weight || 1), 0);
  const out = [];
  for (let i = 0; i < n; i++) {
    let roll = Math.random() * total;
    const r = pool.find((x) => (roll -= (x.weight || 1)) < 0) || pool[0];
    out.push({ type: r.type, item_id: r.item_id, amount: r.amount || 1 });
  }
  return out;
}

// A drop list only matters if it also lands in the bag: the popup shows the list, the bag is the
// player's copy of it (a list without grant = "reward shown, nothing received").
function grantAll(list) {
  (list || []).forEach((r) => S.grant(r));
  return list || [];
}

const player = () => global.__player || {};

// ---------- School (training courses) ----------
// playerSchool.school_N holds a school id (Config.school); slots 2-5 expire. Completing a course
// (sweep, no-fight, or AfterSchoolFight) gives drops and replaces the course with one of its adv_id.
// Giữ 5 khoá mặc định: hoc_vien.md ghi rõ ô 1 luôn có một khoá (mặc định mock 1101) và ô 2..5 "phụ
// thuộc server"; mock chưa có lệnh mở khoá mới, nên bỏ 4 ô này làm màn Học viện chỉ còn 1 thẻ.
const school = () => S.miscGet("school", () => ({
  school_1: 1101,
  school_2: 1201, school_2_expire_time: NOW() + 7200,
  school_3: 1301, school_3_expire_time: NOW() + 7200,
  school_4: 1401, school_4_expire_time: NOW() + 7200,
  school_5: 1501, school_5_expire_time: NOW() + 7200,
}));

function completeSchool(index) {
  const key = "school_" + index;
  const id = school()[key];
  const cfg = schoolById[id];
  if (!cfg) return E.itemMissing("Khóa học");
  const items = drops([S.drawChapterBox(cfg.chapter_id)], 2);
  const adv = String(cfg.adv_id || "").split(";").map(Number).filter((x) => schoolById[x]);
  if (adv.length) {
    school()[key] = adv[Math.floor(Math.random() * adv.length)];
    if (index > 1) school()[key + "_expire_time"] = NOW() + 7200;
  }
  return { playerSchool: Object.assign({}, school()), items: grantAll(items) };
}

function chargeSchool(index, useStone) {
  const cfg = schoolById[school()["school_" + index]];
  const p = player();
  if (!cfg) return null;
  const field = useStone ? "stone" : (global.__currency && global.__currency[cfg.cost_type]) || "gold";
  const cost = useStone ? (cfg.quick_complete_stone || 0) : (cfg.training_cost || 0);
  // "Không đủ tiền" hid which currency the course costs (T3q5): pay with diamonds for a fast finish,
  // with the course's own currency otherwise.
  if ((p[field] || 0) < cost) return (field === "gold" ? E.gold(cost) : field === "sp" ? E.sp(cost) : E.money(useStone ? 2 : cfg.cost_type, cost));
  p[field] -= cost;
  return null;
}

// ---------- Ninja campaign (ExpeditionMain) ----------
// fightWaves lists waves reached so far; the last one is the wave in progress (ExpeditionMain reads
// _chapter_arr[len-1].npc_info). hero_info/hire_info/hire_hero are JSON strings or "" (Hegemony.rander).
const MAX_WAVE = 15;
const ninja = () => S.miscGet("ninja", () => ({ difficult: 1, cleared: {}, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] }));
function resetNinja(difficult) {
  ninja().difficult = Math.max(1, Number(difficult) || 1);
  ninja().waves = [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }];
}
// Đội hình địch từng đợt (#69): EnemyInforView.js:27 gọi `obj["npc"].split(",")`, EnemyInforItem.js:18
// dựng MonsterUnitGenerater.gen(hero_id, npc_quality, npc_lv) — thiếu 4 field này là TypeError ngay cú
// bấm đầu. Config không có chapter_npc cho 60001-60215, nên đội hình lấy từ bảng hero (S.NPC_IDS),
// cấp/bậc tăng theo đợt và độ khó như một trận PvE bình thường.
const npcLineup = (wave, difficult) => {
  const ids = S.NPC_IDS.slice(((wave - 1) * 3) % S.NPC_IDS.length, (((wave - 1) * 3) % S.NPC_IDS.length) + 3);
  const heroes = ids.length ? ids : S.NPC_IDS.slice(0, 3);
  return {
    npc: heroes.join(","),
    npc_lv: 20 + Number(wave) * 3 + Number(difficult) * 5,
    npc_name: (CONF.hero.find((h) => Number(h.id) === heroes[0]) || {}).name || "Địch",
    npc_quality: Math.min(3, 1 + Math.floor(Number(wave) / 5) + (Number(difficult) - 1)),
  };
};
const ninjaInfo = () => ({
  ninjaFight: {
    difficult: ninja().difficult,
    current_wave: ninja().waves[ninja().waves.length - 1].wave,
    hero_info: "", hire_info: "", hire_hero: "", hire_key: "",
  },
  fightWaves: ninja().waves.map((w) => Object.assign({}, w, npcLineup(w.wave, ninja().difficult))),
  hasPass3: ninja().difficult > 3 ? 1 : 0,
});

// ---------- Lost tower ----------
// layer.heros is a JSON string of defenders [{hero_id, quality, lv, has_awake}] (LostTowerView);
// Config.skill is keyed by hero id there, so defenders use ids present in both tables.
const MAX_TOWER = 35;
const skillIds = new Set(CONF.skill.map((s) => s.id));
const towerHeroIds = heroIds.filter((id) => skillIds.has(id));
const tower = () => S.miscGet("tower", () => ({ cur_layer: 1, opened: {} }));
const towerBoxes = (CONF.tower && CONF.tower[0]) || { box_id_1: 82001, box_id_2: 82002, box_id_3: 82003, box_id_4: 82003 };
function towerLayer(n) {
  const layer = Math.min(MAX_TOWER, Math.max(1, Number(n) || 1));
  const defenders = [0, 1, 2].map((i) => ({
    hero_id: towerHeroIds[(layer * 3 + i) % towerHeroIds.length], quality: Math.min(7, 2 + Math.floor(layer / 6)),
    lv: 20 + layer * 2, has_awake: 0,
  }));
  return {
    layer, has_pass: layer < tower().cur_layer ? 1 : 0, heros: JSON.stringify(defenders),
    player_name: "Thủ Tháp " + layer, player_lv: 20 + layer * 2, player_icon: 10010,
    box_1_id: towerBoxes.box_id_1, box_2_id: towerBoxes.box_id_2, box_3_id: towerBoxes.box_id_3, box_4_id: towerBoxes.box_id_4,
  };
}
const towerInfo = () => ({ tower: { cur_layer: tower().cur_layer, heros: "" }, layer: towerLayer(tower().cur_layer), max: MAX_TOWER, refreshTime: 3600 });

// ---------- Endless tower (NOEndTowerView) ----------
// layer = floors cleared, max_layer = best, status 0 = open. Floors map to chapters startId + layer + 1.
const noEnd = () => S.miscGet("noEnd", () => ({}));
const lastNoEnd = (v) => { if (v !== undefined) S.misc.lastNoEnd = v; return S.misc.lastNoEnd || 10; };
const noEndState = (d) => (noEnd()[d] = noEnd()[d] || { layer: 0, max_layer: 0 });
const noEndStart = (d) => (Number(d) === 11 ? 90000 : 85000);

// ---------- Treasure mining / plunder (PlunderVo) ----------
// Mining runs from create_time to plunder_time; can_pick becomes 1 when it is done.
const DIG_SECONDS = 300;
const treasures = () => S.miscGet("treasures", () => []);
// Bộ đếm cứ điểm trong ngày (kho_bau.md mục 5): DUG_COUNT = số cứ điểm đã chiếm, PLUNDER_COUNT = số lượt
// cướp đã dùng. Reset 05:00 ở MỘT chỗ: side_effects.resetDayCounters (kiểu "progress" trong live_state).
const treasureCounters = () => S.miscGet("treasureCounters", () => ({ dug: 0, plunder: 0 }));
let treasureSeq = 0;
function treasureView(t) {
  return Object.assign({}, t, { can_pick: NOW() >= t.plunder_time && !t.has_pick ? 1 : 0 });
}
function npcTreasure() {
  const ids = heroIds.slice(5, 8);
  return {
    id: 800000 + (++treasureSeq), player_id: 900101, player_name: "Ninja Làng Cát", player_lv: 48, player_icon: 10010,
    fight_value: 120000, types: 1, status: 1, can_pick: 0, has_pick: 0, create_time: NOW() - 600, plunder_time: NOW() + 1800,
    hero_ids: ids.join(","), heros: JSON.stringify(ids.map((hero_id) => ({ hero_id, lv: 45, quality: 5, has_awake: 0 }))),
  };
}

module.exports = {
  // School
  PlayerSchoolInfo: () => ({ playerSchool: Object.assign({}, school()) }),
  CompleteSchoolWithoutFight: (params = []) => {
    const index = Number(params[0]) || 1;
    const err = chargeSchool(index, false);
    return err || completeSchool(index);
  },
  SchoolSweep: (params = []) => {
    const index = Number(params[0]) || 1;
    const err = chargeSchool(index, true);
    return err || completeSchool(index);
  },
  BeforeSchoolFight: (params = []) => {
    const sign = SESSION.issue(S.currentPlayerId(), "school", { index: Number(params[0]) || 1 });
    return { sign, items: [], seed: Math.floor(Math.random() * 1e9) };
  },
  AfterSchoolFight: (params = []) => {
    const p = SESSION.take(S.currentPlayerId(), params[0], "school");
    if (!p) return E.fightExpired();
    if (!(Number(params[1]) === 1 || params[1] === true)) return { playerSchool: Object.assign({}, school()), items: [] };
    return completeSchool(p.index);
  },

  // Ninja campaign
  NinjaFightInfo: () => ninjaInfo(),
  ResetNinjaFight: (params = []) => { resetNinja(params[0]); return ninjaInfo(); },
  SetNinjaFightDifficult: (params = []) => { resetNinja((Number(params[0]) || 0) + 1); return ninjaInfo(); },
  AfterNinjaFight: (params = []) => {
    if (!SESSION.take(S.currentPlayerId(), params[0], "ninja")) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    const cur = ninja().waves[ninja().waves.length - 1];
    if (win && !cur.is_win) {
      cur.is_win = 1;
      // Qua ĐỢT CUỐI của độ khó hiện tại = thông quan độ khó đó (mở độ khó kế tiếp, xem GetNinjaPassData).
      if (cur.wave >= MAX_WAVE) {
        if (!ninja().cleared) ninja().cleared = {};
        ninja().cleared[ninja().difficult] = 1;
      }
      if (cur.wave < MAX_WAVE) ninja().waves.push({ wave: cur.wave + 1, is_win: 0, has_pick: 0, npc_info: "" });
    }
    return ninjaInfo();
  },
  // Tranh Bá "đánh lại": client đọc data["1"]/["2"] và CHẶN độ khó 2/3 khi giá trị == 0
  // (ExpeditionAgainView.js:71-84). Trước T4c `g2.js:55` trả `{}` ⇒ `undefined == 0` là false ⇒ tài khoản
  // MỚI chọn được cả "Tra tấn" dù chưa qua độ khó nào (tranh_ba.md:190). Nay trả đúng 2 khoá số theo tiến
  // trình thật của nhân vật: đã thông quan độ khó k (thắng đủ MAX_WAVE đợt, hoặc đã đi xa hơn k).
  GetNinjaPassData: () => {
    const cur = ninja();
    const passed = (d) => (Number((cur.cleared || {})[d]) || Number(cur.difficult) > d ? 1 : 0);
    return { "1": passed(1), "2": passed(2) };
  },
  OpenNinjaFightBox: (params = []) => {
    const wave = ninja().waves.find((w) => w.wave === Number(params[0]));
    if (!wave || !wave.is_win) return E.notCleared("đợt này");
    if (wave.has_pick) return E.boxOpened();
    wave.has_pick = 1;
    // Rương của đợt: ải = 60000 + (độ khó - 1) * 100 + đợt (60001.., 60101.., 60201..), rương lấy từ
    // bảng chapter_box; số món theo chapter.min_box_drop/max_box_drop của ải đó (#70).
    const difficult = Math.max(1, Number(ninja().difficult) || 1);
    const chapterId = 60000 + (difficult - 1) * 100 + Number(wave.wave || params[0]);
    const ch = CONF.chapter.find((c) => Number(c.id) === chapterId);
    const box = S.drawChapterBox(chapterId);
    if (!ch || box === null) return { items: [] };
    const n = Math.max(1, Number(ch.min_box_drop) || 1) + Math.floor(Math.random() * (Math.max(Number(ch.min_box_drop) || 1, Number(ch.max_box_drop) || 1) - (Number(ch.min_box_drop) || 1) + 1));
    return { items: grantAll(drops([box], n)) };
  },

  // Lost tower
  PlayerTowerInfo: () => towerInfo(),
  GetTowerLayer: (params = []) => ({ layer: towerLayer(params[0]) }),
  AfterTowerFight: (params = []) => {
    // A layer only advances for the battle that BeforeTowerFight opened: without this an After
    // with no fight behind it (a retry, a stale scene) used to climb the tower for free.
    if (!SESSION.take(S.currentPlayerId(), params[0], "tower")) return E.fightExpired();
    if (tower().cur_layer <= MAX_TOWER) tower().cur_layer += 1;
    return towerInfo();
  },
  OpenTowerBox: (params = []) => {
    const n = Number(params[0]) || 1;
    if (n >= tower().cur_layer) return E.towerNotPassed();
    if (tower().opened[n]) return E.towerBoxOpened();
    tower().opened[n] = 1;
    return { layer: towerLayer(n), item: grantAll(drops([towerBoxes.box_id_1, towerBoxes.box_id_2], 1))[0] || null };
  },
  ResetTower: () => { tower().cur_layer = 1; tower().opened = {}; return towerInfo(); },
  ResetTowerEx: () => { tower().cur_layer = 1; tower().opened = {}; return towerInfo(); },

  // Endless tower
  NoEndTowerInfo: (params = []) => {
    lastNoEnd(Number(params[0]) || 10);
    const s = noEndState(lastNoEnd());
    return { layer: s.layer, max_layer: s.max_layer, status: 0, playerInfo: {}, tower: { heros: "" } };
  },
  AfterNoEndTowerFight: (params = []) => {
    if (!SESSION.take(S.currentPlayerId(), params[0], "noend")) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    // The client does not send the difficulty here; advance the run last opened with NoEndTowerInfo.
    const s = noEndState(lastNoEnd());
    if (win) { s.layer += 1; s.max_layer = Math.max(s.max_layer, s.layer); }
    return { layer: s.layer, max_layer: s.max_layer, status: 0 };
  },
  OpenNoEndTowerBox: (params = []) => {
    const d = Number(params[0]) || 10;
    const s = noEndState(d);
    const chapter = noEndStart(d) + s.layer;
    // Rương tầng tháp vô hạn: box của ải tương ứng theo chapter_box, không suy `chapter - 40000`.
    return { rewards: grantAll(drops([S.drawChapterBox(chapter), 82003], 3)) };
  },

  // Treasure mining / plunder
  // Mỏ đã quá hạn thu hoạch từ lâu bị bỏ trước khi trả danh sách (T3q3): danh sách mỏ không phình mãi
  // và không còn mỏ "ma" của lần chơi trước.
  PlayerTreasure: () => { LIVE.sweep(S.getState()); return { treasures: treasures().map(treasureView) }; },
  DugTreasure: (params = []) => {
    const types = Number(params[0]) || 1;
    // Bộ đếm "chiếm cứ điểm hôm nay" (DailyInfo.DUG_COUNT — kho_bau.md mục 5; client MineralView.js:74
    // hiện "hôm nay x/y"). Trước đây không có bộ đếm nào nên màn luôn 0 và hạn mức ngày không tồn tại.
    const ids = String(params[1] || "").split(",").map(Number).filter((x) => x > 0);
    if (!ids.length) return E.invalid("chưa chọn ninja khai thác");
    const p = player();
    // Cứ điểm của CHÍNH người chơi: tên/cấp/chiến lực/ninja thủ phải là dữ liệu thật. Trước T4c mock ghi
    // cứng `player_name: "Admin"` (tài khoản chưa đặt tên), `fight_value: 200000` và đội thủ `lv 100,
    // quality 7` — dữ liệu mồi đúng loại đang sửa (cùng lỗi với `ArenaRank`/`adminRow`).
    const defenders = ids.map((id) => S.heroes[id]).filter(Boolean);
    const t = {
      id: 700000 + (++treasureSeq), player_id: S.currentPlayerId(), player_name: String(p.team_name || ""), player_lv: p.team_lv || 1, player_icon: p.icon || 10010,
      fight_value: defenders.reduce((sum, h) => sum + S.heroPower(h), 0), types, status: 1, has_pick: 0, create_time: NOW(), plunder_time: NOW() + DIG_SECONDS,
      hero_ids: ids.join(","), heros: JSON.stringify(defenders),
    };
    treasures().push(t);
    treasureCounters().dug += 1;
    return { treasure: treasureView(t) };
  },
  TreasureInfo: (params = []) => {
    LIVE.sweep(S.getState());
    const t = treasures().find((x) => x.id === Number(params[1]));
    return { treasure: t ? treasureView(t) : npcTreasure() };
  },
  ReviceTreasure: (params = []) => {
    LIVE.sweep(S.getState());
    const i = treasures().findIndex((x) => x.id === Number(params[0]));
    if (i < 0) return E.mineralMissing();
    if (NOW() < treasures()[i].plunder_time) return E.mineralNotDone();
    treasures().splice(i, 1);
    const gold = 50000;
    player().gold = (player().gold || 0) + gold;
    return { gold, items: grantAll(drops([30011], 2)) };
  },
  SearchTreasure: () => ({ treasure: npcTreasure(), group_name: "" }),
  AfterPlunderTreasure: (params = []) => {
    if (!SESSION.take(S.currentPlayerId(), params[0], "plunder")) return E.fightExpired();
    // Mất 1 lượt cướp dù thắng hay thua (LANSTR.MineralExplain_4) — đếm vào PLUNDER_COUNT để màn hình
    // và hạn mức ngày (2 + vip_lv) biết còn bao nhiêu lượt (kho_bau.md mục 5).
    treasureCounters().plunder += 1;
    const win = Number(params[1]) === 1 || params[1] === true;
    const gold = win ? 20000 : 0;
    if (win) player().gold = (player().gold || 0) + gold;
    return { gold, items: grantAll(win ? drops([30011], 1) : []), tg_num: 0 };
  },
  PlunderHistorys: () => ({ historys: [] }),
  GetTreasureDropMulti: () => ({ mulit: 0, heros: [] }),

  // FiveStar (rate-the-game reward)
  FiveStar: () => ({ items: grantAll(drops([10011], 2)) }),
};
