'use strict';
// J170 — sinh 30 dòng `equip` + 30 dòng `skill` cho 3 loại đá mới vào balance_patch.json `rows_add`.
// Nguồn mẫu: 3 loại đá cũ 40101-40310 (equip type 3, skill 60x01) trong ConfigData.json — cùng khung
// trường, cùng mốc phẩm/chí phí ghép; chỉ đổi tên, ô (skill_pos) và hiệu ứng.
// Chạy: node work/tools/balance/gen_gems_j170.js   (ghi đè rows_add.equip / rows_add.skill)
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");
const PATCH = path.join(ROOT, "server/balance_patch.json");

// [skill_pos, id gốc, tên, hiệu ứng 1, hiệu ứng 2, giá trị % theo cấp, mô tả]
const GEMS = [
  { pos: 4, base: 40400, name: "Hổ Phách", e1: 60, e2: 59, vals: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15],
    text: "Bạo kích vật lý +${v}%, bạo kích ninjutsu +${v}%", intro2: "Tăng bạo kích vật lý và bạo kích ninjutsu." },
  { pos: 5, base: 40500, name: "Nguyệt Thạch", e1: 58, e2: 0, vals: [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12],
    text: "Né tránh +${v}%", intro2: "Tăng tỉ lệ né tránh đòn đánh." },
  { pos: 6, base: 40600, name: "Tử Tinh", e1: 32, e2: 0, vals: [1, 2, 3, 4, 5, 6, 7, 8, 10, 12],
    text: "Hút máu +${v}%", intro2: "Đòn đánh hút máu hồi lại một phần sát thương." },
];
// Mốc phẩm + phí ghép chép từ đá cũ (40101-40110): phẩm 1,2,2,3,3,4,4,5,5,5;
// vàng 10k,20k,30k,50k,100k,200k,300k, rồi lv8→9 = 30 Mật Quyển (10040), lv9→10 = 100 Chìa khóa vàng (10430).
const QUALITY = [1, 2, 2, 3, 3, 4, 4, 5, 5, 5];
const COIN = [10000, 20000, 30000, 50000, 100000, 200000, 300000, 0, 0, 0];
const MAT = { 8: [10040, 30], 9: [10430, 100] };

const num = (x) => (Math.round(Number(x) * 10000) / 10000);
const pct = (x) => String(x).replace(".", ",");

function equipRow(g, i) {
  const id = g.base + i + 1;
  const last = i === 9;
  const mat = MAT[i + 1] || [0, 0];
  return {
    img_id: String(id), mp_cri: 0, intro: g.text.split("${v}").join(pct(g.vals[i])) + ", ô " + g.pos,
    offer_pc: 0, skill: 60000 + g.pos * 100 + i + 1, quality: QUALITY[i], forge_coin: COIN[i],
    forge_id: last ? 0 : id + 1, id, type: 3, forge_item_amount: mat[1], drop_chapters: "0",
    hp: 0, mp_def: 0, forge_item_id: mat[0], skill_pos: String(g.pos), forge_amount: last ? 0 : 4,
    name: g.name + " lv" + (i + 1), level: 1, atk: 0, mp: 0, cri: 0, def: 0,
  };
}

function skillRow(g, i) {
  const id = 60000 + g.pos * 100 + i + 1;
  const v = num(g.vals[i] / 100);
  const e2 = g.e2 > 0;
  return {
    var_1_effect: g.e1, var_1_base: v, var_1_inc: 0,
    var_1_rat: g.e1 === 58 ? v : 1, // SHANBI đọc `var_1_rat` (BattleUnit.js:1520-1526), bảng chỉ số đọc base
    var_1_rat_inc: 0, var_1_up: 1.2, var_1_type: 1,
    var_2_effect: e2 ? g.e2 : 0, var_2_base: e2 ? v : 0, var_2_inc: 0,
    var_2_rat: e2 ? 1 : 0, var_2_rat_inc: 0, var_2_up: e2 ? 1.2 : 0, var_2_type: e2 ? 1 : 0,
    var_3_effect: 0, var_3_base: 0, var_3_inc: 0, var_3_rat: 0, var_3_rat_inc: 0, var_3_up: 0, var_3_type: 0,
    dam_times: 0, img_id: "0", Nextid1: 0, Nextid2: 0, Nextid3: 0, intro: "", intro2: g.intro2,
    intro3: "", quality: QUALITY[i], id, category: 0, power_var: 0, power_type: 0, start_rnd: 0,
    priority: 0, muti_target_time: 0, type: 1, cd_rnd: 0,
    max_level: 1, hit_recover_time: 0, init_skp: 1, mutidam_time: "0", t_img_id1: 0, t_img_id2: 0,
    t_img_id3: 0, target_point: 0, target_range: 0, dam_time: 0, lauch_num: 0, arng: 13, time_inc: 0,
    time: 0, max_time: 0, name: g.name + " lv" + (i + 1),
  };
}

function clean(o) {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}

const patch = JSON.parse(fs.readFileSync(PATCH, "utf8"));
patch.rows_add = patch.rows_add || {};
patch.rows_add.equip = [];
patch.rows_add.skill = [];
for (const g of GEMS) {
  for (let i = 0; i < 10; i += 1) {
    patch.rows_add.equip.push(clean(equipRow(g, i)));
    patch.rows_add.skill.push(clean(skillRow(g, i)));
  }
}
patch.version = Number(patch.version || 0) || 1;
const NOTE = "J170: 3 loại đá mới ô 4/5/6 (Hổ Phách 40401-40410, Nguyệt Thạch 40501-40510, Tử Tinh 40601-40610).";
patch.note = (patch.note || "").includes(NOTE) ? patch.note : ((patch.note ? patch.note + " " : "") + NOTE);
fs.writeFileSync(PATCH, JSON.stringify(patch, null, 2) + "\n");
console.log("[gen_gems_j170] equip +" + patch.rows_add.equip.length + ", skill +" + patch.rows_add.skill.length)
