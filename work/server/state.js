// Shared player state for the mock backend: one player, the bag, the heroes, and the pushes the
// real server sends after a change (PlayerAttr, Item, Equip, Hero, Hero2Soul).
//
// Since T5a the state is per character (account × server). `current` points at the character the
// running command belongs to; index.js swaps it per connection with setState() before each handler
// and restores it after. Handlers keep using `S.attr` / `S.items` / `S.addItem(...)` unchanged:
// the exported properties/functions delegate to `current`. A single default state remains so the
// tools (regress robustness, delta_audit) that require this module directly keep working.
const path = require("path");
const CONFIG = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
// T158: vá cân bằng dùng chung (work/server/balance_patch.json) áp ĐÚNG 1 LẦN ngay sau khi nạp config,
// trước mọi bảng tra của handler ⇒ lực chiến hero_snapshot/đấu trường dùng CONFIG đã vá. Engine trận tự
// có vá qua bản vendor của client Config.js (engine_node gọi Config.initData) — KHÔNG áp thêm lần 2.
require("./config_patched"); // J445c: áp vá đúng 1 lần/tiến trình (cờ __balancePatched chung với admin + events_schema)
// J67: luật bảng "Kêu gọi bạn hữu" (achievement target_type 4) áp lên config NGAY khi nạp, trước khi
// bất kỳ handler nào dựng bảng tra (handlers/zzz_achievements.js `achById`).
require("./achievement_tune").tune(CONFIG);
// ONE place for refusal text/codes (T3q5) — see server/errors.js.
const { E } = require("./errors");
// T31 #176: thông số hồi thể lực (giây/điểm, số điểm mỗi chu kỳ, phần cộng thêm trần) đọc từ bảng
// thông số server — mặc định đúng global_var INTERVAL_SP / PER_SP_ADD và trần level.init_sp như cũ.
const TUNE = require("./tunables");
// J286: bảng chung id ĐỘNG (khung 901..999, avatar 9001..9004) — dùng chung với admin console.
const LB_IDS = require("./lb_ids");

const ADMIN = process.env.MOCK_ADMIN === "1";
const NOW = () => Math.floor(Date.now() / 1000);
const GV = {};
for (const g of CONFIG.global_var) GV[g.k] = g.v_string;
const ids = (s) => String(s || "").split(",").map(Number).filter(Boolean);

const heroCfg = {};
for (const h of CONFIG.hero) heroCfg[h.id] = h;
const itemCfg = {};
for (const i of CONFIG.item) itemCfg[i.id] = i;
const teamLevels = {};
for (const r of CONFIG.level) teamLevels[r.level] = r;
const heroLevels = {};
for (const r of CONFIG.hero_level) heroLevels[r.level] = r;
const qualities = {};
const qualityRow = {};
for (const r of CONFIG.hero_quality) {
  (qualities[r.hero_id] = qualities[r.hero_id] || []).push(r.quality);
  qualityRow[r.hero_id + ":" + r.quality] = r;
}
const equipCfg = {};
for (const e of CONFIG.equip) equipCfg[e.id] = e;
// Vĩ thú: mỗi dòng ConfigData `beast` (id, level) cộng THẲNG hp/atk/def/mp/mp_def/cri/mp_cri vào ninja
// (client hiển thị "Máu +x" ở Tails.js:18; client không tự cộng — Hero.js không đọc beasts).
// Vĩ thú của chủ: owner.misc.beasts[heroId] = [{beast_id, hero_id, lv, exp}] (beast_store.js:22).
const BEAST_ROW = {};
for (const r of CONFIG.beast || []) BEAST_ROW[r.id + ":" + r.level] = r;
const BEAST_KEYS = ["hp", "atk", "def", "mp", "mp_def", "cri", "mp_cri"];
function beastBonus(heroId, owner) {
  const out = {};
  for (const k of BEAST_KEYS) out[k] = 0;
  const list = owner && owner.misc && owner.misc.beasts && owner.misc.beasts[heroId];
  if (!Array.isArray(list)) return out;
  for (const b of list) {
    const r = BEAST_ROW[b.beast_id + ":" + b.lv];
    if (!r) continue;
    for (const k of BEAST_KEYS) out[k] += Number(r[k]) || 0;
  }
  return out;
}

// J268: percentages/flat crit from ownership; applied only to the outgoing copy below.
function skinBonus(heroId, owner) {
  const h = owner && owner.heroes && owner.heroes[heroId];
  const q = h && (qualityRow[heroId + ':' + h.quality] || qualityRow[heroId + ':1']);
  return require('./skin_store').bonus(heroId, owner, q);
}

// Every new character starts from exactly the same state (T5b): the old mock gave each account a
// random team name, which made two brand-new accounts look different on the HUD. The name starts
// EMPTY, as in the real game (docs/game_spec/account.md mục 2): the client treats an empty
// gamePlayer.team_name as "chưa đặt tên" and the first rename is free; a default name made the very
// first rename cost CHANGE_NAME_COST_STONE diamonds.
const DEFAULT_NAME = "";

// `has_awake` (0/1) là giá trị DẪN XUẤT, không phải dữ liệu lưu: ninja đã thức tỉnh khi phẩm bậc đạt
// QUALITY_JUEXING = 12. Nguồn: client/src/baseModel/Hero.js:1076 (`QUALITY_JUEXING: 12`) và
// MonsterUnitGenerater.js:14 (`quality >= Hero.QUALITY_JUEXING` ⇒ thức tỉnh khi server không gửi cờ);
// Hero.installAwakenSkill (Hero.js:275) và NoEndEmbattleView.js:62-65 (tháp mở rộng) đọc hero.has_awake.
// MỘT chỗ duy nhất: mọi đường trả/đẩy ninja (GetHeros, push Hero, Login push, thẻ đấu trường, NPC) đi qua.
const AWAKE_QUALITY = 12;
function awakeFlag(quality) {
  return Number(quality) >= AWAKE_QUALITY ? 1 : 0;
}

// `sel_tf_skill` — thiên phú đang chọn (ô 11/12). Client CHỈ đưa thiên phú vào danh sách kỹ năng khi
// trường này bằng `skill_id_11/12` (`Hero.js:490-505` initTFSkill), mà màn Kỹ năng tính chiều cao danh
// sách theo `skills.length` rồi `if (hasTF) len--` (`SkillView.js:158-166`): thiếu trường ⇒ danh sách
// hụt 1 dòng ⇒ ô kỹ năng chất lượng 5 (ô "kỹ năng thức tỉnh", `SkillView.js:182` chỉ hiện từ bậc 12)
// bị vẽ ở y = 125*4 - 62.5 - 500 = -62.5, ngoài khung ⇒ KHÔNG HIỆN (bug #172). Chọn sẵn ô 11 (ô đầu,
// `_tfSkill` xếp 11 trước 12); nếu ô 12 đã được nâng cao hơn thì giữ ô 12 để không đổi chiến lực đang có.
function tfSelected(h) {
  // J230: gửi cùng chính sách đá cho Hero của mình, đội thủ và worker trận.
  h.gem_caps = {
    crit: Number(TUNE.get("gems.cap_crit")),
    dodge: Number(TUNE.get("gems.cap_dodge")),
    vampire: Number(TUNE.get("gems.cap_vampire")),
  };
  h.new_gems_enabled = !!TUNE.get("gems.new_enabled");
  const cfg = heroCfg[Number(h.hero_id)] || {};
  const s11 = Number(cfg.skill_id_11) || 0;
  const s12 = Number(cfg.skill_id_12) || 0;
  const cur = Number(h.sel_tf_skill) || 0;
  if (!s11) return h;
  if (cur === s11 || cur === s12) return h;
  h.sel_tf_skill = s12 && (Number(h["skill_12_lv"]) || 0) > (Number(h["skill_11_lv"]) || 0) ? s12 : s11;
  return h;
}

// The real server sends computed stats with each hero record (Hero.initUpdate reads hp/atk/def/mp/
// mp_def/cri/mp_cri); without them the client builds units with NaN stats and the battle anti-cheat
// ends every fight ("Illegal data"). Same growth formula the client uses for monsters
// (MonsterUnitGenerater: base + (lv - 1) * inc for the quality row), plus the worn equips.
// Bát Môn (bảng `ba_men`, 200 bậc): chỉ số CỘNG DỒN bậc 1..lv, đúng cách màn Bát Môn tự cộng
// (HeroBaMenView.js:160-178: hp/atk/chak/def/chadef). chak = công chakra (mp), chadef = thủ chakra
// (mp_def). Tốc độ (speed) client tự cộng trong trận (BattleUnit.js:161 getBamenAddSpeed) nên không cộng ở đây.
const BAMEN_SUM = [{ hp: 0, atk: 0, def: 0, mp: 0, mp_def: 0 }];
for (const r of (CONFIG.ba_men || []).slice().sort((a, b) => a.level - b.level)) {
  const p = BAMEN_SUM[BAMEN_SUM.length - 1];
  BAMEN_SUM[Number(r.level)] = { hp: p.hp + (Number(r.hp) || 0), atk: p.atk + (Number(r.atk) || 0),
    def: p.def + (Number(r.def) || 0), mp: p.mp + (Number(r.chak) || 0), mp_def: p.mp_def + (Number(r.chadef) || 0) };
}
// ---------- Duyên "Sưu tập" (bảng `friendship`, bug #163) ----------
// Nguồn client: modules/friendship/FriendshipView.js:76-200 (đã kiểm). Thưởng cộng vào MỌI ninja của
// CHỦ nhân vật (FriendshipView_wuxushangzhen: không cần ra trận) ⇒ chỉ số của NGƯỜI KHÁC phải tính bằng
// dữ liệu của CHÍNH người đó, KHÔNG BAO GIỜ của `current`.
//   · type 1 (bộ ninja): đủ MỌI hero trong `heros` ⇒ level = phẩm bậc THẤP NHẤT trong bộ;
//   · type 2 (khung): mỗi item: quality == 1 (khung VIP) ⇒ đạt khi vip_lv >= sell_price, ngược lại đạt
//     khi số lượng trong túi > 0; đủ hết ⇒ level 1;
//   · cột hp/atk/mp/def/mp_def (+ *_inc) khác 0: v = base + (level-1)*inc; level > 10 ⇒ v*2.
//     cri/mp_cri KHÔNG cộng (client không cộng/không hiện).
// `owner` là state (hoặc {heroes, items, attr.vip_lv}) của CHỦ ninja; thiếu ⇒ 0 (NPC không bao giờ có).
function friendshipBonus(owner) {
  const out = { hp: 0, atk: 0, mp: 0, def: 0, mp_def: 0 };
  if (!owner) return out;
  const heroes = owner.heroes || {};
  const items = owner.items || {};
  const vip = Number((owner.attr || {}).vip_lv) || 0;
  for (const f of CONFIG.friendship || []) {
    const need = String(f.heros || "").split("/").filter(Boolean);
    if (!need.length) continue;
    let level = 0;
    if (Number(f.type) === 1) {
      // Thiếu ninja nào ⇒ quality 0 ⇒ nhóm không đủ (client đòi len_getHeros == len_id).
      const qs = need.map((id) => Number((heroes[id] || heroes[Number(id)] || {}).quality) || 0);
      if (qs.every((q) => q > 0)) level = Math.min(...qs);
    } else {
      let got = true;
      for (const id of need) {
        const cfg = itemCfg[Number(id)] || {};
        if (Number(cfg.quality) === 1) {
          if (vip < (Number(cfg.sell_price) || 0)) { got = false; break; }
        } else if (LB_IDS.cfg(id)) {
          // J366: khung/avatar ĐỘNG (901+) không nằm trong túi — sở hữu = misc.framesOwned/headsOwned.
          const key = LB_IDS.ownedKey(id), own = (owner.misc && owner.misc[key]) || [];
          if (!(Array.isArray(own) && own.map(Number).includes(Number(id)))) { got = false; break; }
        } else if (!((Number(items[id] || items[Number(id)]) || 0) > 0)) { got = false; break; }
      }
      if (got) level = 1;
    }
    if (level < 1) continue;
    for (const k of Object.keys(out)) {
      const base = Number(f[k]) || 0;
      if (!base) continue;
      let v = base + (level - 1) * (Number(f[k + "_inc"]) || 0);
      if (level > 10) v *= 2;
      out[k] += v;
    }
  }
  return out;
}
// 16/11: kỹ năng bang (Sinh lực/Công/Thủ — guild_store SKILLS) cộng % THẬT vào ninja của thành viên. Trước đây
// màn Phát triển bang hiện "+X%" (UnionView.js:744) nhưng không chỗ nào cộng ⇒ PvE/PvP đều không ăn.
// % tính trên chỉ số SAU refreshStats của chính ninja (như skin); bang của CHỦ ninja (owner), không phải current.
function guildBonus(owner) {
  const out = { hp: 0, atk: 0, mp: 0, def: 0, mp_def: 0 };
  const id = Number(owner && owner.player && owner.player.id) || 0;
  if (!id) return out;
  let g = null;
  try { g = require("./guild_store").guildOf(id, owner.server_id); } catch (e) { g = null; }
  if (!g || !Array.isArray(g.skills)) return out;
  const per = Number(TUNE.get("guild.skill_pct_per_level")) || 0;
  for (const s of g.skills) {
    const pct = (Number(s && s.level) || 0) * per;
    if (!pct) continue;
    if (s.key === "hp") out.hp += pct;
    else if (s.key === "attack") { out.atk += pct; out.mp += pct; }
    else if (s.key === "defense") { out.def += pct; out.mp_def += pct; }
  }
  return out;
}
const friendshipSignature = (owner) => {
  const b = friendshipBonus(owner);
  const gb = guildBonus(owner);
  return [b.hp, b.atk, b.mp, b.def, b.mp_def, gb.hp, gb.atk, gb.def, TUNE.get('skin.enabled'),
    JSON.stringify(owner && owner.misc && owner.misc.skins || {}),
    JSON.stringify(Object.keys(owner && owner.heroes || {}).map(id => [id, skinBonus(id, owner)]))].join("/");
};
// Duyên cộng vào BẢN SAO của một ninja ĐÃ refreshStats — KHÔNG ghi vào bản ghi (bản ghi ninja trong RAM
// và trong DB phải giữ chỉ số gốc: t15e_hero_persist, t45 golden). Dùng ở ĐẦU RA tới người chơi.
function withFriendship(view, owner) {
  if (!view) return view;
  const b = friendshipBonus(owner);
  const v = beastBonus(view.hero_id, owner);
  const skin = skinBonus(view.hero_id, owner);
  const gb = guildBonus(owner);
  // J366: skin ĐANG MẶC ⇒ client đổi mô hình trong trận (Hero.getModelId). Hệ thống Skin bật ⇒ LUÔN gửi, kể cả 0
  // (client chỉ cập nhật khi có trường `skin`; thiếu thì tháo skin xong vẫn giữ mô hình cũ tới lúc đăng nhập lại).
  // Tắt ⇒ không gửi (giữ nguyên dạng bản ghi cũ: t15e so RAM↔DB).
  const skinOn = Number(TUNE.get('skin.enabled')) > 0;
  const wear = skinOn ? (Number(require('./skin_store').record(owner, view.hero_id).wear) || 0) : 0;
  if (!(b.hp || b.atk || b.mp || b.def || b.mp_def || gb.hp || gb.atk || gb.def || BEAST_KEYS.some((k) => v[k] || skin[k]))) return skinOn ? Object.assign({}, view, { skin: wear }) : view;
  const out = Object.assign({}, view);
  if (skinOn) out.skin = wear;
  for (const k of Object.keys(b)) out[k] = (Number(out[k]) || 0) + b[k];
  for (const k of BEAST_KEYS) out[k] = (Number(out[k]) || 0) + v[k];
  for (const k of BEAST_KEYS) out[k] = (Number(out[k]) || 0) +
    (k === 'cri' || k === 'mp_cri' ? skin[k] : (Number(view[k]) || 0) * skin[k] / 100);
  for (const k of Object.keys(gb)) if (gb[k]) out[k] = (Number(out[k]) || 0) + Math.floor((Number(view[k]) || 0) * gb[k] / 100);
  return out;
}
// MỘT chỗ chung cho "bộ duyên đổi" (thêm ninja, lên bậc, có/mất khung, đổi VIP): đẩy lại Hero của MỌI
// ninja của chủ. Gọi sau mỗi lệnh (index.js `finish`) — chỉ đẩy khi chữ ký 5 chỉ số THẬT SỰ đổi.
function syncFriendship(st) {
  const s = st || current;
  if (!s || !s.heroes || typeof s.push !== "function") return false;
  const sig = friendshipSignature(s);
  if (s._friendSig === sig) return false;
  s._friendSig = sig;
  for (const id of Object.keys(s.heroes)) {
    s.push("Hero", { hero: tfSelected(withFriendship(Object.assign({}, refreshStats(s.heroes[id])), s)) });
  }
  return true;
}
function refreshStats(h) {
  // Cờ thức tỉnh LUÔN tính lại từ `quality`: bản ghi cũ lưu has_awake 0 với quality >= 12 vẫn đúng
  // ngay sau đăng nhập (không cần migration).
  h.has_awake = awakeFlag(h.quality);
  const q = qualityRow[h.hero_id + ":" + h.quality] || qualityRow[h.hero_id + ":1"];
  if (!q) return h;
  const n = h.lv - 1;
  const st = {
    hp: q.hp + n * q.hp_inc, atk: q.atk + n * q.atk_inc, def: q.def + n * q.def_inc,
    mp: q.mp + n * q.mp_inc, mp_def: q.mpdef + n * q.mpdef_inc, cri: q.cri, mp_cri: q.mp_cri,
  };
  for (let e = 1; e <= 6; e++) {
    const eq = equipCfg[h["equip_" + e]];
    if (eq) for (const k of Object.keys(st)) st[k] += eq[k] || 0;
  }
  const bm = BAMEN_SUM[Math.min(Number(h.bagate_level) || 0, BAMEN_SUM.length - 1)];
  if (bm) for (const k of Object.keys(bm)) st[k] += bm[k];
  return Object.assign(h, st);
}

// Player identity is the DB character id (Postgres characters.id, set by db/characters.js on
// Login) — ONE source for every per-player key: fight sessions (fight_session.js), the social store,
// and the client's saved lineup / tutorial step (gameArmy.common_str, game_guide_step_<id>).
// Nothing here is a module-level mutable shared between players: it all reads `current`.
function currentPlayerId() {
  return Number(current.player.id) || 0;
}
function setPlayerId(id) {
  const n = Number(id);
  if (Number.isFinite(n) && n > 0) {
    current.player.id = n;
    current.player.user_id = n;
  }
}
// Tutorial step lives in the character state (guide.step): a new account starts at 0 (story intro +
// newbie battle) and each character keeps its own step instead of leaking it (z_seed_rest GetLastGuide).
function guideStep() {
  if (ADMIN) return 12;
  return Number(current.guide.step) || 0;
}
function setGuideStep(step) {
  const n = Number(step);
  if (Number.isFinite(n)) current.guide.step = n;
}
// Skill 1 is always open; reaching quality q opens hero_quality_up[q-1].new_skill (as the client's
// quality-up flow expects).
const qualityUp = {};
for (const r of CONFIG.hero_quality_up) qualityUp[r.quality] = r;
function openSkills(quality) {
  const out = [1];
  for (let q = 1; q < quality; q++) if (qualityUp[q] && qualityUp[q].new_skill) out.push(qualityUp[q].new_skill);
  return out;
}

function newHero(id, lv, quality) {
  const h = {
    hero_id: id, lv, exp: 0, quality, status: 0,
    ninja_tool_1: 0, ninja_tool_2: 0, ninja_tool_3: 0, ninja_tool_4: 0, ninja_tool_5: 0, ninja_tool_6: 0,
  };
  for (let s = 1; s <= 12; s++) h["skill_" + s + "_lv"] = 0;
  for (const s of openSkills(quality)) h["skill_" + s + "_lv"] = ADMIN ? 10 : 1;
  // #159 (luật chủ game 2/11, docs/game_spec/hero_growth.md): kỹ năng THIÊN PHÚ (ô 11/12, cột
  // hero.skill_id_11/12 khác 0) mặc định Lv 1 — không phải 0; tối đa Lv 6 (TF_SKILL_UPGRADE_* có 5 bậc).
  // Ninja không có thiên phú ở ô đó giữ 0.
  for (let s = 11; s <= 12; s++) {
    const sid = Number((heroCfg[id] || {})["skill_id_" + s]) || 0;
    if (sid && !h["skill_" + s + "_lv"]) h["skill_" + s + "_lv"] = 1;
  }
  for (let e = 1; e <= 6; e++) h["equip_" + e] = 0;
  return refreshStats(h);
}

// ---------- Trạng thái khởi đầu: MỘT nguồn dữ liệu ----------
// work/server/data/starter.json (sinh từ bảng so ảnh work/tools/reports/T4a/starter_match.json bằng
// work/tools/spec/starter_build.py). Mỗi mục ghi rõ nguồn: ô nào của ảnh túi game thật + điểm khớp, và
// nguồn của số lượng. Tiền/cấp/thể lực/VIP KHÔNG lấy từ file này mà theo global_var INIT_* + level.
const STARTER = require("./data/starter.json");
const starterCfg = {};
function starterLoadout() {
  const keys = ["heroes", "items", "equips"];
  const sig = keys.map((k) => JSON.stringify(STARTER[k])).join("|");
  if (starterCfg.sig !== sig) {
    const heroes = {};
    for (const h of STARTER.heroes) heroes[Number(h.id)] = { lv: Number(h.lv) || 1 };
    const items = {};
    for (const it of STARTER.items) items[Number(it.id)] = Number(it.amount) || 1;
    const equips = {};
    for (const e of STARTER.equips) equips[Number(e.id)] = Number(e.amount) || 1;
    starterCfg.sig = sig;
    starterCfg.value = { heroes, items, equips };
  }
  return starterCfg.value;
}

// One per-character state bundle. Default is a brand-new account: level 1, the tutorial starts at step
// 0 (story intro + newbie battle) and the STARTER_* loadout above. MOCK_ADMIN=1 keeps the old seeded
// test profile (level 50, full bag, finished).
// Hạng đấu trường của tài khoản mới: 0 = chưa vào đấu trường. Lần đầu mở đấu trường (cấp ≥ 10) mới được
// cấp một hạng trống ngẫu nhiên 2000–4000 trong bảng xếp hạng CHUNG của server (arena_ladder.js).
const ARENA_START_RANK = 0;

// Dải id vật phẩm khung avatar (801..811). Khai báo TRƯỚC makeState vì `let current = makeState()`
// chạy lúc nạp module, khi khối khai báo phía dưới còn ở vùng TDZ.
const FRAME_ID_MIN = 801, FRAME_ID_MAX = 811;

function makeState() {
  const player = {
    id: 0, user_id: 0, user_name: "", platform: "local", create_time: NOW(), last_signin_time: NOW(), last_signin_ip: "127.0.0.1",
  };
  const attr = ADMIN ? {
    team_name: "Admin", team_lv: 50, team_exp: 0, vip_lv: 15, vip_exp: 0,
    gold: 999999999, stone: 999999999, sp: 999,
  } : {
    team_name: DEFAULT_NAME, team_lv: 1, team_exp: 0,
    vip_lv: Number(GV.INIT_VIP) || 0, vip_exp: 0,
    gold: Number(GV.INIT_GOLD) || 0, stone: Number(GV.INIT_STONE) || 0, sp: teamLevels[1].init_sp,
  };
  Object.assign(attr, {
    arena_point: 0, group_point: 0, cs_group_point: 0, ninja_point: 0, dark_arena_point: 0, cs_dark_arena_point: 0,
    icon: ADMIN ? 10010 : Number((STARTER.heroes[0] || {}).id) || 10020, had_recharge_gift: ADMIN ? 1 : 0, card_time: 0, is_card_forever: ADMIN ? 1 : 0,
  });

  // Bag keyed by config id: items {item_id: amount}, equips {equip_id: amount}, ninja tools {id: amount}.
  const items = {}, equips = {}, tools = {}, heroes = {};
  if (ADMIN) {
    const best = Object.keys(qualities).map(Number).sort((a, b) => a - b).slice(0, 30);
    best.forEach((id) => { heroes[id] = newHero(id, 100, Math.max(...qualities[id])); });
    CONFIG.item.slice(0, 40).forEach((r) => { items[r.id] = 100; });
    CONFIG.item.filter((r) => r.item_type === 1).forEach((r) => { items[r.id] = 100; });
    CONFIG.equip.slice(0, 60).forEach((r) => { equips[r.id] = 1; });
    const toolIds = CONFIG.ninja_tool.slice(0, 10).map((r) => r.id);
    toolIds.forEach((id) => { tools[id] = 1; });
    best.slice(0, toolIds.length).forEach((hid, i) => { heroes[hid].ninja_tool_1 = toolIds[i]; tools[toolIds[i]] = 0; });
  } else {
    // Everything below comes from data/starter.json (one source, see above). A ninja starts at the
    // level the file says (1) with the lowest quality they have in hero_quality, like the first screen
    // of the real game.
    const load = starterLoadout();
    for (const [id, h] of Object.entries(load.heroes)) {
      const hid = Number(id);
      heroes[hid] = newHero(hid, h.lv, Math.min(...(qualities[hid] || [1])));
    }
    for (const [id, n] of Object.entries(load.equips)) equips[Number(id)] = n;
    for (const [id, n] of Object.entries(load.items)) items[Number(id)] = n;
    // Config-declared starting items (INIT_ITEMS) still apply if a future config adds them.
    String(GV.INIT_ITEMS || "").split(";").filter(Boolean).forEach((s2) => {
      const [id, n] = s2.split(",").map(Number);
      if (id) items[id] = (items[id] || 0) + (n || 1);
    });
  }

  // Daily purchase counters of the goods2 rows (diamonds -> gold/stamina/...). DailyGet answers
  // PLAYER_GOODS2_COUNT_ID_<id> from here; the price tier the client shows follows the same counter.
  const goods2Count = {};
  // Arena challenge fights bought with diamonds (goods2 3001); ArenaInfo.fightCount reads it.
  // lineups/dark_lineups/cross_* hold the formation the player saves (SetArenaLineup & friends).
  // rank/best_rank: bản sao hạng hiện tại / hạng cao nhất từng đạt (nguồn: arena_ladder.js, 0 = chưa vào
  // đấu trường). best_rank nuôi thành tựu
  // 70001-70004 và thư thưởng hạng đấu trường hằng ngày (side_effects.js, bảng arena_rank_box).
  // win_count/history: số trận thắng + nhật ký trận cho PkVo.win_count và ArenaFightHistory (bug #47).
  const arena = { fight_count: 0, win_count: 0, rank: ARENA_START_RANK, best_rank: ARENA_START_RANK,
    history: [], dark_history: [], lineups: {}, dark_lineups: {}, cross_lineups: {}, cross_dark_lineups: {},
    // J274: Liên server 3v3 (cross_arena KINDS["3v3"].lineupBag) — phải có sẵn túi rỗng, nếu không
    // CrossSet3v3ArenaLineup ném TypeError và mọi trận 3v3 không đặt được đội.
    cross_3v3_lineups: {} };
  const guide = { step: ADMIN ? 12 : 0 };
  const boxDraws = { 1: 0, 2: 0 }; // BuyBox pity counter (was lazily created by handlers/z_box.js)
  // Scratch per-character state for handlers (skill points, school/tower progress, event claims,
  // pending fights, ...). Kept out of attr/bags so T5b can persist it as one blob in characters.data.
  const misc = {};
  // Mailbox loaded from the Postgres `mail` table at Login (mail_store.refresh). Transient on
  // purpose: the table is the source of truth, so it is NOT part of serialize()/characters.data.
  const mails = [];
  let pushes = [];

  const state = {
    player, attr, items, equips, tools, heroes, arena, goods2Count, guide, boxDraws, misc, mails, server_id: 0,
    push: (func_name, data) => pushes.push({ func_name, data }),
    takePushes: () => { const p = pushes; pushes = []; return p; },
  };
  syncFrameIds(state);
  return state;
}

let current = makeState();
const setState = (s) => { current = s; };
const getState = () => current;

// Characters that are online right now: character id -> { state, sockets }. Two sockets of the same
// account+server (two tabs, a reconnect overlapping the old socket) must play the SAME object; with
// one copy each, every write of one tab would steal the other tab's changes (T5b review).
// A handler that changes ANOTHER character (mail, gift, arena settlement) reaches it through
// onlineState(id) + persist.editOther/markDirty, so the receiving character is written too.
const online = new Map();
// Snapshot of the character states that are online right now (the daily tick / arena reward mail
// iterate this instead of a module-level shared player).
function onlineStates() {
  return Array.from(online.values()).map((e) => e.state);
}
function registerOnline(state) {
  const id = Number(state.player.id) || 0;
  if (!id) return state;
  const entry = online.get(id);
  if (entry) { entry.sockets += 1; return entry.state; }
  online.set(id, { state, sockets: 1 });
  return state;
}
// T45d: GIỮ nhân vật trong sổ online khi không còn socket nào (một "socket ảo") — trận Đấu trường/Lôi Đài/Liên server
// do client tự đánh, server mô phỏng NỀN rồi mới chốt; người chơi có thể thoát/rớt mạng trước đó. Giữ nguyên MỘT state
// sống (và snapshot persist) tới khi job xong ⇒ kết quả áp vào ĐÚNG state hiện hành, Login lại giữa chừng dùng chung state
// này (như 2 tab), không bao giờ có bản nạp lại từ DB bị bản cũ ghi đè. Nhả bằng releaseOnline như socket thường.
function holdOnline(state) {
  const entry = online.get(Number(state && state.player && state.player.id) || 0);
  if (!entry || entry.state !== state) return false;
  entry.sockets += 1; entry.holds = (entry.holds || 0) + 1;
  return true;
}
function releaseHold(state) {
  const entry = online.get(Number(state && state.player && state.player.id) || 0);
  if (entry && entry.holds) entry.holds -= 1;
  return releaseOnline(state);
}
// Số socket THẬT (không tính "socket ảo" của job nền).
function liveSockets(state) {
  const entry = online.get(Number(state && state.player && state.player.id) || 0);
  return entry ? entry.sockets - (entry.holds || 0) : 0;
}
// Returns true when the last socket of that character left (the caller then drops its persist state).
function releaseOnline(state) {
  const id = Number(state && state.player.id) || 0;
  const entry = online.get(id);
  if (!entry) return false;
  entry.sockets -= 1;
  if (entry.sockets > 0) return false;
  online.delete(id);
  return true;
}
function onlineState(id) {
  const entry = online.get(Number(id) || 0);
  return entry ? entry.state : null;
}
// Read-only view of another online character for display (chat profile, rank lists): a COPY of the
// public fields, so a handler that only shows someone cannot change their state by accident.
// Handlers that must CHANGE another character use onlineState(id) + persist.editOther/markDirty.
function onlineView(id) {
  const st = onlineState(id);
  if (!st) return null;
  return { player: Object.assign({}, st.player), attr: Object.assign({}, st.attr) };
}
function onlineCount() { return online.size; }

// Character ids that already played in THIS process: a second Login for the same character is the
// client's "Thử lại" reconnect (LoginLogic.reLogin chỉ gửi lại Login, không lặp chuỗi
// PlayerInfo/BagInfo), nên index.js đẩy lại toàn bộ state cho socket đó (T4b #107).
const playedBefore = new Set();
function markPlayed(id) { if (Number(id) > 0) playedBefore.add(Number(id)); }
function hasPlayed(id) { return playedBefore.has(Number(id)); }

// Lazy per-character scratch value: handlers call miscGet("key", factory) instead of a module-level
// mutable, so two players never share the same object (NGUYÊN TẮC SỐ 1: dữ liệu người này lẫn người khác).
function miscGet(key, factory) {
  if (!(key in current.misc)) current.misc[key] = factory();
  return current.misc[key];
}

// Bộ đếm "hôm nay" dùng chung cho các hạn mức đơn giản (vd "Bắt đầu lại" Tranh Bá = 1 lượt/ngày).
// Reset ở MỘT chỗ: side_effects.resetDayCounters (cùng mốc 05:00 với các bộ đếm ngày khác).
function dayCount(key) {
  const m = miscGet("dayCounts", () => ({}));
  return Number(m[key]) || 0;
}
function bumpDayCount(key) {
  const m = miscGet("dayCounts", () => ({}));
  m[key] = (Number(m[key]) || 0) + 1;
  return m[key];
}

// Khung avatar 801..811: client `SelectFrameView.js:26` BỎ QUA mọi khung trong dải này nếu id không
// nằm trong `gamePlayer.avatar_frame_ids` (chỉ giữ khung đã sở hữu). Server cũ chưa bao giờ gửi trường
// đó ⇒ nhận khung qua thư (Đấu trường Giới Hạn hạng 1 = item 808) vào túi mà màn đổi khung không hiện.
// Giá trị là DẪN XUẤT từ túi (`S.items`), không phải cột DB: tính lại lúc nạp nhân vật và mỗi lần túi đổi.
function frameIdsOf(st) {
  const out = [];
  for (let id = FRAME_ID_MIN; id <= FRAME_ID_MAX; id++) if ((st.items[id] || 0) > 0) out.push(id);
  return out;
}
// Đồng bộ `attr.avatar_frame_ids` với túi; trả true nếu vừa đổi (index.js tự push PlayerAttr khi attr đổi).
function syncFrameIds(st) {
  // T185: quà BXH tuần (server/lb_reward.js) — dẫn xuất từ misc.lbReward, gửi qua attr để client biết khung/avatar động nào đã mở.
  const lbm = (st.misc && st.misc.lbReward) || {};
  // J290: BXH Nạp trả quà hạng 1–3 ⇒ napRank 2/3 giữ khung động 903 "TOP NẠP" (hạng 1 giữ 901 + avatar 9004).
  const napRank = Number(lbm.napRank) || 0;
  const frames = (lbm.nap ? [901] : []).concat(napRank === 2 || napRank === 3 ? [903] : []).concat(lbm.pow ? [902] : []);
  // J283: khung động mở VĨNH VIỄN bằng quà sự kiện (dòng có `grant_frame`, zz_events.ReceivedEventAward
  // ghi vào misc.frames_owned). Hồ sơ cũ chưa có khoá đó ⇒ bỏ qua, không tạo khoá rỗng trong DB.
  const perm = (st.misc && st.misc.framesOwned) || [];
  if (Array.isArray(perm)) {
    for (const raw of perm) {
      const id = Number(raw);
      if (id > 0 && frames.indexOf(id) < 0) frames.push(id);
    }
  }
  // J285: TOP 1 BXH Nạp (lbm.nap) nhận thêm avatar động 9004 "Avatar Naruto Cửu Vĩ".
  const heads = (lbm.pow ? [9001, 9002, 9003] : []).concat(lbm.nap ? [9004] : []);
  // J286: avatar động tặng tay bằng quyền sở hữu VĨNH VIỄN (`misc.headsOwned`, cùng hình dạng với
  // framesOwned của J283). Hồ sơ cũ chưa có khoá đó ⇒ bỏ qua, không tạo khoá rỗng trong DB.
  const permHeads = (st.misc && st.misc.headsOwned) || [];
  if (Array.isArray(permHeads)) {
    for (const raw of permHeads) {
      const id = Number(raw);
      if (id > 0 && heads.indexOf(id) < 0) heads.push(id);
    }
  }
  const lbOwned = { frames, heads };
  const lbSame = JSON.stringify(st.attr.lb_owned) === JSON.stringify(lbOwned);
  if (!lbSame) st.attr.lb_owned = lbOwned;
  const next = frameIdsOf(st);
  const old = st.attr.avatar_frame_ids;
  const same = Array.isArray(old) && old.length === next.length && old.every((v, i) => v === next[i]);
  if (same) return !lbSame;
  st.attr.avatar_frame_ids = next;
  return true;
}

// J286: mở quyền sở hữu VĨNH VIỄN cho một id động — khung ⇒ misc.framesOwned, avatar ⇒
// misc.headsOwned (khoá mới, cùng hình dạng; mỗi id MỘT lần). syncFrameIds hợp chúng vào
// attr.lb_owned.{frames,heads} mà client đọc ở màn Đổi khung / Đổi avatar.
function ownDynamic(id) {
  const key = LB_IDS.ownedKey(id);
  if (!key) return false;
  const n = Number(id);
  let list = miscGet(key, () => []);
  if (!Array.isArray(list)) { list = []; current.misc[key] = list; }
  if (list.indexOf(n) < 0) list.push(n);
  syncFrameIds(current);
  return true;
}

// ----- state-mutating helpers (all operate on `current`) -----
// J77: n = 0 là "không đổi gì" — trước đây vẫn push một dòng amount 0, và món CHƯA có trong túi
// thì thành dòng mới số lượng 0 (client cũ tạo luôn dòng đó ⇒ shop bán hiện món 0 đồng).
function addItem(id, n) {
  if (!Number(n)) return;
  // J286: id ĐỘNG (khung 901..999, avatar 9001..9004) KHÔNG phải vật phẩm ConfigData — client không có
  // `Config.item[id]` nên không có icon/túi. Tặng nó = MỞ QUYỀN SỞ HỮU VĨNH VIỄN (misc.framesOwned /
  // misc.headsOwned), KHÔNG ghi vào túi. Số lượng >1 coi như 1; đã có thì tặng lại là no-op.
  if (LB_IDS.cfg(id)) {
    if (Number(n) > 0) ownDynamic(id);
    return;
  }
  current.items[id] = Math.max(0, (current.items[id] || 0) + n);
  current.push("Item", { item: { item_id: Number(id), amount: current.items[id] } });
  syncFrameIds(current);
}
function addEquip(id, n) {
  if (!Number(n)) return;
  current.equips[id] = Math.max(0, (current.equips[id] || 0) + n);
  current.push("Equip", { equip: { equip_id: Number(id), amount: current.equips[id] } });
}
function addTool(id, n) {
  if (!Number(n)) return;
  current.tools[id] = Math.max(0, (current.tools[id] || 0) + n);
  current.push("NinjaTool", { ninja_tool: { ninja_tool_id: Number(id), amount: current.tools[id] } });
}

// ----- Bí kíp (秘籍, `equip.type = 2`) -----
// Bí kíp KHÔNG nằm trong túi đồng (S.equips): client giữ chúng ở `gamePlayer.tactics`, mỗi bản ghi là
// MỘT dòng có id riêng (nhiều bản của cùng `equip_id`), `lv/exp/pos/status/hero_id` — `Tactic.js:22-29`.
// Nguồn: `docs/game_spec/secret.md` (GetSecrets + push `Secret`/`DeleteSecret`), `InlayView.js` (khảm),
// `CompoundView.js` (ghép). Lưu ở `misc.secrets` để T5b lưu DB như mọi tiến độ khác.
const secretsList = () => miscGet("secrets", () => []);
// Push MỘT bản ghi (`Player.js:139-146` → `updateTactics(data.secret)`).
function pushSecret(rec) {
  if (newGemHidden(rec.equip_id)) return;
  current.push("Secret", { secret: {
    id: Number(rec.id), lv: Number(rec.lv), exp: Number(rec.exp), pos: Number(rec.pos),
    status: Number(rec.status), hero_id: Number(rec.hero_id), equip_id: Number(rec.equip_id),
  } });
}
// Push xoá: payload là chính ID (`Player.js:149-156` → `updateTactics(data.secret, true)`).
const pushSecretDelete = (id) => current.push("DeleteSecret", { secret: Number(id) });
// Thêm `n` bản bí kíp `equipId` (lv1, chưa khảm) và push từng bản — giống server thật khi rơi bí kíp.
// J170: `gems.new_enabled = 0` (mặc định) ⇒ KHÔNG trao 3 loại đá mới ô 4/5/6, để máy chưa cập nhật nóng
// (thiếu `Config.equip[404xx-406xx]`) không nhận bản ghi lạ. Bật bằng tunable sau khi phát hành client.
function newGemHidden(equipId) {
  const cfg = equipCfg[equipId] || {};
  const slot = Number(cfg.skill_pos) || 0;
  return Number(cfg.type) === 3 && slot >= 4 && slot <= 6 && !TUNE.get("gems.new_enabled");
}
function addSecret(equipId, n) {
  if (newGemHidden(equipId)) return [];
  const seq = miscGet("secretSeq", () => ({ next: 1 }));
  const out = [];
  for (let k = 0; k < Math.max(0, Number(n) || 0); k += 1) {
    const rec = { id: seq.next, equip_id: Number(equipId), lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 };
    seq.next += 1;
    secretsList().push(rec);
    pushSecret(rec);
    out.push(rec);
  }
  return out;
}
const secretById = (id) => secretsList().find((r) => Number(r.id) === Number(id)) || null;
// Trang bị thưởng (BOXDROPTYPE 2 / TaskReward 2) mà là BÍ KÍP thì vào kho bí kíp, không vào túi nhẫn:
// `equip.type = 2` = 秘籍 (`Tactic.tacticType`, `Tactic.js:257`; 48/186 dòng `equip`).
// Ngọc (`equip.type = 3`, 30 dòng `equip`) đi CÙNG đường đó: client đọc ngọc từ `gamePlayer.tactics`
// (`Tactic.getAllGems`, `Tactic.js:287-305`), trang bị trong túi không hiện ở màn Ngọc ⇒ ngọc rơi từ
// rương (vd `box_drop` box 40054, dòng id 4139 `item_id 40101 type 2`) phải thành bản ghi `secret`.
function grantEquip(id, n) {
  const cfg = equipCfg[id];
  if (cfg && (Number(cfg.type) === 2 || Number(cfg.type) === 3)) return addSecret(id, n);
  return addEquip(id, n);
}
// #163: chỉ số gốc + duyên của CHÍNH chủ (`current`) trên BẢN SAO gửi client.
const pushHero = (id) => current.push("Hero", { hero: tfSelected(withFriendship(Object.assign({}, refreshStats(current.heroes[id])), current)) });

// A duplicate hero becomes its soul stones (soul item id = hero id + 10000), like the real server.
function addHero(id) {
  if (current.heroes[id]) {
    const soul = Number(id) + 10000;
    const n = (heroCfg[id] && heroCfg[id].sum_soul) || 10;
    if (itemCfg[soul]) addItem(soul, n);
    current.push("Hero2Soul", { heroId: Number(id) });
    return;
  }
  current.heroes[id] = newHero(Number(id), 1, Math.min(...(qualities[id] || [1])));
  pushHero(id);
}

function maxTeamLv() { return Math.max(...Object.keys(teamLevels).map(Number)); }
function addTeamExp(n) {
  current.attr.team_exp += n;
  while (teamLevels[current.attr.team_lv + 1] && current.attr.team_exp >= teamLevels[current.attr.team_lv].upg_exp) {
    current.attr.team_exp -= teamLevels[current.attr.team_lv].upg_exp;
    current.attr.team_lv += 1;
    current.attr.sp += teamLevels[current.attr.team_lv].init_sp - teamLevels[current.attr.team_lv - 1].init_sp + 10;
  }
  if (current.attr.team_lv >= maxTeamLv()) current.attr.team_exp = 0;
}
// ---------- Thể lực hồi dần (SpInfo) ----------
// Client đọc `spTime` = mốc bắt đầu chu kỳ hồi hiện tại (MainScene.js:1480,1520): hiện "còn N giây",
// và khi `now - spTime >= INTERVAL_SP` thì gọi lại SpInfo. Server cũ trả `spTime = now` mỗi lần gọi nên
// đồng hồ hồi bị reset liên tục và thể lực không bao giờ tăng (#40). Công thức/nguồn: oracle.staminaAt
// (global_var INTERVAL_SP, PER_SP_ADD; trần = level[team_lv].init_sp — team_level.md mục 3).
// J135: KHO DỰ TRỮ thể lực (work/docs/design/meta_classic_premium.md §7.3, luật người dùng chốt 11/11).
// Mọi khoảng thời gian thể lực ĐANG Ở ĐÚNG TRẦN (đầy tự nhiên) — cả lúc online lẫn offline — tích vào kho với tốc độ
// `stamina.bank_rate` × tốc độ hồi; trần kho = `stamina.bank_hours` giờ tích. Kho lưu bằng GIÂY chu kỳ
// đã tích (không mất phần lẻ) trong `misc.spBank = {t, sec}`: `t` là mốc đã tính tới, chỉ dùng giờ
// server, tính từ mốc ĐÃ LƯU rồi dời mốc nên đăng nhập lại / restart KHÔNG cộng hai lần.
// Tốc độ hồi và trần thể lực KHÔNG đổi (client tự đếm theo INTERVAL_SP 20 s).
function staminaBankCfg() {
  const rate = Math.max(0, Number(TUNE.get("stamina.bank_rate")) || 0);
  const hours = Math.max(0, Number(TUNE.get("stamina.bank_hours")) || 0);
  return { rate, maxSec: hours * 3600 * rate };
}

// Hồi thể lực tới trần + tích kho tới `now`. Trả {sec, spTime} (sec = giây chu kỳ trong kho) hoặc
// null khi tắt kho (`bank_rate` = 0 ⇒ staminaNow đi đúng đường cũ).
function staminaBankTick(now, interval, per, cap) {
  const m = current.misc;
  const cfg = staminaBankCfg();
  if (!(cfg.rate > 0)) { delete m.spBank; return null; }
  const m0 = Number(m.spTime) || now;
  let sp = Number(current.attr.sp) || 0;
  // Chỉ khoảng thời gian thể lực ĐÚNG BẰNG trần mới tích (trạng thái đầy tự nhiên). Vượt trần (nhận
  // kho, GM cấp) không tích thêm: tránh cộng dồn vô hạn mà vẫn đúng "thời gian đã đầy thì không mất".
  const wasFull = sp === cap;
  let fillAt = null;
  let spTime = now;
  if (!wasFull) {
    const need = Math.ceil((cap - sp) / per);
    const use = Math.min(need, Math.max(0, Math.floor((now - m0) / interval)));
    if (use > 0) sp = Math.min(cap, sp + use * per);
    if (use >= need) fillAt = m0 + need * interval;
    else spTime = m0 + use * interval;
  }
  const b = (m.spBank && Number.isFinite(Number(m.spBank.t))) ? m.spBank : { t: m0, sec: 0 };
  let sec = Number(b.sec) || 0;
  const bFrom = Number(b.t) || 0;
  if (wasFull) sec += cfg.rate * Math.max(0, now - bFrom);
  else if (fillAt !== null) sec += cfg.rate * Math.max(0, now - Math.max(bFrom, fillAt));
  sec = Math.min(cfg.maxSec, Math.max(0, sec));
  current.attr.sp = sp;
  m.spBank = { t: now, sec };
  return { sec, spTime: sp >= cap ? now : spTime };
}

// Cộng TOÀN BỘ kho vào thể lực (được vượt trần) — gọi MỘT lần lúc Login, sau khi nạp state. Trả số
// điểm đã cộng (0 = không có gì); dời mốc nên lần Login sau không cộng lại.
function staminaBankClaim() {
  const now = Math.floor(Date.now() / 1000);
  const interval = TUNE.get("stamina.regen_seconds");
  const per = TUNE.get("stamina.regen_per");
  const cap = ((teamLevels[current.attr.team_lv] || {}).init_sp || 0) + TUNE.get("stamina.cap_bonus");
  if (!interval || !cap) return 0;
  const r = staminaBankTick(now, interval, per, cap);
  if (!r) return 0;
  const steps = Math.floor(r.sec / interval);
  if (steps <= 0) return 0;
  const pts = steps * per;
  current.attr.sp = (Number(current.attr.sp) || 0) + pts;
  current.misc.spBank = { t: now, sec: r.sec - steps * interval };
  current.misc.spTime = now; // vừa cộng vượt trần ⇒ đồng hồ hồi đứng (client hiện "đã đầy")
  return pts;
}

// 13/11 (người dùng chốt): Quyển Trục 10130 không còn là phần thưởng vòng quay — người chơi đã có Quyển Trục
// ⇒ đổi hết thành Bí Kíp Ninja (30105, dùng tăng EXP bí kíp ở Học Viện). Trả số đã đổi (0 = không có gì).
function convertScrollToSecret() {
  const n = Number(current.items[10130]) || 0;
  if (n <= 0) return 0;
  addItem(10130, -n);
  grantEquip(30105, n); // cfg type 2 ⇒ addSecret (bí kíp từng bản), đúng đường phần thưởng vòng quay
  return n;
}

// 15/11 (người dùng chốt): chỉ đổi đồ vòng KC tồn trong túi, một lần mỗi nhân vật.
function convertWheelEquipsToShards() {
  if (current.misc.wheelShardsConverted) return 0;
  let total = 0;
  for (let id = 21601; id <= 21605; id++) {
    const n = Number(current.equips[id]) || 0;
    if (n <= 0) continue;
    addEquip(id, -n);
    addItem(id + 10000, n);
    total += n;
  }
  current.misc.wheelShardsConverted = true;
  return total;
}

function staminaNow() {
  const now = Math.floor(Date.now() / 1000);
  const interval = TUNE.get("stamina.regen_seconds");
  const per = TUNE.get("stamina.regen_per");
  const cap = ((teamLevels[current.attr.team_lv] || {}).init_sp || 0) + TUNE.get("stamina.cap_bonus");
  const m = current.misc;
  if (!m.spTime) m.spTime = now;
  const sp = Number(current.attr.sp) || 0;
  if (interval && cap && (Number(TUNE.get("stamina.bank_rate")) || 0) > 0) {
    const r = staminaBankTick(now, interval, per, cap);
    let spNow = Number(current.attr.sp) || 0;
    // ONLINE: dưới trần mà kho có điểm ⇒ chuyển kho vào thể lực (PlayerAttr đi đường diff sẵn có).
    if (r && spNow < cap && r.sec >= interval) {
      const steps = Math.floor(r.sec / interval);
      spNow += steps * per;
      current.attr.sp = spNow;
      m.spBank = { t: now, sec: r.sec - steps * interval };
    }
    m.spTime = spNow >= cap ? now : r.spTime;
    return { sp: spNow, spTime: m.spTime };
  }
  if (!interval || !cap || sp >= cap) {
    // Đầy (hoặc không cấu hình): đồng hồ đứng ở hiện tại, client hiện "đã đầy".
    if (cap && sp >= cap) m.spTime = now;
    return { sp, spTime: m.spTime };
  }
  const steps = Math.floor((now - m.spTime) / interval);
  if (steps > 0) {
    current.attr.sp = Math.min(cap, sp + steps * per);
    m.spTime += steps * interval;
    if (current.attr.sp >= cap) m.spTime = now;
  }
  return { sp: current.attr.sp, spTime: m.spTime };
}

// Hero level cap, as the client's UpgradeView: HERO_UPGRADE_LIMIT while the team is below it,
// then the team level.
function addHeroExp(id, n) {
  const h = current.heroes[id];
  if (!h || n <= 0) return;
  const cap = Math.max(Number(GV.HERO_UPGRADE_LIMIT) || 0, current.attr.team_lv);
  h.exp += n;
  while (heroLevels[h.lv + 1] && h.lv < cap && h.exp >= heroLevels[h.lv].upg_exp) {
    h.exp -= heroLevels[h.lv].upg_exp;
    h.lv += 1;
  }
  // At the cap the client treats the ninja as full when `exp >= hero_level[lv].upg_exp` (UpgradeView
  // :382,418-424) and parks exp exactly on maxExp. Clamping to upg_exp - 1 left the bar one point short
  // of full, so the client still offered the EXP book and every use wasted a book and changed nothing.
  if (h.lv >= cap && heroLevels[h.lv]) h.exp = Math.min(h.exp, heroLevels[h.lv].upg_exp);
  pushHero(id);
}

// Box-drop reward types (client ConfigBoxDrop.js BOXDROPTYPE_*).
function grant(r) {
  const n = Number(r.amount) || 1, id = Number(r.item_id);
  switch (Number(r.type)) {
    case 1: case 6: case 7: return addItem(id, n);
    case 2: return grantEquip(id, n);
    case 3: return addHero(id);
    case 4: current.attr.gold += n; return;
    case 5: current.attr.stone += n; return;
    case 8: current.attr.ninja_point += n; return;
    case 9: current.attr.arena_point += n; return;
    case 10: current.attr.sp += n; return;
    case 11: current.attr.dark_arena_point += n; return; // BOXDROPTYPE_SHADOW (影子币)
    case 12: addVipExp(n); return;                 // BOXDROPTYPE_Vip (client: exp VIP)
    case 13: return addTool(id, n);                // BOXDROPTYPE_NINJA_TOOL: 158 box_drop rows
  }
}

// ---------- MỘT hàm trao thưởng cho MỌI đường (T3q7) ----------
// Vật phẩm "không về túi" có hai gốc: (a) bảng số hiệu thưởng của client thiếu type nên món quà bị bỏ
// im lặng, (b) mỗi handler tự cộng túi/tiền một kiểu nên chỗ mới dễ quên push. Từ T3q7 mọi danh sách
// thưởng đi qua giveRewards(): cộng đúng field + push đúng dạng (addItem/addEquip/addTool tự push;
// tiền/điểm/cấp do index.js đẩy PlayerAttr) và KHÔNG bỏ qua type nào trong hai bảng số hiệu của client.
//
//  · numbering "task"   = TaskReward (client modules/honor/RewardPopup.js:44-55): 1 vật phẩm, 2 trang
//    bị, 3 exp đội, 4 vàng, 5 kim cương, 6 hồn ninja (vật phẩm), 7 mảnh nhẫn thuật (vật phẩm),
//    8 thể lực, 9 điểm bang, 10 exp VIP. Dùng cho sign_in / daily_task / task / achievement.
//  · numbering "active" = ActiveItem (client modules/active/ActiveItem.js:184-196): 1 vật phẩm,
//    2 trang bị, 3 vàng, 4 kim cương, 5 thể lực, 6 điểm đấu trường, 7 điểm bóng tối, 8 điểm ninja,
//    9 điểm bang, 10 exp đội, 11 điểm đấu trường liên server, 12 ninja tool. Dùng cho thư, giftcode,
//    hoạt động/sự kiện, vòng quay, battle pass.
//  · numbering "box"    = BOXDROPTYPE (client baseConfig/ConfigBoxDrop.js:6-20): 1 vật phẩm, 2 trang bị,
//    3 ninja, 4 vàng, 5 kim cương, 6 hồn, 7 mảnh, 8 điểm Tranh Bá, 9 điểm đấu trường, 10 thể lực,
//    11 Xu Kage, 12 exp VIP, 13 ninja tool. MỌI dòng `box_drop` của config dùng bảng số hiệu NÀY, nên
//    trao cả rương (thư có `box_id`, rương tháp) phải đi qua giveRewards(rows, "box") — không tự cộng.
// Exp VIP (TaskReward type 10) + lên cấp VIP theo mốc `vip_level.upg_vip_exp`; dừng ở cấp cao nhất.
// QUY ƯỚC (client là chuẩn): `vip_level[N].upg_vip_exp` = exp cần để RỜI cấp N, KHÔNG phải để lên N+1
// (ShopStone.js:701-708 lấy mẫu số của hàng `vip_lv` đang có; :1014-1020 getAllVipExp cộng
// upg_vip_exp của các cấp THẤP hơn N). Vì vậy exp đang lưu là exp TRONG cấp hiện tại: đủ mốc thì trừ
// đi rồi sang cấp sau, dư chuyển tiếp (J121).
// J293: quy ước mốc cấp nằm ở server/vip_exp.js — MỘT nguồn cho cả state, ví (wallet.js) và admin
// console (cấp tay online/offline); ở đây chỉ giữ hai hàm mỏng trên `current` cho handler cũ gọi.
const VIPEXP = require("./vip_exp");
const VIP_ROW = VIPEXP.rowsOf(CONFIG.vip_level || []);
function checkVipLevelUp() {
  VIPEXP.addExp(current.attr, 0, VIP_ROW);      // chỉ lên cấp, exp không đổi (tài khoản kẹt cấp cũ)
  require("./ninja_vip_bonus").note(current);   // T306: ngày lên VIP10 thêm lượt Bắt đầu lại Tranh Bá
}
function addVipExp(n) {
  const r = VIPEXP.addExp(current.attr, n, VIP_ROW);
  require("./ninja_vip_bonus").note(current);
  return r;
}
function giveRewards(rewards, numbering) {
  for (const r of rewards || []) {
    const type = Number(r && r.type);
    const amount = Number(r && r.amount) || 0;
    if (!type || !amount) continue;
    const itemId = Number(r && r.item_id) || 0;
    const a = current.attr;
    if (numbering === "box") { grant(r); continue; }                      // BOXDROPTYPE (ConfigBoxDrop)
    if (numbering === "task") {
      switch (type) {
        case 1: case 6: case 7: if (itemId) addItem(itemId, amount); break;   // vật phẩm / hồn / mảnh
        case 2: if (itemId) grantEquip(itemId, amount); break;
        case 3: addTeamExp(amount); break;                                    // exp đội (có lên cấp)
        case 4: a.gold += amount; break;
        case 5: a.stone += amount; break;
        case 8: a.sp += amount; break;
        case 9: a.group_point += amount; break;
        case 10: addVipExp(amount); break;
      }
      continue;
    }
    switch (type) {                                                         // ActiveItem
      case 1: if (itemId) addItem(itemId, amount); break;
      case 2: if (itemId) grantEquip(itemId, amount); break;
      case 3: a.gold += amount; break;
      case 4: a.stone += amount; break;
      case 5: a.sp += amount; break;
      case 6: a.arena_point += amount; break;
      case 7: a.dark_arena_point += amount; break;
      case 8: a.ninja_point += amount; break;
      case 9: a.group_point += amount; break;
      case 10: addTeamExp(amount); break;
      case 11: a.cs_dark_arena_point += amount; break;
      case 12: if (itemId) addTool(itemId, amount); break;
    }
  }
}
const grantActive = (rewards) => giveRewards(rewards, "active");
const grantTask = (rewards) => giveRewards(rewards, "task");

// ---------- Box thưởng của ải: bảng chapter_box (KHÔNG suy bằng chapterId - 40000) ----------
// Mỗi ải có thể có nhiều rương cùng trọng số (Tranh Bá 2 hoặc 4 rương), và ải đặc biệt trỏ box khác
// hẳn: 55041 -> 40041 (Săn Bắt), 60001 -> 60011/60012 (Tranh Bá). Công thức cũ `chapterId - 40000`
// cho 15041/20001 — box không tồn tại nên 4 chế độ rơi 0 món (#63/#65/#66/#70).
const chapterBoxRows = {};
for (const r of CONFIG.chapter_box) (chapterBoxRows[r.chapter_id] = chapterBoxRows[r.chapter_id] || []).push(r);
function chapterBoxes(chapterId) {
  return chapterBoxRows[Number(chapterId)] || [];
}
// Rương cuối cùng của ải (tương đương chapterBoxId() của oracle_modes) — dùng cho chỗ chỉ nhận 1 rương.
function chapterBoxId(chapterId) {
  const rows = chapterBoxes(chapterId);
  return rows.length ? Number(rows[rows.length - 1].box_id) : null;
}
// Một rương ngẫu nhiên theo weight của ải (null khi ải không có rương trong config).
function drawChapterBox(chapterId) {
  const rows = chapterBoxes(chapterId);
  if (!rows.length) return null;
  const total = rows.reduce((a, r) => a + (Number(r.weight) || 0), 0);
  let roll = Math.random() * total;
  for (const r of rows) {
    if ((roll -= Number(r.weight) || 0) < 0) return Number(r.box_id);
  }
  return Number(rows[rows.length - 1].box_id);
}

// Nút "dùng 10" chỉ có ở rương item_type 12 (BagItemPopup.js:244; oracle.boxItemUseCount).
function boxItemUseCount(itemId) {
  const it = itemCfg[Number(itemId)];
  return it && Number(it.item_type) === 12 ? 10 : 1;
}

// Weighted draw from a box_drop pool.
const pools = {};
for (const r of CONFIG.box_drop) (pools[r.box_id] = pools[r.box_id] || []).push(r);
// T94/J129: bể 52003 (传说忍具宝箱 — merge_id của rương Nhẫn cụ huyền thoại 11030) thiếu 2 dòng trong
// ConfigData; người dùng xác nhận 11/11: type 13 item 130201 "Giày truyền thuyết" weight 100,
// type 13 item 160201 "Dây chuyền truyền thuyết" weight 100. Chỉ thêm 52003, KHÔNG sửa ConfigData.
pools[52003] = (pools[52003] || []).concat([
  { box_id: 52003, type: 13, item_id: 130201, amount: 1, weight: 100 },
  { box_id: 52003, type: 13, item_id: 160201, amount: 1, weight: 100 },
]);
// 11/11+15/11: rương Nhẫn cụ huyền thoại (52003) cũng ra đồ XANH DƯƠNG (quality 3), tỉ lệ xanh : tím
// GIỐNG rương cao cấp 52002 (người dùng yêu cầu 15/11); các dòng tím cũ của 52003 giữ nguyên (vẫn mở ra
// tím, mở 10 vẫn có thể được 6 món tím). Dòng xanh = dòng quality 3 của 52002, nhân hệ số để
// tổng_xanh/tổng_tím(52003) = tổng_xanh/tổng_tím(52002).
// 16/11: BỂ BẢO ĐẢM của rương huyền thoại = các dòng TÍM gốc của 52003 (chụp TRƯỚC khi thêm xanh), giống
// rương cao cấp 11020 có add_exp 52005 (toàn tím) cho lượt thứ 10 của "Mở 10". Item 11030 có add_exp 0 trong
// ConfigData (trước 15/11 rương toàn tím nên không cần) ⇒ thêm xanh mà quên bảo đảm = mở 10 có ~30% không tím.
// J446 (29/11): giày (type 4) + dây chuyền (type 6) có trong ninja_tool nhưng KHÔNG dòng box_drop nào cho
// bản xanh lá/xanh dương ⇒ không ai có phôi để nâng sao. Rương tiêu chuẩn 11010 (bể 52001 + bảo đảm 52004)
// thêm cùng trọng số với món cùng phẩm đã có: xanh lá 90 (= Băng đô/Kunai/Bộ đồ), xanh dương 10 (= Jonin).
// Shinobi v2 cũng thiếu xanh lá; bản xanh dương họ để ở rương riêng 11021→52007 (451/4510 mỗi món).
const BLUE_EXTRA_52003 = [130101, 160101];
(function addShoesNecklaceStandard() {
  const add = { 52001: [[130001, 90], [160001, 90], [130101, 10], [160101, 10]], 52004: [[130101, 10], [160101, 10]] };
  for (const box of Object.keys(add)) {
    const pool = (pools[box] = pools[box] || []);
    for (const [id, w] of add[box]) if (!pool.some((r) => r.item_id === id)) pool.push({ box_id: Number(box), type: 13, item_id: id, amount: 1, weight: w });
  }
})();
const GUARANTEE_BOX = { 52003: "g52003" };
pools.g52003 = (pools[52003] || []).map((r) => Object.assign({}, r, { box_id: "g52003" }));
(function addBlueTo52003() {
  const q = {};
  for (const r of CONFIG.ninja_tool || []) q[r.id] = Number(r.quality);
  const src = pools[52002] || [];
  const blue = src.filter((r) => q[r.item_id] === 3);
  const purple52002 = src.filter((r) => q[r.item_id] === 4).reduce((a, r) => a + (r.weight || 0), 0);
  const purple52003 = (pools[52003] || []).reduce((a, r) => a + (r.weight || 0), 0);
  if (!blue.length || !purple52002) return;
  const blue52002 = blue.reduce((a, r) => a + (r.weight || 0), 0);
  // J446 (29/11): 52002 không có giày/dây chuyền ⇒ bản xanh dương (130101/160101) chưa từng rơi ở rương
  // huyền thoại. Thêm 2 dòng trọng số = Băng đô Jonin (90); hệ số co lại để TỔNG phần xanh giữ nguyên
  // ⇒ tỉ lệ xanh:tím vẫn = 52002 (luật 15/11), tỉ lệ ra tím của rương không đổi.
  for (const id of BLUE_EXTRA_52003) if (q[id] === 3 && !blue.some((r) => r.item_id === id)) blue.push({ type: 13, item_id: id, amount: 1, weight: 90 });
  const k = (purple52003 / purple52002) * (blue52002 / blue.reduce((a, r) => a + (r.weight || 0), 0));
  pools[52003] = pools[52003].concat(blue.map((r) => ({ box_id: 52003, type: r.type, item_id: r.item_id, amount: r.amount || 1, weight: Math.max(1, Math.round((r.weight || 0) * k)) })));
})();
// J325 (19/11) → J447 (29/11): món tím tăng TỐC ĐỘ (Áo choàng Kage 120201, Giày truyền thuyết 130201) ra bằng
// NỬA món tím cùng hạng, đúng tỉ lệ Shinobi v2 / game gốc (52005/52008: băng đô·shuriken·dây chuyền 25, áo
// choàng·giày 13, cuộn 7). Người dùng 29/11 "hạ về chuẩn Shinobi" — J325 từng đặt áo choàng 25 ở cao cấp và
// 168 ở huyền thoại (lượt 10 thành 24%, cao nhất rương).
//  · 52002/52005: áo choàng = 13 (giá trị ConfigData gốc = Shinobi) ⇒ không ghi đè nữa.
//  · 52003/g52003: tốc độ = ½ Băng đô huyền thoại, rồi co giãn MỌI dòng tím để TỔNG tím giữ như trước
//    (tỉ lệ ra tím 12,3% bể chính, lượt 10 vẫn 100% tím; dòng xanh không đổi).
const SPEED_PURPLE = [120201, 130201];
const J325_CLOAK_52003 = 168; // trọng số áo choàng J325 ở 52003/g52003 — chỉ dùng để giữ tổng tím
(function halveSpeedPurple() {
  const q = {};
  for (const r of CONFIG.ninja_tool || []) q[r.id] = Number(r.quality);
  for (const id of [52003, "g52003"]) {
    const purple = (pools[id] || []).filter((r) => q[r.item_id] === 4);
    const ref = purple.find((r) => r.item_id === 100201);
    if (!ref) continue;
    // Tổng tím giữ như bản J325 đang chạy (áo choàng 168 ⇒ 688) ⇒ tỉ lệ ra tím không đổi.
    const cloak = purple.find((r) => r.item_id === 120201);
    const target = purple.reduce((a, r) => a + (r.weight || 0), 0) + (cloak ? J325_CLOAK_52003 - cloak.weight : 0);
    for (const r of purple) if (SPEED_PURPLE.includes(r.item_id)) r.weight = ref.weight / 2;
    const now = purple.reduce((a, r) => a + (r.weight || 0), 0);
    for (const r of purple) r.weight = Math.max(1, Math.round((r.weight * target) / now));
  }
})();
function drawFrom(boxId) {
  const pool = pools[boxId] || [];
  if (!pool.length) return null;
  const total = pool.reduce((a, r) => a + (r.weight || 0), 0) || pool.length;
  let roll = Math.random() * total;
  const row = pool.find((r) => (roll -= (r.weight || (total === pool.length ? 1 : 0))) < 0) || pool[pool.length - 1];
  return { type: row.type, item_id: row.item_id, amount: row.amount || 1 };
}

// Mọi dòng `box_drop` của một rương (thư thưởng hạng đấu trường trao cả rương, không rút ngẫu nhiên).
function boxDropRows(boxId) {
  return (pools[Number(boxId)] || []).map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount || 1 }));
}

const currency = { 1: "gold", 2: "stone", 10: "arena_point", 11: "ninja_point", 12: "group_point", 13: "dark_arena_point", 14: "cs_dark_arena_point", 15: "cs_group_point", 50: "sp" };
function charge(priceType, price) {
  const f = currency[priceType];
  if (!f || !price) return null;
  // The refusal names the currency the client pays with (T3q5: it used to answer "không đủ kim cương"
  // for arena/guild/shadow points and for stamina, with a code the client table has no row for).
  if (current.attr[f] < price) return E.money(priceType, price);
  current.attr[f] -= price;
  return null;
}

// Opponent (NPC) heroes for arena-style screens, independent of what the player owns.
const NPC_IDS = Object.keys(qualities).map(Number).sort((a, b) => a - b).slice(0, 30);
const npcHero = (id, lv) => newHero(id, lv, Math.max(...qualities[id]));
// NPC đấu trường (arena_ladder.js): ninja ở phẩm chỉ định (không vượt phẩm cao nhất ninja đó có), kỹ năng cấp 1.
const npcHeroQ = (id, lv, quality) => {
  const qs = qualities[id] || [1];
  const q = qs.includes(quality) ? quality : Math.min(Math.max(...qs), Math.max(Math.min(...qs), quality));
  return newHero(id, lv, q);
};

// Chiến lực của MỘT ninja = công thức client (Hero.getPower): hp*0.1 + atk*0.6 + def*0.3 + mp*0.6 +
// mp_def*0.3 + cri*25 + mp_cri*25 + tổng cấp kỹ năng*4. Dùng chung cho bảng xếp hạng đấu trường
// (handlers/zz_arena.js) và cứ điểm Cứ Điểm (handlers/zz_modes.js) — trước T4c hai chỗ ghi cứng 120000
// và 200000 cho tài khoản mới.
function heroPower(h) {
  if (!h) return 0;
  let skill = 0;
  for (let i = 1; i <= 12; i++) skill += Number(h["skill_" + i + "_lv"]) || 0;
  return Math.floor((h.hp || 0) * 0.1 + (h.atk || 0) * 0.6 + (h.def || 0) * 0.3 + (h.mp || 0) * 0.6
    + (h.mp_def || 0) * 0.3 + (h.cri || 0) * 25 + (h.mp_cri || 0) * 25 + skill * 4);
}

module.exports = {
  boxPools: pools,
  ADMIN, CONFIG, NPC_IDS, npcHero, npcHeroQ, heroQualities: qualities, heroPower, qualityUp, refreshStats, tfSelected,
  friendshipBonus, friendshipSignature, withFriendship, syncFriendship, beastBonus, guildBonus, skinBonus,
  awakeFlag, AWAKE_QUALITY, GV, NOW, heroCfg, itemCfg, currency,
  STARTER, starterLoadout,
  makeState, setState, getState, miscGet, dayCount, bumpDayCount, currentPlayerId, setPlayerId, guideStep, setGuideStep,
  registerOnline, releaseOnline, holdOnline, releaseHold, liveSockets, onlineState, onlineView, onlineStates, onlineCount, markPlayed, hasPlayed,
  get player() { return current.player; },
  get attr() { return current.attr; },
  get items() { return current.items; },
  get equips() { return current.equips; },
  get tools() { return current.tools; },
  get heroes() { return current.heroes; },
  get arena() { return current.arena; },
  get goods2Count() { return current.goods2Count; },
  get guide() { return current.guide; },
  get boxDraws() { return current.boxDraws; },
  set boxDraws(v) { current.boxDraws = v; },
  get misc() { return current.misc; },
  get mails() { return current.mails; },
  get server_id() { return current.server_id; },
  set server_id(v) { current.server_id = v; },
  push: (func_name, data) => current.push(func_name, data),
  takePushes: () => current.takePushes(),
  pushHero, addItem, addEquip, addTool, addHero, newHero, syncFrameIds, ownDynamic,
  secretsList, addSecret, secretById, pushSecret, pushSecretDelete, grantEquip, addTeamExp, addHeroExp, grant, grantActive, grantTask, giveRewards, drawFrom, GUARANTEE_BOX, charge, checkVipLevelUp, addVipExp,
  chapterBoxes, chapterBoxId, drawChapterBox, boxDropRows, boxItemUseCount, staminaNow,
  staminaBankClaim, staminaBankCfg, convertScrollToSecret, convertWheelEquipsToShards,
};
