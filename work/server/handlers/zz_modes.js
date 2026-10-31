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
// Luật Cứ Điểm (4 giờ khai thác, hạn mức mỏ/lượt, sản lượng theo loại) — một chỗ ở mineral_state.js.
const MINERAL = require("../mineral_state");
// Đổi state của NGƯỜI BỊ CƯỚP (mỏ của họ bị hạ xuống "đã bị cướp") — một chủ ghi state (T5b).
const PERSIST = require("../db/persist");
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
// playerSchool.school_N holds a school id (Config.school). Ô 1 luôn có một khoá cơ bản và KHÔNG có đếm
// ngược (TrainView.js:54 ép `school_expire_time: -1`); ô 2..5 chỉ hiện khi id > 0 (TrainView.js:60-78)
// và hạn của chúng là `school.disappear_time` (giây, 0 = không hết hạn — ConfigSchool.js:15). Đồng hồ
// trên thẻ đếm ngược tới `school_N_expire_time` do server trả rồi hỏi lại khi về 0
// (TrainItemRender.js:89-96, :137-150). Trước T11a mock gán cứng 5 khoá với hạn `NOW()+7200` cho mọi
// tài khoản nên hạn không theo config và khoá không bao giờ biến mất (#54).
const BASIC_COURSE = 1101;
const school = () => S.miscGet("school", () => ({ school_1: BASIC_COURSE }));
// Hạn của khoá theo config; 0 = không hết hạn (nhóm 11xx).
function schoolDeadline(id, now) {
  const secs = Number((schoolById[id] || {}).disappear_time) || 0;
  return secs > 0 ? now + secs : 0;
}
// Khoá kế của một khoá: `adv_id` và `adv_weight` là hai dãy SONG SONG ("1201;1202;1203" /
// "30;10;10" — ConfigSchool.js:12-13), nên phải bốc theo TRỌNG SỐ chứ không chia đều (#55).
// adv_id = "0" (nhánh cuối 15xx) ⇒ không có khoá kế.
function schoolAdvance(cfg) {
  const ids = String(cfg.adv_id || "").split(";").map(Number).filter((x) => schoolById[x]);
  if (!ids.length) return 0;
  const ws = String(cfg.adv_weight || "").split(";").map(Number);
  const total = ids.reduce((sum, id, i) => sum + (ws[i] > 0 ? ws[i] : 1), 0);
  let roll = Math.random() * total;
  for (let i = 0; i < ids.length; i++) {
    roll -= ws[i] > 0 ? ws[i] : 1;
    if (roll < 0) return ids[i];
  }
  return ids[ids.length - 1];
}

// Bỏ các ô đã quá hạn trước khi trả lời (client chỉ hỏi lại, không tự xoá khoá).
function schoolSync() {
  const st = school();
  const now = NOW();
  if (!(Number(st.school_1) > 0)) st.school_1 = BASIC_COURSE;
  for (let i = 2; i <= 5; i++) {
    if (!(Number(st["school_" + i]) > 0)) continue;
    const until = Number(st["school_" + i + "_expire_time"]) || 0;
    if (until > 0 && now >= until) { delete st["school_" + i]; delete st["school_" + i + "_expire_time"]; }
  }
  return st;
}

function completeSchool(index) {
  const st = schoolSync();
  const cfg = schoolById[st["school_" + index]];
  if (!cfg) return E.itemMissing("Khóa học");
  const items = drops([S.drawChapterBox(cfg.chapter_id)], 2);
  const adv = schoolAdvance(cfg);
  // Khoá kế xuất hiện ở ô KẾ TIẾP và các ô cao hơn bị xoá: SchoolRewardView.js:70-77 chỉ báo "có
  // khoá mới" khi ô cuối có index LỚN HƠN ô vừa học, và client xác nhận trước khi học lại khoá thấp
  // rằng "khoá cao hơn sẽ biến mất" (TrainItemRender.js:181-186). Nhánh cuối (adv_id = "0") giữ khoá.
  if (adv && index < 5) {
    for (let i = index + 2; i <= 5; i++) { delete st["school_" + i]; delete st["school_" + i + "_expire_time"]; }
    const next = "school_" + (index + 1);
    st[next] = adv;
    const until = schoolDeadline(st[next], NOW());
    if (until > 0) st[next + "_expire_time"] = until; else delete st[next + "_expire_time"];
  }
  return { playerSchool: Object.assign({}, schoolSync()), items: grantAll(items) };
}

function chargeSchool(index, useStone) {
  const cfg = schoolById[schoolSync()["school_" + index]];
  const p = player();
  if (!cfg) return null;
  // "Tăng cấp ngay" chỉ tồn tại khi `quick_complete_stone` > 0: client chỉ hiện nút khi > 0
  // (TrainItemRender.js:109-115) nên khoá 11xx-13xx (giá 0) không có đường hoàn thành nhanh — nhận
  // lệnh đó là hoàn thành khoá MIỄN PHÍ kèm 2 món rơi (#56).
  if (useStone && !(Number(cfg.quick_complete_stone) > 0)) return E.invalidMsg("Khóa học này không hoàn thành nhanh được");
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
// "Bắt đầu lại" Tranh Bá: 1 lượt/ngày (client hard-code `totalCount = 1` — ExpeditionMain.js:156-163,
// phần VIP bị comment), MIỄN PHÍ nhưng ĐẾM số lần; client đọc số lần đã dùng qua
// `DailyGet ["NINJA_FIGHT_RESET_COUNT"]` rồi tự tính `_remainCount = 1 - value` (:149-163) và khoá nút
// khi hết lượt (:301-306, :702-706). Trước T11a mock không đếm nên "Bắt đầu lại" vô hạn lượt (#71).
const NINJA_RESET_PER_DAY = 1;
const ninjaResetCount = () => S.dayCount("ninjaReset");
const ninja = () => S.miscGet("ninja", () => ({ difficult: 1, cleared: {}, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] }));
// Đã thông quan độ khó `d` chưa: thắng đủ MAX_WAVE đợt, hoặc đã đi xa hơn d.
const ninjaPassed = (d) => (Number((ninja().cleared || {})[d]) || Number(ninja().difficult) > d ? 1 : 0);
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
// Rương của một đợt Tranh Bá: ải = 60000 + (độ khó - 1) * 100 + đợt (60001.., 60101.., 60201..),
// rương lấy từ bảng chapter_box, số món theo chapter.min_box_drop/max_box_drop của ải đó (#70).
function ninjaWaveDrops(waveNo) {
  const difficult = Math.max(1, Number(ninja().difficult) || 1);
  const chapterId = 60000 + (difficult - 1) * 100 + Number(waveNo);
  const ch = CONF.chapter.find((c) => Number(c.id) === chapterId);
  const box = S.drawChapterBox(chapterId);
  if (!ch || box === null) return [];
  const min = Math.max(1, Number(ch.min_box_drop) || 1);
  const max = Math.max(min, Number(ch.max_box_drop) || min);
  return drops([box], min + Math.floor(Math.random() * (max - min + 1)));
}
const ninjaInfo = () => ({
  ninjaFight: {
    difficult: ninja().difficult,
    current_wave: ninja().waves[ninja().waves.length - 1].wave,
    hero_info: "", hire_info: "", hire_hero: "", hire_key: "",
  },
  fightWaves: ninja().waves.map((w) => Object.assign({}, w, npcLineup(w.wave, ninja().difficult))),
  // hasPass3 = ĐÃ QUA độ khó 3 (client dùng để mở nút "Càn quét" — ExpeditionMain.js:335). Trước T11a
  // mock tính `difficult > 3` nên luôn 0 (độ khó tối đa là 3) ⇒ nút Càn quét không bao giờ hiện (#72).
  hasPass3: ninja().cleared && ninja().cleared[3] ? 1 : 0,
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
// Luật của chế độ (thời gian khai thác 4 giờ, hạn mức mỏ/lượt, sản lượng) nằm ở MỘT chỗ:
// server/mineral_state.js. Mining runs from create_time to plunder_time; can_pick becomes 1 when done.
const DIG_SECONDS = MINERAL.DIG_SECONDS;
const treasures = () => S.miscGet("treasures", () => []);
let treasureSeq = 0;
function treasureView(t) {
  return Object.assign({}, t, { can_pick: NOW() >= t.plunder_time && !t.has_pick ? 1 : 0 });
}
// Cứ điểm của NPC (server thật: người chơi khác đang offline). Ba loại Làng/Cảng/Rừng và cấp đội lấy
// trong dải có thật (`team_lv` 1..100), ninja thủ lấy từ bảng hero — không bịa id ngoài config.
// Mỏ NPC đã khai thác sẵn một phần thời gian để cướp được ngay (Luật 2 giờ bảo vệ chỉ là chữ trong
// client: `TREASURE_PORTECT_HOUR` không được dùng ở đâu — kho_bau.md mục 3).
function npcTreasure() {
  const seq = 5 + (++treasureSeq);
  const ids = [0, 1, 2].map((i) => heroIds[(seq * 3 + i) % heroIds.length]);
  const types = 1 + (seq % 3);
  const lv = 20 + (seq * 7) % 60;
  const mined = 1800 + (seq * 300) % 7200;
  return {
    id: 800000 + seq, player_id: 900000 + seq, player_name: "Ninja Làng " + ["Cát", "Sương", "Mây"][seq % 3],
    player_lv: lv, player_icon: 10010, fight_value: 2000 + lv * 400, types, status: 1, can_pick: 0, has_pick: 0,
    create_time: NOW() - mined, plunder_time: NOW() - mined + DIG_SECONDS,
    hero_ids: ids.join(","), heros: JSON.stringify(ids.map((hero_id) => ({ hero_id, lv, quality: 3, has_awake: 0 }))),
  };
}
// Cứ điểm ĐỊCH mà nhân vật vừa tìm được (client giữ đúng một trang địch: MineralView.js:249-315).
function searchTarget(seq) {
  const pool = [];
  for (const st of S.onlineStates()) {
    if (!st || Number(st.player.id) === Number(S.currentPlayerId())) continue;
    const list = (st.misc && st.misc.treasures) || [];
    list.forEach((t) => { if (!t.has_pick) pool.push(Object.assign({}, t)); });
  }
  if (pool.length) return pool[seq % pool.length];
  return npcTreasure();
}
// Mỏ địch đang nhắm tới: chỉ cứ điểm vừa TÌM được (SearchTreasure) mới cướp được — tránh cướp mỏ
// của chính mình hoặc một id tự bịa.

module.exports = {
  // School
  PlayerSchoolInfo: () => ({ playerSchool: Object.assign({}, schoolSync()) }),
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
    if (!(Number(params[1]) === 1 || params[1] === true)) return { playerSchool: Object.assign({}, schoolSync()), items: [] };
    return completeSchool(p.index);
  },

  // Ninja campaign
  NinjaFightInfo: () => ninjaInfo(),
  // Bắt đầu lại đúng luật client: còn lượt trong ngày + độ khó phải đã mở (Giới hạn độ khó khi bắt
  // đầu lại: Dễ luôn được, Bình thường cần qua Dễ, Tra tấn cần qua Dễ + Bình thường —
  // ExpeditionAgainView.js:71-84).
  ResetNinjaFight: (params = []) => {
    const want = Math.max(1, Math.min(3, Number(params[0]) || 1));
    if (want === 2 && !ninjaPassed(1)) return E.invalidMsg("Bạn chưa thông quan độ khó Dễ nên chưa mở được độ khó Bình thường");
    if (want === 3 && !(ninjaPassed(1) && ninjaPassed(2))) return E.invalidMsg("Bạn chưa thông quan độ khó Dễ và Bình thường nên chưa mở được độ khó Tra tấn");
    if (ninjaResetCount() >= NINJA_RESET_PER_DAY) return E.noUses("bắt đầu lại Tranh Bá");
    S.bumpDayCount("ninjaReset");
    resetNinja(want);
    return ninjaInfo();
  },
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
  GetNinjaPassData: () => ({ "1": ninjaPassed(1), "2": ninjaPassed(2) }),
  OpenNinjaFightBox: (params = []) => {
    const wave = ninja().waves.find((w) => w.wave === Number(params[0]));
    if (!wave || !wave.is_win) return E.notCleared("đợt này");
    if (wave.has_pick) return E.boxOpened();
    wave.has_pick = 1;
    return { items: grantAll(ninjaWaveDrops(wave.wave)) };
  },
  // Càn quét Tranh Bá (nút chỉ hiện khi đã qua độ khó 3 — hasPass3). Client gửi `SweepNinja []`
  // (MopupView.js:39-44) và đọc `allItems` (mảng theo lượt), `gold`, `exp` (:75-79). Luật: 5 Thẻ Càn
  // Quét 40010 hoặc 50 kim cương (global_var SWEEP_NINJA_COST_*, ExpeditionMain.js:722-750), càn quét
  // nốt các đợt CHƯA thắng của lượt hiện tại (client chặn khi đã thắng đủ 15 đợt — :724-727). Trước
  // T11a lệnh này không có handler nên trả {} ⇒ MopupView đọc data.allItems.length là TypeError (#72).
  SweepNinja: () => {
    const cur = ninja();
    const last = cur.waves[cur.waves.length - 1];
    // Càn quét = đánh nốt các đợt còn lại của lượt này (từ đợt đang chơi tới đợt cuối).
    const startWave = last.is_win ? last.wave + 1 : last.wave;
    if (startWave > MAX_WAVE) return E.invalidMsg("Bạn đã thắng hết các đợt của lượt này rồi");
    const itemId = Number(S.GV.SWEEP_NINJA_COST_ITEM_ID) || 40010;
    const itemNum = Number(S.GV.SWEEP_NINJA_COST_ITEM_NUM) || 5;
    const stoneNum = Number(S.GV.SWEEP_NINJA_COST_STONE_NUM) || 50;
    // Trả bằng Thẻ Càn Quét nếu đủ (client kiểm trước — ExpeditionMain.js:729-739), thiếu thì trả kim
    // cương theo đúng số client ghi trong hộp xác nhận.
    if ((Number(S.items[itemId]) || 0) >= itemNum) S.addItem(itemId, -itemNum);
    else {
      const fail = S.charge(2, stoneNum);
      if (fail) return fail;
    }
    const allItems = [];
    for (let w = startWave; w <= MAX_WAVE; w++) {
      allItems.push(ninjaWaveDrops(w));
      const row = cur.waves.find((x) => x.wave === w);
      if (row) { row.is_win = 1; row.has_pick = 1; }
      else cur.waves.push({ wave: w, is_win: 1, has_pick: 1, npc_info: "" });
    }
    if (!cur.cleared) cur.cleared = {};
    cur.cleared[cur.difficult] = 1;              // càn quét hết 15 đợt = thông quan độ khó này
    return { allItems: allItems.map((list) => grantAll(list)), gold: 0, exp: 0 };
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
  // Nhãn "bận" của ninja: client lấy `status` từ GetAllHeroStatus rồi gán vào hero.idle
  // (MineralView.js:99-119), và chặn chọn ninja đang có idle == 2 = Hero.MINING_STATUS
  // (MineralTeamItem.js:82-105). Trước T11a không handler nào báo 2 nên ninja thủ mỏ vẫn được chọn
  // ở mọi chỗ khác (LANSTR.Mineral_issendingerror không bao giờ hiện).
  GetAllHeroStatus: () => {
    const mining = {};
    treasures().forEach((t) => String(t.hero_ids || "").split(",").map(Number).filter(Boolean)
      .forEach((id) => { mining[id] = 1; }));
    return {
      heros: Object.values(S.heroes).map((h) => ({
        hero_id: h.hero_id, status: mining[Number(h.hero_id)] ? 2 : (Number(h.status) || 0),
      })),
    };
  },
  DugTreasure: (params = []) => {
    const types = Number(params[0]) || 1;
    const ids = String(params[1] || "").split(",").map(Number).filter((x) => x > 0);
    if (!ids.length) return E.invalid("chưa chọn ninja khai thác");
    if (types < 1 || types > 3) return E.invalid("loại cứ điểm không hợp lệ");
    if (ids.length > 5) return E.invalid("một cứ điểm chỉ đặt tối đa 5 ninja");
    LIVE.sweep(S.getState());
    const p = player();
    // Hạn mức (kho_bau.md mục 5): số mỏ giữ cùng lúc 2+floor(vip/6) và số lượt chiếm trong ngày
    // 6+floor(vip/3). Trước T11a mock cho chiếm vô hạn nên tài khoản mới mở khoá xong là dựng được
    // bao nhiêu mỏ cũng được, không mất lượt nào.
    const mine = MINERAL.bag();
    if (treasures().length >= MINERAL.holdCap()) return E.invalidMsg("Bạn đã chiếm đủ " + MINERAL.holdCap() + " cứ điểm cùng lúc");
    if (mine.dug >= MINERAL.digCap()) return E.noUses("chiếm cứ điểm");
    // Mỗi ninja chỉ trấn giữ MỘT mỏ: màn chọn đội dựa vào GetAllHeroStatus (status 2 =
    // Hero.MINING_STATUS, Hero.js:1099) nên client không cho chọn lại; server phải chặn cùng luật.
    const busy = ids.filter((id) => treasures().some((x) => String(x.hero_ids || "").split(",").map(Number).indexOf(id) >= 0));
    if (busy.length) return E.invalidMsg("Ninja " + busy.join(", ") + " đang trấn giữ cứ điểm khác");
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
    mine.dug += 1;
    return { treasure: treasureView(t) };
  },
  TreasureInfo: (params = []) => {
    LIVE.sweep(S.getState());
    const id = Number(params[1]);
    const t = treasures().find((x) => x.id === id);
    if (t) return { treasure: treasureView(t) };
    const found = MINERAL.bag().searched;
    if (found && Number(found.id) === id) return { treasure: found };
    return E.mineralMissing();
  },
  // Thu hoạch: trả ĐÚNG số client đang hiển thị trên trang cứ điểm (MineralItemRender.js:427-470,
  // MineralView.js:491-509): đơn vị 3 phút, mỗi kỳ nhân 5; Làng = vàng, Cảng = EXP, Rừng = Xương Thú
  // + mọi loại có kim cương và Thẻ Càn Quét; mỏ đã bị cướp (status 2) chỉ còn 1/2. Trước T11a trả
  // 50.000 vàng + 2 món box 30011 cho mọi loại/cấp mỏ (#58).
  ReviceTreasure: (params = []) => {
    LIVE.sweep(S.getState());
    const i = treasures().findIndex((x) => x.id === Number(params[0]));
    if (i < 0) return E.mineralMissing();
    const t = treasures()[i];
    if (NOW() < t.plunder_time) return E.mineralNotDone();
    treasures().splice(i, 1);
    const secs = Number(t.plunder_time) - Number(t.create_time);
    const got = MINERAL.yieldOf(t.types, t.player_lv, secs, Number(t.status) === 2);
    const items = [];
    const primary = MINERAL.payPrimary(t.types, got.primary);
    if (primary) items.push(primary);
    if (got.stone) { S.grantActive([{ type: 4, item_id: 0, amount: got.stone }]); items.push({ type: 4, item_id: 0, amount: got.stone }); }
    if (got.cards) { S.grantActive([{ type: 1, item_id: 40010, amount: got.cards }]); items.push({ type: 1, item_id: 40010, amount: got.cards }); }
    return { gold: Number(t.types) === 1 ? got.primary : 0, exp: Number(t.types) === 2 ? got.primary : 0, stone: got.stone, cards: got.cards, items };
  },
  // Tìm cứ điểm địch: mỗi lần tốn FIND_GOLD = 200 vàng (PlunderVo.js:98; client chặn khi thiếu —
  // MineralItemRender.js:249-253) nên server phải trừ THẬT, không phải 0 phí như mock cũ (#59).
  SearchTreasure: () => {
    const p = player();
    if ((Number(p.gold) || 0) < MINERAL.FIND_GOLD) return E.gold(MINERAL.FIND_GOLD);
    const mine = MINERAL.bag();
    p.gold -= MINERAL.FIND_GOLD;
    mine.seq = (Number(mine.seq) || 0) + 1;
    const t = searchTarget(mine.seq);
    mine.searched = t;
    return { treasure: t, group_name: "" };
  },
  // Cướp cứ điểm: Before giữ mỏ đích trong phiên trận (client gửi [player_id, treasure_id,
  // "heroIds", hire_key] — MineralTeamSet.js:743), After trả thưởng theo tài nguyên đã khai thác
  // của ĐÍCH và LUÔN mất 1 lượt cướp, thắng hay thua (LANSTR.MineralExplain_4 "dù thắng bại cũng sẽ
  // mất số lần cướp"). Trước T11a After trả 20.000 vàng cố định, không trừ lượt, tg_num = 0 (#60).
  BeforePlunderTreasure: (params = []) => {
    const mine = MINERAL.bag();
    const target = mine.searched;
    const wanted = Number(params[1]);
    if (!target || (wanted && Number(target.id) !== wanted)) return E.mineralMissing();
    if (Number(mine.plunder) >= MINERAL.plunderCap()) return E.noUses("cướp cứ điểm");
    const sign = SESSION.issue(S.currentPlayerId(), "plunder", { target: Object.assign({}, target), at: NOW() });
    return { sign, seed: Math.floor(Math.random() * 1e9) };
  },
  AfterPlunderTreasure: (params = []) => {
    const ses = SESSION.take(S.currentPlayerId(), params[0], "plunder");
    if (!ses) return E.fightExpired();
    const mine = MINERAL.bag();
    mine.plunder = (Number(mine.plunder) || 0) + 1;   // luôn mất lượt, kể cả khi thua
    const win = Number(params[1]) === 1 || params[1] === true;
    const t = ses.target || {};
    if (!win) return { gold: 0, items: [], tg_num: 0 };
    const secs = Number(t.plunder_time) - Number(t.create_time);
    const got = MINERAL.yieldOf(t.types, t.player_lv, secs, true);   // cướp được 1/2 tài nguyên
    const items = [];
    const primary = MINERAL.payPrimary(t.types, got.primary);
    if (primary) items.push(primary);
    if (got.stone) { S.grantActive([{ type: 4, item_id: 0, amount: got.stone }]); items.push({ type: 4, item_id: 0, amount: got.stone }); }
    // tg_num = số Thẻ Càn Quét (40010) lấy được của mỏ đích; client hiện đúng số này ở trang "đã
    // cướp được" (MineralItemRender.js:472-482).
    const tg_num = Number(got.cards) || 0;
    if (tg_num) { S.grantActive([{ type: 1, item_id: 40010, amount: tg_num }]); items.push({ type: 1, item_id: 40010, amount: tg_num }); }
    // Người bị cướp: mỏ của họ chuyển sang REWARD_LITTLE (2) nên chỉ còn thu được 1/2 — đổi state
    // của NGƯỜI KHÁC qua persist.editOther (một chủ ghi state, T5b). NPC thì theo config, không có
    // state để đổi.
    const foeId = Number(t.player_id);
    if (foeId > 0 && foeId !== Number(S.currentPlayerId())) {
      PERSIST.editOther(foeId, "AfterPlunderTreasure", params, (other) => {
        const list = (other.misc && other.misc.treasures) || [];
        const theirs = list.find((x) => Number(x.id) === Number(t.id));
        if (theirs) { theirs.status = 2; theirs.plundered_at = NOW(); }
      });
    }
    const hist = MINERAL.history();
    hist.unshift({ is_win: 1, foe_icon: t.player_icon, foe_name: t.player_name, foe_lv: t.player_lv, type: Number(t.types) || 1, time_gap: 0 });
    mine.history = hist.slice(0, 20);
    return { gold: Number(t.types) === 1 ? got.primary : 0, items, tg_num, exp: Number(t.types) === 2 ? got.primary : 0, stone: got.stone };
  },
  PlunderHistorys: () => ({ historys: MINERAL.history() }),
  GetTreasureDropMulti: () => ({ mulit: 0, heros: [] }),

  // FiveStar (rate-the-game reward)
  FiveStar: () => ({ items: grantAll(drops([10011], 2)) }),
};
