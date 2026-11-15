#!/usr/bin/env node
// So sánh số thật theo CẤP SKILL: GỐC (ConfigData) | TRƯỚC J247 (git 5d091bf8) | SAU (balance_patch.json hiện tại) | ẢNH.
// Công thức engine (BattleActionGenerater.js:921-935,1148-1156,1660-1666): val = base + (cấp-1)*inc;
//   effect 1 (vật lý) / 2 (chakra): type 0 ⇒ sát thương = CÔNG + val ; type 1 ⇒ sát thương = CÔNG × val.
// Quy về hệ số = sát thương / CÔNG với Killer Bee mẫu q14 lv60 (hero_quality 10170: atk 2127+6/lv, mp 1328+4/lv).
// Dùng: node compare_skill_levels.js [id ...] ; --fix in thêm cột ĐỀ XUẤT nếu có (không dùng).
const fs = require("fs"), path = require("path"), cp = require("child_process");
const W = path.resolve(__dirname, "../..");
const cfg = JSON.parse(fs.readFileSync(path.join(W, "decoded/res_vn/res/ConfigData.json"), "utf8"));
const now = JSON.parse(fs.readFileSync(path.join(W, "server/balance_patch.json"), "utf8"));
const old = JSON.parse(cp.execSync("git show 5d091bf8:work/server/balance_patch.json", { cwd: W, maxBuffer: 1 << 28 }).toString());
const LV0 = [1, 20, 40, 60, 80, 100]; // chỉ in cấp ≤ trần max_level của skill (server/skill_rules.js: cap = min(cấp ninja, max_level))
const equip = {}; for (const e of cfg.equip) equip[e.id] = e;
const heroOf = {}; for (const h of cfg.hero) for (let i = 1; i <= 12; i++) if (h["skill_id_" + i]) heroOf[h["skill_id_" + i]] = h.id;
function stats(hid, lv = 60, q = 14) { // như state.refreshStats (không bát môn)
  let r = null; for (const x of cfg.hero_quality) if (x.hero_id === hid && x.quality <= q && (!r || x.quality > r.quality)) r = x;
  if (!r) return { P: 2000, M: 1500, q: 0 };
  const n = lv - 1; let P = r.atk + n * r.atk_inc, M = r.mp + n * r.mp_inc;
  for (let e = 1; e <= 6; e++) { const eq = equip[r["equip_" + e]]; if (eq) { P += eq.atk || 0; M += eq.mp || 0; } }
  return { P, M, q: r.quality };
}
let P = 0, M = 0; // đặt theo hero của skill đang in
const IMG = { // số ảnh người dùng gửi: [var, hệ số/giá trị]
  30171: { 1: "1.8" }, 30172: { 1: "95", 2: "500" }, 30173: { 1: "1.6", 2: "-0.15" },
  30174: { 1: "3.0" }, 30175: { 1: "1.8", 2: "1.8", 3: "-0.6" } };
const EFF = { 1: "VL", 2: "CK", 5: "choáng", 7: "+công", 4: "+công CK", 8: "thủ VL", 9: "thủ CK", 11: "tốc", 20: "chakra", 12: "miễn VL", 39: "hất", 65: "choáng KG", 49: "kết liễu", 48: "kiếm", 58: "né", 59: "chí mạng", 61: "độc", 24: "miễn CK", 21: "hồi" };
const skills = {}; for (const r of cfg.skill) skills[r.id] = r;
const rowOf = (id, patch) => Object.assign({}, skills[id], (patch.skill || {})[id] || {});
const val = (r, k, L) => (Number(r["var_" + k + "_base"]) || 0) + (Number(r["var_" + k + "_inc"]) || 0) * (L - 1);
const fmt = (n) => (Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 1000) / 1000);
function cell(r, k, L) { // hệ số cho effect sát thương, ngược lại giá trị thô
  const e = Number(r["var_" + k + "_effect"]) || 0, t = Number(r["var_" + k + "_type"]) || 0, v = val(r, k, L);
  if (e === 1 || e === 2) { const A = e === 1 ? P : M; return t === 1 ? v : (A + v) / A; }
  return v;
}
const ids = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const capOf = (id) => +skills[id].max_level || 100;
const list = ids.length ? ids : [30171, 30172, 30173, 30174, 30175, 30481, 30482, 30483, 30484, 30485, 30341, 30342, 30343, 30344, 30345, 30072, 20072];
for (const id of list) {
  const g = rowOf(id, { skill: {} }), b = rowOf(id, old), a = rowOf(id, now);
  if (!heroOf[id]) heroOf[id] = Math.floor(id / 10) * 10 - 20000; const st = stats(heroOf[id]); P = st.P; M = st.M; const cap = capOf(id); const LV = LV0.filter((L) => L <= cap); if (LV[LV.length - 1] !== cap) LV.push(cap);
  console.log(`## ${id} ${(skills[id] || {}).name || ""}  (cấp: ${LV.join("/")}, trần ${cap}; mẫu hero ${heroOf[id]} q${st.q} lv60: công VL ${P} / CK ${M})`);
  for (let k = 1; k <= 3; k++) {
    const eg = +g["var_" + k + "_effect"] || 0, ea = +a["var_" + k + "_effect"] || 0;
    if (!eg && !ea) continue;
    const row = (r) => LV.map((L) => fmt(cell(r, k, L))).join(" ");
    const lab = (r) => `${EFF[+r["var_" + k + "_effect"]] || "e" + r["var_" + k + "_effect"]}/t${+r["var_" + k + "_type"] || 0}`;
    const mag = (r, L) => Math.abs(cell(r, k, L)), neu = !(+b["var_" + k + "_effect"]);
    const wk = neu ? "mới (TRƯỚC không có)" : LV.map((L) => (mag(a, L) < mag(b, L) - 1e-9 ? "YẾU" : mag(a, L) > mag(b, L) + 1e-9 ? "mạnh" : "=")).join(" ");
    console.log(` v${k} GỐC[${lab(g)}] ${row(g)}\n    TRƯỚC[${lab(b)}] ${row(b)}\n    SAU  [${lab(a)}] ${row(a)}   so TRƯỚC: ${wk}   ẢNH: ${(IMG[id] || {})[k] || "-"}`);
  }
  console.log(`   time g/t/s: ${g.time}+${g.time_inc}/${b.time}/${a.time}  lauch_num ${g.lauch_num}/${a.lauch_num}`);
}
