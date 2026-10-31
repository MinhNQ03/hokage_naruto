// T5c: đọc file .cpuprofile (node --cpu-prof) và in top hàm theo SELF time — để biết mock tốn thời
// gian ở đâu (capture/serialize, ledger insert, JSON, log...) thay vì đoán.
// Dùng: node --cpu-prof --cpu-prof-dir=reports/T5c/prof ../server/index.js  (rồi chạy tải)
//       node prof_top.js work/tools/reports/T5c/prof/CPU.*.cpuprofile [n] [skipMs]
// [skipMs]: bỏ qua phần đầu hồ sơ (lúc nạp module/khởi động) — vd 20000 để chỉ xem lúc đang có tải.
const fs = require("fs");

const file = process.argv[2];
const top = Number(process.argv[3] || 20);
if (!file) { console.error("dùng: node prof_top.js <file.cpuprofile> [n]"); process.exit(2); }

const skipMs = Number(process.argv[4] || 0);
const prof = JSON.parse(fs.readFileSync(file, "utf8"));
const byId = new Map();
for (const n of prof.nodes) byId.set(n.id, n);
// Thời gian "self" của mỗi mẫu = khoảng tới mẫu kế tiếp (đơn vị µs).
const self = new Map();
const dt = prof.timeDeltas || [];
let at = 0;
for (let i = 0; i < (prof.samples || []).length; i++) {
  at += dt[i] || 0;                       // µs kể từ đầu hồ sơ
  if (at < skipMs * 1000) continue;
  const id = prof.samples[i];
  self.set(id, (self.get(id) || 0) + (dt[i] || 0));
}
const rows = [];
for (const [id, us] of self) {
  const n = byId.get(id);
  if (!n) continue;
  const f = n.callFrame || {};
  rows.push({
    fn: (f.functionName || "(anon)") + " @ " + String(f.url || "").replace(/^file:\/\//, "").split("/").slice(-2).join("/") + ":" + (f.lineNumber + 1),
    us: us,
  });
}
// Gộp theo tên hàm + file (một hàm có thể có nhiều node).
const agg = new Map();
for (const r of rows) agg.set(r.fn, (agg.get(r.fn) || 0) + r.us);
const list = Array.from(agg.entries()).map(([fn, us]) => ({ fn, us })).sort((a, b) => b.us - a.us);
const total = list.reduce((s, r) => s + r.us, 0) || 1;
console.log("hồ sơ: " + file + " — tổng " + (total / 1000).toFixed(0) + " ms mẫu");
for (const r of list.slice(0, top)) {
  console.log((r.us / 1000).toFixed(1).padStart(9) + " ms  " + ((r.us / total) * 100).toFixed(1).padStart(5) + "%  " + r.fn);
}
