// Đếm chữ "undefined"/"NaN" trên màn đang hiện + liệt kê nhãn (dùng /ui của player.js).
//   node v1_probe.js <playerPort> [nhãn file log]
const PORT = Number(process.argv[2] || 9352);
const TAG = process.argv[3] || "";
const get = async (p) => {
  const r = await fetch("http://127.0.0.1:" + PORT + p);
  const t = await r.text();
  try { return JSON.parse(t); } catch (e) { return { error: t }; }
};
(async () => {
  const ui = await get("/ui");
  const nodes = ui.nodes || [];
  const labels = nodes.filter((n) => n.type === "label" || n.type === "editbox");
  const bad = labels.filter((n) => /undefined|NaN|\[object/i.test(n.text || ""));
  const list = labels.map((n) => n.text).filter((t) => t);
  console.log("== " + TAG + " ==");
  console.log("nodes=" + nodes.length + " labels=" + labels.length + " BAD(undefined/NaN)=" + bad.length);
  if (bad.length) console.log("BAD: " + JSON.stringify(bad.map((n) => [n.text, n.x, n.y])));
  console.log("labels: " + JSON.stringify(list));
  const log = await get("/log");
  console.log("js errors: " + JSON.stringify((log.events || []).slice(0, 3)) + " listener:" + log.listenerErrorCount + " toasts:" + JSON.stringify(log.toasts || []).slice(0, 200));
})();
