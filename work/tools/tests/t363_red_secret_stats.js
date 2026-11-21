// J363: 13 bí kíp đỏ (equip 30601-30613 → skill 55001-55013) phải ra chuỗi chỉ số có số trong popup Scroll Exchange.
// Chạy: node work/tools/tests/t363_red_secret_stats.js  (vm, không cần mock). Công thức = Tactic.getTacticProperty của client.
const path = require("path");
const fs = require("fs");
const vm = require("vm");
const W = path.join(__dirname, "../..");
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails += 1; };
const CJK = /[㐀-鿿＀-￯]/;

const cd = JSON.parse(fs.readFileSync(path.join(W, "decoded/res_vn/res/ConfigData.json"), "utf8"));
const patch = JSON.parse(fs.readFileSync(path.join(W, "server/balance_patch.json"), "utf8"));
const lan = JSON.parse(fs.readFileSync(path.join(W, "decoded/res_vn/res/language/vn.json"), "utf8"));
const cfgSrc = fs.readFileSync(path.join(W, "client/src/baseConfig/ConfigSkill.js"), "utf8");
const consts = (cfgSrc.match(/^var SKILLEFFECT_\w+ *= *\d+;/gm) || []).join("\n");

const skill = {};
for (const s of cd.skill) {
  const m = Object.assign({}, s, (patch.skill || {})[String(s.id)] || {});
  m.getValByKey = (k) => m[k];
  skill[s.id] = m;
}
const equip = {};
for (const e of cd.equip) equip[e.id] = e;

const sb = { Config: { skill }, LANSTR: lan, cc: { Class: { extend: (o) => { const f = function () {}; Object.assign(f.prototype, o); return f; } } } };
vm.createContext(sb);
const tsrc = fs.readFileSync(path.join(W, "client/src/baseModel/Tactic.js"), "utf8");
const fns = (tsrc.match(/^Tactic\.(getTacticProperty|getPropertyName) = function[\s\S]*?\n\};/gm) || []).join("\n");
vm.runInContext(consts + "\nvar Tactic = {};\n" + fns + "\nthis.Tactic = Tactic;", sb);
const T = sb.Tactic;

let n = 0;
for (let id = 30601; id <= 30613; id++) {
  const eq = equip[id], sk = skill[eq.skill];
  const maxLv = sk.max_level;
  const s1 = T.getTacticProperty({ equipData: eq }, 1), sM = T.getTacticProperty({ equipData: eq }, maxLv);
  const ok = s1 && sM && /\d/.test(s1) && /\d/.test(sM) && !/\$\{|NaN|undefined/.test(s1 + sM) && !CJK.test(s1 + sM + sk.name + sk.intro2 + eq.name);
  check(!!ok && eq.skill === 55000 + (id - 30600), id + " " + eq.name + " (skill " + eq.skill + ") cấp1=[" + (s1 || "").replace(/\n/g, " ") + "] cấp" + maxLv + "=[" + (sM || "").replace(/\n/g, " ") + "]");
  // mỗi ${var_N} trong intro2 phải có var_N_effect > 0
  const vars = (sk.intro2.match(/\$\{var_(\d)\}/g) || []).map((x) => x.replace(/\D/g, ""));
  check(vars.length > 0 && vars.every((v) => sk["var_" + v + "_effect"] > 0), "  intro2 chỉ dùng var có effect: " + vars.join(","));
  n++;
}
check(n === 13, "đủ 13 bí kíp đỏ");
const ai = fs.readFileSync(path.join(W, "client/src/modules/active/ActiveItem.js"), "utf8");
check(/J363/.test(ai) && /Tactic\.getTacticProperty/.test(ai), "ActiveItem.js (màn đổi Scroll Exchange) gọi Tactic.getTacticProperty cho bí kíp");
console.log(fails ? "FAIL " + fails : "ALL PASS");
process.exit(fails ? 1 : 0);
