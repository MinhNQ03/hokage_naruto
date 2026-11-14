// hero_snapshot.js — ẢNH CHỤP ĐẦY ĐỦ một ninja để gửi làm ĐỐI THỦ (Đấu trường / Lôi Đài / Liên server).
//
// VÌ SAO CẦN: client dựng ninja đối thủ bằng `new Hero(Config.hero[hero_id])` rồi `initUpdate(rec)`
// (PkTeamSet.js:530-545 `parseFoeHeros`, PkVo.js:82-88 `updateDefHeros`) — `initUpdate` đọc THẲNG các
// trường chỉ số + trang bị + kỹ năng + bí kíp trong bản ghi (Hero.js:137-146). Bản ghi chỉ có
// {hero_id, lv, quality} ⇒ client dựng ninja 0 chỉ số (và trận báo ERROR_REPLAYDATA). Vì vậy server phải
// gửi NGUYÊN bản ghi ninja + các trường dẫn xuất dưới đây.
//
// TRƯỜNG CLIENT CẦN (đọc từ client, không đoán):
//  · Chỉ số: `hp`→maxhp, `atk`→physicDmg, `def`→physicDef, `mp`→magicDmg, `mp_def`→magicDef,
//    `cri`→physicCirt, `mp_cri`→magicCirt, `lv`→level, `exp`, `quality`, `bagate_level`
//    (Hero.js:756-899 `updateQuality`).
//  · `has_awake` — phải có TRƯỚC initSkill, nếu không mất skill thức tỉnh (Hero.js:137-146).
//  · Trang bị: `equip_1..6` → `_equips` (Hero.js:632-647 `addEquip`); chỉ số trang bị ĐÃ nằm trong
//    hp/atk/def… do state.js `refreshStats` cộng sẵn (state.js:61-76).
//  · Kỹ năng: `skill_1..12_lv` (Hero.js:241-270 `initSkill` + `initMaxSkills` lấy max(skill_i, skill_i+5)).
//  · Bí kíp/ngọc: `secret_1..6_id` (id TRANG BỊ `equip.type` 2 — bí kíp) + `secret_1..6_lv`
//    (Hero.js:153-166 `initTactics`, Hero.resolveTacticSkillConfig). NGỌC (`equip.type` 3) nằm ở ô
//    pos 101..106 nên gửi ở trường riêng `gem_1..6_id`/`gem_1..6_lv` (`wornGems`) — không lẫn 6 ô bí kíp.
//  · Nhẫn cụ: `ninja_tool_1..6` (Hero.js:612-627 `updateNinjaTool`).
//  · `sel_tf_skill` — kỹ năng thiên phú đang chọn (Hero.js:471-506 `initTFSkill`).
//
// CHIẾN LỰC = ĐÚNG công thức client `Hero.getPower` (Hero.js:668-713), KHÔNG phải công thức rút gọn
// trước đây (state.js `heroPower` chỉ tính chỉ số gốc + tổng cấp 12 ô kỹ năng):
//   hp*0.1 + atk*0.6 + def*0.3 + mp*0.6 + mp_def*0.3 + cri*25 + mp_cri*25 + Σ cấp kỹ năng*4
//   + Σ bí kíp `equip_level[lv][quality].fight_value` (Hero.js:683-696)
//   + Σ nhẫn cụ `ninja_tool.fight_value` (Hero.js:699-707)
//   + phần chỉ số ngọc cộng thêm `Hero.getGemStatPower` (Hero.js:1116-1141).
const S = require("./state");
const TUNE = require("./tunables");
const C = S.CONFIG;

const skillCfg = {};
for (const r of C.skill || []) skillCfg[Number(r.id)] = r;
const heroCfgT = {};
for (const r of C.hero || []) heroCfgT[Number(r.id)] = r;
const equipCfg = {};
const gemSkill = {}; // skill id của trang bị type 3 (ngọc) — Hero.getGemStatPower
for (const r of C.equip || []) {
  equipCfg[Number(r.id)] = r;
  if (Number(r.type) === 3) gemSkill[Number(r.skill)] = true;
}
const toolCfg = {};
for (const r of C.ninja_tool || []) toolCfg[Number(r.id)] = r;
// equip_level[lv][quality] (client Config.initEquipLevel; cùng cách state.js/secrets_store.js dựng).
const equipLevel = {};
for (const r of C.equip_level || []) {
  const lv = Number(r.lv), q = Number(r.quality);
  (equipLevel[lv] = equipLevel[lv] || {})[q] = Number(r.fight_value) || 0;
}
const qualityUpRows = C.hero_quality_up || [];
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Bí kíp/ngọc: id ô khảm là id TRANG BỊ, quy ra skill config như Hero.resolveTacticSkillConfig.
function tacticCfg(id) {
  const eq = equipCfg[Number(id)];
  const sid = eq && (Number(eq.type) === 2 || Number(eq.type) === 3) ? Number(eq.skill) : Number(id);
  return skillCfg[sid] || null;
}

// Tổng cấp kỹ năng tính chiến lực: `Hero.getAllSKillLevel` (Hero.js:718-731) chỉ cộng kỹ năng đã mở
// (`status == 0`) và có `config.quality != 0`; ô nào bị `hero_quality_up.del_skill` thay thì lấy cấp của
// kỹ năng MỚI (Hero.js:446-469 `initReplaceSkill`); kỹ năng thiên phú 11/12 chọn theo `sel_tf_skill`
// (Hero.js:471-506). Kỹ năng chưa mở (lv 0) KHÔNG cộng.
function skillLevelSum(rec) {
  const hero = heroCfgT[num(rec.hero_id)] || {};
  const quality = num(rec.quality) || 1;
  const slot = {}; // ô 1..5 -> {sid, lv}
  for (let i = 1; i <= 5; i += 1) {
    const sid = num(hero["skill_id_" + i]);
    if (!skillCfg[sid]) continue;
    const lv = Math.max(num(rec["skill_" + i + "_lv"]), num(rec["skill_" + (i + 5) + "_lv"]));
    if (lv > 0) slot[i] = { sid, lv };
  }
  for (const row of qualityUpRows) {
    if (Number(row.is_open) !== 1 || !Number(row.del_skill) || !(Number(row.quality) < quality)) continue;
    const ns = Number(row.new_skill);
    const sid = num(hero["skill_id_" + ns]);
    const lv = num(rec["skill_" + ns + "_lv"]);
    if (!lv || !sid || !skillCfg[sid]) continue;
    slot[Number(row.del_skill)] = { sid, lv };
  }
  const list = Object.values(slot);
  const sid11 = num(hero.skill_id_11);
  if (sid11) {
    // initTFSkill: `skill_11` khi sel == skill_id_11, ngược lại `skill_12` (kể cả khi chưa chọn).
    const use11 = num(rec.sel_tf_skill) === sid11;
    const sid = use11 ? sid11 : num(hero.skill_id_12);
    const lv = num(rec[use11 ? "skill_11_lv" : "skill_12_lv"]);
    if (skillCfg[sid] && lv > 0) list.push({ sid, lv });
  }
  let sum = 0;
  for (const s of list) if (Number(skillCfg[s.sid].quality) !== 0) sum += s.lv;
  return sum;
}

// Các ô bí kíp đang khảm = các trường client đọc trong `initTactics`.
function wornSecrets(secrets, heroId) {
  const out = [];
  for (const r of secrets || []) {
    const pos = Number(r.pos);
    if (Number(r.status) !== 1 || Number(r.hero_id) !== Number(heroId)) continue;
    if (!(pos >= 1 && pos <= 6)) continue; // pos 101..106 = ô NGỌC, xem wornGems
    out.push({ pos, id: Number(r.equip_id), lv: Number(r.lv) || 1 });
  }
  return out;
}

// Ô NGỌC đang khảm: pos 101..106 (`Tactic.gemPosStart = 100`, `Tactic.js:259`; client gửi
// `skill_pos + 100` ở `PartnerGem.js:441`). Client chỉ có 6 trường `secret_1..6_*` cho BÍ KÍP
// (`Hero.initTactics`, Hero.js:153-166) nên ảnh chụp đối thủ mang ô ngọc ở trường riêng
// `gem_1..6_id`/`gem_1..6_lv` — client bỏ qua trường lạ, chiến lực vẫn do `fight_value` server tính
// (cùng cách `hero_snapshot` đã gửi các trường dẫn xuất khác).
function wornGems(secrets, heroId) {
  const out = [];
  // J170: `gems.new_enabled = 0` ⇒ KHÔNG gửi `gem_4..6` (máy chưa cập nhật nóng thiếu config đá mới ⇒
  // `Hero.resolveTacticSkillConfig` trả null, client bỏ qua; vẫn không gửi để khỏi lệch chiến lực).
  const showNew = !!TUNE.get("gems.new_enabled");
  for (const r of secrets || []) {
    const pos = Number(r.pos);
    if (Number(r.status) !== 1 || Number(r.hero_id) !== Number(heroId)) continue;
    if (!(pos > 100 && pos <= 106)) continue;
    const slot = pos - 100;
    if (slot >= 4 && !showNew) continue;
    out.push({ slot, id: Number(r.equip_id), lv: Number(r.lv) || 1 });
  }
  return out;
}

const STAT_FIELD = { 3: "maxhp", 4: "magicDmg", 7: "physicDmg", 8: "physicDef", 9: "magicDef" };
// J170: 59/60 = bạo kích, cộng dồn tỉ lệ (không nhân) và có TRẦN tổng cộng từ ĐÁ. Khớp client
// `Hero.getGemStatPower`; trần mặc định = `gems.cap_crit`.
const RATE_FIELD = { 59: "physicCirt", 60: "magicCirt" };
const STAT_WEIGHT = { maxhp: 0.1, magicDmg: 0.6, physicDmg: 0.6, physicDef: 0.3, magicDef: 0.3, physicCirt: 25, magicCirt: 25 };
// Hero.getGemStatPower: phần chỉ số ngọc cộng thêm (chỉ tính CHÊNH LỆCH so với sheet gốc).
function gemStatPower(sheet, tactics, heroId) {
  const values = {};
  for (const k of Object.keys(STAT_WEIGHT)) values[k] = num(sheet[k]);
  let critGain = { physicCirt: 0, magicCirt: 0 };
  for (const t of tactics) {
    const cfg = t.cfg;
    if (!cfg || !gemSkill[Number(cfg.id)]) continue;
    for (let j = 1; j <= 3; j += 1) {
      const p = "var_" + j + "_";
      const effect = num(cfg[p + "effect"]);
      const amount = num(cfg[p + "base"]) + (t.lv - 1) * num(cfg[p + "inc"]);
      if (RATE_FIELD[effect]) { critGain[RATE_FIELD[effect]] += amount; continue; }
      const field = STAT_FIELD[effect];
      if (!field || (field === "maxhp" && heroId === 15281)) continue;
      if (num(cfg[p + "type"]) === 0) values[field] += amount;
      else values[field] *= 1 + amount;
    }
  }
  if (critGain.physicCirt || critGain.magicCirt) {
    const cap = Number(TUNE.get("gems.cap_crit"));
    for (const field of Object.keys(critGain)) values[field] += Math.min(critGain[field], cap);
  }
  let power = 0;
  for (const k of Object.keys(STAT_WEIGHT)) power += (values[k] - num(sheet[k])) * STAT_WEIGHT[k];
  return power;
}

// CHIẾN LỰC một ninja theo đúng công thức client (xem đầu file).
function power(rec) {
  if (!rec) return 0;
  const sheet = {
    maxhp: num(rec.hp), physicDmg: num(rec.atk), physicDef: num(rec.def), magicDmg: num(rec.mp),
    magicDef: num(rec.mp_def), physicCirt: num(rec.cri), magicCirt: num(rec.mp_cri),
  };
  let p = sheet.maxhp * 0.1 + sheet.physicDmg * 0.6 + sheet.physicDef * 0.3
    + sheet.magicDmg * 0.6 + sheet.magicDef * 0.3 + sheet.physicCirt * 25 + sheet.magicCirt * 25
    + skillLevelSum(rec) * 4;
  const tactics = [];
  for (let i = 1; i <= 6; i += 1) {
    const id = num(rec["secret_" + i + "_id"]);
    if (!id) continue;
    const cfg = tacticCfg(id);
    if (!cfg) continue;
    const lv = num(rec["secret_" + i + "_lv"]) || 1;
    tactics.push({ cfg, lv });
    const row = equipLevel[lv];
    const val = row ? row[num(cfg.quality)] : undefined;
    if (val !== undefined) p += val; // Hero.js:683-696
  }
  for (let i = 1; i <= 6; i += 1) {
    const tool = toolCfg[num(rec["ninja_tool_" + i])];
    if (tool) p += num(tool.fight_value); // Hero.js:699-707
  }
  // Ô NGỌC (pos 101..106, trường `gem_1..6_*` do `snapshot` đặt): client cộng CẢ HAI phần —
  // `equip_level[lv][quality].fight_value` của ngọc (vòng lặp `_tacticSkills` ở `Hero.getPower`
  // Hero.js:676-696 không loại ngọc) VÀ `Hero.getGemStatPower` (Hero.js:1116-1141).
  for (let i = 1; i <= 6; i += 1) {
    const id = num(rec["gem_" + i + "_id"]);
    if (!id) continue;
    const cfg = tacticCfg(id);
    if (!cfg) continue;
    const lv = num(rec["gem_" + i + "_lv"]) || 1;
    tactics.push({ cfg, lv });
    const row = equipLevel[lv];
    const val = row ? row[num(cfg.quality)] : undefined;
    if (val !== undefined) p += val;
  }
  p += gemStatPower(sheet, tactics, num(rec.hero_id)); // Hero.js:1116-1141
  return Math.floor(p);
}

// ẢNH CHỤP một ninja: giữ NGUYÊN bản ghi + các trường client cần + `fight_value`.
// `secrets` = danh sách bí kíp/ngọc của CHỦ nhân vật (misc.secrets) — chỉ áp cho đúng ninja đang khảm.
function snapshot(rec, secrets) {
  if (!rec) return null;
  const out = Object.assign({}, rec);
  out.has_awake = S.awakeFlag(out.quality);
  // T60: client nhận ninja của MÌNH qua GetHeros/Hero đã đi qua S.tfSelected (thiên phú đang chọn); state lưu có thể chưa có
  // `sel_tf_skill` ⇒ engine server (initTFSkill) chọn ô 12 còn client chọn ô 11 ⇒ kỹ năng thiên phú KHÁC (a:sk lệch ở probe).
  S.tfSelected(out);
  // Thẻ đội thủ cũ đã mang gem_*: khi có kho sống thì dựng lại để không giữ đá vừa gỡ.
  for (let i = 1; i <= 6; i += 1) {
    if (secrets != null || (i >= 4 && !out.new_gems_enabled)) {
      delete out["gem_" + i + "_id"];
      delete out["gem_" + i + "_lv"];
    }
  }
  for (const s of wornSecrets(secrets, out.hero_id)) {
    out["secret_" + s.pos + "_id"] = s.id;
    out["secret_" + s.pos + "_lv"] = s.lv;
  }
  for (const g of wornGems(secrets, out.hero_id)) {
    out["gem_" + g.slot + "_id"] = g.id;
    out["gem_" + g.slot + "_lv"] = g.lv;
  }
  out.fight_value = power(out);
  return out;
}

// `owner` = state của CHỦ ninja (chỉ truyền khi `recs` lấy từ state sống). Bản ghi đã là ảnh chụp lưu
// sẵn (thẻ đội thủ) KHÔNG truyền owner — duyên đã cộng lúc lưu thẻ, cộng lại là hai lần. NPC: không owner.
const snapshotTeam = (recs, secrets, owner) => (recs || []).map((h) => snapshot(owner ? S.withFriendship(h, owner) : h, secrets)).filter(Boolean);
// Bản ghi đã là snapshot thì dùng `fight_value` sẵn có; bản ghi cũ (thẻ lưu trước bản sửa) thì tính lại.
const heroPower = (h) => (h ? (h.fight_value !== undefined ? num(h.fight_value) : power(h)) : 0);
const totalPower = (recs) => (recs || []).reduce((sum, h) => sum + heroPower(h), 0);

// ĐỘI THỦ của một nhân vật BẤT KỲ (đối thủ người thật):
//  · ONLINE  → state đang chạy của chính họ (`S.onlineState`), bí kíp đọc từ `misc.secrets`.
//  · OFFLINE → thẻ đội thủ đã lưu trong Postgres (bảng server_state, khoá `arena` —
//    arena_ladder.saveCard; nạp lúc Login, xem đầu arena_ladder.js). Thẻ do `saveMyCard` ghi bằng
//    snapshot nên đã có sẵn đủ trường + bí kíp.
// Trả null khi không có dữ liệu thật (không bịa đội hình).
function team(pid) {
  const LADDER = require("./arena_ladder"); // lazy: arena_ladder dùng power() ở trên (tránh vòng lặp)
  const id = Number(pid);
  // T64: LUÔN đọc thẻ đội thủ đã lưu (online hay offline): thẻ được ghi lại mỗi khi state đổi + lúc thoát (index.js cardsAndMines).
  let card = LADDER.cardOf(id);
  if (!card) {
    // Chưa có thẻ nhưng người đó đang online (state trong bộ nhớ): dựng thẻ từ state bằng CHÍNH hàm lưu thẻ (một đường), rồi đọc lại.
    const st = S.onlineState(id);
    if (st) { try { require("./handlers/zz_arena").saveMyCard(st); } catch (e) { /* không dựng được ⇒ null */ } card = LADDER.cardOf(id); }
  }
  if (!card) return null;
  return {
    name: String(card.player_name || ""), lv: Number(card.player_lv) || 1,
    icon: Number(card.icon) || 10010, server_id: Number(card.server_id) || 1,
    win_count: Number(card.win_count) || 0, recs: snapshotTeam(card.def_recs, null), card,
  };
}

// T60: đội thủ NHƯ CLIENT DỰNG. Client dựng đội thủ bằng `parseFoeHeros` (PkTeamSet.js:536-555: Hero.initUpdate) chỉ đọc
// 6 ô bí kíp `secret_1..6_*` — KHÔNG đọc ô ngọc (`gem_*`; ngọc chỉ có ở ninja của chính người chơi, Player.updatePlayerHeroTactics).
// Mô phỏng nền phải dùng ĐÚNG đội client đã đánh, nếu không server thấy thủ mạnh hơn (có ngọc) ⇒ "lệch client=1 server=0".
function clientFoe(recs) {
  return (recs || []).map((r) => {
    const o = Object.assign({}, r);
    for (let i = 1; i <= 6; i += 1) { delete o["gem_" + i + "_id"]; delete o["gem_" + i + "_lv"]; }
    return o;
  });
}

module.exports = {
  clientFoe, power, heroPower, snapshot, snapshotTeam, totalPower, team, skillLevelSum, tacticCfg,
};
