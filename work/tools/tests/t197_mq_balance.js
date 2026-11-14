// J197 — Cân bằng Mật Quyển Tranh Bá (item 10040): d3 cũng rơi (tunable MỚI ninja_hard.d3_apple=2),
// d4 1→3, d5 2→4, trần đổi/tuần nới 20/20/14/4. Luật: docs/game_spec/tranh_ba.md §Tranh Bá 2.0.
// Tầng handler (cùng handler index.js gọi, xem t_tb2_hard) nên không cần mock/WS.
//   MOCK_PORT=62500 PGDATABASE=ninja_test node work/tools/tests/t197_mq_balance.js
// (schema riêng PORTS.schema("t197"); MOCK_PORT chỉ để không đụng cổng/schema job khác.)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T197_SCHEMA || PORTS.schema("t197");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { sql } = require("../t7b_harness");
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const TUNE = require(path.join(SERVER, "tunables"));
const GH = require(path.join(SERVER, "golden_hour"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const APPLE = 10040, APPLE_BOX = 990001, SWEEP_CARD = 40010;

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });

  // Giờ Vàng CN: tắt để số Mật Quyển tuyệt đối ổn định (bội số Giờ Vàng kiểm ở t70).
  GH.bonusDrops = () => [[]];

  // Ghim đúng mốc luật mới: reload() điền default mọi khoá khác nên không phụ thuộc dòng DB cũ.
  const pin = (d3, d4, d5) => TUNE.reload({ query: async () => ({ rows: [
    { key: "ninja_hard.d3_apple", value: String(d3) },
    { key: "ninja_hard.d4_apple", value: String(d4) },
    { key: "ninja_hard.d5_apple", value: String(d5) },
  ] }) });
  await pin(2, 3, 4);

  const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
  global.__player = S.attr;
  S.attr.team_lv = 60;
  handlers.DailyInfo([]);
  delete S.misc.ninja;
  S.misc.dayCounts = {};

  const mq = (items) => (items || []).filter((x) => Number(x.type) === 1 && Number(x.item_id) === APPLE)
    .reduce((a, x) => a + (Number(x.amount) || 1), 0);
  const mqBox = (items) => (items || []).filter((x) => Number(x.item_id) === APPLE && Number(x.box_id) === APPLE_BOX);
  const open = (d, w) => {
    S.misc.ninja = { difficult: d, cleared: { [d]: 1 }, waves: [{ wave: w, is_win: 1, has_pick: 0, npc_info: "" }] };
    const before = Number(S.items[APPLE]) || 0;
    const r = handlers.OpenNinjaFightBox([w]);
    const items = (r && r.items) || [];
    return { items, got: (Number(S.items[APPLE]) || 0) - before, err: r && r.error };
  };

  // 1. Tunable mặc định + json đổi có trần mới.
  check(TUNE.DEFS["ninja_hard.d3_apple"] && TUNE.DEFS["ninja_hard.d3_apple"].def === 2,
    "t1 tunable MỚI ninja_hard.d3_apple default = 2");
  check(TUNE.DEFS["ninja_hard.d4_apple"].def === 3 && TUNE.DEFS["ninja_hard.d5_apple"].def === 4,
    "t2 default d4_apple = 3, d5_apple = 4");
  const ex = require(path.join(__dirname, "../../deploy/events/apple_exchange.json"));
  const caps = ex.tiers.map((t) => Number(String(t.cond).split(";")[0]));
  const prices = ex.tiers.map((t) => Number(String(t.cond).split(",")[2]));
  check(JSON.stringify(caps) === JSON.stringify([20, 20, 14, 4]),
    "t3 trần lượt/tuần = 20/20/14/4 (nhận " + caps.join("/") + ")");
  check(JSON.stringify(prices) === JSON.stringify([6, 6, 9, 15]), "t4 giá giữ nguyên 6/6/9/15 (nhận " + prices.join("/") + ")");
  check(/20 lượt/.test(ex.content_note) && /14 lượt/.test(ex.content_note) && /4 lượt/.test(ex.content_note),
    "t5 content_note ghi trần mới");

  // 2. d3 rơi Mật Quyển: VIP0 = 2/đợt, có box_id riêng, cộng đúng kho.
  S.attr.vip_lv = 0;
  let o = open(3, 5);
  check(!o.err && mq(o.items) === 2 && o.got === 2, "t6 d3 đợt 5 VIP0 ⇒ +2 Mật Quyển (rương " + mq(o.items) + ", kho +" + o.got + ")");
  check(mqBox(o.items).length === 1, "t7 Mật Quyển d3 có box_id riêng " + APPLE_BOX);
  o = open(3, 10);
  check(!o.err && mq(o.items) === 2, "t8 d3 đợt 10 ⇒ +2 (nhận " + mq(o.items) + ")");

  // 3. Bội số VIP ≥9 ×2 ⇒ d3 = 4.
  S.attr.vip_lv = 9;
  o = open(3, 15);
  check(!o.err && mq(o.items) === 4 && o.got === 4, "t9 d3 đợt 15 VIP9 ⇒ +4 (rương " + mq(o.items) + ", kho +" + o.got + ")");

  // 4. d4 = 3/đợt, d5 = 4/đợt (VIP0).
  S.attr.vip_lv = 0;
  o = open(4, 5);
  check(!o.err && mq(o.items) === 3, "t10 d4 đợt 5 ⇒ 3 (nhận " + mq(o.items) + ")");
  o = open(5, 10);
  check(!o.err && mq(o.items) === 4, "t11 d5 đợt 10 ⇒ 4 (nhận " + mq(o.items) + ")");

  // 5. Đối chứng âm: d2 không rơi; đợt không thuộc 5/10/15 không rơi.
  o = open(2, 5);
  check(!o.err && mq(o.items) === 0 && mqBox(o.items).length === 0, "t12 d2 đợt 5 KHÔNG rơi Mật Quyển (nhận " + mq(o.items) + ")");
  o = open(3, 4);
  check(!o.err && mq(o.items) === 0, "t13 d3 đợt 4 (ngoài 5/10/15) KHÔNG rơi (nhận " + mq(o.items) + ")");

  // 6. d3_apple = 0 ⇒ tắt rơi ở d3 (d4/d5 vẫn theo tunable của chúng).
  await pin(0, 3, 4);
  o = open(3, 5);
  check(!o.err && mq(o.items) === 0 && mqBox(o.items).length === 0, "t14 d3_apple=0 ⇒ d3 không rơi Mật Quyển (nhận " + mq(o.items) + ")");
  o = open(4, 5);
  check(!o.err && mq(o.items) === 3, "t15 d3_apple=0 không ảnh hưởng d4 (nhận " + mq(o.items) + ")");
  await pin(2, 3, 4);

  // 7. Càn quét d3 dùng chung đường ninjaWaveDrops (đợt 5..15 ⇒ 3 đợt × 2 = 6, VIP0).
  S.attr.vip_lv = 0;
  S.misc.ninja = { difficult: 3, cleared: { 3: 1 }, waves: [{ wave: 5, is_win: 0, has_pick: 0, npc_info: "" }] };
  S.items[SWEEP_CARD] = 5;
  const sw = handlers.SweepNinja([]);
  const flat = (sw && sw.allItems ? sw.allItems : []).flatMap((x) => x || []);
  check(!(sw && sw.error), "t16 càn quét d3 chạy được: " + JSON.stringify((sw && sw.error) || "ok").slice(0, 80));
  check(mq(flat) === 6, "t17 càn quét d3 (VIP0) ⇒ 6 Mật Quyển = 3 đợt × 2 (nhận " + mq(flat) + ")");
  check(mqBox(flat).length === 3, "t18 càn quét d3: 3 món Mật Quyển đều box " + APPLE_BOX);

  // 8. Chữ luật: tunable mới nối vào rule_vars.build() để client thay {ninja_apple_d3...}.
  const RV = require(path.join(SERVER, "rule_vars")).build();
  check(RV.ninja_apple_d3 === 2 && RV.ninja_apple_d4 === 3 && RV.ninja_apple_d5 === 4,
    "t19 rule_vars.build() có ninja_apple_d3/d4/d5 = 2/3/4 (nhận " +
    [RV.ninja_apple_d3, RV.ninja_apple_d4, RV.ninja_apple_d5].join("/") + ")");

  console.log(fails === 0 ? "KẾT QUẢ: PASS (0 FAIL)" : "KẾT QUẢ: FAIL " + fails);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("t197_mq_balance lỗi: " + ((e && e.stack) || e)); process.exit(1); });
