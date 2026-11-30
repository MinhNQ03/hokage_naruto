// Game modes that used to return empty or wrong data: school (training courses), ninja campaign
// (expedition / NinjaFight*), lost tower, endless tower, treasure mining/plunder, FiveStar reward.
// Shapes come from the client listeners and the views they feed (SchoolRewardView, ExpeditionMain,
// Hegemony.rander, LostTowerView, NOEndTowerView, PlunderVo). Battles get their sign/seed here or from
// z_seed_fight.js; the After* replies below advance each mode's progress.
// #142: đồng hồ server là giờ VN (VPS chạy UTC) — pin TZ trước mọi phép đọc giờ.
require("../vn_time");
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const NOW = () => Math.floor(Date.now() / 1000);
const S = require("../state");
const TUNE = require("../tunables");
const { E } = require("../errors");
// Hạn tự huỷ của cờ trạng thái tạm (mỏ khai thác quá hạn) — một bảng ở live_state.js.
const LIVE = require("../live_state");
const TOWER_RANK = require("../tower_rank");
// Luật Cứ Điểm (4 giờ khai thác, hạn mức mỏ/lượt, sản lượng theo loại) — một chỗ ở mineral_state.js.
const MINERAL = require("../mineral_state");
// Cờ BẬN của ninja (đang thủ mỏ / đang phái ở trại lính) — một chỗ tính: server/hero_busy.js.
const BUSY = require("../hero_busy");
// Every Before*/After* fight pair shares one session table (server/fight_session.js), so an
// After* can only settle the battle it was opened for, exactly once.
const SESSION = require("../fight_session");
// J199: lực chiến người chơi/địch tính bằng ĐÚNG công thức client (Hero.getPower) — một chỗ ở
// server/hero_snapshot.js (heroPower) — để chọn cấp/phẩm địch Tranh Bá d4/d5 theo sức mạnh thật.
const SNAP = require("../hero_snapshot");
const TB = require("../tb_difficulty");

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

const SCHOOL_BATCH_MAX = 50;
const SCHOOL_SKIP_VIP = Number(((require("../../decoded/res_vn/res/ConfigData.json").global_var || []).find((r) => r.k === "SCHOOL_NOT_FIGHT_VIP_LV") || {}).v_string) || 3;
const schoolBatchN = (v) => Math.max(1, Math.min(SCHOOL_BATCH_MAX, Math.floor(Number(v) || 1)));
// Gộp quà nhiều lượt theo (type, item_id) — 50 lượt × 2 món ⇒ ≤ 7 ô.
function mergeDrops(list) {
  const out = [], at = {};
  for (const r of list || []) {
    const k = r.type + ":" + r.item_id;
    if (at[k] === undefined) { at[k] = out.length; out.push(Object.assign({}, r)); } else out[at[k]].amount += Number(r.amount) || 0;
  }
  return out;
}
function chargeSchool(index, useStone, times) {
  const k = Math.max(1, Number(times) || 1);
  const cfg = schoolById[schoolSync()["school_" + index]];
  const p = player();
  if (!cfg) return null;
  // "Tăng cấp ngay" chỉ tồn tại khi `quick_complete_stone` > 0: client chỉ hiện nút khi > 0
  // (TrainItemRender.js:109-115) nên khoá 11xx-13xx (giá 0) không có đường hoàn thành nhanh — nhận
  // lệnh đó là hoàn thành khoá MIỄN PHÍ kèm 2 món rơi (#56).
  if (useStone && !(Number(cfg.quick_complete_stone) > 0)) return E.invalidMsg("Khóa học này không hoàn thành nhanh được");
  const field = useStone ? "stone" : (global.__currency && global.__currency[cfg.cost_type]) || "gold";
  const cost = (useStone ? (cfg.quick_complete_stone || 0) : (cfg.training_cost || 0)) * k;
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
// J167: lượt "Bắt đầu lại" mỗi ngày = 1, VIP ≥ 10 được THÊM `ninja_hard.vip10_extra` lượt. Nguồn:
// LANSTR.RuleView_05 "VIP10 trở lên sẽ được thêm lượt" (docs/game_spec/tranh_ba.md §Tranh Bá 2.0).
const ninjaResetCount = () => S.dayCount("ninjaReset");
// T306: 1 lượt/ngày cho mọi người; chỉ NGÀY lên VIP10 được thêm vip10_extra (ninja_vip_bonus.js).
const NVB = require("../ninja_vip_bonus");
const ninjaResetTotal = () => { const st = S.getState(); if (st) NVB.note(st); return 1 + (st ? NVB.bonusToday(st) : 0); };
const ninja = () => S.miscGet("ninja", () => ({ difficult: 1, cleared: {}, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }], hero_info: {}, hire_info: {} }));
// Trạng thái ninja GIỮ QUA CÁC ĐỢT của một lượt Tranh Bá (người dùng chốt 13/11): hp/nộ còn lại của ninja
// nhà mình (hero_info) và của lính cho thuê (hire_info), theo key heroId. Ninja hp 0 = chết luôn trong lượt.
// Bắt đầu lại / giảm độ khó ⇒ resetNinja xoá sạch. Càn quét không đổi.
const ninjaHeroState = () => { const n = ninja(); if (!n.hero_info || typeof n.hero_info !== "object") n.hero_info = {}; return n.hero_info; };
const ninjaHireState = () => { const n = ninja(); if (!n.hire_info || typeof n.hire_info !== "object") n.hire_info = {}; return n.hire_info; };
// Lọc một object ninja gửi lên: chỉ giữ mục có id > 0 và hp/power là số ≥ 0 (làm tròn xuống), còn lại bỏ.
const cleanNinjaObj = (obj) => {
  const out = {};
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (!v || typeof v !== "object") continue;
    const id = Math.floor(Number(v.id));
    const hp = Math.floor(Number(v.hp));
    const power = Math.floor(Number(v.power));
    if (!(Number.isFinite(id) && id > 0 && Number.isFinite(hp) && hp >= 0 && Number.isFinite(power) && power >= 0)) continue;
    out[String(id)] = { id, hp, power };
  }
  return out;
};
// Đã thông quan độ khó `d` chưa: thắng đủ MAX_WAVE đợt, hoặc đã đi xa hơn d.
const ninjaPassed = (d) => (Number((ninja().cleared || {})[d]) || Number(ninja().difficult) > d ? 1 : 0);
function resetNinja(difficult) {
  ninja().difficult = Math.min(NINJA_DIFF_MAX, Math.max(1, Number(difficult) || 1));
  // 16/11: hạt giống xoay tua bí/key của lượt này (ninjaSpecials) — cố định trong lượt, đổi khi Bắt đầu lại.
  ninja().seed = Math.floor(Math.random() * 2147483646) + 1;
  ninja().waves = [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }];
  ninja().hero_info = {};
  ninja().hire_info = {};
}
// Đội hình địch từng đợt (#69): EnemyInforView.js:27 gọi `obj["npc"].split(",")`, EnemyInforItem.js:18
// dựng MonsterUnitGenerater.gen(hero_id, npc_quality, npc_lv) — thiếu 4 field này là TypeError ngay cú
// bấm đầu. Config KHÔNG có dòng chapter_npc nào cho 60001-60215, nên ID địch lấy từ bảng hero
// (S.NPC_IDS); cấp/phẩm lấy từ bảng `ninja_npc` (45 dòng = 3 độ khó × 15 đợt). J122: bảng này chỉ cho
// `lv_change`/`quality_change` = BIẾN THIÊN, nên phải cộng vào một mốc:
//  - cấp nền = CẤP ĐỘI (`team_lv`, Player.js:21 ghi "// 小队等级"); ải Tranh Bá lập đội theo chính mốc
//    này (ExpeditionEmbattleView.js:250 so cấp ninja với `team_lv + 10`), và client KHÔNG tự tính
//    `npc_lv` — nó in đúng số server gửi (EnemyInforView.js:42, EnemyInforItem.js:24).
//  - mốc phẩm = phẩm CAO NHẤT trong các ninja CỦA NGƯỜI CHƠI (người dùng xác nhận 13/11), không theo
//    bảng hero_quality của địch. `npc_quality` là MỘT số dùng cho cả đội (EnemyInforItem.js:18/27), nên
//    vẫn kẹp trong khoảng phẩm chung của đội địch (topQ/lowQ: phẩm trần thấp nhất và phẩm sàn cao nhất).
//  - đội địch = 5 con (ExpeditionEmbattleView.js:506 đội tối đa 5; EnemyInforView.js:27,60 vẽ theo số id
//    trong `npc`), lấy vòng quanh S.NPC_IDS, không trùng id.
// J167 — độ khó 4 "Địa Ngục" / 5 "Ác Mộng" (docs/game_spec/tranh_ba.md §Tranh Bá 2.0): ConfigData chỉ
// có 45 dòng ninja_npc (3 độ khó × 15 đợt), nên đội địch của d4/d5 lấy ĐÚNG dòng của d3 cùng đợt rồi
// CỘNG thêm biến thiên trong tunables (ninja_hard.d4_lv/d4_q/d5_lv/d5_q) — không chế bảng mới.
const NINJA_DIFF_MAX = 5;
const NINJA_CFG_DIFF = 3;                 // số độ khó CÓ trong ConfigData
const ninjaNpcRow = (wave, difficult) => {
  const w = Math.min(MAX_WAVE, Math.max(1, Number(wave) || 1));
  const d = Math.min(NINJA_DIFF_MAX, Math.max(1, Number(difficult) || 1));
  if (d <= NINJA_CFG_DIFF) return CONF.ninja_npc.find((r) => Number(r.wave) === w && Number(r.difficult) === d) || null;
  const base = CONF.ninja_npc.find((r) => Number(r.wave) === w && Number(r.difficult) === NINJA_CFG_DIFF) || null;
  const lvAdd = TUNE.get(d === 4 ? "ninja_hard.d4_lv" : "ninja_hard.d5_lv");
  const qAdd = TUNE.get(d === 4 ? "ninja_hard.d4_q" : "ninja_hard.d5_q");
  return {
    lv_change: (base ? Number(base.lv_change) || 0 : 0) + lvAdd,
    quality_change: (base ? Number(base.quality_change) || 0 : 0) + qAdd,
  };
};
// Đợt 15 của d5: đội boss Boruto 11000 / Isshiki 11040 / Baryon Naruto 11060 — CHỈ khi cả ba có phẩm
// trong `S.heroQualities` (dựng từ hero_quality). Client dựng địch bằng MonsterUnitGenerater.gen(id,
// quality, lv) (EnemyInforItem.js:18) nên thiếu phẩm là TypeError ⇒ thiếu thì BỎ boss, giữ đội xoay vòng
// như d4 (ghi vào báo cáo J167).
const NINJA_BOSS_IDS = [11000, 11040, 11060];
// 16/11 (người dùng): Ác Mộng (d5) ải 1–14 — mỗi ải kẹp 1 "bí" + 1 "key" thay 2 ô cuối của đội địch, xoay tua
// ngẫu nhiên theo lượt. Bí: Toneri, Shisui, Nagato, Kinkaku, Susanoo Itachi, Darui. Key: Hagoromo, Rinnegan
// Sasuke, Ashura, Baryon Naruto, Isshiki, Boruto, Kashin Koji, Sage Hashirama, Sage Minato. Ải 15 (boss) giữ nguyên.
const NINJA_SECRET_IDS = [10710, 10610, 10660, 10770, 10780, 10630];
const NINJA_KEY_IDS = [11020, 10830, 10840, 11060, 11040, 11000, 10970, 10880, 10820];
// Hoán vị cố định theo hạt giống (LCG + Fisher–Yates): ải w lấy phần tử (w−1) mod n ⇒ 2 ải liền nhau không trùng
// con, cùng lượt luôn ra cùng đội (vào lại/tải lại không đổi — trận client và server khớp nhau).
function seededOrder(list, seed) {
  const out = list.slice();
  let x = (Math.abs(Math.floor(Number(seed) || 1)) % 2147483646) + 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    x = (x * 48271) % 2147483647;
    const j = x % (i + 1);
    const t = out[i]; out[i] = out[j]; out[j] = t;
  }
  return out;
}
function ninjaSpecials(wave, difficult) {
  if (Number(difficult) !== 5 || !(Number(wave) >= 1 && Number(wave) < MAX_WAVE)) return null;
  if (!(Number(TUNE.get("ninja_hard.d5_specials")) >= 1)) return null;
  // Lượt cũ (trước bản này) chưa có seed ⇒ lấy theo id nhân vật cho vẫn cố định.
  const seed = Number(ninja().seed) || (Number(S.currentPlayerId()) * 7919 + 17);
  const w = Number(wave) - 1;
  const secret = seededOrder(NINJA_SECRET_IDS, seed)[w % NINJA_SECRET_IDS.length];
  const key = seededOrder(NINJA_KEY_IDS, seed + 101)[w % NINJA_KEY_IDS.length];
  return [secret, key];
}
const ninjaBossOn = (wave, difficult) => Number(wave) === MAX_WAVE && Number(difficult) === 5
  && TUNE.get("ninja_hard.d5_boss") >= 1
  && NINJA_BOSS_IDS.every((id) => (S.heroQualities[id] || []).length > 0);
// J167 — Mật Quyển (item 10040) của d4/d5. `ninja_hard.apple_waves` là DANH SÁCH đợt ("5,10,15"): bảng
// `server_tunables.value` là numeric (013_t31_tunables.sql) nên danh sách này ở CODE, còn số Táo mỗi đợt
// (ninja_hard.d4_apple / d5_apple) thì chỉnh được. box_id 990001 KHÔNG trùng rương ải nào (62151-62154…)
// để ExpeditionBoxView.js:43-75 vẽ Mật Quyển thành ô riêng.
// 13/11 không dùng Táo 10150 — quà Đấu Trường Giới Hạn limited_arena.js:659
// 13/11 không dùng Quyển Trục 10130 — icon item_1013 trùng Bí Kíp Ninja (equip_30105)
const NINJA_APPLE_ITEM = 10040;
const NINJA_APPLE_BOX_ID = 990001;
const NINJA_GEM_BOX_ID = 990002; // J171: Hổ Phách lv1 (40401) rơi ở đợt Mật Quyển, ô riêng như Mật Quyển
const NINJA_GEM_ITEM = 40401;
const NINJA_APPLE_WAVES = [5, 10, 15];
// J199 — địch d4/d5 nhắm theo LỰC CHIẾN THẬT của người chơi (người dùng 14/11: "nhiều ải lên độ khó
// nâng hơn xíu xiu", không đi dễ quá). P = tổng lực chiến 5 ninja mạnh nhất (công thức client
// Hero.getPower — server/hero_snapshot.js heroPower, tính cả trang bị + bí kíp + ngọc), mục tiêu đợt w:
// P × r(w) với r tăng đều đợt 1→15 (ninja_hard.d4_ratio_start/end = 0,85→1,25; d5 = 1,0→1,5).
// Cách cũ (team_lv + lv_change + d4_lv/d5_lv, phẩm + d4_q/d5_q) giữ làm MỨC SÀN: địch không bao giờ
// yếu hơn cách cũ (người chơi yếu vẫn đánh đúng như trước).
const NINJA_LV_MAX = 270;   // trần cấp client/engine dựng được (bảng `hero_lv` tới 270)
const NPC_UNIT_POWER = new Map();  // (id|lv|phẩm) → lực chiến 1 ninja địch (newHero đắt, tính 1 lần)
const npcUnitPower = (id, lv, q) => {
  const k = id + "|" + lv + "|" + q;
  let p = NPC_UNIT_POWER.get(k);
  if (p === undefined) {
    p = S.heroPower(S.npcHeroQ(Number(id), lv, q));
    if (NPC_UNIT_POWER.size > 20000) NPC_UNIT_POWER.clear();
    NPC_UNIT_POWER.set(k, p);
  }
  return p;
};
const npcTeamPower = (ids, lv, q) => ids.reduce((sum, id) => sum + npcUnitPower(id, lv, q), 0);
// Địa Ngục (d4): mục tiêu = P × hệ số, tăng ĐỀU đợt 1 → 15 — địch mạnh dần theo lực chiến người chơi
// (J199). Tunable để chỉnh KHÔNG cần sửa code.
const ninjaRatio = (wave) => {
  const w = Math.min(MAX_WAVE, Math.max(1, Number(wave) || 1));
  const a = TUNE.get("ninja_hard.d4_ratio_start");
  const b = TUNE.get("ninja_hard.d4_ratio_end");
  return Number(a) + (Number(b) - Number(a)) * ((w - 1) / (MAX_WAVE - 1));
};
// Ác Mộng (d5): mốc lực chiến CỐ ĐỊNH, KHÔNG theo P của người chơi — đợt w nhắm địch = nội suy HÌNH HỌC
// từ d5_power_start (đợt 1) tới d5_power_end (đợt 15): target(w) = start × (end/start)^((w-1)/14).
const ninjaD5Target = (wave) => {
  const w = Math.min(MAX_WAVE, Math.max(1, Number(wave) || 1));
  const a = Math.max(1, Number(TUNE.get("ninja_hard.d5_power_start")) || 1);
  const b = Math.max(a, Number(TUNE.get("ninja_hard.d5_power_end")) || a);
  return a * Math.pow(b / a, (w - 1) / (MAX_WAVE - 1));
};
// P tính MỘT lần cho mỗi lần NinjaFightInfo (15 đợt dùng chung) — snapshot cả đội + bí kíp/ngọc là đắt.
let ninjaPlayerPower = null;
const playerNinjaPower = () => {
  if (ninjaPlayerPower === null) {
    const cfg = Object.fromEntries(Object.keys(TB.DEFAULTS).map((key) => [key, TUNE.get("ninja_hard." + key)]));
    const heroes = Object.values(S.heroes || {});
    const powers = SNAP.snapshotTeam(heroes, S.misc.secrets || [], S.getState()).map((h) => SNAP.heroPower(h));
    ninjaPlayerPower = {
      legacy: TB.depthPower(powers, 5),
      depth: TB.depthPower(cfg.depth_pmode === 1 ? heroes.map((h) => S.heroPower(h)) : powers, cfg.depth_n),
      cfg,
    };
  }
  return ninjaPlayerPower;
};
// Chọn (cấp, phẩm) địch: ưu tiên phương án TỔNG lực chiến ≥ mục tiêu (địch không dễ hơn mốc), trong số
// đó lấy phương án VƯỢT mốc ít nhất; không phương án nào tới mốc ⇒ lấy mạnh nhất engine cho phép.
const pickNpcLevel = (ids, target, floorLv, floorQ, topQ, lvCap) => {
  const lo = Math.max(1, Math.min(lvCap, floorLv));
  let top = { lv: lvCap, q: topQ, p: npcTeamPower(ids, lvCap, topQ) };
  let best = null;
  for (let q = floorQ; q <= topQ; q += 1) {
    let a = lo, b = lvCap;
    while (a <= b) {                       // lực chiến 1 ninja tăng theo cấp ⇒ tìm nhị phân cấp nhỏ nhất đủ mốc
      const mid = (a + b) >> 1;
      const p = npcTeamPower(ids, mid, q);
      if (p >= target) { if (!best || p < best.p) best = { lv: mid, q, p }; b = mid - 1; } else a = mid + 1;
    }
  }
  return best || top;
};
// 15/11 (người dùng) — PHẨM + CẤP địch d4/d5 leo theo ĐỢT (lực chiến vẫn tính như cũ):
//  · Giai đoạn 1 (phẩm cao nhất của người chơi < q_stage2_from = 15 = VQ1): phẩm địch = phẩm cao nhất của
//    người chơi +1 (đợt 1–5), +2 (đợt 6–10), +3 (đợt 11–15), cả Địa Ngục lẫn Ác Mộng.
//  · Giai đoạn 2 (người chơi đã ≥ VQ1, "vượt qua"; VQ1..VQ3 = q15..q17, 17 là phẩm cao nhất game): phẩm địch
//    CỐ ĐỊNH — Địa Ngục đợt 1–10 VQ2 (q16) rồi VQ3 (q17); Ác Mộng đợt 1–5 VQ2 rồi VQ3.
//  · Cấp: cấp đội + lv_over_max + bước×(w−1), bước d4 = d4_lv_step (5), d5 = d5_lv_step (10), tối đa 270.
const NINJA_VQ2 = 16, NINJA_VQ3 = 17;
const ninjaQualityTarget = (difficult, wave, myQ) => {
  const w = Math.min(MAX_WAVE, Math.max(1, Number(wave) || 1));
  if (myQ >= TUNE.get("ninja_hard.q_stage2_from")) {
    const vq2Waves = TUNE.get(difficult === 4 ? "ninja_hard.d4_vq2_waves" : "ninja_hard.d5_vq2_waves");
    return w <= vq2Waves ? NINJA_VQ2 : NINJA_VQ3;
  }
  return myQ + (w <= 5 ? 1 : w <= 10 ? 2 : 3);
};
const ninjaLevelCap = (difficult, wave, teamLv, base) => {
  const w = Math.min(MAX_WAVE, Math.max(1, Number(wave) || 1));
  const step = Math.max(0, Number(TUNE.get(difficult === 4 ? "ninja_hard.d4_lv_step" : "ninja_hard.d5_lv_step")) || 0);
  return Math.max(1, Math.min(NINJA_LV_MAX, teamLv + base + step * (w - 1)));
};
const npcLineup = (wave, difficult) => {
  const N = 5;
  const start = ((wave - 1) * N) % S.NPC_IDS.length;
  let heroes = S.NPC_IDS.slice(start, start + N);
  if (heroes.length < N) heroes = heroes.concat(S.NPC_IDS.slice(0, N - heroes.length));
  // J167: đội boss đợt 15 d5 — 3 boss đứng đầu, 2 slot còn lại lấy từ đội xoay vòng (bỏ id trùng), và
  // mốc phẩm vẫn kẹp theo khoảng phẩm CHUNG của CẢ 5 con để `MonsterUnitGenerater.gen` dựng được mọi id.
  if (ninjaBossOn(wave, difficult)) {
    heroes = NINJA_BOSS_IDS.concat(heroes.filter((id) => !NINJA_BOSS_IDS.includes(id))).slice(0, N);
  }
  const special = ninjaSpecials(wave, difficult);
  if (special) heroes = heroes.filter((id) => !special.includes(id)).slice(0, N - special.length).concat(special);
  const row = ninjaNpcRow(wave, difficult);
  const quals = heroes.map((id) => S.heroQualities[id] || [1]);
  const topQ = Math.min(...quals.map((qs) => Math.max(...qs)));
  const lowQ = Math.max(1, ...quals.map((qs) => Math.min(...qs)));
  const myQ = Math.max(1, ...Object.values(S.heroes || {}).map((h) => Number(h && h.quality) || 1));
  const baseQ = Math.max(1, myQ + (row ? Number(row.quality_change) || 0 : 0));
  const teamLv = Number((S.attr || {}).team_lv) || 1;
  // SÀN = cách cũ: cấp đội người chơi + lv_change (đã gồm d4_lv/d5_lv), phẩm cao nhất + quality_change
  // (đã gồm d4_q/d5_q) kẹp trong dải phẩm hợp lệ của đội. d1-d3 giữ NGUYÊN cách cũ (J199: không đụng d3).
  let floorLv = Math.max(1, teamLv + (row ? Number(row.lv_change) || 0 : 0));
  let floorQ = Math.max(lowQ, Math.min(topQ, baseQ));
  const d = Math.min(NINJA_DIFF_MAX, Math.max(1, Number(difficult) || 1));
  if (d === 4) {
    // J235: Địa Ngục (d4) không khó hơn Ác Mộng (d5) cùng đợt ⇒ sàn cấp/phẩm d4 kẹp ≤ sàn d5.
    const row5 = ninjaNpcRow(wave, 5);
    floorLv = Math.min(floorLv, Math.max(1, teamLv + (row5 ? Number(row5.lv_change) || 0 : 0)));
    const baseQ5 = Math.max(1, myQ + (row5 ? Number(row5.quality_change) || 0 : 0));
    floorQ = Math.min(floorQ, Math.max(lowQ, Math.min(topQ, baseQ5)));
  }
  let lv = floorLv, quality = floorQ, mul = 1;
  if (d > NINJA_CFG_DIFF) {
    // J234b: độ sâu dàn × hệ số của lượt trước; mục tiêu và cấp/phẩm cũ vẫn là sàn.
    const power = playerNinjaPower();
    // J235: d4 legacy kẹp ≤ mốc d5 cùng đợt.
    const legacy = d === 5 ? ninjaD5Target(wave) : Math.min(power.legacy * ninjaRatio(wave), ninjaD5Target(wave));
    const hard = S.miscGet("ninjaHard", () => ({ k4: 1, k5: 1 }));
    const target = TB.newTarget(d, wave, power.depth, hard["k" + d], power.cfg);
    // 15/11: phẩm + cấp địch d4/d5 CỐ ĐỊNH theo đợt (xem ninjaQualityTarget/ninjaLevelCap); boss vẫn dùng dải phẩm
    // chung của 5 con (kẹp trong [lowQ, topQ]) để MonsterUnitGenerater.gen dựng được mọi id.
    // `ninja_hard.tier_mode` = 0 ⇒ cách J238 cũ (trần phẩm myQ+q_over_max, trần cấp team_lv+lv_over_max) — công tắc quay lại.
    let qCap, lvCap;
    if (TUNE.get("ninja_hard.tier_mode") >= 1) {
      qCap = Math.max(lowQ, Math.min(topQ, ninjaQualityTarget(d, wave, myQ)));
      lvCap = ninjaLevelCap(d, wave, teamLv, power.cfg.lv_over_max);
      floorQ = qCap;
      floorLv = lvCap;
    } else {
      qCap = Math.max(lowQ, Math.min(topQ, myQ + power.cfg.q_over_max));
      lvCap = Math.max(1, Math.min(NINJA_LV_MAX, teamLv + power.cfg.lv_over_max));
      floorQ = Math.min(floorQ, qCap);
      floorLv = Math.min(floorLv, lvCap);
    }
    const picked = pickNpcLevel(heroes, Math.max(legacy, target), floorLv, floorQ, qCap, lvCap);
    lv = picked.lv;
    quality = picked.q;
    mul = TB.mulFor(TUNE.get("ninja_hard.tier_mode") >= 1 ? Math.max(legacy, target) : target, npcTeamPower(heroes, lvCap, qCap), power.cfg);   // lực chiến "như cũ": địch không yếu hơn mốc cũ
  }
  return {
    npc: heroes.join(","),
    npc_lv: lv,
    npc_name: (CONF.hero.find((h) => Number(h.id) === heroes[0]) || {}).name || "Địch",
    npc_quality: quality,
    npc_mul: mul,
  };
};
// Rương của một đợt Tranh Bá (#70): ải lấy từ bảng `chapter`, KHÔNG suy bằng số học. Các ải Tranh Bá
// là những dòng `chapter.difficult = 6` sắp theo id (60001-60015 Dễ, 60101-60115 Trung Đẳng,
// 60201-60215 Cao Cấp), nên ải của (độ khó d, đợt w) = phần tử (d-1)*15 + (w-1) của danh sách đó.
const ninjaChapters = CONF.chapter.filter((c) => Number(c.difficult) === 6).sort((a, b) => Number(a.id) - Number(b.id));
const ninjaChapterOf = (waveNo, difficult) => {
  const d = Math.min(NINJA_DIFF_MAX, Math.max(1, Number(difficult) || 1));
  const w = Math.min(MAX_WAVE, Math.max(1, Number(waveNo) || 1));
  // J167: d4/d5 dùng ĐÚNG ải + rương của d3 cùng đợt (60201-60215) — spec §Tranh Bá 2.0.
  const src = Math.min(d, NINJA_CFG_DIFF);
  return ninjaChapters[(src - 1) * MAX_WAVE + (w - 1)] || null;
};
// Hệ số thưởng của d4/d5 (ninja_hard.d4_mul/d5_mul): nhân VÀNG (type 4) + điểm Tranh Bá (type 8), làm
// TRÒN XUỐNG, TRƯỚC bội số VIP (ninjaBoxMulti) — spec §Tranh Bá 2.0 điểm 3.
const NINJA_MUL_TYPES = new Set([4, 8]);
const ninjaDiffMul = (difficult) => {
  const d = Number(difficult) || 1;
  return d === 4 ? TUNE.get("ninja_hard.d4_mul") : d === 5 ? TUNE.get("ninja_hard.d5_mul") : 1;
};
// Một món trong pool box_drop của ĐÚNG rương đó (null khi config thiếu pool; KHÔNG thay bằng pool ải
// 1-1 như drops() — thay thế thì quà hứa trên UI khác món thật vào túi).
function dropFromBox(boxId) {
  const pool = dropsByBox[boxId] || [];
  if (!pool.length) return null;
  const total = pool.reduce((a, r) => a + (r.weight || 1), 0);
  let roll = Math.random() * total;
  const r = pool.find((x) => (roll -= (x.weight || 1)) < 0) || pool[0];
  // `box_id` đi kèm món: client ExpeditionBoxView.js:43-75 gộp `items[]` theo box_id và vẽ MỖI box_id
  // một ô ⇒ thiếu box_id thì các món của rương khác bị gộp chung thành 1 ô.
  return { type: r.type, item_id: r.item_id, amount: r.amount || 1, box_id: Number(boxId) };
}
// Bội số VIP cho thưởng Tranh Bá. Nguồn: client ShopStone.js:867 (khối VIP9, chữ " 100%") và :907
// (khối VIP11, chữ " 200%") với nhãn LANSTR.ShopStone_zhengbareward = "忍界争霸宝箱奖励增加" (tăng
// thưởng RƯƠNG Tranh Bá) ⇒ VIP ≥ 9 ×2, VIP ≥ 11 ×3, áp cho MỌI món rương (vàng, mảnh, hồn, điểm,
// trang bị = số lượng).
// T177 Giờ Vàng Chủ nhật: rương đợt Tranh Bá bốc THÊM một lần độc lập (cùng bảng + nhân VIP) — golden_hour.js.
function goldWaveDrops(waveNo) {
  const extra = require("../golden_hour").bonusDrops("ninja", 1, () => ninjaWaveDrops(waveNo))[0];
  return ninjaWaveDrops(waveNo).concat(extra.filter((r) => Number(r.box_id) !== NINJA_APPLE_BOX_ID));
}
function ninjaBoxMulti() {
  const vip = Number(S.attr && S.attr.vip_lv) || 0;
  return vip >= 11 ? 3 : vip >= 9 ? 2 : 1;
}
function ninjaWaveDrops(waveNo) {
  const ch = ninjaChapterOf(waveNo, ninja().difficult);
  if (!ch) return [];
  const chapterId = Number(ch.id);
  // Rương khai báo ĐÚNG chapter + ĐÚNG `difficulty` của ải (chapter_box của Tranh Bá đều difficulty 6).
  const boxes = S.chapterBoxes(chapterId).filter((r) => Number(r.difficulty) === Number(ch.difficult)
    && (dropsByBox[Number(r.box_id)] || []).length);
  if (!boxes.length) return [];
  // Mở rương đợt = mở TẤT CẢ dòng chapter_box của ải: ải 1 Dễ = 2 rương (vàng 5.000 + 1 trang bị);
  // ải chia hết 3 = 4 rương (thêm hồn ninja + điểm Tranh Bá) — game_spec/tranh_ba.md:80-87.
  // Client ExpeditionBoxView.js:43-75 nhận items[] NHIỀU món, gộp theo box_id, vẽ MỖI RƯƠNG một ô
  // (vàng xếp đầu) ⇒ mỗi rương bốc ≥ 1 món theo weight trong `box_drop` của CHÍNH rương đó.
  // `min_box_drop`/`max_box_drop` = SỐ MÓN MỖI RƯƠNG (mọi ải Tranh Bá = 1/1), KHÔNG phải số rương.
  const min = Math.max(1, Number(ch.min_box_drop) || 1);
  const max = Math.max(min, Number(ch.max_box_drop) || min);
  const multi = ninjaBoxMulti();
  const diffMul = ninjaDiffMul(ninja().difficult);
  const out = [];
  for (const box of boxes) {
    const n = min + Math.floor(Math.random() * (max - min + 1));
    for (let i = 0; i < n; i++) {
      const one = dropFromBox(Number(box.box_id));
      if (!one) continue;
      // J167: hệ số độ khó áp TRƯỚC bội số VIP, riêng vàng + điểm Tranh Bá (spec §Tranh Bá 2.0 điểm 3).
      if (NINJA_MUL_TYPES.has(Number(one.type)) && diffMul !== 1) {
        one.amount = Math.floor((Number(one.amount) || 1) * diffMul);
      }
      one.amount = (Number(one.amount) || 1) * multi;
      out.push(one);
    }
  }
  // J167: Mật Quyển (item 10040, type 1) ở các đợt `ninja_hard.apple_waves` cho d3/d4/d5. box_id riêng để
  // ExpeditionBoxView.js:43-75 vẽ nó thành MỘT ô riêng (gộp theo box_id) — KHÔNG trùng box_id rương ải
  // (60201-60215 → 621xx). J233: người dùng chốt 15/11, Mật Quyển cố định, không nhân VIP/Giờ Vàng.
  // J197: mở cho d3 (độ khó gốc cao nhất) bằng tunable RIÊNG `ninja_hard.d3_apple` (0 = tắt) để người
  // chơi không buộc phải qua d4 mới có Mật Quyển; d4/d5 vẫn đi đường tunable cũ.
  if (Number(ninja().difficult) >= 3 && NINJA_APPLE_WAVES.includes(Number(waveNo))) {
    const hard = Number(ninja().difficult);
    const base = TUNE.get(hard === 3 ? "ninja_hard.d3_apple" : hard === 4 ? "ninja_hard.d4_apple" : "ninja_hard.d5_apple");
    if (base > 0) out.push({ type: 1, item_id: NINJA_APPLE_ITEM, amount: Math.max(1, Math.floor(base)), box_id: NINJA_APPLE_BOX_ID });
  }
  // J171: nguồn đá Hổ Phách lv1 (type 2 = trang bị/bí kíp ⇒ grant → addSecret). Chỉ khi gems.new_enabled = 1
  // (tắt ⇒ addSecret cũng bỏ qua đá mới). box_id riêng để client vẽ MỘT ô riêng.
  if (TUNE.get("gems.new_enabled") && Number(ninja().difficult) >= 4 && NINJA_APPLE_WAVES.includes(Number(waveNo))) {
    const g = TUNE.get(Number(ninja().difficult) === 4 ? "gems.tb_d4_drop" : "gems.tb_d5_drop");
    if (g > 0) out.push({ type: 2, item_id: NINJA_GEM_ITEM, amount: Math.max(1, Math.floor(g)) * multi, box_id: NINJA_GEM_BOX_ID });
  }
  return out;
}
// J199: `ninjaPlayerPower` chỉ là bộ nhớ đệm cho MỘT lần dựng cả 15 đợt (lực chiến người chơi không
// đổi giữa các đợt) — xoá đầu mỗi lần để đổi đội/hồ sơ là thấy ngay.
const ninjaInfo = () => (ninjaPlayerPower = null, {
  ninjaFight: {
    difficult: ninja().difficult,
    current_wave: ninja().waves[ninja().waves.length - 1].wave,
    // Trạng thái ninja giữ qua đợt (xem ninjaHeroState). Client JSON.parse(hero_info) khi hire_info khác "",
    // nên hire có mục mà hero rỗng ⇒ hero_info = "{}" chứ không "".
    hero_info: Object.keys(ninjaHeroState()).length || Object.keys(ninjaHireState()).length ? JSON.stringify(ninjaHeroState()) : "",
    hire_info: Object.keys(ninjaHireState()).length ? JSON.stringify(ninjaHireState()) : "",
    hire_hero: "", hire_key: "",
    // J167: tổng lượt "Bắt đầu lại" của NGƯỜI CHƠI này trong ngày (VIP ≥ 10 được thêm lượt) — client tự
    // tính `_remainCount = resetTotal - DailyGet NINJA_FIGHT_RESET_COUNT` (ExpeditionAgainView.js:149-163).
    resetTotal: ninjaResetTotal(),
  },
  fightWaves: ninja().waves.map((w) => Object.assign({}, w, npcLineup(w.wave, ninja().difficult))),
  // hasPass3 = ĐÃ QUA độ khó 3 (client dùng để mở nút "Càn quét" — ExpeditionMain.js:335). Trước T11a
  // mock tính `difficult > 3` nên luôn 0 (độ khó tối đa là 3) ⇒ nút Càn quét không bao giờ hiện (#72).
  hasPass3: ninja().cleared && ninja().cleared[3] ? 1 : 0,
  // J167: đã qua ĐÚNG độ khó đang chơi chưa (client dùng để mở nút Càn quét ở mọi độ khó).
  hasPassCur: ninjaPassed(ninja().difficult),
});

// ---------- Lost tower ----------
// layer.heros is a JSON string of defenders [{hero_id, quality, lv, has_awake}] (LostTowerView);
// Config.skill is keyed by hero id there, so defenders use ids present in both tables.
const MAX_TOWER = 35;
const TOWER_MILESTONES = [5, 10, 15, 20, 25, 30, 35]; // J248: luật người dùng 15/11
const towerHeroTypes = new Map(CONF.hero.map((h) => [h.id, h.type]));
const skillIds = new Set(CONF.skill.map((s) => s.id));
const towerHeroIds = heroIds.filter((id) => skillIds.has(id));
// Đội thủ tra `Config.heroQuality[quality][hero_id]` (MonsterUnitGenerater.js:27) và `Config.skill`: hero
// thiếu dòng/skill làm engine ném lỗi (vd 15010..15140) ⇒ pool theo bậc chỉ giữ hero dựng được qua engine.
const heroQualityKeys = new Set((CONF.hero_quality || []).map((r) => Number(r.quality) + ":" + Number(r.hero_id)));
// J450 (người dùng 30/11: tầng 5 bấm bắt đầu kẹt "Đang load"): client `Hero.addEquip` (baseModel/Hero.js:682-695)
// dựng `new Equip(Config.equip[quality.equip_k])` cho mọi bậc < Hero.QUALITY_MAX_QUALITY (17, Hero.js:1246);
// equip_k = 0 (lính 15xxx "Chunin Làng Lá", boss 17000–17030) ⇒ Equip.js:15 ném TRƯỚC khi gửi BeforeTowerFight.
// Engine server có vá `Config.equip[0]` giả (battle/engine_node.js) nên phép thử engine bên dưới không bắt được ⇒ kiểm riêng.
const QUALITY_MAX_QUALITY = 17;
const equipIdSet = new Set((CONF.equip || []).map((e) => Number(e.id)));
const heroQualityRows = new Map((CONF.hero_quality || []).map((r) => [Number(r.quality) + ":" + Number(r.hero_id), r]));
function clientEquipsOk(quality, id) {
  if (Number(quality) >= QUALITY_MAX_QUALITY) return true;
  const r = heroQualityRows.get(Number(quality) + ":" + Number(id));
  return !!r && [1, 2, 3, 4, 5].every((k) => equipIdSet.has(Number(r["equip_" + k])));
}
const _towerPools = {};
function towerPool(quality) {
  if (!_towerPools[quality]) {
    _towerPools[quality] = towerHeroIds.filter((id) => {
      if (!heroQualityKeys.has(quality + ":" + id)) return false;
      if (!clientEquipsOk(quality, id)) return false;       // J450
      // thử đủ biên: lv thấp/cao × chưa/đã thức tỉnh (đúng các tổ hợp tháp có thể dựng)
      for (const lv of [20, 20 + MAX_TOWER * 2]) for (const aw of [false, true]) {
        try { towerNpcStats(id, quality, lv, aw); } catch (e) { return false; }
      }
      return true;
    });
  }
  return _towerPools[quality];
}
// Tuần của tháp: mốc làm mới là CHỦ NHẬT 05:00 (thap.md §1 "làm mới 7 ngày (chu kỳ tuần)"; client hiện
// "reset chủ nhật" khi refreshTime >= 24h, LostTowerView.js:187-196). Ngày đổi 05:00 dùng chung cả game
// (side_effects.RESET_HOUR) nên trước 5 giờ sáng vẫn tính là "hôm qua".
const TOWER_RESET_HOUR = 5;
function towerWeek(nowSec) {
  const d = new Date((Number(nowSec) || NOW()) * 1000);
  if (d.getHours() < TOWER_RESET_HOUR) d.setDate(d.getDate() - 1);
  d.setDate(d.getDate() - d.getDay());                 // lùi về chủ nhật gần nhất
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
// Còn bao nhiêu giây tới mốc làm mới (chủ nhật 05:00) — client in đếm ngược khi < 24h.
function towerRefreshLeft() {
  const now = NOW();
  const d = new Date(now * 1000);
  const target = new Date(d.getTime());
  target.setHours(TOWER_RESET_HOUR, 0, 0, 0);
  target.setDate(target.getDate() + ((7 - d.getDay()) % 7));
  if (target.getTime() <= d.getTime()) target.setDate(target.getDate() + 7);
  return Math.max(0, Math.floor(target.getTime() / 1000) - now);
}
// Tiến độ tháp của nhân vật, tự làm mới khi sang tuần mới (tầng hiện tại + rương đã mở về mốc đầu;
// tầng cao nhất của tháp vô hạn `noEnd.*.max_layer` KHÔNG mất — đó là kỷ lục, xem NoEndSkipLayer).
function tower() {
  const t = S.miscGet("tower", () => ({ cur_layer: 1, opened: {} }));
  // Dữ liệu cũ có thể thiếu `opened`/`week` (state lưu từ bản trước): bù mốc đầu, không để handler ném.
  if (!t.opened) t.opened = {};
  if (!(Number(t.cur_layer) > 0)) t.cur_layer = 1;
  const week = towerWeek();
  if (!t.week) t.week = week;
  else if (t.week !== week) { t.cur_layer = 1; t.opened = {}; t.rolls = {}; t.milestones = {}; t.week = week; }
  if (!t.milestones) t.milestones = {};
  return t;
}
// J248: tự trao qua giveRewards; FightScene.AfterTowerFight gọi setDrop(null), nên thư hệ thống
// (MailReward ctor: TYPE_SYS đọc params.intro) thông báo quà ĐÃ vào túi, không có đính kèm nhận lại.
function towerMilestoneRewards(t, layer) {
  if (!TOWER_MILESTONES.includes(layer) || t.milestones[layer]) return [];
  const rows = [
    { type: 1, item_id: 10140, amount: Math.floor(TUNE.get(layer === MAX_TOWER ? "tower_n.milestone_pumpkin_last" : "tower_n.milestone_pumpkin")) },
    { type: 1, item_id: 10430, amount: layer === MAX_TOWER ? Math.floor(TUNE.get("tower_n.milestone_key_last")) : 0 },
  ].filter((r) => r.amount > 0);
  S.giveRewards(rows, "active");
  t.milestones[layer] = 1;
  if (rows.length) {
    const mail = require("../mail_store"), st = S.getState();
    const names = rows.map((r) => (CONF.item.find((i) => i.id === r.item_id) || {}).name + " ×" + r.amount).join(", ");
    mail.sendSystem(S.currentPlayerId(), {
      message_type: 3, source: "tower_n_milestone", title: "Mốc Tháp Thất Lạc tầng " + layer,
      params: { kind: "tower_n_" + t.week + "_" + layer, intro: "Vượt mốc tầng " + layer + ": đã tự nhận vào túi " + names + ". Mỗi mốc nhận một lần mỗi tuần." },
    }).then(() => mail.refresh(st)).catch((e) => console.log("[tower-mail] " + e.message));
  }
  return rows;
}
// Rương của một TẦNG Tháp Thất Lạc. Bảng `tower` có 35 dòng = 35 tầng, gộp 5 dòng một nhóm có CÙNG
// `box_id_1..4`; tên rương trong bảng `box` đúng là nhóm 5 tầng ("失落之塔1-5忍术" = 82001, …,
// "失落之塔31-35碎片" = 82024). Vì vậy tầng N lấy dòng nhóm ceil(N/5): tầng 1-5 → 82001/82002/82003/82003,
// tầng 31-35 → 82021…82024. Trước T11e mọi tầng dùng chung dòng đầu (rương yếu nhất).
function towerRow(floor) {
  const f = Math.min(MAX_TOWER, Math.max(1, Number(floor) || 1));
  const group = Math.ceil(f / 5);
  return CONF.tower[(group - 1) * 5] || CONF.tower[0];
}
// Rương đã mở của một tầng: mảng chỉ số 1..4 (rương thứ tự mở). Dữ liệu cũ `opened[tầng] = 1` nghĩa
// là đã mở cả 4 rương.
const openedChests = (t, floor) => {
  const v = t.opened[floor];
  if (Array.isArray(v)) return v;
  return v ? [1, 2, 3, 4] : [];
};
// J450: rương tầng = 4 món BỐC SẴN. Client coi `box_N_id` là id DÒNG `box_drop` (Config.box_drop_item[id],
// LostTowerShowReward.js:186-207 + LostTowerRewardBoxItem.js:116-135): dòng "Nhận được" vẽ đủ 4 món, 4 rương bị xáo
// vị trí (lật thẻ), mở một rương ⇒ server trả món đó và đặt id của nó về 0 trong `layer` (ShowReward.js:87-115).
// Trước J450 server gửi id RƯƠNG (82001…) ⇒ trùng id dòng của rương 82020 ⇒ ảnh luôn là "Huy Hiệu Kage (Mảnh)".
// Client in "×(2*amount)" ⇒ trao đúng 2×amount (quà hiện = quà nhận).
const TOWER_BOX_SHOW_MUL = 2;
const towerBoxRowById = new Map();
const towerBoxPools = {};
function towerBoxPool(boxId) {
  if (!towerBoxPools[boxId]) {
    towerBoxPools[boxId] = (CONF.box_drop || []).filter((r) => Number(r.box_id) === Number(boxId) && Number(r.id) > 0);
    for (const r of towerBoxPools[boxId]) towerBoxRowById.set(Number(r.id), r);
  }
  return towerBoxPools[boxId];
}
function rollTowerBox(boxId) {
  const pool = towerBoxPool(boxId);
  if (!pool.length) return 0;
  const total = pool.reduce((a, r) => a + Math.max(0, Number(r.weight) || 0), 0);
  if (!(total > 0)) return Number(pool[Math.floor(Math.random() * pool.length)].id);
  let roll = Math.random() * total;
  for (const r of pool) { roll -= Math.max(0, Number(r.weight) || 0); if (roll < 0) return Number(r.id); }
  return Number(pool[pool.length - 1].id);
}
// 4 id dòng đã bốc của một tầng (bốc một lần, lưu trong misc.tower.rolls tới khi tháp làm lại).
function towerRolls(t, floor) {
  if (!t.rolls || typeof t.rolls !== "object") t.rolls = {};
  let r = t.rolls[floor];
  if (!Array.isArray(r) || r.length !== 4) {
    const row = towerRow(floor);
    r = t.rolls[floor] = [1, 2, 3, 4].map((k) => rollTowerBox(Number(row["box_id_" + k]) || 0));
  }
  return r;
}
// T96: đội thủ tháp là NPC. Client dựng `new Hero(Config.hero[id])` + `hero.initUpdate(rec)` rồi
// `new BattleUnit(hero, hero.maxhp, 0)` (LostTowerEmbattleView.js:487-500); `Hero.updateQuality`
// (Hero.js:794-871) chỉ lấy chỉ số từ rec.atk/def/hp/mp/mp_def/cri/mp_cri ⇒ thiếu thì maxhp = 0 và
// BattleManager xoá cả defenceGroup ngay khung hình đầu (ninja đứng im). Tính chỉ số bằng ĐÚNG đường
// PvE của client (`MonsterUnitGenerater.gen`, modules/battle/MonsterUnitGenerater.js:12) chạy headless
// bằng engine vendor (work/server/battle/engine_node.js) — không chép lại công thức.
let _towerNpcEngine = null;
function towerNpcStats(hero_id, quality, lv, has_awake) {
  if (!_towerNpcEngine) _towerNpcEngine = require("../battle/engine_node").load();
  _towerNpcEngine.set("__tn", [hero_id, quality, lv, has_awake]);
  return _towerNpcEngine.run(`(function(){
    var hid = __tn[0], u = MonsterUnitGenerater.gen(hid, __tn[1], __tn[2], 0, __tn[3]), h = u.hero;
    var r = { hp: h.maxhp, atk: h.physicDmg, def: h.physicDef, mp: h.magicDmg, mp_def: h.magicDef,
      cri: h.physicCirt, mp_cri: h.magicCirt };
    for (var i = 1; i <= 4; i++) {
      var sid = Config.hero[hid]["skill_id_" + i], lvl = 0;
      for (var j = 0; sid && j < h._skills.length; j++) {
        var s = h._skills[j];
        if (s && s.config.id === sid) { lvl = s.getLevel(); break; }
      }
      r["skill_" + i + "_lv"] = lvl;
    }
    return r;
  })()`);
}
function towerBoxIds(layer) {
  const t = tower(), rolls = towerRolls(t, layer), opened = openedChests(t, layer);
  const out = {};
  for (let k = 1; k <= 4; k++) out["box_" + k + "_id"] = opened.includes(k) ? 0 : (rolls[k - 1] || 0);
  return out;
}
function towerLayer(n) {
  const layer = Math.min(MAX_TOWER, Math.max(1, Number(n) || 1));
  const row = towerRow(layer);
  const boss = TOWER_MILESTONES.includes(layer);
  const quality = Math.min(7, 2 + Math.floor(layer / 6) + (boss ? Math.floor(TUNE.get("tower_n.boss_quality_bonus")) : 0));
  const pool = towerPool(quality);
  // Config.hero.type là nhóm có thật; chỉ dùng ninja có hero_quality hợp lệ + dựng được qua engine.
  // Chọn một nhóm đủ 5 ninja khác nhau; thứ tự quyết định theo tầng để đội thủ ổn định giữa các lần xem.
  let bossPool = pool;
  if (boss) {
    const groups = new Map();
    for (const id of pool) {
      const type = towerHeroTypes.get(id);
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type).push(id);
    }
    const candidates = [...groups.values()].filter((g) => g.length >= 5);
    if (candidates.length) bossPool = candidates[(layer / 5 - 1) % candidates.length];
  }
  // Đội thủ của tháp: `has_awake` tính từ `quality` bằng ĐÚNG một luật của server (state.js awakeFlag),
  // không ghi cứng 0 — bậc >= 12 là ninja đã thức tỉnh (client NoEndEmbattleView.js:62-65).
  const defenders = [0, 1, 2, 3, 4].map((i) => {
    const choices = boss ? bossPool : pool;
    const hero_id = choices[(layer * 5 + i) % choices.length];
    const has_awake = S.awakeFlag(quality);
    return Object.assign({ hero_id, quality, lv: 20 + layer * 2, has_awake },
      towerNpcStats(hero_id, quality, 20 + layer * 2, has_awake));
  });
  return {
    layer, has_pass: layer < tower().cur_layer ? 1 : 0, heros: JSON.stringify(defenders),
    player_name: (boss ? "Thủ Lĩnh Tầng " : "Thủ Tháp ") + layer, player_lv: 20 + layer * 2, player_icon: 10010,
    // J450: id DÒNG đã bốc; rương đã mở ⇒ 0 (client bỏ món đó khỏi dòng "Nhận được").
    ...towerBoxIds(layer),
  };
}
const towerInfo = () => ({ tower: { cur_layer: tower().cur_layer, heros: "" }, layer: towerLayer(tower().cur_layer), max: MAX_TOWER, refreshTime: towerRefreshLeft() });

// ---------- Endless tower (NOEndTowerView) ----------
// layer = số tầng ĐÃ QUA, max_layer = kỷ lục, status 0 = chưa đánh tầng kế / 1 = có rương chờ nhận
// (NOEndTowerView.js:56-72: `_bopen = status == 0` ⇒ 0 hiện "khiêu chiến", khác 0 hiện rương).
// Tầng kế = ải `noEndStart + layer + 1`, rương của tầng vừa qua = ải `noEndStart + layer`
// (NOEndRewardBoxItem.js:41-62 `_chapterId = layer + startId`, chapter_box).
const noEnd = () => S.miscGet("noEnd", () => ({}));
const lastNoEnd = (v) => { if (v !== undefined) S.misc.lastNoEnd = v; return S.misc.lastNoEnd || 10; };
const noEndState = (d) => (noEnd()[d] = noEnd()[d] || { layer: 0, max_layer: 0, chest: 0 });
// Chapter.js:37-57 — ải đầu tiên của từng loại tháp vô hạn (10..14).
const noEndStart = (d) => ({ 10: 85000, 11: 90000, 12: 95000, 13: 100000, 14: 105000 }[Number(d)] || 85000);

// Tháp mở rộng (độ khó 11-14): quà rương theo tunables tower_ex.*. Hàm thuần; client có bản ES5 giống hệt
// (NoEndRewardBoxItem.towerExRows) ⇒ hiển thị == nhận.
const isTowerEx = (d) => Number(d) >= 11 && Number(d) <= 14;
function towerExRows(rows, cfg) {
  const out = [];
  let hasPumpkin = false;
  for (const r of rows || []) {
    const x = { type: r.type, item_id: r.item_id, amount: r.amount };
    const t = Number(r.type), id = Number(r.item_id);
    if (t === 1 && id === 10140) {
      hasPumpkin = true;
      if (!(cfg.pumpkin > 0)) continue;
      x.amount = cfg.pumpkin;
    } else if (t === 1 && id === 10420) {
      if (cfg.silver_key > 0) x.amount = cfg.silver_key;
    } else if (t === 4) x.amount = Math.max(0, Math.round((Number(r.amount) || 0) * cfg.gold_mul));
    else if (t === 5) x.amount = Math.max(0, Math.round((Number(r.amount) || 0) * cfg.stone_mul));
    out.push(x);
  }
  if (!hasPumpkin && cfg.pumpkin > 0) out.push({ type: 1, item_id: 10140, amount: cfg.pumpkin });
  return out;
}
const towerExCfg = () => ({
  pumpkin: TUNE.get("tower_ex.pumpkin"), silver_key: TUNE.get("tower_ex.silver_key"),
  gold_mul: TUNE.get("tower_ex.gold_mul"), stone_mul: TUNE.get("tower_ex.stone_mul"),
  fight_ms: TUNE.get("tower_ex.fight_sec") * 1000,
});

// J421b: tầng 201–250 của Tháp Mở Rộng lúc J421 phát chưa có `box_drop` ⇒ người đã qua tầng ≥201 mở rương rỗng.
// Bù MỘT lần/nhân vật (cờ misc.j421bComp, đặt cả khi không có gì để bù) bằng 1 thư hệ thống: tổng rương các tầng
// 201..max_layer (trừ tầng đang có rương chờ — mở bình thường sẽ có quà). Gọi từ index.js lúc Login, một đường cho mọi người.
async function compensateTowerEx() {
  const misc = S.misc;
  if (misc.j421bComp) return 0;
  const ne = misc.noEnd || {}, cfg = towerExCfg(), total = {};
  for (const d of [11, 12, 13, 14]) {
    const s = ne[d];
    if (!s) continue;
    for (let L = 201; L <= Math.min(250, Number(s.max_layer) || 0); L++) {
      if (s.chest && Number(s.layer) === L) continue;
      const b = S.chapterBoxId(noEndStart(d) + L);
      for (const r of towerExRows(b ? S.boxDropRows(b) : [], cfg)) {
        const k = r.type + ":" + (r.item_id || 0);
        total[k] = total[k] || { type: r.type, item_id: r.item_id || 0, amount: 0 };
        total[k].amount += Number(r.amount) || 0;
      }
    }
  }
  const att = Object.values(total).filter((r) => r.amount > 0);
  if (att.length) {
    const mail = require("../mail_store");
    const pid = S.currentPlayerId();
    await mail.sendSystem(pid, {
      message_type: 3, box_id: 0, attachments: att, title: "Bù thưởng Tháp Mở Rộng tầng 201+", body: "",
      params: { kind: "j421b_tower_ex_comp", intro: "Rương các tầng 201 trở lên của Tháp Mở Rộng trước đây chưa có quà. Đây là phần quà bù, nhận ngay trong thư." },
      send_name: "Hệ thống", source: "j421b_tower_ex_comp",
    });
  }
  misc.j421bComp = 1;
  return att.length;
}

// J359: Tháp Vô Cực (độ khó 10) — rương MỖI tầng có Bí đỏ tăng mỗi `step` tầng, có trần.
// Client có bản ES5 giống hệt (NoEndRewardBoxItem.towerVcRows) ⇒ hiển thị == nhận.
const isTowerVc = (d) => Number(d) === 10;
function towerVcPumpkin(layer, cfg) {
  const base = Number(cfg.pumpkin_base) || 0, step = Math.max(1, Number(cfg.pumpkin_step) || 1);
  if (!(base > 0)) return 0;
  const L = Math.max(1, Number(layer) || 1);
  const n = Math.min(Number(cfg.pumpkin_cap) || 0, base + Math.floor((L - 1) / step));
  // J377b: từ tầng pumpkin_mul_from (ải bắt đầu khó, đa số dừng 30-40) nhân Bí đỏ ×pumpkin_mul.
  const from = Number(cfg.pumpkin_mul_from) || 0, mul = Number(cfg.pumpkin_mul) || 1;
  return from > 0 && L >= from && mul > 0 ? Math.round(n * mul) : n;
}
// J377: quà tăng theo bậc tầng (vàng + vật phẩm type 1/2/7; KC type 5 giữ nguyên) và Chìa bạc từ tầng `key_from`.
function towerVcMul(layer, cfg) {
  const step = Math.max(1, Number(cfg.reward_step) || 1), grow = Math.max(0, Number(cfg.reward_grow) || 0);
  const cap = Math.max(1, Number(cfg.reward_cap) || 1);
  return Math.min(cap, 1 + grow * Math.floor((Math.max(1, Number(layer) || 1) - 1) / step));
}
function towerVcKeys(layer, cfg) {
  const from = Number(cfg.key_from) || 0, base = Number(cfg.key_base) || 0, L = Number(layer) || 0;
  if (!(from > 0) || !(base > 0) || L < from) return 0;
  return Math.min(Number(cfg.key_cap) || 0, base + Math.floor((L - from) / Math.max(1, Number(cfg.key_step) || 1)));
}
function towerVcRows(rows, layer, cfg) {
  const n = towerVcPumpkin(layer, cfg), k = towerVcKeys(layer, cfg), mul = towerVcMul(layer, cfg);
  const out = [];
  for (const r of rows || []) {
    const t = Number(r.type), id = Number(r.item_id);
    if (t === 1 && (id === 10140 || id === 10420)) continue;
    const scale = t === 4 || t === 1 || t === 2 || t === 7;
    out.push({ type: r.type, item_id: r.item_id, amount: scale ? Math.max(1, Math.round((Number(r.amount) || 0) * mul)) : r.amount });
  }
  if (n > 0) out.push({ type: 1, item_id: 10140, amount: n });
  if (k > 0) out.push({ type: 1, item_id: 10420, amount: k });
  return out;
}
const towerVcCfg = () => ({
  pumpkin_base: TUNE.get("tower_vc.pumpkin_base"), pumpkin_step: TUNE.get("tower_vc.pumpkin_step"),
  pumpkin_cap: TUNE.get("tower_vc.pumpkin_cap"),
  pumpkin_mul_from: TUNE.get("tower_vc.pumpkin_mul_from"), pumpkin_mul: TUNE.get("tower_vc.pumpkin_mul"),
  reward_step: TUNE.get("tower_vc.reward_step"), reward_grow: TUNE.get("tower_vc.reward_grow"),
  reward_cap: TUNE.get("tower_vc.reward_cap"),
  key_from: TUNE.get("tower_vc.key_from"), key_base: TUNE.get("tower_vc.key_base"),
  key_step: TUNE.get("tower_vc.key_step"), key_cap: TUNE.get("tower_vc.key_cap"),
});

// ---------- Treasure mining / plunder (PlunderVo) ----------
// Luật của chế độ (thời gian khai thác 4 giờ, hạn mức mỏ/lượt, sản lượng) nằm ở MỘT chỗ:
// server/mineral_state.js. Mining runs from create_time to plunder_time; can_pick becomes 1 when done.
// T31 #176: đọc QUA HÀM mỗi lần dùng — đổi `mineral.dig_seconds` ở console phải có tác dụng ngay.
const DIG_SECONDS = () => MINERAL.digSeconds();
const treasures = () => S.miscGet("treasures", () => []);
let treasureSeq = 0;
function treasureView(t) {
  return Object.assign({}, t, { can_pick: NOW() >= t.plunder_time && !t.has_pick ? 1 : 0 });
}
// #174: ĐẨY cờ bận/rảnh của ninja ngay khi đội thủ của mỏ đổi (đặt / thu hoạch), không đợi mở lại màn.
// Client vẽ nhãn "đang trấn giữ" và chặn chọn CHỈ từ `hero.idle` (MineralTeamItem.js:79-105), mà `idle`
// chỉ được làm mới ở hai chỗ: mở màn Cứ Điểm (GetAllHeroStatus — MineralView.js:99-119) và push `Hero`
// (`this.getHeros[i].idle = data.data.hero.status` — Player.js:182-200). Trước #174 server không push,
// nên màn đang mở vẫn coi ninja vừa đặt là RẢNH: chọn lại được rồi bị DugTreasure từ chối bằng câu lỗi
// kèm id. Gói push đúng dạng client đọc: {func_name:"Hero", data:{hero:{...bản ghi, status: 0|1|2}}}
// (`status` = Hero.IDLE/CAMP/MINING_STATUS — Hero.js:1093-1099; cùng luật server/hero_busy.js).
// Push đi TRƯỚC reply của chính lệnh (server/index.js:423-426) nên client đã cập nhật xong khi nhận reply.
function pushHeroBusy(heroIds) {
  const sets = BUSY.busySets();
  for (const raw of heroIds) {
    const id = Number(raw);
    const h = S.heroes[id];
    if (!h) continue;
    // #163b: đúng cách state.js pushHero (refreshStats + duyên của chủ) — push này ghi đè Hero ở client
    const view = S.tfSelected(S.withFriendship(S.refreshStats(Object.assign({}, h)), S.getState()));
    S.push("Hero", { hero: Object.assign(view, { status: BUSY.statusOf(id, sets) }) });
  }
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
    create_time: NOW() - mined, plunder_time: NOW() - mined + DIG_SECONDS(),
    hero_ids: ids.join(","), heros: JSON.stringify(ids.map((hero_id) => ({ hero_id, lv, quality: 3, has_awake: S.awakeFlag(3) }))),
  };
}
// J188: "Đội vô danh" — bóng của một cứ điểm THẬT (người chơi khác đang khai thác). Máy chủ thật có
// người chơi offline để cướp; bản test chỉ có mỏ của nhân vật đang chạy nên trước J188 chỗ tìm cứ điểm
// địch gần như luôn ra mỏ NPC (can_pick 0, cướp không được) ⇒ người chơi bị cướp liên tục mà không cướp
// lại được ai. Bóng giữ NGUYÊN types/player_lv/create_time/plunder_time/đội thủ của mỏ gốc nên sản
// lượng cướp được y như cướp mỏ thật; chỉ player_id là SỐ ÂM nên AfterPlunderTreasure không đổi state
// (markPlundered chỉ chạy với player_id > 0) — cướp bóng KHÔNG làm mỏ thật bị mất.
function botTreasure(src, k) {
  const b = Object.assign({}, src);
  const pid = Number(src.player_id) || 1;
  b.id = 900000000 + (Math.abs(Number(src.id) || 0) % 100000) * 100 + (k % 100);
  b.player_id = -(pid * 10 + (k % 10));
  b.player_name = "Đội vô danh";
  b.player_icon = 10010;
  b.status = 1;
  b.can_pick = 0;
  b.has_pick = 0;
  b.create_time = Number(src.create_time) || NOW();
  b.plunder_time = Number(src.plunder_time) || (b.create_time + DIG_SECONDS());
  return b;
}
// Cứ điểm ĐỊCH mà nhân vật vừa tìm được (client giữ đúng một trang địch: MineralView.js:249-315).
// 15/11 (người dùng): tìm cứ điểm KHÔNG BAO GIỜ ra cứ điểm chính của chính mình (client coi player_id == id mình
// là mỏ của mình: hiện nút "Chỉnh" thay vì "Cướp"). Được ra: bóng (player_id âm), NPC, mỏ chính + bóng của người khác.
const isOwnTreasure = (t) => {
  if (!t) return false;
  const me = Number(S.currentPlayerId()) || 0;
  if (me && Number(t.player_id) === me) return true;
  return treasures().some((x) => Number(x.id) === Number(t.id));
};
// J404: server của nhân vật đang chạy lệnh — Tìm/Cướp cứ điểm KHÔNG BAO GIỜ vượt server.
const myServerId = () => Number(S.getState().server_id) || Number(global.__server_id) || 1;
// Mỏ đích (hoặc bóng của nó: player_id = -(pid*10+k)) thuộc server khác ⇒ không được cướp.
const isForeignTreasure = (t) => {
  if (!t) return false;
  const raw = Number(t.player_id) || 0;
  const tid = Number(t.id) || 0;
  if (raw >= 900000 && tid >= 800000 && tid < 900000) return false;   // NPC (npcTreasure)
  const pid = raw > 0 ? raw : (raw < 0 && Number(t.id) >= 900000000 ? Math.floor(-raw / 10) : 0);
  if (!pid) return false;   // NPC
  const sv = require("../pending_edits").mineServer(pid);
  return !sv || sv !== myServerId();
};
function searchTarget(seq) {
  for (let i = 0; i < 12; i += 1) {
    const t = searchTargetRaw(Number(seq) + i * 997);
    if (!isOwnTreasure(t) && !isForeignTreasure(t)) return t;
  }
  return npcTreasure();
}
function searchTargetRaw(seq) {
  // T64: sổ mỏ chung (pending_edits) của MỌI nhân vật đang khai thác — online lẫn offline.
  const pool = require("../pending_edits").allMines(S.currentPlayerId(), myServerId());
  if (!pool.length) return npcTreasure();
  // J188: trộn đều mỏ thật + bóng theo tỉ lệ 1 mỏ thật : N bóng (N = mineral.bot_per_mine). Mỗi
  // "khối" gồm 1 mỏ thật rồi N bóng của CÙNG mỏ đó, nên xác suất ra mỏ thật = 1/(1+N) và không bao
  // giờ trả mỏ của chính mình (allMines đã loại) lẫn bóng của mỏ mình (bóng sinh từ pool đó).
  // `step` = bộ đếm mine.seq (1,2,3…). GIỮ NGUYÊN cách chọn mỏ thật của bản cũ (`pool[seq % len]`)
  // để N = 0 và lần tìm đầu tiên vẫn ra đúng mỏ như trước (t11_plunder ghim "lần đầu ra mỏ của B").
  const per = Math.max(0, Math.min(10, Math.floor(Number(TUNE.get("mineral.bot_per_mine")) || 0)));
  const step = Math.max(1, Number(seq) || 1);
  const k = (step - 1) % (1 + per);                     // 0 = mỏ thật, 1..N = bóng thứ k của mỏ đó
  const src = pool[(Math.floor((step - 1) / (1 + per)) + 1) % pool.length];
  return k === 0 ? src : botTreasure(src, k);
}
// Mỏ địch đang nhắm tới: chỉ cứ điểm vừa TÌM được (SearchTreasure) mới cướp được — tránh cướp mỏ
// của chính mình hoặc một id tự bịa.

module.exports = {
  // School
  PlayerSchoolInfo: () => ({ playerSchool: Object.assign({}, schoolSync()) }),
  // J441: tham số 2 = số lượt (Huấn luyện ×10/×50 — TrainItemRender.batchTrain). Client cũ không gửi ⇒ 1 lượt.
  // Trọn gói: đủ tiền cho N lượt mới chạy, không chạy dở; quà gộp theo món (SchoolRewardView hiện 1 hàng).
  CompleteSchoolWithoutFight: (params = []) => {
    const index = Number(params[0]) || 1;
    const n = schoolBatchN(params[1]);
    if (n === 1) { const err = chargeSchool(index, false); return err || completeSchool(index); }
    const cfg = schoolById[schoolSync()["school_" + index]];
    if (!cfg) return E.itemMissing("Khóa học");
    if (!(Number(cfg.need_fight) === 0 || (Number(S.attr && S.attr.vip_lv) || 0) >= SCHOOL_SKIP_VIP)) return E.invalidMsg("Cần VIP " + SCHOOL_SKIP_VIP + " để huấn luyện nhanh khóa học cần chiến đấu");
    const err = chargeSchool(index, false, n);
    if (err) return err;
    let last = null; const all = [];
    for (let i = 0; i < n; i += 1) { last = completeSchool(index); if (last && last.items) all.push(...last.items); }
    console.log("[school] x" + n + " pid=" + S.currentPlayerId() + " ô=" + index + " khoá=" + cfg.id);
    return { playerSchool: last.playerSchool, items: mergeDrops(all), batch: n };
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
  // đầu lại: Dễ luôn được, Bình thường cần qua Dễ, Tra tấn cần qua Dễ + Bình thường, J167 bổ sung Địa
  // Ngục cần qua Tra tấn, Ác Mộng cần qua Địa Ngục — ExpeditionAgainView.js:71-84 +
  // docs/game_spec/tranh_ba.md §Tranh Bá 2.0).
  ResetNinjaFight: (params = []) => {
    const want = Math.max(1, Math.min(NINJA_DIFF_MAX, Number(params[0]) || 1));
    if (want === 2 && !ninjaPassed(1)) return E.invalidMsg("Bạn chưa thông quan độ khó Dễ nên chưa mở được độ khó Bình thường");
    if (want === 3 && !(ninjaPassed(1) && ninjaPassed(2))) return E.invalidMsg("Bạn chưa thông quan độ khó Dễ và Bình thường nên chưa mở được độ khó Tra tấn");
    // J167 (lỗ cũ: nhận thẳng 1..3, không kiểm đã qua độ khó trước ⇒ nhảy cóc lên độ khó cao).
    if (want === 4 && !ninjaPassed(3)) return E.invalidMsg("Bạn chưa thông quan độ khó Tra tấn nên chưa mở được độ khó Địa Ngục");
    if (want === 5 && !ninjaPassed(4)) return E.invalidMsg("Bạn chưa thông quan độ khó Địa Ngục nên chưa mở được độ khó Ác Mộng");
    if (ninjaResetCount() >= ninjaResetTotal()) return E.noUses("bắt đầu lại Tranh Bá");
    S.bumpDayCount("ninjaReset");
    // Chốt lượt cũ một lần, sau kiểm quyền/lượt; lượt càn quét không có After thì bỏ qua.
    const previous = ninja();
    if (Number(previous.difficult) >= 4 && previous.depth_run && !previous.depth_run.swept && Number(previous.depth_run.fights) > 0) {
      ninjaPlayerPower = null;
      const cfg = playerNinjaPower().cfg;
      const hard = S.miscGet("ninjaHard", () => ({ k4: 1, k5: 1 }));
      const key = "k" + previous.difficult;
      hard[key] = TB.nextK(previous.difficult, hard[key], previous.depth_run, cfg);
    }
    delete previous.depth_run;
    resetNinja(want);
    return ninjaInfo();
  },
  // J167: chỉ được GIẢM độ khó (1 ≤ d < difficult hiện tại); tăng ⇒ từ chối, vì mở độ khó cao phải đi
  // qua "Bắt đầu lại" (tốn lượt + đã thông quan). Trước J167 nhận mọi 1..3 ⇒ nhảy cóc độ khó.
  SetNinjaFightDifficult: (params = []) => {
    const cur = Number(ninja().difficult) || 1;
    const want = Math.floor(Number(params[0]));
    if (!(want >= 1 && want < cur)) {
      return E.invalidMsg("Chỉ được giảm độ khó Tranh Bá (đang ở độ khó " + cur + "), muốn tăng thì dùng Bắt đầu lại");
    }
    const curNinja = ninja();
    // J233: luật người dùng chốt 15/11; d4/d5 chỉ giảm khi lượt này chưa đánh.
    if (cur >= 4) {
      const fought = (curNinja.waves || []).some((w) => Number(w.is_win) === 1
        || (w.npc_info != null && w.npc_info !== ""))
        || Object.keys(curNinja.hero_info || {}).length > 0;
      if (fought) return E.invalidMsg("Bạn đã đánh ở độ khó này nên không giảm độ khó được nữa");
      resetNinja(want);
    } else {
      curNinja.difficult = want;
      (curNinja.waves || []).forEach((w) => { if (!Number(w.is_win)) w.npc_info = ""; });
    }
    return ninjaInfo();
  },
  AfterNinjaFight: (params = []) => {
    if (!SESSION.take(S.currentPlayerId(), params[0], "ninja")) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    const cur = ninja().waves[ninja().waves.length - 1];
    if (Number(ninja().difficult) >= 4) {
      const run = ninja().depth_run || (ninja().depth_run = { fights: 0, losses: 0, maxWin: 0 });
      run.fights = (Number(run.fights) || 0) + 1;
      run.losses = (Number(run.losses) || 0) + (win ? 0 : 1);
      run.maxWin = Math.max(Number(run.maxWin) || 0, win ? Number(cur.wave) : 0);
    }
    // Gộp trạng thái ninja của lượt (mục mới đè mục cũ; ninja không ra trận giữ nguyên).
    Object.assign(ninjaHeroState(), cleanNinjaObj(params[2]));
    Object.assign(ninjaHireState(), cleanNinjaObj(params[4]));
    // Thua: đợt hiện tại lưu đội địch còn lại (máu/nộ); thắng: đợt đã xong nên xoá.
    // Thua mà npc_obj sau lọc không còn mục nào ⇒ "" (client EnemyInforItem.js:31 coi khác "" là có địch).
    const npcLeft = win ? {} : cleanNinjaObj(params[3]);
    cur.npc_info = Object.keys(npcLeft).length ? JSON.stringify(npcLeft) : "";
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
  // J167: thêm khoá "3"/"4" cho hai độ khó mới (client ExpeditionAgainView.js:71-84 đọc data[k] và chặn
  // khi == 0; thiếu khoá ⇒ `undefined == 0` false ⇒ mở nhầm).
  GetNinjaPassData: () => ({ "1": ninjaPassed(1), "2": ninjaPassed(2), "3": ninjaPassed(3), "4": ninjaPassed(4) }),
  OpenNinjaFightBox: (params = []) => {
    const wave = ninja().waves.find((w) => w.wave === Number(params[0]));
    if (!wave || !wave.is_win) return E.notCleared("đợt này");
    if (wave.has_pick) return E.boxOpened();
    wave.has_pick = 1;
    return { items: grantAll(goldWaveDrops(wave.wave)) };
  },
  // Càn quét Tranh Bá (nút chỉ hiện khi đã qua độ khó 3 — hasPass3). Client gửi `SweepNinja []`
  // (MopupView.js:39-44) và đọc `allItems` (mảng theo lượt), `gold`, `exp` (:75-79). Luật: 5 Thẻ Càn
  // Quét 40010 hoặc 50 kim cương (global_var SWEEP_NINJA_COST_*, ExpeditionMain.js:722-750), càn quét
  // nốt các đợt CHƯA thắng của lượt hiện tại (client chặn khi đã thắng đủ 15 đợt — :724-727). Trước
  // T11a lệnh này không có handler nên trả {} ⇒ MopupView đọc data.allItems.length là TypeError (#72).
  SweepNinja: () => {
    const cur = ninja();
    // J233: người dùng chốt 15/11, Ác Mộng phải tự đánh; chặn trước mọi khoản phí.
    if (Number(cur.difficult) >= 5) return E.invalidMsg("Ác Mộng phải tự đánh, không càn quét được");
    // d1–d4 chỉ càn quét khi ĐÃ THÔNG QUAN chính độ khó đang chơi ≥ 1 lần
    // (`cleared[difficult]` — không tính "đã đi xa hơn" như ninjaPassed). Chưa qua ⇒ từ chối.
    if (!(Number((cur.cleared || {})[cur.difficult]) || 0)) {
      return E.invalidMsg("Bạn chưa thông quan độ khó này nên chưa càn quét được");
    }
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
    if (Number(cur.difficult) >= 4) {
      const run = cur.depth_run || (cur.depth_run = { fights: 0, losses: 0, maxWin: 0 });
      run.swept = true;
    }
    const allItems = [];
    for (let w = startWave; w <= MAX_WAVE; w++) {
      allItems.push(goldWaveDrops(w));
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
    const t = tower(), layer = t.cur_layer;
    const items = layer <= MAX_TOWER ? towerMilestoneRewards(t, layer) : [];
    if (layer <= MAX_TOWER) t.cur_layer += 1;
    return Object.assign(towerInfo(), { items });
  },
  OpenTowerBox: (params = []) => {
    const n = Math.min(MAX_TOWER, Math.max(1, Number(params[0]) || 1));
    const t = tower();
    if (n >= t.cur_layer) return E.towerNotPassed();
    const opened = openedChests(t, n);
    if (opened.length >= 4) return E.towerBoxOpened();      // mỗi rương mở MỘT lần (không mở lặp)
    // Rương mở theo ĐÚNG THỨ TỰ 1..4 của tầng; giá của rương thứ k là `TOWER_BOX_<k>_STONE` (global_var)
    // — client in số đó trên nút và bấm lần lượt từng rương (LostTowerRewardBoxItem.js:93-98,
    // LostTowerShowReward.js:136-142): 0 / 100 / 150 / 200 kim cương.
    // J450: giá theo SỐ rương đã mở (rương thứ k giá TOWER_BOX_<k>_STONE); món = một trong các món BỐC SẴN
    // còn lại (client xáo vị trí rương nên server chọn ngẫu nhiên trong phần còn lại, như lật thẻ).
    const price = Number(S.GV["TOWER_BOX_" + (opened.length + 1) + "_STONE"]) || 0;
    const rolls = towerRolls(t, n);
    const left = [1, 2, 3, 4].filter((k) => !opened.includes(k) && rolls[k - 1] > 0);
    if (!left.length) return E.towerBoxOpened();
    const index = left[Math.floor(Math.random() * left.length)];
    towerBoxPool(Number(towerRow(n)["box_id_" + index]) || 0);
    const row = towerBoxRowById.get(Number(rolls[index - 1]));
    if (!row) return E.invalid("tầng " + n + " rương " + index + ": không có dòng quà " + rolls[index - 1]);
    const payErr = S.charge(2, price);                      // 2 = kim cương (ConfigGoods2.PRICE_STONE)
    if (payErr) return payErr;
    const r = { type: Number(row.type), item_id: Number(row.item_id), amount: (Number(row.amount) || 1) * TOWER_BOX_SHOW_MUL };
    S.giveRewards([r], "box");
    t.opened[n] = opened.concat([index]);
    return { layer: towerLayer(n), item: r };
  },
  ResetTower: () => { const t = tower(); t.cur_layer = 1; t.opened = {}; t.rolls = {}; return towerInfo(); },
  ResetTowerEx: () => { const t = tower(); t.cur_layer = 1; t.opened = {}; t.rolls = {}; return towerInfo(); },

  // Endless tower
  NoEndTowerInfo: (params = []) => {
    lastNoEnd(Number(params[0]) || 10);
    const s = noEndState(lastNoEnd());
    const info = { layer: s.layer, max_layer: s.max_layer, status: s.chest ? 1 : 0, playerInfo: {}, tower: { heros: "" } };
    if (isTowerEx(lastNoEnd())) info.tower_ex = towerExCfg();
    if (isTowerVc(lastNoEnd())) info.tower_vc = towerVcCfg();
    return info;
  },
  AfterNoEndTowerFight: (params = []) => {
    if (!SESSION.take(S.currentPlayerId(), params[0], "noend")) return E.fightExpired();
    const win = Number(params[1]) === 1 || params[1] === true;
    // The client does not send the difficulty here; advance the run last opened with NoEndTowerInfo.
    const s = noEndState(lastNoEnd());
    // Thắng ⇒ qua tầng, có rương chờ nhận (status 1). Rương chỉ trao MỘT lần qua OpenNoEndTowerBox.
    if (win) { s.layer += 1; s.max_layer = Math.max(s.max_layer, s.layer); s.chest = 1; }
    return { layer: s.layer, max_layer: s.max_layer, status: s.chest ? 1 : 0 };
  },
  OpenNoEndTowerBox: (params = []) => {
    const d = Number(params[0]) || lastNoEnd();
    const s = noEndState(d);
    if (!s.chest) return E.towerBoxOpened();                // không còn rương chờ ⇒ không mở lặp
    // Rương của tầng VỪA QUA: client lấy ải `layer + startId` rồi đọc `chapter_box` của ải đó
    // (NoEndRewardBoxItem.js:41-62) ⇒ server trao mọi dòng `box_drop` của chính rương ấy.
    const chapter = noEndStart(d) + s.layer;
    const boxId = S.chapterBoxId(chapter) || 0;
    let rows = boxId ? S.boxDropRows(boxId) : [];
    // J377: config chỉ có rương tầng 1..200 (85201+ rỗng) ⇒ Tháp Vô Cực lặp lại chu kỳ 200 tầng.
    if (!rows.length && isTowerVc(d)) {
      const b2 = S.chapterBoxId(noEndStart(d) + ((s.layer - 1) % 200) + 1);
      rows = b2 ? S.boxDropRows(b2) : [];
    }
    if (isTowerEx(d)) rows = towerExRows(rows, towerExCfg());
    else if (isTowerVc(d)) rows = towerVcRows(rows, s.layer, towerVcCfg());
    S.giveRewards(rows, "box");
    s.chest = 0;
    return { rewards: rows, layer: s.layer, max_layer: s.max_layer, status: 0 };
  },
  // Nút "Skip" của tháp vô hạn (NOEndTowerView.js:128-136, :470-492): bỏ qua tầng kế nhưng chỉ tới
  // tầng cao nhất TỪNG qua (`max_layer`), giá `NOEND_TOWER_SKIP_COST_COIN` = 900 kim cương (remark của
  // global_var: "无尽塔跳过消耗钻石"; client vẽ `UiRes.icon_money` = icon kim cương). Bỏ xong thì tầng
  // đó có rương chờ như vừa thắng (`status` 1).
  NoEndSkipLayer: (params = []) => {
    const d = Number(params[0]) || lastNoEnd();
    const s = noEndState(d);
    if (s.chest) return E.invalid("hãy mở rương tầng vừa qua trước rồi mới bỏ qua tầng");
    if (!(s.layer < s.max_layer)) {
      return E.invalid("chưa có tầng nào để bỏ qua — chỉ bỏ qua được tới tầng cao nhất đã từng qua");
    }
    const price = Number(S.GV.NOEND_TOWER_SKIP_COST_COIN) || 0;
    const payErr = S.charge(2, price);
    if (payErr) return payErr;
    s.layer += 1;
    s.chest = 1;
    return { layer: s.layer, max_layer: s.max_layer, status: 1 };
  },
  // Bảng hạng tháp vô hạn (NoEndRankView.js:21-53: `ranks[]` mỗi dòng {player_name, player_lv, icon,
  // group_name, layer}; client tự gán `rank = i+1`). Gồm
  // nhân vật đã từng leo (DB) + đang online — dữ liệu thật, không bịa NPC leo tháp.
  NoEndTowerRank: (params = []) => {
    const d = Number(params[0]) || lastNoEnd();
    // Gồm cả người đã thoát (tower_rank nạp từ DB lúc Login) + người online; người gọi LUÔN có mặt.
    const me = S.getState();
    const states = S.onlineStates().slice();
    if (states.indexOf(me) < 0) states.push(me);
    return { ranks: TOWER_RANK.rows(me.server_id, d, states, me) };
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
    // Cùng MỘT luật với GetHeros/Hero (server/hero_busy.js): mỏ đang khai thác ⇒ 2, lính đang phái ở
    // trại lính bang ⇒ 1, còn lại ⇒ 0. Trước đây chỗ này tự đếm mỏ nên ninja đang phái vẫn "rảnh".
    const sets = BUSY.busySets();
    return { heros: Object.values(S.heroes).map((h) => ({ hero_id: h.hero_id, status: BUSY.statusOf(h.hero_id, sets) })) };
  },
  DugTreasure: (params = []) => {
    const types = Number(params[0]) || 1;
    // Bộ đếm "chiếm cứ điểm hôm nay" (DailyInfo.DUG_COUNT — kho_bau.md mục 5; client MineralView.js:74
    // hiện "hôm nay x/y"). Trước đây không có bộ đếm nào nên màn luôn 0 và hạn mức ngày không tồn tại.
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
    // Mỗi ninja chỉ trấn giữ MỘT mỏ / không vừa ở trại lính vừa thủ mỏ: màn chọn đội dựa vào
    // GetAllHeroStatus (status 2 = Hero.MINING_STATUS, 1 = Hero.CAMP_STATUS — Hero.js:1099) nên client
    // không cho chọn; server phải từ chối CÙNG một tập id (server/hero_busy.js).
    const owner = ids.filter((id) => !S.heroes[id]);
    if (owner.length) return E.invalidMsg("Bạn không có ninja " + owner.join(", "));
    const sets = BUSY.busySets();
    const busy = ids.filter((id) => BUSY.statusOf(id, sets) !== BUSY.IDLE);
    if (busy.length) return E.heroBusy("Ninja " + busy.map((id) => BUSY.label(id, sets)).join(", "));
    // Cứ điểm của CHÍNH người chơi: tên/cấp/chiến lực/ninja thủ phải là dữ liệu thật. Trước T4c mock ghi
    // cứng `player_name: "Admin"` (tài khoản chưa đặt tên), `fight_value: 200000` và đội thủ `lv 100,
    // quality 7` — dữ liệu mồi đúng loại đang sửa (cùng lỗi với `ArenaRank`/`adminRow`).
    const defenders = ids.map((id) => S.heroes[id]).filter(Boolean);
    const t = {
      id: 700000 + (++treasureSeq), player_id: S.currentPlayerId(), player_name: String(p.team_name || ""), player_lv: p.team_lv || 1, player_icon: p.icon || 10010,
      fight_value: defenders.reduce((sum, h) => sum + S.heroPower(h), 0), types, status: 1, has_pick: 0, create_time: NOW(), plunder_time: NOW() + DIG_SECONDS(),
      hero_ids: ids.join(","), heros: JSON.stringify(defenders),
    };
    treasures().push(t);
    mine.dug += 1;
    // #174: đặt đội thủ xong ⇒ đẩy NGAY status 2 (MINING) cho từng ninja vừa đặt: màn Cứ Điểm đang mở
    // (không thoát ra vào lại) phải thấy X "đang trấn giữ" và bị chặn chọn, thay vì để người chơi chọn
    // lại rồi ăn câu lỗi kèm id.
    pushHeroBusy(ids);
    return { treasure: treasureView(t) };
  },
  TreasureInfo: (params = []) => {
    LIVE.sweep(S.getState());
    const id = Number(params[1]);
    const t = treasures().find((x) => x.id === id);
    if (t) return { treasure: treasureView(t) };
    const found = MINERAL.bag().searched;
    if (found && Number(found.id) === id && !isOwnTreasure(found)) return { treasure: found };
    return E.mineralMissing();
  },
  // Thu hoạch: trả ĐÚNG số client đang hiển thị trên trang cứ điểm (MineralItemRender.js:427-470,
  // MineralView.js:491-509): đơn vị 3 phút, mỗi kỳ nhân 5; Làng = vàng, Cảng = Động Lực, Rừng = Xương Thú Nhỏ
  // + mọi loại có kim cương và Kẹo (kèm Thẻ Càn Quét, 1 thẻ mỗi 2 Kẹo); mỏ đã bị cướp (status 2)
  // chỉ còn 1/2. Trước T11a trả
  // 50.000 vàng + 2 món box 30011 cho mọi loại/cấp mỏ (#58).
  ReviceTreasure: (params = []) => {
    LIVE.sweep(S.getState());
    const i = treasures().findIndex((x) => x.id === Number(params[0]));
    if (i < 0) return E.mineralMissing();
    const t = treasures()[i];
    if (NOW() < t.plunder_time) return E.mineralNotDone();
    treasures().splice(i, 1);
    // #174 (cùng gốc): thu hoạch xong thì ninja HẾT bận — đẩy status 0 để màn đang mở không còn vẽ
    // nhãn "đang trấn giữ" cho ninja đã về (server tính lại từ `hero_busy.busySets` sau khi bỏ mỏ).
    pushHeroBusy(String(t.hero_ids || "").split(","));
    const secs = Number(t.plunder_time) - Number(t.create_time);
    const got = MINERAL.yieldOf(t.types, t.player_lv, secs, Number(t.status) === 2);
    const items = [];
    const primary = MINERAL.payPrimary(t.types, got.primary);
    if (primary) items.push(primary);
    if (got.stone) { S.grantActive([{ type: 4, item_id: 0, amount: got.stone }]); items.push({ type: 4, item_id: 0, amount: got.stone }); }
    if (got.cards) { S.grantActive([{ type: 1, item_id: MINERAL.CANDY_ITEM, amount: got.cards }]); items.push({ type: 1, item_id: MINERAL.CANDY_ITEM, amount: got.cards }); }
    // Thẻ Càn Quét trao KÈM Kẹo (1 thẻ / 2 Kẹo) — màn cứ điểm không có ô riêng, chỉ cần vào túi + `items`
    // của popup nhận thưởng. Hai món đi qua CÙNG `items`/ledger nên reply khớp đúng cái đã trao.
    const cards = MINERAL.ticketsOf(got.cards);
    if (cards) { S.grantActive([{ type: 1, item_id: MINERAL.TICKET_ITEM, amount: cards }]); items.push({ type: 1, item_id: MINERAL.TICKET_ITEM, amount: cards }); }
    return { gold: Number(t.types) === 1 ? got.primary : 0, stone: got.stone, cards: got.cards, tickets: cards, items };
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
    // Bang của CHỦ MỎ hiện tại (client MineralPlunderTeam.js:9-33 ⇒ "Guild: <tên>"). Bóng/NPC (id âm
    // hoặc 0) không có chủ ⇒ "". Lỗi tra bang không được làm hỏng lệnh tìm.
    let groupName = "";
    try {
      if (Number(t.player_id) > 0) {
        const g = require("../guild_store").guildOf(Number(t.player_id));
        groupName = g ? String(g.name || "") : "";
      }
    } catch (e) { groupName = ""; }
    return { treasure: t, group_name: groupName };
  },
  // Cướp cứ điểm: Before giữ mỏ đích trong phiên trận (client gửi [player_id, treasure_id,
  // "heroIds", hire_key] — MineralTeamSet.js:743), After trả thưởng theo tài nguyên đã khai thác
  // của ĐÍCH và LUÔN mất 1 lượt cướp, thắng hay thua (LANSTR.MineralExplain_4 "dù thắng bại cũng sẽ
  // mất số lần cướp"). Trước T11a After trả 20.000 vàng cố định, không trừ lượt, tg_num = 0 (#60).
  BeforePlunderTreasure: (params = []) => {
    const mine = MINERAL.bag();
    const target = mine.searched;
    const wanted = Number(params[1]);
    if (!target || (wanted && Number(target.id) !== wanted) || isOwnTreasure(target) || isForeignTreasure(target)) return E.mineralMissing();
    // Lính của bang thuê cho lượt cướp này (#135): `[player_id, treasure_id, "heroIds", hire_key]`
    // (MineralTeamSet.js:743). Cùng luật với BeforeNinjaFight: trả vàng cho chủ lính (cost_gold) —
    // MineralMercenaryItemRender.js:106 chặn khi thiếu vàng nên server phải trừ thật.
    const hireKey = String((params && params[3]) || "");
    if (hireKey) {
      const pay = require("../guild_store").payHire(S.currentPlayerId(), hireKey);
      if (pay.error) return pay.error;
    }
    if (Number(mine.plunder) >= MINERAL.plunderCap()) return E.noUses("cướp cứ điểm");
    // 16/11: giữ đội tấn công (`"heroIds"` = params[2], MineralTeamSet.js:743) để ghi vào lịch sử của chủ mỏ.
    const sign = SESSION.issue(S.currentPlayerId(), "plunder", { target: Object.assign({}, target), at: NOW(), atk: String((params && params[2]) || "") });
    return { sign, seed: Math.floor(Math.random() * 1e9) };
  },
  AfterPlunderTreasure: (params = []) => {
    const ses = SESSION.take(S.currentPlayerId(), params[0], "plunder");
    if (!ses) return E.fightExpired();
    const mine = MINERAL.bag();
    mine.plunder = (Number(mine.plunder) || 0) + 1;   // luôn mất lượt, kể cả khi thua
    const win = Number(params[1]) === 1 || params[1] === true;
    const t = ses.target || {};
    if (!win) return { gold: 0, items: [], tg_num: 0, tickets: 0, stone: 0 };
    // Client đặt PlunderData.plunder_time = lúc vào trận (MineralTeamSet.js:749 onStart) rồi tính số hiện
    // theo thời gian ĐÃ khai thác tới lúc đó, chia đôi (MineralItemRender.js:419-430). Server phải dùng
    // cùng mốc, không phải cả 4 giờ (#165). Riêng Kẹo: client hiện đúng `tg_num` server trả (:472-482).
    const full = Number(t.plunder_time) - Number(t.create_time);
    const mined = Math.min(full, Math.max(0, (Number(ses.at) || NOW()) - Number(t.create_time)));
    const got = MINERAL.yieldOf(t.types, t.player_lv, mined, true);
    // `items` của reply chính là ĐỒ VẼ Ở Ô QUÀ MÀN THẮNG: client đưa thẳng
    // fightEnd.setDrop(data.data.items) (FightScene.js:1124-1127) rồi vẽ theo BẢNG SỐ HIỆU BOXDROPTYPE
    // (FightEndDropBoxItem.js:22-65, baseConfig/ConfigBoxDrop.js:7-16): 1 = vật phẩm, 3 = ninja,
    // 4 = VÀNG, 5 = KC. Numbering ActiveItem của S.grantActive thì KHÁC (3 = vàng, 4 = KC) nên reply
    // phải đổi sang BOXDROPTYPE (#166):
    //  · KC là type 5, không phải 4 (type 4 vẽ ô VÀNG).
    //  · Tài nguyên chính của LÀNG là vàng: đã có `gold` riêng (client setGold) nên KHÔNG vào items
    //    (payPrimary trả type 3 = vàng theo ActiveItem, còn BOXDROPTYPE 3 là ninja).
    const items = [];
    const primary = MINERAL.payPrimary(t.types, got.primary);
    if (primary && Number(primary.type) === 1) items.push({ type: 1, item_id: primary.item_id, amount: primary.amount });
    if (got.stone) { S.grantActive([{ type: 4, item_id: 0, amount: got.stone }]); items.push({ type: 5, item_id: 0, amount: got.stone }); }
    // tg_num = số Kẹo lấy được của mỏ đích; client hiện đúng số này ở trang "đã cướp được"
    // (MineralItemRender.js:472-482). Giữ theo cả kỳ khai thác, chia đôi (10 Kẹo).
    const tg_num = Number(MINERAL.plunderCandy(t.types, t.player_lv, full)) || 0;
    if (tg_num) { S.grantActive([{ type: 1, item_id: MINERAL.CANDY_ITEM, amount: tg_num }]); items.push({ type: 1, item_id: MINERAL.CANDY_ITEM, amount: tg_num }); }
    // Thẻ Càn Quét người đi cướp nhận = floor(tg_num/2) (10 Kẹo ⇒ 5 thẻ; chủ game xác nhận 2026-11-07).
    const tickets = MINERAL.ticketsOf(tg_num);
    if (tickets) { S.grantActive([{ type: 1, item_id: MINERAL.TICKET_ITEM, amount: tickets }]); items.push({ type: 1, item_id: MINERAL.TICKET_ITEM, amount: tickets }); }
    // Người bị cướp: mỏ của họ chuyển sang REWARD_LITTLE (2) nên chỉ còn thu được 1/2 — đổi state
    // của NGƯỜI KHÁC qua persist.editOther (một chủ ghi state, T5b). NPC thì theo config, không có
    // state để đổi.
    const foeId = Number(t.player_id);
    const me = player();
    // J188: hai phía thấy HAI người khác nhau — chủ mỏ thấy KẺ CƯỚP (chính mình), người cướp thấy
    // CHỦ MỎ (mỏ đích). Trước J188 chỉ ghi dòng cho người cướp nên màn Lịch sử của người bị cướp trống.
    // Chỉ CHỦ MỎ THẬT (player_id > 0) có dòng "bị tập kích"; mỏ bóng "Đội vô danh"/NPC (id âm/900000+)
    // không ghi cho ai. 16/11: KHÔNG ghi dòng cho người đi cướp nữa (màn Lịch sử = nhật ký bị tập kích).
    if (foeId > 0 && foeId < 900000 && foeId !== Number(S.currentPlayerId())) {
      const ids = String(ses.atk || "").split(",").map(Number).filter((id) => id > 0 && S.heroes[id]);
      let team = "";
      try { team = JSON.stringify(require("../hero_snapshot").snapshotTeam(ids.map((id) => S.heroes[id]), (S.misc && S.misc.secrets) || [], S.getState())); } catch (e) { team = ""; }
      MINERAL.markPlundered(foeId, t.id, { name: me.team_name, lv: me.team_lv, icon: me.icon, types: t.types, team });
    }
    return { gold: Number(t.types) === 1 ? got.primary : 0, items, tg_num, tickets, stone: got.stone };
  },
  PlunderHistorys: () => ({ historys: MINERAL.defenseHistory() }),
  GetTreasureDropMulti: () => ({ mulit: 0, heros: [] }),

  // FiveStar (rate-the-game reward)
  // T262: client không bao giờ gửi FiveStar (chỉ nghe) ⇒ nhận lặp = đồ miễn phí vô hạn; chỉ 1 lần/nhân vật.
  FiveStar: () => {
    const done = S.miscGet("fiveStar", () => ({ done: false }));
    if (done.done) return E.claimed("thưởng 5 sao");
    done.done = true;
    return { items: grantAll(drops([10011], 2)) };
  },
};
// Không phải lệnh client: không liệt kê (rpc_handlers chỉ nạp khoá enumerable).
Object.defineProperty(module.exports, "compensateTowerEx", { value: compensateTowerEx, enumerable: false, configurable: true });
