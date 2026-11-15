// T262 — FiveStar (thưởng 5 sao) chỉ 1 lần/nhân vật + consume_audit sạch. Trước khi sửa: lần 2 vẫn cộng equip (ĐỎ).
const path = require("path");
const { spawnSync } = require("child_process");
process.env.DELTA_AUDIT_EXPORT = "1";
const A = require(path.join(__dirname, "../delta_audit.js"));
let fail = 0;
const ok = (n, c, d) => { console.log((c ? "PASS  " : "FAIL  ") + n + (c ? "" : " — " + d)); if (!c) fail++; };
A.restore();
const r1 = A.handlers.FiveStar([]);
const b = A.snap(); const r2 = A.handlers.FiveStar([]); const d = A.diff(b, A.snap());
ok("FiveStar lần 1 có thưởng", !r1.error && (r1.items || []).length > 0, JSON.stringify(r1));
ok("FiveStar lần 2 bị từ chối, túi không đổi", !!(r2.error || r2.err_code) && !Object.keys(d).length, JSON.stringify([r2, d]));
const p = spawnSync("node", [path.join(__dirname, "../consume_audit.js")], { encoding: "utf8" });
ok("consume_audit PASS (không đồ miễn phí / UseItem luôn trừ)", p.status === 0, p.stdout.split("\n").slice(-8).join(" | "));
console.log("\nTỔNG: " + (fail ? "FAIL " + fail : "PASS"));
process.exit(fail ? 1 : 0);
