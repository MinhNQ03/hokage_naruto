// J481 — LSV: BXH mở từ màn khiêu chiến (CrossPkView/CrossShadowView/Cross3v3View) dùng gói *Info làm
// myDataInfo ⇒ *RankView đọc `cur_rank || "9999"` + `lv`. Lỗi 06/12: DimSum id 189 S3 hạng 2 hiện 9999.
//   node work/tools/tests/t481_cross_info_rank.js   (T481_CA=<cross_arena cũ> = đối chứng âm, phải FAIL)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = PORTS.schema("t481");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const SERVER = path.join(__dirname, "../../server");
const { sql } = require("../t7b_harness");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const card = (pid) => ({ player_id: pid, player_name: "P" + pid, player_lv: 84, arena_lv: 70, icon: 10010, teams: [[]] });
  const b = () => ({ byRank: { 1: 152, 2: 189, 3: 190 }, cards: { 152: card(152), 189: card(189), 190: card(190) } });
  const real = { boards: { "1v1": { "70": b() }, "7v7": { "70": b() }, "3v3": { "70": b() } }, points: {}, snap: {}, defNotes: {} };
  await sql("DELETE FROM server_state WHERE server_id = 0 AND name = 'crossArena'", [], SCHEMA);
  await sql("INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now())", [JSON.stringify(real)], SCHEMA);
  const S = require(path.join(SERVER, "state"));
  const CA = require(process.env.T481_CA || path.join(SERVER, "cross_arena"));
  await CA.dueAll(); await CA.idle();
  const st = S.makeState(); st.attr.team_lv = 84; st.server_id = 3; for (let i = 0; i < 15; i += 1) st.heroes[90000 + i] = Object.assign({ id: 90000 + i, quality: 12 }, st.heroes[90000 + i]);
  S.setState(st); S.setPlayerId(189);
  for (const kind of ["1v1", "7v7", "3v3"]) {
    const r = CA.info(st, kind);
    if (r && r.error) { check(false, kind + " info lỗi " + JSON.stringify(r).slice(0, 160)); continue; }
    const all = CA.allRankInfo(st, kind).my_info;
    check(Number(r.cur_rank) === 2, kind + ": info.cur_rank = 2 (RankView không hiện 9999) — " + r.cur_rank);
    check(Number(r.lv) === 70, kind + ": info.lv = 70 (chọn đúng tab mốc) — " + r.lv);
    check(r.cur_rank === all.cur_rank && r.lv === all.lv, kind + ": khớp my_info của AllRankInfo");
  }
  await CA.idle();
  console.log(`\nt481: ${passes} PASS, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
