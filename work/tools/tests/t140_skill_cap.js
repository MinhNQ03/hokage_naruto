// T140 — bug: skill level vượt max_level của config (repro prod: hero 11060 skill_1_lv = 83, config
// skill 21061 max_level = 80).
//
// Luật (không tự chế): cột `max_level` của bảng `skill` (ConfigData) = trần của đúng kỹ năng đó; client
// đọc cùng cột ở SkillItem.js:181-183 và :243-250. Server: `skill_rules.cap` = min(trần theo cấp ninja,
// max_level) — dùng chung cho UpgradeSkill (zz_hero.js:23-24) và cho cấp KẾ THỪA khi thức tỉnh bậc 12..16
// (zz_hero.js:113-114: ô mới nhận cấp của ô del_skill, trước đây KHÔNG kẹp theo max_level của ô mới).
//
// Phép kiểm:
//  A. nâng kỹ năng tới trần ⇒ lần nâng kế bị từ chối (E.skillMax), cấp đứng yên ở trần. (Đã đúng trước
//     fix — đây là chốt chống hồi quy.)
//  B. kỹ năng cũ đang 83 (dữ liệu vượt trần) ⇒ lên bậc 13 (thức tỉnh, del 1 → new 6): ô mới KHÔNG được
//     nhận 83 mà kẹp về max_level 80. ĐỎ trên commit trước fix.
//
// Chạy: MOCK_PORT=53970 PGDATABASE=ninja_test node work/tools/tests/t140_skill_cap.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const hero = require(path.join(__dirname, "../../server/handlers/zz_hero"));
const box = require(path.join(__dirname, "../../server/handlers/z_box"));
const BEASTS = require(path.join(__dirname, "../../server/beast_store"));

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const errOf = (r) => (r && r.error) || null;

const HERO = 10020;  // Naruto — tài khoản mới mở được qua rương hướng dẫn (như t11)

function fresh() {
  S.setPlayerId(1);
  S.setState(S.makeState());
  S.attr.team_lv = 1;
  S.attr.vip_lv = 8;
  S.attr.stone = 10000;
  S.attr.gold = 999999999;
  S.attr.sp = 999;
  global.__player = S.attr;
  box.BuyBox([1, 1]);
  box.BuyBox([2, 1]);
  return S.getState();
}

(() => {
  // ---------- A. nâng tới trần, lần kế bị từ chối ----------
  fresh();
  const h = S.heroes[HERO];
  h.lv = 99;
  const sid1 = Number(S.heroCfg[HERO].skill_id_1);
  h.skill_1_lv = 79;
  hero.addSkillPoints(50);
  const up1 = hero.UpgradeSkill([HERO, sid1]);
  check(!errOf(up1) && h.skill_1_lv === 80, "A1 skill_1 79 → 80 (max_level 80) được: lv=" + h.skill_1_lv + " err=" + JSON.stringify(errOf(up1)));
  const up2 = hero.UpgradeSkill([HERO, sid1]);
  check(!!errOf(up2) && /cấp cao nhất/.test(errOf(up2).msg || ""), "A2 nâng tiếp bị từ chối (E.skillMax): " + JSON.stringify(errOf(up2)));
  check(h.skill_1_lv === 80, "A3 cấp đứng yên ở trần 80: lv=" + h.skill_1_lv);

  // ---------- B. thức tỉnh kế thừa cấp vượt trần ----------
  fresh();
  const b = S.heroes[HERO];
  b.lv = 99;
  b.quality = 12;                     // bậc 12: hero_quality_up.quality=12 ⇒ del_skill 1 → new_skill 6
  const q12 = S.CONFIG.hero_quality.find((r) => r.hero_id === HERO && r.quality === 12);
  const need = S.CONFIG.hero_quality_up.find((r) => Number(r.quality) === 12);
  b.skill_1_lv = 83;                  // dữ liệu vượt trần (repro)
  b.skill_6_lv = 0;
  for (let e = 1; e <= 6; e++) b["equip_" + e] = Number(q12["equip_" + e]);
  S.addItem(HERO + 10000, Number(need.need_soul));
  const list = BEASTS.beastsByHero[HERO] = [];
  for (let i = 0; i < Number(need.need_fruit); i++) {
    list.push({ beast_id: BEASTS.BEAST_IDS[i], hero_id: HERO, lv: i === Number(need.need_fruit) - 1 ? Number(need.fruit_level) : 1, exp: 0 });
  }
  String(need.need_item || "0").split(",").map(Number).filter(Boolean).forEach((id) => S.addEquip(id, 1));
  String(S.heroCfg[HERO].awake2_equip_ids || "").split(",").map(Number).filter(Boolean).forEach((id) => S.addEquip(id, 1));
  const r = hero.UpgradeQuality([HERO]);
  check(!errOf(r) && Number(b.quality) === 13, "B0 lên bậc 13 đủ điều kiện: quality=" + b.quality + " err=" + JSON.stringify(errOf(r)));
  check(Number(b.skill_6_lv) <= 80, "B1 ô thức tỉnh skill_6 không vượt max_level 80: skill_6_lv=" + b.skill_6_lv);
  check(Number(b.skill_6_lv) === 80, "B2 kẹp đúng về 80 (min(83, trần 80)): skill_6_lv=" + b.skill_6_lv);

  console.log("\n" + passes + " pass, " + fails + " fail");
  process.exit(fails ? 1 : 0);
})();
