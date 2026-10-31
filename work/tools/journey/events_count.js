// Đếm sự kiện "Hoạt động" theo TỪNG THẺ so với đặc tả work/docs/game_spec/hoat_dong.md.
// Đọc thẳng dữ liệu server trả (GetAllEvents / GetAllEventsProcess) trên MỘT tài khoản mới, nhóm `kind`
// theo 4 nhóm của `global_var.ACTIVITI_TITLE` (mọi kind khác → thẻ 99 "Sự Kiện Khác").
//   MOCK_PORT=8899 node work/tools/journey/events_count.js
// Exit 0 = dữ liệu khớp mục "Kỳ vọng cho tài khoản mới" của spec (1 sự kiện config + 4 thẻ có ≥1 sự kiện,
// process = 0 trên tài khoản mới); in bảng đếm để đối chiếu.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const oracle = require(path.join(__dirname, "../spec/oracle.js"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const ACC = "tj2_ev_" + String(Date.now()).slice(-6);
const PASSWORD = "123456";

const auth = (api, body) =>
  fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json());

function groups() {
  const raw = oracle.GV.ACTIVITI_TITLE || "";
  return raw.split(";").filter((s) => s.trim()).map((s) => s.split(",").map((x) => Number(x.trim())).filter(Boolean));
}

async function main() {
  const [uid, sess] = await auth("signup", [ACC, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    const fn = waiting[pkg.func_name];
    if (fn && !pkg.push) { delete waiting[pkg.func_name]; fn(pkg); }
  });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (name, params = []) => new Promise((res) => {
    const t = setTimeout(() => { delete waiting[name]; res({ timeout: true }); }, 15000);
    waiting[name] = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: name, params }));
  });
  const data = async (n, p = []) => { const r = await send(n, p); return (r.data && typeof r.data === "object" ? r.data : {}) || {}; };

  await data("Login", [uid, sess, 0]);
  const ev = await data("GetAllEvents", []);
  const pr = await data("GetAllEventsProcess", []);
  // Server trả sẵn theo nhóm thẻ: events = { "1": [...], "2": [...], ..., "99": [...] }
  const evGroups = ev.events || ev.activities || {};
  const list = Object.values(evGroups).flat();
  const G = groups();
  const byLabel = { 1: [], 2: [], 3: [], 4: [], 99: [] };
  for (const a of list) {
    const kind = Number(a.kind ?? a.type ?? a.activity_kind);
    let label = 99;
    for (let i = 0; i < G.length; i++) if (G[i].includes(kind)) { label = i + 1; break; }
    byLabel[label].push({ id: a.activity_id ?? a.id, kind, title: a.title || a.name || "" });
  }
  console.log(`# Hoạt động — tài khoản mới ${ACC} (ws://127.0.0.1:${PORT})`);
  console.log(`# config: server_activity = 1 dòng (1001); nhóm ACTIVITI_TITLE = ${G.map((g) => g.length).join("/")} kind`);
  let missing = 0;
  const names = { 1: "Ưu Đãi Nạp", 2: "Phúc Lợi Ngày", 3: "Đổi Thưởng", 4: "Thử Thách", 99: "Sự Kiện Khác" };
  for (const k of [1, 2, 3, 4, 99]) {
    console.log(`  thẻ ${k} ${names[k]}: ${byLabel[k].length} sự kiện` + (byLabel[k].length ? " → " + byLabel[k].map((x) => `${x.title || x.id}(kind ${x.kind})`).join(", ") : ""));
    if (k !== 99 && byLabel[k].length === 0) missing++;
  }
  // sự kiện của config (activity_id 1001) phải hiện
  const hasConfig = list.some((a) => Number(a.activity_id ?? a.id) === 1001);
  console.log(`  sự kiện config 1001 "Nạp Lần Đầu": ${hasConfig ? "có" : "THIẾU"}`);
  // process: tài khoản mới phải = 0 hết
  const plist = pr.process_list || pr.processList || [];
  const nonzero = plist.filter((r) => Number(r.process) > 0).map((r) => [String(r.event_id), Number(r.process)]);
  console.log(`  process khác 0 trên tài khoản mới: ${nonzero.length ? JSON.stringify(Object.fromEntries(nonzero)) : "không"}`);

  const ok = list.length > 0 && hasConfig && missing === 0 && nonzero.length === 0;
  console.log(`\n# ${ok ? "PASS" : "FAIL"} — ${ok ? "Hoạt động đủ thẻ như đặc tả" : "Hoạt động LỆCH đặc tả (bug #42/#43 còn mở)"}`);
  ws.close();
  process.exit(ok ? 0 : 1);
}

main().catch((e) => { console.error("LỖI CHẠY:", (e && e.stack) || e); process.exit(2); });
