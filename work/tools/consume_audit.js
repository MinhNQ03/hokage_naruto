// consume_audit.js (T262) — "dùng rồi KHÔNG MẤT / nhận miễn phí": fuzz mọi lệnh có case trong delta_audit.js.
// Với mỗi CASE (params hợp lệ, setup sẵn) và mỗi biến thể params, đo delta state (snap/diff của delta_audit):
//   (a) gốc: lệnh thành công mà KHÔNG trừ gì (không khoá nào giảm) và cộng gì đó ⇒ "free" (chỉ để liệt kê, có thể hợp lệ: thưởng).
//   (b) gọi lặp lần 2 cùng gói: lần 2 vẫn cộng mà không trừ gì, trong khi lần 1 có trừ/hoặc thưởng 1 lần ⇒ "repeat".
//   (c) biến thể params (âm/0/NaN/chuỗi/1e15/số lẻ/mảng rỗng/id lạ): chỉ được lỗi hoặc đổi KHÔNG lợi hơn gốc;
//       cộng thêm mà không trừ (trong khi gốc có trừ) ⇒ "mutant".
//   (d) lệnh async (chạy song song được) liệt kê riêng: handler còn lại chạy đồng bộ một luồng nên không nhân đôi.
// Chạy: node work/tools/consume_audit.js [--verbose]    exit 1 nếu có FAIL (mutant/repeat sai).
process.env.DELTA_AUDIT_EXPORT = "1";
const path = require("path");
const A = require(path.join(__dirname, "delta_audit.js"));
const { CASES, snap, restore, diff, handlers } = A;
const VERBOSE = process.argv.includes("--verbose");
const isErr = (r) => !!(r && (r.error || r.err_code));
const neg = (d) => Object.keys(d).filter((k) => d[k] < 0 && !k.startsWith("_"));
const pos = (d) => Object.keys(d).filter((k) => d[k] > 0 && !k.startsWith("_"));
const BAD = [-1, 0, NaN, "abc", 1e15, -1e15, 0.5, "1e3", null, [], "-5"];
function variants(p) {
  const out = [];
  const walk = (node, pathArr) => {
    if (Array.isArray(node)) node.forEach((v, i) => walk(v, pathArr.concat(i)));
    else if (typeof node === "number" || typeof node === "string") for (const b of BAD) out.push({ at: pathArr, val: b });
  };
  walk(p, []);
  return out;
}
const setAt = (p, at, val) => {
  const c = JSON.parse(JSON.stringify(p));
  if (!at.length) return val;
  let n = c; for (let i = 0; i < at.length - 1; i++) n = n[at[i]];
  n[at[at.length - 1]] = val; return c;
};
const run = (c, pm) => { let r, t = null; try { r = handlers[c.cmd](pm); } catch (e) { t = String(e && e.message || e); } return { r, t, err: !!t || isErr(r) }; };
const free = [], bad = [], thrown = [];
let skipped = 0, nCase = 0, nVar = 0;
for (const c of CASES) {
  if (c.skip || !handlers[c.cmd] || c.errorOnly) continue;
  nCase++;
  restore(); let sv, params; try { sv = c.setup ? c.setup() : undefined; params = typeof c.params === "function" ? c.params(sv) : c.params; } catch (e) { continue; }
  let b = snap(); const r1 = run(c, params); let a = snap(); const d1 = diff(b, a);
  const label = c.cmd + " " + JSON.stringify(params).slice(0, 70);
  if (r1.err || !Object.keys(d1).length) continue;
  const base = { cost: neg(d1), gain: pos(d1) };
  if (!base.cost.length && base.gain.length && !c.random) free.push(label + " → +" + base.gain.slice(0, 3).join(","));
  // (b) lặp lần 2
  b = snap(); const r2 = run(c, params); a = snap(); const d2 = diff(b, a);
  if (!r2.err && pos(d2).length && !neg(d2).length && base.cost.length) bad.push("repeat " + label + " lần 2 cộng " + pos(d2).slice(0, 3) + " không trừ gì");
  if (!r2.err && !neg(d2).length && pos(d2).length && !base.cost.length && !c.random && !c.repeatable) bad.push("repeat? " + label + " nhận lần 2: " + pos(d2).slice(0, 3));
  // (c) biến thể (chỉ áp cho case gốc CÓ trừ chi phí; case thưởng thuần không có gì để "miễn phí")
  if (!params || typeof params !== "object" || !base.cost.length) continue;
  for (const v of variants(params)) {
    restore(); try { if (c.setup) c.setup(); } catch (e) { continue; }
    const pm = setAt(params, v.at, v.val);
    b = snap(); const rv = run(c, pm); a = snap(); const dv = diff(b, a); nVar++;
    if (rv.t) { thrown.push(c.cmd + " " + JSON.stringify(pm).slice(0, 60) + " throw " + rv.t.slice(0, 50)); continue; }
    if (rv.err) { if (Object.keys(dv).filter((k) => !k.startsWith("_")).length) bad.push("lỗi-mà-đổi " + c.cmd + " " + JSON.stringify(pm).slice(0, 70) + " " + JSON.stringify(dv).slice(0, 100)); continue; }
    const g = pos(dv), n = neg(dv);
    if (g.length && !n.length) bad.push("mutant " + c.cmd + " " + JSON.stringify(pm).slice(0, 70) + " cộng " + g.slice(0, 3) + " không trừ");
    else if (g.length && n.length) {
      // trừ ít hơn gốc, cộng nhiều hơn gốc ⇒ lợi hơn
      const cost = (d, ks) => ks.reduce((s, k) => s + Math.abs(d[k]), 0), gain = (d, ks) => ks.reduce((s, k) => s + d[k], 0);
      if (gain(dv, g) > gain(d1, base.gain) && cost(dv, n) < cost(d1, base.cost)) bad.push("mutant-lời " + c.cmd + " " + JSON.stringify(pm).slice(0, 70) + " " + JSON.stringify(dv).slice(0, 100));
    }
  }
}
restore();

// (e) UseItem quét MỌI vật phẩm / ninja tool / trang bị trong ConfigData: cấp 5, dùng 1 và 3 cái — nếu lệnh thành công thì
// số lượng PHẢI giảm đúng số đã dùng (item_id nằm trong item/equip/ninja_tool), không được trả OK mà giữ nguyên túi.
const CONF = A.S.CONFIG;
const bagOf = (kind) => (kind === "item" ? A.S.items : kind === "equip" ? A.S.equips : A.S.tools);
const useBad = [];
let nUse = 0;
for (const kind of ["item", "equip", "ninja_tool"]) {
  for (const row of CONF[kind] || []) {
    const id = Number(row.id);
    for (const n of [1, 3]) {
      restore();
      const bag = bagOf(kind); bag[id] = 5;
      const before = snap();
      let r, t = null; try { r = handlers.UseItem([id, 0, n]); } catch (e) { t = String(e && e.message || e); }
      nUse++;
      if (t) { thrown.push("UseItem " + kind + " " + id + " throw " + t.slice(0, 50)); continue; }
      if (isErr(r)) continue;
      const d = diff(before, snap());
      const key = (kind === "ninja_tool" ? "tool." : kind + ".") + id;
      if ((d[key] || 0) === 0) useBad.push("UseItem " + kind + " " + id + " x" + n + " thành công nhưng KHÔNG trừ " + key + " " + JSON.stringify(d).slice(0, 90));
      else if (-(d[key] || 0) > n && !(kind === "item" && Number(row.item_type) === 3)) useBad  /* item_type 3 = mảnh: dùng = ghép, trừ đủ số mảnh */.push("UseItem " + kind + " " + id + " x" + n + " trừ quá " + d[key]);
    }
  }
}
restore();
console.log("(e) UseItem quét " + nUse + " lượt (item/equip/ninja_tool): " + useBad.length + " lỗi");
bad.push(...useBad.slice(0, 60));
const asyncCmds = Object.keys(handlers).filter((n) => /^async\b/.test(String(handlers[n])) || /__awaiter|\bawait\b/.test(String(handlers[n])));
console.log("consume_audit: " + nCase + " case · " + nVar + " biến thể params · bỏ qua " + skipped + " case (setup cần state riêng)");
console.log("(d) handler async (cần test song song riêng): " + (asyncCmds.join(",") || "không có"));
if (VERBOSE) console.log("Nhận không trừ gì (thưởng, tự rà):\n- " + free.join("\n- "));
else console.log("Nhận không trừ gì (thưởng, tự rà; --verbose để xem): " + free.length);
if (thrown.length) console.log("THROW (" + thrown.length + "):\n- " + thrown.slice(0, 30).join("\n- "));
if (bad.length) { console.log("FAIL (" + bad.length + "):\n- " + bad.join("\n- ")); process.exit(1); }
console.log("KẾT QUẢ: PASS");
process.exit(0);
