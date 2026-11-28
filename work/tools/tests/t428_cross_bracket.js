// J428 — LSV: lên cấp sang mốc mới ⇒ rời bảng mốc cũ (hạng cũ = bot), không nhận thưởng hạng bảng cũ.
// Lỗi 28/11: WisadelxT/DG-Bá Khí/whyu4getme LV 93-94 vẫn top 1-3 bảng 70~89 (thẻ cũ LV 89).
//   node work/tools/tests/t428_cross_bracket.js   (T428_CA=<cross_arena cũ> = đối chứng âm, phải FAIL)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = PORTS.schema("t428");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const SERVER = path.join(__dirname, "../../server");
const { sql } = require("../t7b_harness");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const card = (pid, lv, alv) => ({ player_id: pid, player_name: "P" + pid, player_lv: lv, arena_lv: alv, icon: 10010, teams: [[]] });
  // 38 và 41 đã sang mốc 90 (có thẻ LV 93/94 ở bảng 90) nhưng vẫn giữ hạng 1, 3 ở bảng 70 với thẻ cũ LV 89.
  // 25 vẫn ở mốc 70 (LV 85) ⇒ phải giữ nguyên hạng 2.
  const real = { boards: { "1v1": {
    "70": { byRank: { 1: 38, 2: 25, 3: 41 }, cards: { 38: card(38, 89, 70), 25: card(25, 85, 70), 41: card(41, 89, 70) } },
    "90": { byRank: { 50: 38, 60: 41 }, cards: { 38: card(38, 93, 90), 41: card(41, 94, 90) } },
  } }, points: {}, snap: {}, defNotes: {} };
  await sql("DELETE FROM server_state WHERE server_id = 0 AND name = 'crossArena'", [], SCHEMA);
  await sql("INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now())", [JSON.stringify(real)], SCHEMA);
  const CA = require(process.env.T428_CA || path.join(SERVER, "cross_arena"));
  await CA.dueAll();   // nạp DB + chụp hạng phát thư
  await CA.idle();
  const b70 = CA.data().boards["1v1"]["70"], b90 = CA.data().boards["1v1"]["90"];
  check(!b70.byRank[1] && !b70.byRank[3], "bảng 70: hạng 1 và 3 (người đã lên mốc 90) bỏ trống = bot — " + JSON.stringify(b70.byRank));
  check(Number(b70.byRank[2]) === 25, "bảng 70: người còn ở mốc 70 (ID25) giữ nguyên hạng 2");
  check(!b70.cards[38] && !b70.cards[41], "bảng 70: thẻ cũ LV 89 của người đã lên mốc bị xoá");
  check(Number(b90.byRank[50]) === 38 && Number(b90.byRank[60]) === 41, "bảng 90: hạng thật 50/60 còn nguyên");
  const snap = CA.data().snap["1v1"] || {};
  const day = Object.keys(snap).sort().pop();
  const s = (snap[day] || {});
  check(Number(s[38]) === 50 && Number(s[41]) === 60, "ảnh chụp phát thư lấy hạng ở mốc THẬT (50/60), không phải hạng 1/3 bảng cũ — " + JSON.stringify(s));
  const r = await sql("SELECT data FROM server_state WHERE server_id = 0 AND name = 'crossArena'", [], SCHEMA);
  const d = r[0] ? (r[0].data || r[0]) : {};
  const db70 = (((d.boards || {})["1v1"] || {})["70"] || {}).byRank || {};
  check(!db70[1] && Number(db70[2]) === 25, "DB đã ghi bảng 70 sạch");
  console.log(passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  " + e.stack); process.exit(1); });
