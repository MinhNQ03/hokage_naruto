// T181 — BIẾN CHỮ LUẬT: một map phẳng {key: value} dựng từ đúng nguồn server đang chạy (TUNE, S.GV,
// hằng module, server_state của admin, events). Client (mainCtrl/RuleText.js) thay {key} trong chữ
// Quy tắc/Thể lệ ⇒ admin chỉnh tunable thì chữ đổi theo, không còn số chép cứng.
// Hàm THUẦN: build() không ghi gì; gọi lại bao nhiêu lần cũng được (đọc cache trong RAM).
// Luật: KHÔNG thêm khoá mà server không có nguồn thật. Mỗi khoá ghi nguồn bên cạnh.
const S = require("./state");
const TUNE = require("./tunables");

const GV = () => S.GV || {};
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
// Phút từ giây, giữ 1 số lẻ nếu không tròn (600 → 10, 90 → 1.5).
const minOf = (sec) => { const m = num(sec, 0) / 60; return Math.round(m * 10) / 10; };
const hourOf = (sec) => { const h = num(sec, 0) / 3600; return Math.round(h * 10) / 10; };
const thousands = (n) => String(Math.round(num(n, 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// Phút trong ngày → "HH:MM" (chữ luật LSV đóng đêm lấy từ vn_time, không chép số).
const clockOf = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const pct = (x) => Math.round(num(x, 0) * 10000) / 100;   // 0.04 → 4, 0.125 → 12.5
const HIRE_EXAMPLE_POWER = 200000;                         // lực chiến mẫu trong chữ luật Trại lính

// Bảng điểm Xu Kage/giờ theo hạng LSV 7v7 — đúng hourRate của cross_arena (admin `cross_7v7` ghi đè).
// J304: quét TỪNG hạng 1..201 rồi gộp dải liền nhau cùng tốc độ ⇒ chữ luật và số server THỰC cộng
// (claimPoint) không thể lệch, kể cả khi admin sửa `cross_7v7` thành dải khác bảng gốc. 201 = ngoài
// top 200 ⇒ 0 (điều 9-10 CS_ShadowExplain_rule: chỉ top 200 mới tích luỹ).
const CS7_TABLE_MAX_RANK = 201;
function cs7PointTable(CA) {
  const spans = [];
  for (let rank = 1; rank <= CS7_TABLE_MAX_RANK; rank += 1) {
    let pt = CA.hourRate("7v7", rank);
    if (typeof pt !== "number") pt = 0;
    const last = spans[spans.length - 1];
    if (last && last.pt === pt) last.to = rank;
    else spans.push({ from: rank, to: rank, pt: pt });
  }
  return spans.map((s) => {
    const label = s.from === s.to ? "Hạng " + s.from : "Hạng " + s.from + "~" + s.to;
    return label + ": " + s.pt + " Xu Kage/giờ";
  }).join("\n");
}

// Táo → Key Vàng: đọc event 400101 (conditions "1,10150,100"), admin sửa được ở lịch sự kiện.
function appleExchange() {
  let apples = 100, keys = 1;
  try {
    const ev = require("./activity_store").ALL.find((e) => Number(e.id) === 400101);
    if (ev) {
      const m = /(\d+),(\d+),(\d+)/.exec(String(ev.conditions || ""));
      if (m) apples = Number(m[3]);
      const rw = (ev.rewards || [])[0];
      if (rw && Number(rw.amount) > 0) keys = Number(rw.amount);
    }
  } catch (e) { /* giữ mặc định */ }
  return { apples, keys };
}

function build() {
  const gv = GV();
  const CA = require("./cross_arena");
  const LA = require("./limited_arena");
  const DA = require("./dark_arena");
  const CB = require("./cs_boss");
  const MS = require("./mineral_state");
  const RR = require("./rank_rewards");
  const ex = appleExchange();
  const kind = (id) => CA.KINDS[id] || {};
  const towerRows = Array.isArray(S.CONFIG && S.CONFIG.tower) ? S.CONFIG.tower.length : 35;
  const tune = TUNE.snapshot();
  let cycle = "tuần";
  try { cycle = LA.cfg().cycle === "month" ? "tháng" : "tuần"; } catch (e) { /* mặc định tuần */ }
  const v = {
    // J268 — số Skin dùng cùng đơn vị %/điểm với tunables (không đổi sang chuỗi).
    skin_enabled: tune["skin.enabled"],
    skin_cap_pct: tune["skin.cap_pct"],
    skin_limited_aura_pct: tune["skin.limited_aura_pct"],
    skin_limited_aura_cap: tune["skin.limited_aura_cap"],
    skin_cri_cap: tune["skin.cri_cap"],
    skin_default_step_pct: tune["skin.default_step_pct"],
    skin_default_max: tune["skin.default_max"],
    skin_default_cost_1: tune["skin.default_cost.1"],
    skin_default_cost_2: tune["skin.default_cost.2"],
    skin_default_cost_3: tune["skin.default_cost.3"],
    skin_default_cost_4: tune["skin.default_cost.4"],
    skin_default_cost_5: tune["skin.default_cost.5"],
    skin_default_cost_6: tune["skin.default_cost.6"],
    skin_default_cost_7: tune["skin.default_cost.7"],
    skin_default_cost_8: tune["skin.default_cost.8"],
    skin_default_cost_9: tune["skin.default_cost.9"],
    skin_default_cost_10: tune["skin.default_cost.10"],
    skin_budget_1_min: tune["skin.budget.1.min"],
    skin_budget_1_max: tune["skin.budget.1.max"],
    skin_budget_2_min: tune["skin.budget.2.min"],
    skin_budget_2_max: tune["skin.budget.2.max"],
    skin_budget_3_min: tune["skin.budget.3.min"],
    skin_budget_3_max: tune["skin.budget.3.max"],
    skin_budget_4_min: tune["skin.budget.4.min"],
    skin_budget_4_max: tune["skin.budget.4.max"],
    skin_star_pct: tune["skin.star_pct"],
    skin_star_max: tune["skin.star_max"],
    skin_dup_stone_4: tune["skin.dup_stone.4"],
    skin_collect_points_4: tune["skin.collect_points.4"],
    skin_collect_points_star: tune["skin.collect_points.star"],
    skin_dup_stone_1: tune["skin.dup_stone.1"],
    skin_dup_stone_2: tune["skin.dup_stone.2"],
    skin_dup_stone_3: tune["skin.dup_stone.3"],
    skin_collect_points_default: tune["skin.collect_points.default"],
    skin_collect_points_1: tune["skin.collect_points.1"],
    skin_collect_points_2: tune["skin.collect_points.2"],
    skin_collect_points_3: tune["skin.collect_points.3"],
    skin_rank_1_score: tune["skin.ranks.1.score"],
    skin_rank_1_pct: tune["skin.ranks.1.pct"],
    skin_rank_2_score: tune["skin.ranks.2.score"],
    skin_rank_2_pct: tune["skin.ranks.2.pct"],
    skin_rank_3_score: tune["skin.ranks.3.score"],
    skin_rank_3_pct: tune["skin.ranks.3.pct"],
    skin_rank_4_score: tune["skin.ranks.4.score"],
    skin_rank_4_pct: tune["skin.ranks.4.pct"],
    skin_rank_5_score: tune["skin.ranks.5.score"],
    skin_rank_5_pct: tune["skin.ranks.5.pct"],
    skin_unlock_cost: tune["skin.unlock_cost"],
    skin_shop_price: tune["skin.shop_price"],
    // Đấu trường thường (tunables arena.*, side_effects RESET_HOUR)
    reset_hour: num(require("./activity_store").RESET_HOUR, 5),
    // Nạp / Quy tắc nạp (J284): tỉ giá + số lần mỗi ngày + N ngày gia hạn thẻ. Nguồn: hằng wallet.js
    // (RATE_VND/RATE_USD/GOODS_PER_DAY) và tunable wallet.card_renew_days — chữ client đổi theo admin.
    wallet_rate_vnd: num(require("./wallet").RATE_VND, 1000),
    wallet_rate_usd: num(require("./wallet").RATE_USD, 4),
    wallet_goods_per_day: num(require("./wallet").GOODS_PER_DAY, 1),
    wallet_card_renew_days: tune["wallet.card_renew_days"],
    arena_daily: tune["arena.daily_fights"],
    arena_cd_min: minOf(tune["arena.cd_seconds"]),
    arena_mail_hour: tune["arena.mail_hour"],
    // Lôi Đài (tunables dark_arena.* + hằng dark_arena.js)
    dark_daily: tune["dark_arena.daily_fights"],
    dark_cd_min: minOf(tune["dark_arena.cd_seconds"]),
    dark_mail_hour: tune["dark_arena.mail_hour"],
    dark_teams: DA.TEAMS,
    dark_allow_from: DA.ALLOW_FROM,
    dark_accrue_from: DA.ACCRUE_FROM,
    dark_accrue_to: DA.ACCRUE_TO,
    // Đấu trường Giới Hạn (hằng limited_arena.js + server_state limitedArenaCfg + event 400101)
    limited_daily: LA.DAILY_FIGHTS,
    limited_cd_min: minOf(LA.CD_SEC),
    limited_team: LA.TEAM_SIZE,
    limited_min_fights: num(LA.MIN_FIGHTS_FOR_MAIL, 3),
    limited_cycle: cycle,
    apples_per_key: ex.apples,
    keys_per_exchange: ex.keys,
    // LSV 1v1 / 7v7 (cross_arena.js)
    cs_mail_hour: CA.MAIL_HOUR,
    // LSV đóng đêm (vn_time.js CROSS_NIGHT_START_MIN/END_MIN) — chữ luật CS_PkExplain/CS_ShadowExplain
    cs_night_from: clockOf(require("./vn_time").CROSS_NIGHT_START_MIN),
    cs_night_to: clockOf(require("./vn_time").CROSS_NIGHT_END_MIN),
    // J304b: ngưỡng THẬT của luật cấm = chất lượng nhỏ nhất cấm được (12, đã thức tỉnh) —
    // client CrossPKSetView.js:496 chặn `quality <= Hero.QUALITY_LIUDAO (11)`.
    cs_arena_ban_q: num(CA.Q_BAN_MIN, 12),
    cs1_daily: kind("1v1").daily,
    cs1_cd_min: minOf(kind("1v1").cdSec),
    cs7_teams: kind("7v7").teams,
    cs7_mail_hour: kind("7v7").mailHour,
    cs7_daily: kind("7v7").daily,
    cs7_cd_min: minOf(kind("7v7").cdSec),
    // J274 — Liên server 3v3 (điều 6 CS_3v3Explain_rule: 5 lượt/ngày, 10 phút chờ; thư hạng 22:00).
    cs3_teams: kind("3v3").teams,
    cs3_team_size: kind("3v3").teamSize,
    cs3_daily: kind("3v3").daily,
    cs3_cd_min: minOf(tune["cross3v3.cd_seconds"]),
    cs3_mail_hour: kind("3v3").mailHour,
    cs3_open_lv: kind("3v3").openLv(),
    cs3_awake_need: kind("3v3").needAwake,
    cs3_clear_cd_stone: kind("3v3").cdCost(),
    cs_max_point: thousands(gv.CS_DARK_ARENA_MAX_POINT),
    cs7_point_table: cs7PointTable(CA, RR),
    // LSV Boss (global_var CS_BOSS_MAX_FIGHT_COUNT qua cs_boss.maxFight)
    cs_boss_daily: CB.maxFight(),
    cs_boss_iron_keys: CB.ironKeyText(),
    cs_boss_flowers: CB.flowerText(),
    // J340 (người dùng 19/11): thư 1v1 20:00 = HOA HỒNG theo hạng (biến sinh từ chính mailJob);
    // thư 7v7 22:00 = Chìa bạc + Duel Coin (REWARD_7V7). Chữ luật == thứ trao (t181).
    cs1_flower_table: CA.flowerText(),
    cs7_key_table: CA.bandText(CA.SILVER_KEY_7V7),
    cs7_coin_table: CA.bandText(CA.COIN_7V7),
    // Tháp Thất Lạc (bảng tower, global_var TOWER_BOX_k_STONE)
    tower_layers: towerRows,
    tower_box1: num(gv.TOWER_BOX_1_STONE, 0),
    tower_box2: num(gv.TOWER_BOX_2_STONE, 0),
    tower_box3: num(gv.TOWER_BOX_3_STONE, 0),
    tower_box4: num(gv.TOWER_BOX_4_STONE, 0),
    // J248 (15/11): thưởng mốc tuần + phẩm boss (tunables tower_n.*)
    tower_n_milestone_pumpkin: tune["tower_n.milestone_pumpkin"],
    tower_n_milestone_pumpkin_last: tune["tower_n.milestone_pumpkin_last"],
    tower_n_milestone_key_last: tune["tower_n.milestone_key_last"],
    tower_n_boss_quality_bonus: tune["tower_n.boss_quality_bonus"],
    // Tháp mở rộng (tunables tower_ex.*)
    tower_ex_pumpkin: tune["tower_ex.pumpkin"],
    // J359: Bí đỏ rương mỗi tầng Tháp Vô Cực (tunables tower_vc.*)
    tower_vc_pumpkin_base: tune["tower_vc.pumpkin_base"],
    tower_vc_pumpkin_step: tune["tower_vc.pumpkin_step"],
    tower_vc_pumpkin_cap: tune["tower_vc.pumpkin_cap"],
    tower_vc_cap_layer: (Number(tune["tower_vc.pumpkin_cap"]) - Number(tune["tower_vc.pumpkin_base"])) * Number(tune["tower_vc.pumpkin_step"]) + 1,
    // J377: quà tăng theo bậc tầng + Chìa bạc (tunables tower_vc.reward_* / key_*)
    tower_vc_pumpkin_mul_from: tune["tower_vc.pumpkin_mul_from"],
    tower_vc_pumpkin_mul: tune["tower_vc.pumpkin_mul"],
    tower_vc_reward_step: tune["tower_vc.reward_step"],
    tower_vc_reward_pct: Math.round(Number(tune["tower_vc.reward_grow"]) * 100),
    tower_vc_reward_cap: tune["tower_vc.reward_cap"],
    tower_vc_key_from: tune["tower_vc.key_from"],
    tower_vc_key_base: tune["tower_vc.key_base"],
    tower_vc_key_step: tune["tower_vc.key_step"],
    tower_vc_key_cap: tune["tower_vc.key_cap"],
    // J338b: giá 1 lần làm mới Tháp mở rộng (11-14) — MỘT nguồn giá duy nhất (tunables tower_ex.refresh_kc).
    tower_ex_refresh_kc: tune["tower_ex.refresh_kc"],
    tower_vc_refresh_kc: tune["tower_vc.refresh_kc"], // J452: giá lượt làm mới thứ 2/tháng Tháp Vô Cực
    tower_ex_silver_key: tune["tower_ex.silver_key"],
    tower_ex_fight_sec: tune["tower_ex.fight_sec"],
    // Tranh Bá (global_var NINJA_FIGHT_OPEN_LV, tunable ninja_hard.vip10_extra)
    ninja_open_lv: num(gv.NINJA_FIGHT_OPEN_LV, 30),
    // J197: số Mật Quyển mỗi đợt 5/10/15 theo độ khó (tunable ninja_hard.d3_apple/d4_apple/d5_apple)
    ninja_apple_d3: tune["ninja_hard.d3_apple"],
    ninja_apple_d4: tune["ninja_hard.d4_apple"],
    ninja_apple_d5: tune["ninja_hard.d5_apple"],
    ninja_vip10_extra: tune["ninja_hard.vip10_extra"],
    ninja_depth_n: tune["ninja_hard.depth_n"],
    // 15/11: Tranh Bá d4/d5 phẩm + cấp leo theo đợt (zz_modes ninjaQualityTarget/ninjaLevelCap)
    ninja_tier_mode: tune["ninja_hard.tier_mode"],
    ninja_lv_over: tune["ninja_hard.lv_over_max"],
    ninja_lv_step_d4: tune["ninja_hard.d4_lv_step"],
    ninja_lv_step_d5: tune["ninja_hard.d5_lv_step"],
    ninja_vq2_waves_d4: tune["ninja_hard.d4_vq2_waves"],
    ninja_vq2_waves_d5: tune["ninja_hard.d5_vq2_waves"],
    ninja_vq2_from_d4: Number(tune["ninja_hard.d4_vq2_waves"]) + 1,
    ninja_vq2_from_d5: Number(tune["ninja_hard.d5_vq2_waves"]) + 1,
    ninja_stage2_name: Number(tune["ninja_hard.q_stage2_from"]) >= 15 ? "VQ" + (Number(tune["ninja_hard.q_stage2_from"]) - 14) : "phẩm " + tune["ninja_hard.q_stage2_from"],
    // J199: độ khó d4 (Địa Ngục) mạnh dần THEO LỰC CHIẾN người chơi — hệ số mục tiêu đợt 1 → đợt 15.
    ninja_ratio_d4_start: tune["ninja_hard.d4_ratio_start"],
    ninja_ratio_d4_end: tune["ninja_hard.d4_ratio_end"],
    // J201: d5 (Ác Mộng) = MỐC CỐ ĐỊNH, không theo P — luật Tranh Bá nêu "đợt 1 cần khoảng X, đợt 15
    // cần khoảng Y" bằng hai số này (client RuleText: RuleView_05).
    ninja_d5_power_start: thousands(tune["ninja_hard.d5_power_start"]),
    ninja_d5_power_end: thousands(tune["ninja_hard.d5_power_end"]),
    // Khoáng sản (tunable mineral.dig_seconds, mineral_state.PROTECT_SECONDS; cướp = NỬA kỳ khai thác)
    mineral_dig_h: hourOf(tune["mineral.dig_seconds"]),
    mineral_protect_h: hourOf(MS.PROTECT_SECONDS),
    mineral_plunder_pct: 50,   // yieldOf(..., half=true) ⇒ 1/2 (mineral_state.js yieldOf, zz_modes.js plunder)
    // J188: số bóng "Đội vô danh" nhân bản từ mỗi cứ điểm thật khi tìm cứ điểm địch (zz_modes.js
    // searchTarget). KHÔNG có chữ luật nào của màn Cứ Điểm nêu số này (MineralExplain chỉ nói cướp
    // được 1/2 + mất lượt) nên chỉ nối build(); không thêm RuleText OVERRIDE.
    mineral_bot_per_mine: tune["mineral.bot_per_mine"],
    // Điểm danh bù (tunables signin.*)
    signin_makeup_week: tune["signin.makeup_per_week"],
    signin_makeup_gold: thousands(tune["signin.makeup_gold"]),
    // Ô đá 4-6 (tunable gems.slot456_open_lv)
    gems_slot456_lv: tune["gems.slot456_open_lv"],
    // Nguồn đá: ninjaWaveDrops + shop rows 56/57/58 trong balance_patch.json (J171).
    gems_new_enabled: tune["gems.new_enabled"],
    gems_tb_d4: tune["gems.tb_d4_drop"],
    gems_tb_d5: tune["gems.tb_d5_drop"],
    // Trại lính (T182: tunables hire.*, guild_store HIRE.perPlayer = 2 + VIP/5, minCampSec = 30 phút)
    hire_income_per_power: tune["hire.income_per_power"],
    hire_cap_per_power: tune["hire.cap_per_power"],
    hire_cost_per_power: tune["hire.cost_per_power"],
    hire_min_ratio_pct: Math.round(tune["hire.min_power_ratio"] * 100),
    hire_point_per_hire: tune["hire.point_per_hire"],
    hire_point_day_cap: tune["hire.point_day_cap"],
    hire_slot_base: 2,
    hire_slot_vip_step: 5,
    hire_min_camp: minOf(require("./guild_store").HIRE.minCampSec),
    // Trại lính — dạng người chơi đọc: phần trăm + ví dụ tính từ chính các tunable trên (lực chiến mẫu 200.000)
    hire_income_pct: pct(tune["hire.income_per_power"]),
    hire_cost_pct: pct(tune["hire.cost_per_power"]),
    hire_example_power: thousands(HIRE_EXAMPLE_POWER),
    hire_example_income: thousands(HIRE_EXAMPLE_POWER * tune["hire.income_per_power"]),
    hire_example_cap: thousands(HIRE_EXAMPLE_POWER * tune["hire.cap_per_power"]),
    hire_example_cost: thousands(HIRE_EXAMPLE_POWER * tune["hire.cost_per_power"]),
    // Boss Guild (T183: tunables guild_boss.*) — màn Thể lệ đọc info.rules của GuildBossInfo (cùng nguồn tunable)
    gboss_open_lv: tune["guild_boss.open_guild_lv"],
    gboss_daily: tune["guild_boss.daily_fights"],
    gboss_hires: tune["guild_boss.max_hires"],
    gboss_armor_pct: pct(tune["guild_boss.armor_step"]),
    gboss_armor_cap_pct: pct(tune["guild_boss.armor_cap"]),
    gboss_rally_min: tune["guild_boss.rally_min"],
    gboss_rally_pct: pct(tune["guild_boss.rally_bonus"]),
    gboss_rally_hi_tier: tune["guild_boss.rally_hi_tier"],
    gboss_rally_hi_daily: tune["guild_boss.rally_hi_daily"],
    gboss_rally_gap_h: tune["guild_boss.rally_gap_h"],
    gboss_hp_base: thousands(tune["guild_boss.hp_base"]),
    gboss_hp_mul: tune["guild_boss.hp_mul"],
    gboss_hp_mul_after9: tune["guild_boss.hp_mul_after9"],
    // J195 — phòng thủ Vĩ thú (def = mp_def) và hệ số theo bậc + thứ tự xếp hạng bang.
    gboss_boss_def: thousands(tune["guild_boss.boss_def"]),
    gboss_boss_def_pct: pct(tune["guild_boss.boss_def_step"]),
    gboss_rank_rule: "bậc cao nhất → sát thương trong tuần → thời gian hạ bậc (nhanh hơn xếp trên)",
    gboss_join_hours: tune["guild_boss.join_hours"],
    // J306: luật quà theo đóng góp / kết liễu / tràn (chữ luật + tin nhắn đọc từ đây)
    gboss_full_share: pct(tune["guild_boss.full_share"]),
    gboss_min_gold_share: pct(tune["guild_boss.min_gold_share"]),
    gboss_killer_bonus_share: pct(tune["guild_boss.killer_bonus_share"]),   // T302: ngưỡng quà kết liễu lớn
    gboss_spill_on: tune["guild_boss.spill_on"],
    gboss_retreat: tune["guild_boss.retreat_tiers"],
    gboss_fight_gold: thousands(tune["guild_boss.fight_gold"]),
    // T185: chu kỳ chốt quà top 1 BXH Nạp/Lực chiến (tunable lb_reward.cycle) — chữ toast khung/avatar khoá
    lb_cycle_text: (() => { const d = Math.max(1, Math.floor(Number(tune["lb_reward.cycle"]) || 7));
      return d === 7 ? "thứ Hai 00:00 (UTC+7) hằng tuần" : (d === 1 ? "00:00 (UTC+7) hằng ngày" : "00:00 (UTC+7) mỗi " + d + " ngày"); })(),
    gboss_gold_day_cap: thousands(tune["guild_boss.fight_gold_day_cap"]),
    gboss_point_base: tune["guild_boss.point_base"],
    gboss_dmg_per_point: thousands(tune["guild_boss.dmg_per_point"]),
    gboss_point_fight_cap: tune["guild_boss.point_fight_cap"],
    gboss_point_day_cap: tune["guild_boss.point_day_cap"],
    // T279a — Hợp Kích "Huyết Nguyệt Thảo Phạt" (tunables coboss.*). Màn Thể lệ của tính năng đọc các
    // trường `cb_*` này; mọi khoá coboss.* đều xuất hiện ở đây (test t181 bắt buộc).
    // J469 — lối vào làng (Lễ Tuyết, Thiền Chakra): client tạo icon ngay khi vào làng từ các cờ này.
    xmas_on: ["off", "closed"].includes(require("./xmas").phase()) ? 0 : 1,
    xmas_min_lv: Math.max(0, Math.floor(Number(tune["xmas.min_lv"]) || 0)),
    online_on: Number(tune["online.enabled"]) === 1 ? 1 : 0,
    online_min_lv: Math.max(0, Math.floor(Number(tune["online.min_lv"]) || 0)),
    cb_enabled: tune["coboss.enabled"],
    cb_open_lv: tune["coboss.open_lv"],
    cb_room_size: tune["coboss.room_size"],
    cb_slots: tune["coboss.slots"],
    cb_per_member_slots: tune["coboss.per_member_slots"],
    cb_slots_text: (() => {
      // J356b — ô THEO NGƯỜI (kiểu Raid), không còn chia chung 5 ô; câu chữ sinh từ tunable.
      const per = Math.max(1, Math.min(5, Math.floor(Number(tune["coboss.per_member_slots"]) || 1)));
      const cap = Math.max(1, Math.min(5, Math.floor(Number(tune["coboss.room_size"]) || 5)));
      const minM = Math.max(1, Math.min(5, Math.floor(Number(tune["coboss.min_members_1"]) || 2)));
      return "mỗi người " + per + " ninja, tối đa " + cap + " người, cần ≥" + minM + " người";
    })(),
    cb_daily_reward: tune["coboss.daily_reward"] + " chìa sắt",
    cb_key_cost: tune["coboss.key_cost"],
    cb_reward_daily_cap: tune["coboss.reward_daily_cap"],   // J414
    cb_solo_max_diff: tune["coboss.solo_max_diff"],          // J431 Đánh Đơn
    cb_lsv: tune["coboss.lsv"] ? "phòng chung MỌI server (Liên server)" : "chỉ phòng của server mình",   // J436
    cb_solo_slots: tune["coboss.solo_slots"],
    cb_solo_reward_pct: tune["coboss.solo_reward_pct"] + "%",
    cb_key_help_every: tune["coboss.key_help_every"],
    cb_help_daily: tune["coboss.help_daily"],
    cb_help_reward: thousands(tune["coboss.help_reward_gold"]) + " vàng + " + tune["coboss.help_reward_stone"] + " kim cương + " + tune["coboss.help_reward_rose"] + " Hoa Hồng mỗi lượt trợ giúp",
    // J356: phần quà trợ giúp KHÔNG kèm chữ "mỗi lượt" — dùng khi in "góp dưới min_share_pct vẫn nhận quà trợ giúp (...)".
    cb_help_cells_text: thousands(tune["coboss.help_reward_gold"]) + " vàng + " + tune["coboss.help_reward_stone"] + " kim cương + " + tune["coboss.help_reward_rose"] + " Hoa Hồng",
    cb_diff_hp_text: tune["coboss.diff_hp_1"] + " / " + tune["coboss.diff_hp_2"] + " / " + tune["coboss.diff_hp_3"] + " / " + tune["coboss.diff_hp_4"] + " / " + tune["coboss.diff_hp_5"] + " / " + tune["coboss.diff_hp_6"],
    cb_min_members_text: tune["coboss.min_members_1"] + " / " + tune["coboss.min_members_2"] + " / " + tune["coboss.min_members_3"] + " / " + tune["coboss.min_members_4"] + " / " + tune["coboss.min_members_5"] + " / " + tune["coboss.min_members_6"],
    cb_diff_atk_text: tune["coboss.diff_atk_1"] + " / " + tune["coboss.diff_atk_2"] + " / " + tune["coboss.diff_atk_3"] + " / " + tune["coboss.diff_atk_4"] + " / " + tune["coboss.diff_atk_5"] + " / " + tune["coboss.diff_atk_6"],   // 23/11: thiếu mức 5–6 (J371)
    cb_diff_def_text: tune["coboss.diff_def_1"] + " / " + tune["coboss.diff_def_2"] + " / " + tune["coboss.diff_def_3"] + " / " + tune["coboss.diff_def_4"] + " / " + tune["coboss.diff_def_5"] + " / " + tune["coboss.diff_def_6"],
    cb_boss_hp: thousands(tune["coboss.boss_hp_base"]),
    // T279a: các tunable này đã là ĐƠN VỊ %, không phải tỉ lệ 0..1 ⇒ KHÔNG dùng pct() (pct nhân 100
    // lần nữa: 20% thành 2000). J279b2 phát hiện khi màn Luật in số.
    cb_week_bonus_pct: tune["coboss.week_bonus_pct"] + "%",
    cb_play_delay_sec: tune["coboss.play_delay_sec"],
    cb_reward_gold: thousands(tune["coboss.reward_gold_base"]),
    cb_reward_stone: tune["coboss.reward_stone_base"],
    cb_reward_rose: tune["coboss.reward_rose_base"],
    cb_reward_key: tune["coboss.reward_key_base"],
    cb_reward_silver_text: tune["coboss.reward_silver_key_1"] + " / " + tune["coboss.reward_silver_key_2"] + " / " + tune["coboss.reward_silver_key_3"] + " / " + tune["coboss.reward_silver_key_4"] + " / " + tune["coboss.reward_silver_key_5"] + " / " + tune["coboss.reward_silver_key_6"],
    cb_first_win_silver: tune["coboss.first_win_silver_mul"],
    cb_reward_key_min_diff: tune["coboss.reward_key_min_diff"],
    cb_reward_first_pct: tune["coboss.reward_first_pct"] + "%",
    cb_reward_mvp_pct: tune["coboss.reward_mvp_pct"] + "%",
    cb_reward_contrib: tune["coboss.reward_contrib_min"] + " – " + tune["coboss.reward_contrib_max"],
    cb_reward_min_hp_pct: tune["coboss.reward_min_hp_pct"] + "%",
    cb_invite_ttl_sec: tune["coboss.invite_ttl_sec"],
    cb_invite_cd_sec: tune["coboss.invite_cd_sec"],
    cb_room_idle_sec: tune["coboss.room_idle_sec"],
    cb_host_offline_sec: tune["coboss.host_offline_sec"],
    cb_autostart_sec: tune["coboss.autostart_sec"],
    cb_rank_close_text: (() => {
      const names = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
      const d = ((Math.round(Number(tune["coboss.rank_close_dow"]) || 7) % 7) + 7) % 7;
      const h = Math.round(Number(tune["coboss.rank_close_hour"]) || 0);
      return names[d] + " " + (h < 10 ? "0" + h : h) + ":00 (UTC+7)";
    })(),
    cb_rank_bands: "1–" + tune["coboss.rank_band1_to"] + ", " + (tune["coboss.rank_band1_to"] + 1) + "–" + tune["coboss.rank_band2_to"] + ", " + (tune["coboss.rank_band2_to"] + 1) + "–" + tune["coboss.rank_band3_to"],
    cb_rank_table_text: (() => {
      const t = (n, k) => thousands(tune["coboss.rank_r" + n + "_" + k]);
      const b2 = tune["coboss.rank_band2_to"], b3 = tune["coboss.rank_band3_to"];
      const lab = ["Hạng 1", "Hạng 2", "Hạng 3", "Hạng 4–" + b2, "Hạng " + (b2 + 1) + "–" + b3];
      return lab.map((l, i) => l + ": " + t(i + 1, "gold") + " vàng + " + t(i + 1, "stone") + " KC + " + t(i + 1, "rose") + " Hoa Hồng + " + t(i + 1, "silver") + " Chìa bạc").join("\n");
    })(),
    cb_rank1_text: thousands(tune["coboss.rank_r1_gold"]) + " vàng + " + thousands(tune["coboss.rank_r1_stone"]) + " KC + " + thousands(tune["coboss.rank_r1_rose"]) + " Hoa Hồng + " + thousands(tune["coboss.rank_r1_silver"]) + " Chìa bạc",
    cb_rank2_text: thousands(tune["coboss.rank_r2_gold"]) + " vàng + " + thousands(tune["coboss.rank_r2_stone"]) + " KC + " + thousands(tune["coboss.rank_r2_rose"]) + " Hoa Hồng + " + thousands(tune["coboss.rank_r2_silver"]) + " Chìa bạc",
    cb_rank3_text: thousands(tune["coboss.rank_r3_gold"]) + " vàng + " + thousands(tune["coboss.rank_r3_stone"]) + " KC + " + thousands(tune["coboss.rank_r3_rose"]) + " Hoa Hồng + " + thousands(tune["coboss.rank_r3_silver"]) + " Chìa bạc",
    cb_rank4_text: thousands(tune["coboss.rank_r4_gold"]) + " vàng + " + thousands(tune["coboss.rank_r4_stone"]) + " KC + " + thousands(tune["coboss.rank_r4_rose"]) + " Hoa Hồng + " + thousands(tune["coboss.rank_r4_silver"]) + " Chìa bạc",
    cb_rank5_text: thousands(tune["coboss.rank_r5_gold"]) + " vàng + " + thousands(tune["coboss.rank_r5_stone"]) + " KC + " + thousands(tune["coboss.rank_r5_rose"]) + " Hoa Hồng + " + thousands(tune["coboss.rank_r5_silver"]) + " Chìa bạc",
    cb_rank_range4: "4–" + tune["coboss.rank_band2_to"],
    cb_rank_range5: (tune["coboss.rank_band2_to"] + 1) + "–" + tune["coboss.rank_band3_to"],
    // Ví dụ quà 1 trận THẮNG (người góp sát thương trung bình, không MVP, không lần đầu) — cùng công thức
    // coboss.js baseCells/mulCells/rulesOf, để Thể lệ so sánh "đánh 1 mình" với "phòng đủ người".
    ...(() => {
      const t = (k) => num(tune["coboss." + k], 0);
      const cap = Math.max(1, Math.min(Math.floor(t("room_size")) || 5, Math.floor(t("slots")) || 5));
      let soloD = 1, teamD = 1;
      for (let d = 1; d <= 9; d += 1) { if (t("min_members_" + d) <= 1) soloD = d; if (t("min_members_" + d) <= cap) teamD = d; }
      const rf = (d) => { const f = t("reward_factor_" + d); return f > 0 ? f : d; };   // J414
      const ex = (d, n) => {
        const k = 1 + (t("team_bonus_pct") * (n - 1) + (n >= cap && n > 1 ? t("full_room_bonus_pct") : 0)) / 100;
        const parts = [thousands(t("reward_gold_base") * rf(d) * k) + " vàng", Math.round(t("reward_stone_base") * rf(d) * k) + " KC",
          Math.round(t("reward_rose_base") * rf(d) * k) + " Hoa Hồng", Math.max(1, Math.floor(t("reward_silver_key_" + d) * k)) + " Chìa bạc"];
        if (t("reward_gold_key_" + d) > 0) parts.push(Math.round(t("reward_gold_key_" + d)) + " Chìa vàng");   // J371: cố định, không × k
        return { d, k, text: parts.join(" · ") + " · " + Math.round(t("diff_points_" + d)) + " điểm BXH" };
      };
      // J356b: độ khó 1 cần ≥ min_members_1 người ⇒ ví dụ "nhỏ" là phòng ÍT NGƯỜI NHẤT được phép, không phải "đánh 1 mình".
      const n0 = Math.max(1, Math.min(cap, Math.round(t("min_members_" + soloD)) || 1));
      const s = ex(soloD, n0), f = ex(teamD, cap);
      const per = (fn) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => "độ khó " + d + ": " + String(fn(d)).replace(/(\d)\.(\d)/g, "$1,$2")).join(" · ");
      return {
        cb_ex_solo: (n0 > 1 ? "Phòng " + n0 + " người" : "Đánh 1 mình") + " (độ khó " + s.d + (n0 > 1 ? ", quà ×" + String(Math.round(s.k * 100) / 100).replace(".", ",") : "") + "): " + s.text,
        cb_ex_full: "Phòng " + cap + " người (độ khó " + f.d + ", quà ×" + String(Math.round(f.k * 100) / 100).replace(".", ",") + "): " + f.text,
        cb_solo_max_diff: s.d,
        // Dạng "độ khó 1: X · độ khó 2: Y …" — kiểu "1 / 2 / 3 / 4: 1 / 2 / 3 / 3" người đọc lẫn 2 dãy (20/11).
        cb_min_members_list: per((d) => t("min_members_" + d) + " người"),
        cb_reward_silver_list: per((d) => t("reward_silver_key_" + d)),
        cb_reward_tier_list: (() => {   // J414: quà gốc mỗi trận thắng theo mức (vàng / KC / Hoa Hồng / Chìa vàng), đọc tunables
      const num = (v) => Number(v) || 0;
      const rows = [];
      for (let d = 1; d <= 9; d += 1) {
        const f = num(tune["coboss.reward_factor_" + d]) || d;
        rows.push("Mức " + d + ": " + thousands(Math.round(num(tune["coboss.reward_gold_base"]) * f)) + " vàng, " + Math.round(num(tune["coboss.reward_stone_base"]) * f) + " KC, " + Math.round(num(tune["coboss.reward_rose_base"]) * f) + " Hoa Hồng" + (num(tune["coboss.reward_gold_key_" + d]) > 0 ? ", " + Math.round(num(tune["coboss.reward_gold_key_" + d])) + " Chìa vàng" : ""));
      }
      return rows.join("; ");
    })(),
    cb_reward_gold_key_list: per((d) => t("reward_gold_key_" + d)),
        cb_rank_point_list: per((d) => t("diff_points_" + d)),
        cb_diff_list: per((d) => "máu ×" + t("diff_hp_" + d) + ", công ×" + t("diff_atk_" + d) + ", phòng ×" + t("diff_def_" + d)),
      };
    })(),
    cb_rank_point_per_diff: tune["coboss.diff_points_1"] + " / " + tune["coboss.diff_points_2"] + " / " + tune["coboss.diff_points_3"] + " / " + tune["coboss.diff_points_4"],
    cb_team_bonus_pct: tune["coboss.team_bonus_pct"] + "%",
    cb_full_room_bonus_pct: tune["coboss.full_room_bonus_pct"] + "%",
    cb_min_share_pct: tune["coboss.min_share_pct"] + "%",
    cb_loss_pct: tune["coboss.loss_pct"] + "%",
    cb_rank_daily_count: tune["coboss.rank_daily_count"],
    cb_day_reset_text: String(Math.round(Number(tune["coboss.day_reset_hour"]))).padStart(2, "0") + ":00",
    cb_diff_count: tune["coboss.diff_count"],
    cb_invite_max: tune["coboss.invite_max"],
    cb_battle_keep: tune["coboss.battle_keep"],
    cb_week_heroes_count: tune["coboss.week_heroes_count"],
    // J339 — hiệu ứng mùa ở làng (SeasonFx). `theme` ĐÃ tính theo khung ngày: ngoài khung ⇒ 0.
    season_theme: (function () {
      const t = Number(tune["season.theme"]) || 0;
      if (t !== 1 && t !== 2) return 0;
      const from = Number(tune["season.from"]) || 0;
      const to = Number(tune["season.to"]) || 0;
      if (!from && !to) return t;
      // Ngày VN (UTC+7) dạng YYYYMMDD, so sánh số nguyên như season.from/season.to.
      const d = new Date(Date.now() + 7 * 3600 * 1000);
      const ymd = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
      if (from && ymd < from) return 0;
      if (to && ymd > to) return 0;
      return t;
    })(),
    season_density: Math.max(0, Math.min(120, Number(tune["season.density"]) || 0)),
    season_overlay: Number(tune["season.overlay"]) === 1 ? 1 : 0,
  };
  return v;
}

// T184 — tunable KHÔNG xuất hiện trong chữ luật nào (người chơi không đọc số này ở màn Quy tắc/giải thích).
// Test t181 bắt: key tunables.js phải được build() dùng HOẶC có ở đây (kèm lý do). Thêm tunable mới ⇒ quyết định.
const NOT_RULE_TEXT = [
  ["coboss.loss_free", "J492: công tắc khẩn (mặc định 1). Chữ luật THUA trong CoBossHub RULE_TEXT viết cho luật 1; kết quả từng trận mang chữ riêng (lossText) nên người chơi luôn thấy đúng lý do hoàn lượt"],
  ["ranked.match_pow_ratio", "J490: tham số ghép đối thủ nội bộ (tỉ lệ lực chiến) — không hiện cho người chơi"],
  ["xmas.enabled", "J366: màn Lễ Hội Tuyết Trắng vẽ luật + giá + ngày TRỰC TIẾP từ XmasInfo (open_at/end_at/choco_buy) — không qua RuleText"],
  ["xmas.from", "J366: màn Lễ Hội Tuyết Trắng vẽ luật + giá + ngày TRỰC TIẾP từ XmasInfo (open_at/end_at/choco_buy) — không qua RuleText"],
  ["xmas.to", "J366: màn Lễ Hội Tuyết Trắng vẽ luật + giá + ngày TRỰC TIẾP từ XmasInfo (open_at/end_at/choco_buy) — không qua RuleText"],
  ["xmas.shop_end", "J366: màn Lễ Hội Tuyết Trắng vẽ luật + giá + ngày TRỰC TIẾP từ XmasInfo (open_at/end_at/choco_buy) — không qua RuleText"],
  ["xmas.choco_sell", "J366: màn Lễ Hội Tuyết Trắng vẽ luật + giá + ngày TRỰC TIẾP từ XmasInfo (open_at/end_at/choco_buy) — không qua RuleText"],
  ["xmas.choco_gold_sell", "J366: màn Lễ Hội Tuyết Trắng vẽ luật + giá + ngày TRỰC TIẾP từ XmasInfo (open_at/end_at/choco_buy) — không qua RuleText"],
  ["coboss.key_first_clear", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_reward_gold", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_reward_stone", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_reward_rose", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_silver_key_1", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_silver_key_2", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_silver_key_3", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_band2_pct", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_band3_pct", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_key_1", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_key_2", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["coboss.rank_key_3", "J336: khoá cũ không còn dùng (quà BXH/thắng lần đầu theo bảng hạng rank_r1..r5_*, không còn Chìa sắt)"],
  ["box.myster_extra_draws", "T281: số món kèm rương Chiến Thuật; client không có chữ luật cho rương này (popup chỉ liệt kê món nhận)"],
  ["gear_swap.cost_stone", "J277: popup Hoán đổi Gem/Equip không có chữ luật; phí (mặc định 0) server tự trừ, thiếu KC thì báo lỗi E.stone"],
  ["replay.keep_days", "J242: hạn lưu kỹ thuật của kho replay, không phải chữ luật game"],
  ["replay.keep_mb", "J242: trần byte kho replay trên server, không có chữ luật game"],
  ["replay.keep_max", "J242: trần biên bản kho replay trên server, không có chữ luật game"],
  ["guild_war.not_match_gold", "Guild chiến: số bồi thường hiện trong thư type 12, chữ luật DeclareWarRuleView/UnionWarView_meiyoupipeidao không có số (J237)"],
  ["guild_war.not_match_point", "như guild_war.not_match_gold"],
  ["stamina.regen_seconds", "tốc độ hồi hiện ở thanh thể lực, không có chữ luật"],
  ["stamina.regen_per", "như stamina.regen_seconds"],
  ["stamina.cap_bonus", "trần thể lực hiện trên thanh, không có chữ luật"],
  ["stamina.bank_rate", "kho dự trữ thể lực: không có màn giải thích (TODO nối nếu thêm)"],
  ["stamina.bank_hours", "như stamina.bank_rate"],
  ["skill_points.bank_rate", "kho điểm kỹ năng: không có chữ luật"],
  ["skill_points.bank_hours", "như skill_points.bank_rate"],
  ["skill_points.regen_seconds", "đồng hồ đếm ngược hiện trên màn, không có chữ luật"],
  ["skill_points.cap_bonus", "trần hiện trên màn kỹ năng, không có chữ luật"],
  ["golden_hour.enabled", "Giờ Vàng hiện bằng biểu ngữ sự kiện, chưa có chữ luật dùng số này (TODO nối khi có)"],
  ["golden_hour.mul", "như golden_hour.enabled"],
  ["golden_hour.w1_start", "như golden_hour.enabled"],
  ["golden_hour.w1_end", "như golden_hour.enabled"],
  ["golden_hour.w2_start", "như golden_hour.enabled"],
  ["golden_hour.w2_end", "như golden_hour.enabled"],
  ["golden_hour.elite_weekend", "như golden_hour.enabled"],
  ["golden_hour.ninja_sunday", "như golden_hour.enabled"],
  ["golden_hour.daily_cap", "như golden_hour.enabled"],
  ["ninja_hard.d4_lv", "độ khó địch Tranh Bá: người chơi thấy qua chỉ số địch, không có chữ luật"],
  ["ninja_hard.d4_q", "như ninja_hard.d4_lv"],
  ["ninja_hard.d5_lv", "như ninja_hard.d4_lv"],
  ["ninja_hard.d5_q", "như ninja_hard.d4_lv"],
  ["ninja_hard.q_over_max", "trần phẩm địch d4/d5: hiện qua phẩm đội địch, không có chữ luật (J238)"],
  ["ninja_hard.depth_pmode", "thang lực chiến nội bộ, luật chỉ nêu độ sâu đội hình"],
  ["ninja_hard.d4_depth_ratio_start", "hệ số cân bằng nội bộ; luật không công bố hệ số mục tiêu"],
  ["ninja_hard.d4_depth_ratio_end", "như ninja_hard.d4_depth_ratio_start"],
  ["ninja_hard.d5_depth_ratio_start", "như ninja_hard.d4_depth_ratio_start"],
  ["ninja_hard.d5_depth_ratio_end", "như ninja_hard.d4_depth_ratio_start"],
  ["ninja_hard.mul_max", "trần nhân chỉ số nội bộ, người chơi thấy qua chỉ số địch"],
  ["ninja_hard.k_min", "k tự cân nội bộ, luật không công bố giới hạn"],
  ["ninja_hard.k_max", "như ninja_hard.k_min"],
  ["ninja_hard.k_up", "bước tự cân nội bộ, luật chỉ nêu tự điều chỉnh theo kết quả"],
  ["ninja_hard.k_down", "như ninja_hard.k_up"],
  ["ninja_hard.d5_boss", "đội boss đợt 15: không có chữ luật"],
  ["ninja_hard.d4_mul", "hệ số thưởng rương: hiện ở số thưởng thật, không có chữ luật"],
  ["ninja_hard.d5_mul", "như ninja_hard.d4_mul"],
  ["special_fight.vip_bonus", "lượt Săn Bắt/Thí Luyện hiện ở bộ đếm lượt, không có chữ luật"],
  ["special_fight.daily_bonus", "như special_fight.vip_bonus"],
  ["mineral.dig_cap_base", "số lượt/cứ điểm hiện ở bộ đếm trên màn Khoáng sản, MineralExplain không nêu số (TODO nếu thêm)"],
  ["mineral.hold_cap_base", "như mineral.dig_cap_base"],
  ["mineral.plunder_cap_base", "như mineral.dig_cap_base"],
  ["rate.gold", "hệ số sự kiện toàn cục, không có chữ luật"],
  ["rate.exp", "như rate.gold"],
  ["rate.drop", "như rate.gold"],
  ["mine.candy_per_period", "Kẹo hiện ở số thu thật, không có chữ luật"],
  ["mine.candy_plunder_pct", "như mine.candy_per_period (chữ luật cướp dùng mineral_plunder_pct cố định 50)"],
  ["guild.donate_gold_cost", "giá quyên góp hiện trên nút, không có chữ luật"],
  ["guild.donate_stone_cost", "như guild.donate_gold_cost"],
  ["guild.donate_gold_cost_lv7", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["guild.donate_gold_cost_lv8", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["guild.donate_gold_cost_lv9", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["guild.donate_gold_cost_lv10", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["guild.donate_stone_cost_lv7", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["guild.donate_stone_cost_lv8", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["guild.donate_stone_cost_lv9", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["guild.donate_stone_cost_lv10", "phí quyên góp theo cấp bang hiện trên nút (growthView), không có chữ luật"],
  ["ninja_hard.d5_specials", "công tắc đội địch Ác Mộng; đội địch hiện thẳng ở màn Đội địch, không có chữ luật"],
  ["guild.skill_pct_per_level", "% kỹ năng bang hiện trên dòng kỹ năng (growthView percent), không có chữ luật"],
  ["guild.donate_gold_limit", "lượt quyên góp hiện ở bộ đếm, không có chữ luật"],
  ["guild.donate_stone_limit", "như guild.donate_gold_limit"],
  ["gems.cap_crit", "trần chỉ số đá hiện ở bảng chỉ số, không có chữ luật"],
  ["gems.cap_dodge", "như gems.cap_crit"],
  ["gems.cap_vampire", "như gems.cap_crit"],
  ["tower_ex.gold_mul", "hệ số thưởng rương hiện ở số thưởng thật"],
  ["tower_ex.stone_mul", "như tower_ex.gold_mul"],
  // J356e — boss Huyết Nguyệt = 2 đơn vị: tỉ lệ chia MÁU nội bộ giữa Kaguya và Vĩ thú, luật chỉ nêu tổng máu theo độ khó.
  ["coboss.kaguya_enabled", "công tắc vận hành boss 2 đơn vị; luật chỉ nêu boss và tổng máu"],
  ["coboss.kaguya_hp_share", "tỉ lệ chia máu nội bộ giữa 2 đơn vị boss (Kaguya/Vĩ thú); luật chỉ nêu tổng máu"],
];
module.exports = { build, minOf, thousands, NOT_RULE_TEXT };
