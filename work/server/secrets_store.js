// Bí kíp (秘籍, `equip.type = 2`) — luật của 3 tab Học viện (Huấn luyện / Khảm / Ghép), dùng chung
// cho handlers/zzz_secrets.js và tools/tests/t15b_beast_secret.js. Nguồn: docs/game_spec/secret.md
// (viết từ client `modules/school/*`), KHÔNG có số nào tự chế:
//  · trần cấp: quality 6 → 20, còn lại 15 (`SchoolConst.getTacticMaxLevel`, `SchoolConst.js:14-18`).
//  · EXP mỗi cấp: `equip_level[lv][quality].exp` (`Config.initEquipLevel`, `Config.js:1012-1025`;
//    dòng cấp trần có exp = 0).
//  · EXP của một liệu = `forge_coin + liệu.exp + Σ_{i=1..liệu.lv-1} equip_level[i][quality].exp`
//    (`CompoundView.js:154-159`, nguyên văn `data[0] * (forge_coin + curExp + upgradeExp)`).
//  · ô khảm hợp lệ = `equip.skill_pos` (chuỗi "1/2/3/4/5") chứa pos (`Tactic.getTacticsByPos`,
//    `Tactic.js:86-89`); pos 1..6 = ô bí kíp, pos 101..106 = ô NGỌC (pos = skill_pos + 100).
const S = require("./state");

const equipCfg = {};
for (const r of S.CONFIG.equip) equipCfg[r.id] = r;

// equip_level[lv][quality].exp
const levelExpTable = {};
for (const r of S.CONFIG.equip_level || []) {
  const lv = Number(r.lv);
  if (!levelExpTable[lv]) levelExpTable[lv] = {};
  levelExpTable[lv][Number(r.quality)] = Number(r.exp) || 0;
}
function levelExp(lv, quality) {
  const row = levelExpTable[Number(lv)];
  return row ? Number(row[Number(quality)]) || 0 : 0;
}
// SchoolConst.getTacticMaxLevel
const maxLevel = (quality) => (Number(quality) === 6 ? 20 : 15);

// EXP mà một bí kíp làm liệu cho bí kíp đích (CompoundView.js:154-159).
function materialExp(rec) {
  const cfg = equipCfg[rec.equip_id] || {};
  const quality = Number(cfg.quality) || 1;
  let upgradeExp = 0;
  for (let i = 1; i < (Number(rec.lv) || 1); i += 1) upgradeExp += levelExp(i, quality);
  return (Number(cfg.forge_coin) || 0) + (Number(rec.exp) || 0) + upgradeExp;
}

// Cộng exp vào đích: lên cấp khi đủ `equip_level[lv][quality]`, dừng ở trần; exp tràn quá trần bị bỏ
// (client đẩy phần tràn vào `_virtual_exp_out` và vẽ "-/-" khi đã trần — `CompoundView.js:436,490-525`).
function addExp(rec, gain) {
  const cfg = equipCfg[rec.equip_id] || {};
  const quality = Number(cfg.quality) || 1;
  const top = maxLevel(quality);
  let lv = Math.min(Number(rec.lv) || 1, top);
  let exp = (Number(rec.exp) || 0) + (Number(gain) || 0);
  while (lv < top) {
    const need = levelExp(lv, quality);
    if (!need || exp < need) break;
    exp -= need;
    lv += 1;
  }
  if (lv >= top) { lv = top; exp = 0; }
  rec.lv = lv;
  rec.exp = exp;
  return rec;
}

// NGỌC (`equip.type = 3`) dùng CHUNG kho bản ghi với bí kíp: client đọc cả hai từ `gamePlayer.tactics`
// (`Tactic.getAllGems`/`getGemsByHeroId`, `Tactic.js:287-320`) và kho đó chỉ nạp bằng push `Secret` /
// reply `GetSecrets` — trang bị nằm trong túi (`Equip` push, `gamePlayer.equips`) KHÔNG hiện ở màn Ngọc
// (`PartnerGem.js:157-235`). Vì vậy server trao ngọc bằng BẢN GHI `secret`, không bằng túi trang bị.
const GEM_TYPE = 3;
const isGem = (equipId) => Number((equipCfg[equipId] || {}).type) === GEM_TYPE;
// `Tactic.gemPosStart = 100` (`Tactic.js:259`): ô ngọc = `equip.skill_pos + 100` (`PartnerGem.js:441`),
// tức pos 101..106 là 6 ô NGỌC của ninja (pos 1..6 là ô bí kíp).
const GEM_POS_START = 100;

// J170 — 3 loại ĐÁ MỚI ở ô 4/5/6 (Hổ Phách 404xx / Nguyệt Thạch 405xx / Tử Tinh 406xx). Nhận diện
// bằng `equip.skill_pos >= 4` (không hard-code id): bảng `equip` cũ chỉ có ngọc ô 1/2/3.
//  · `SLOT456_OPEN_LV` — cấp ĐỘI mở ô, mặc định của tunable `gems.slot456_open_lv`.
//  · `GEM_CAP` — trần TỔNG tỉ lệ cộng từ ĐÁ (kỹ năng không bị cắt), mặc định của `gems.cap_*`.
//  · `NEW_ENABLED` — 0: server COI NHƯ CHƯA CÓ 3 loại đá (không trao, không trả trong GetSecrets,
//    không gửi `gem_4..6`), để máy chưa cập nhật nóng (thiếu `Config.equip[404xx]`) không TypeError.
const NEW_GEM_SLOTS = [4, 5, 6];
const SLOT456_OPEN_LV = 90;
const GEM_CAP = { crit: 0.4, dodge: 0.4, vampire: 0.3 };
const NEW_ENABLED = 0;
const gemSlotOf = (equipId) => Number((equipCfg[equipId] || {}).skill_pos) || 0;
const isNewGem = (equipId) => isGem(equipId) && NEW_GEM_SLOTS.includes(gemSlotOf(equipId));
// Trần theo hiệu ứng: 59/60 = bạo kích, 58 = né tránh, 32 = hút máu. null = không có trần.
const CAP_BY_EFFECT = { 59: "crit", 60: "crit", 58: "dodge", 32: "vampire" };

// Ô khảm `pos` có nằm trong `equip.skill_pos` của bí kíp/ngọc này không.
function canWear(equipId, pos) {
  const cfg = equipCfg[equipId] || {};
  return String(cfg.skill_pos || "").split("/").map(Number).includes(Number(pos));
}
// Bí kíp "cuộn EXP" 30104-30107 không được KHẢM (InlayView.js:133-139 loại cả 4; CompoundView.js:61,389
// cũng loại cả 4 khỏi danh sách bí kíp ĐÍCH). 30105 "Bí Kíp Ninja" vẫn LÀM LIỆU được: dòng
// `CompoundView.js:652` chỉ nằm trong refreshInventoryMaterials (chọn đích), không phải getAssistTactic
// (danh sách liệu) — config 30105 có `forge_coin 1000` nên nó cho exp như mọi cuộn khác.
const EXP_SCROLL_IDS = [30104, 30105, 30106, 30107];
const TARGET_LOCKED = 30105; // CompoundView.js:61,197,389,652: "Bí Kíp Ninja" không làm bí kíp ĐÍCH

// J78 (#154) — GM BỚT bí kíp của một `equip_id`: chọn đúng bản ghi nào được xoá.
// Luật (chủ game): chỉ xoá bản Lv1 hoặc bản CHƯA KHẢM (`pos = 0`, `hero_id = 0`), ưu tiên lv thấp;
// không đủ số lượng thì TỪ CHỐI cả lệnh và báo còn bao nhiêu. Bản đang khảm (`status = 1` /
// `hero_id` / `pos` khác 0) KHÔNG bao giờ bị xoá — xoá đi thì ô bí kíp của ninja trỏ vào bản ghi mất.
// `list` là `S.secretsList()` (bản ghi thật, mỗi bản một dòng). Trả { ids, available, short }.
function removable(list, equipId, want) {
  const id = Number(equipId);
  const n = Math.max(0, Number(want) || 0);
  const pool = (list || []).filter((r) => Number(r.equip_id) === id
    && !Number(r.pos) && !Number(r.hero_id) && Number(r.status) !== 1);
  // Cùng lv thì lấy bản ghi cũ trước (id nhỏ) — kết quả tất định, kiểm lại được.
  pool.sort((a, b) => (Number(a.lv) || 1) - (Number(b.lv) || 1) || Number(a.id) - Number(b.id));
  const ids = pool.slice(0, n).map((r) => Number(r.id));
  return { ids, available: pool.length, short: ids.length < n };
}

module.exports = { equipCfg, levelExp, maxLevel, materialExp, addExp, canWear, EXP_SCROLL_IDS, TARGET_LOCKED, removable, GEM_TYPE, GEM_POS_START, isGem, NEW_GEM_SLOTS, SLOT456_OPEN_LV, GEM_CAP, NEW_ENABLED, CAP_BY_EFFECT, gemSlotOf, isNewGem };
