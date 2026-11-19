// T305 — LSV: nhịp 60 s (dueAll) chạy TRƯỚC lần đăng nhập đầu sau restart KHÔNG được ghi đè bảng hạng thật.
// Lỗi 19/11: T313 thêm snapshotAll vào dueAll ⇒ data() rỗng ⇒ dirty() ghi đè ⇒ top LSV 1v1/7v7 về đáy.
//   node work/tools/tests/t305_cross_no_wipe.js   (T305_CA=<đường dẫn cross_arena cũ> = đối chứng âm)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = PORTS.schema("t305");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const SERVER = path.join(__dirname, "../../server");
const { sql } = require("../t7b_harness");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const real = { boards: { "1v1": { "70": { byRank: { 1: 38, 2: 25 }, cards: {} } }, "7v7": { "70": { byRank: { 1: 25, 3: 38 }, cards: {} } } }, points: { 25: { at: 1, bank: 5 } }, snap: {}, defNotes: {} };
  await sql("DELETE FROM server_state WHERE server_id = 0 AND name = 'crossArena'", [], SCHEMA);
  await sql("INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now())", [JSON.stringify(real)], SCHEMA);
  const CA = require(process.env.T305_CA || path.join(SERVER, "cross_arena"));
  await CA.dueAll();            // nhịp phút, chưa ai đăng nhập
  await CA.idle();
  const r = await sql("SELECT data FROM server_state WHERE server_id = 0 AND name = 'crossArena'", [], SCHEMA);
  const d = r[0] ? (r[0].data || r[0]) : {};
  const b1 = (((d.boards || {})["1v1"] || {})["70"] || {}).byRank || {};
  const b7 = (((d.boards || {})["7v7"] || {})["70"] || {}).byRank || {};
  check(Number(b1[1]) === 38 && Number(b1[2]) === 25, "1v1: hạng 1 = ID38, hạng 2 = ID25 còn nguyên sau tick");
  check(Number(b7[1]) === 25 && Number(b7[3]) === 38, "7v7: hạng 1 = ID25, hạng 3 = ID38 còn nguyên sau tick");
  check(((d.points || {})["25"] || {}).bank === 5, "kho xu 7v7 (points) còn nguyên");
  const mem = CA.data().boards["1v1"]["70"].byRank;
  check(Number(mem[1]) === 38, "RAM sau tick cũng là bảng thật (nạp từ DB)");
  // Chặn CẢ LỚP lỗi: module nào ghi server_state mà có accessor tự tạo kho RỖNG (`|| (x = blank())`) thì
  // hàm ghi phải chặn khi chưa nạp từ DB (cờ `loaded`) — nếu không, nhịp nền trước lần login đầu sẽ ghi đè DB thật.
  const fs = require("fs");
  for (const f of fs.readdirSync(SERVER).filter((x) => x.endsWith(".js"))) {
    const src = fs.readFileSync(path.join(SERVER, f), "utf8");
    if (!/INSERT INTO server_state/.test(src) || !/\|\| \(\w+ = (blank|empty|fresh)\w*\(\)\)/.test(src)) continue;
    check(/if \(!loaded\)[^\n]*return/.test(src), f + ": kho tạo rỗng lười ⇒ hàm ghi phải chặn khi chưa nạp DB (if (!loaded) return)");
  }
  console.log(passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  " + e.stack); process.exit(1); });
