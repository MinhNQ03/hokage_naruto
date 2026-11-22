// T322 — LSV 1v1/7v7/3v3: đội hình được nhớ qua khởi động lại + mua thêm lượt (BuyGoods2 15001/18001).
//   PGDATABASE=ninja_test node work/tools/tests/t322_lsv_team_buy.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = process.env.T322_SCHEMA || PORTS.schema("t322");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const CA = require(path.join(SERVER, "cross_arena"));
const CH = require(path.join(SERVER, "db/characters"));
const SHOP = require(path.join(SERVER, "handlers/zzz_shop"));
const { sql } = require("../t7b_harness");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const LV = 70;
function mk(pid) {
  const st = S.makeState();
  st.attr.team_lv = LV; st.attr.vip_lv = 10; st.attr.stone = 100000;
  S.setState(st); S.setPlayerId(pid); st.player.name = "P" + pid;
  for (let i = 1; i <= 40; i++) st.heroes[i] = { id: i, hero_id: 20000 + i, quality: 12, lv: 70, exp: 0 };
  return st;
}
// Khởi động lại: serialize -> state mới -> applyData (đường nạp nhân vật từ DB).
function restart(st) {
  const ser = CH.serialize(st);
  const n = S.makeState();
  CH.applyData(n, { name: "x", level: LV, vip_lv: st.attr.vip_lv, gold: st.attr.gold, stone: st.attr.stone, sp: st.attr.sp, data: JSON.parse(JSON.stringify(ser.data)) }, ser.heroes, [], []);
  n.heroes = st.heroes; n.player = st.player;
  S.setState(n); return n;
}
const CFG = { "1v1": { n: 1, set: "CrossSetArenaLineup" }, "7v7": { n: 7, set: "CrossSetDarkArenaLineup" }, "3v3": { n: 3, set: "CrossSet3v3ArenaLineup" } };
(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  for (const kind of Object.keys(CFG)) {
    let st = mk(7000 + CFG[kind].n);
    const cols = []; for (let i = 0; i < CFG[kind].n; i++) cols.push([i * 5 + 1, i * 5 + 2, i * 5 + 3].join(","));
    const atk = cols.map((c, i) => (i === 0 ? "9,8,7" : c));
    check(!(CA.setLineup(st, kind, [2, ...cols]) || {}).error, kind + ": lưu đội thủ OK");
    check(!(CA.setLineup(st, kind, [1, ...atk]) || {}).error, kind + ": lưu đội công OK");
    st = restart(st);
    const row = CA.info(st, kind).rank;
    check(row.def_heros_1 && JSON.parse(row.def_heros_1).length === 3, kind + ": sau restart def_heros_1 còn (3 ninja)");
    check(row.atk_heros_1 === "9,8,7", kind + ": sau restart atk_heros_1 = đội công đã dùng (" + row.atk_heros_1 + ")");
    if (CFG[kind].n > 1) check(row["atk_heros_" + CFG[kind].n] === cols[CFG[kind].n - 1], kind + ": cột cuối còn");
    // DB cũ thiếu khoá đội hình ⇒ không văng
    delete st.arena.cross_3v3_lineups; delete st.arena.cross_lineups; delete st.arena.cross_dark_lineups;
    let thrown = false; try { CA.setLineup(st, kind, [2, ...cols]); } catch (e) { thrown = true; }
    check(!thrown, kind + ": DB cũ thiếu khoá đội hình vẫn lưu được");
  }
  // ---- mua lượt
  const goods = (id) => require(path.join(SERVER, "state")).CONFIG.goods2.filter((r) => r.id === id);
  for (const [kind, id] of [["7v7", 15001], ["3v3", 15001], ["1v1", 18001]]) {
    const st = mk(7100); S.goods2Count = st.goods2Count;
    CA.info(st, kind);   // mở màn = ngữ cảnh mua
    const rows = goods(id), dk = { "1v1": "cross_fight", "7v7": "cross_dark_fight", "3v3": "cross_3v3_fight" }[kind];
    st.misc.dayCounts = { [dk]: 5 };
    const stone0 = st.attr.stone;
    const r = SHOP.BuyGoods2([id]);
    check(!r.error && r.count === 1, kind + ": BuyGoods2 " + id + " OK " + JSON.stringify(r).slice(0, 60));
    check(st.attr.stone === stone0 - Number(rows[0].price), kind + ": trừ KC đúng giá config " + rows[0].price + " (" + (stone0 - st.attr.stone) + ")");
    check(st.misc.dayCounts[dk] === 5 - Number(rows[0].value), kind + ": lượt đã dùng 5 -> " + st.misc.dayCounts[dk] + " (+" + rows[0].value + " lượt)");
    // bộ đếm chế độ khác không đổi
    const others = Object.keys(st.misc.dayCounts).filter((k) => k !== dk && k !== "bought_" + dk);   // J372: lượt mua (không CD) của CHÍNH chế độ này
    check(others.length === 0, kind + ": không đụng bộ đếm chế độ khác");
    // hạn mức
    let last = r, n = 1; while (n < rows.length + 2) { st.attr.stone = 1e9; last = SHOP.BuyGoods2([id]); if (last.error) break; n++; }
    check(last.error && n === rows.length, kind + ": hết hạn mức sau " + n + "/" + rows.length + " lần -> lỗi");
    // thiếu tiền
    const s2 = mk(7101); S.goods2Count = s2.goods2Count; CA.info(s2, kind); s2.attr.stone = 0;
    const r2 = SHOP.BuyGoods2([id]);
    check(r2.error, kind + ": không đủ KC bị từ chối " + JSON.stringify(r2.error || r2).slice(0, 60));
  }
  console.log("TỔNG: " + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
