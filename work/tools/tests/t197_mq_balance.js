// J198 — Hạ giá đổi hồn bằng Mật Quyển (item 10040) + nhịp rơi Mới (J197 nối tiếp).
// Luật: docs/game_spec/tranh_ba.md §Tranh Bá 2.0. Tunable (J199 hạ d3, 14/11 tăng d4/d5): d3_apple=1, d4_apple=11, d5_apple=14 (VIP0 3/33/42
// Mật Quyển/ngày vì có 3 đợt 5/10/15). Đổi: 10 MQ → 10 hồn Boruto/Isshiki (trần 25 lượt/tuần), 15 MQ → 10
// hồn Baryon (trần 20 lượt/tuần); Rương 11030 giữ 15 MQ ×1, trần 4.
//   MOCK_PORT=62600 PGDATABASE=ninja_test node work/tools/tests/t197_mq_balance.js
// (schema riêng PORTS.schema("t197"); MOCK_PORT chỉ để không đụng cổng/schema job khác.)
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T197_SCHEMA || PORTS.schema("t197");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

// Nạp apple_exchange.json qua ĐÚNG đường nạp event thật: file sự kiện JSON mà activity_store.reload() đọc
// (GAME_EVENTS_FILE), có events_schema.validate chạy trước. Phải đặt env TRƯỚC khi require handler nào
// chạm activity_store.
const EX = require(path.join(__dirname, "../../deploy/events/apple_exchange.json"));
const EVENTS_FILE = path.join(os.tmpdir(), "t197_events_" + process.pid + ".json");
const LIVE_DOC = require(path.join(__dirname, "../../server/data/events.json"));
// Lịch thật + thay dòng placeholder kind 130 bằng đúng 4 mốc của apple_exchange.json (type 1 = vật phẩm).
const asDoc = (tiers) => Object.assign({}, LIVE_DOC, {
  events: LIVE_DOC.events.filter((e) => Number(e.kind) !== Number(EX.kind)).concat(tiers.map((t, i) => ({
    id: Number(EX.base_id) + i, kind: Number(EX.kind), types: Number(EX.types),
    title: String(t.label), content: String(EX.menu || ""),
    conditions: String(t.cond),
    rewards: t.rewards.map((x) => ({ type: 1, item_id: Number(x.item_id), amount: Number(x.amount) })),
    cycle: String(EX.cycle || "forever"), from: Number(EX.from), to: Number(EX.to),
  }))),
});
fs.writeFileSync(EVENTS_FILE, JSON.stringify(asDoc(EX.tiers), null, 1) + "\n", "utf8");
process.env.GAME_EVENTS_FILE = EVENTS_FILE;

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
  await pin(3, 11, 14);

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

  // 1. Tunable mặc định + json giá/trần mới (J198).
  // J199: d3 chỉ còn 1 Mật Quyển/đợt (d4/d5 mới là nguồn chính — tránh lạm phát). Các ca dưới vẫn GHIM
  // d3=3 để kiểm cơ chế rơi, nên không đổi gì thêm.
  check(TUNE.DEFS["ninja_hard.d3_apple"] && TUNE.DEFS["ninja_hard.d3_apple"].def === 1,
    "t1 tunable ninja_hard.d3_apple default = 1 (J199)");
  check(TUNE.DEFS["ninja_hard.d4_apple"].def === 11 && TUNE.DEFS["ninja_hard.d5_apple"].def === 14,
    "t2 default d4_apple = 11, d5_apple = 14 (14/11)");
  const caps = EX.tiers.map((t) => Number(String(t.cond).split(";")[0]));
  const prices = EX.tiers.map((t) => Number(String(t.cond).split(",")[2]));
  const amounts = EX.tiers.map((t) => Number(t.rewards[0].amount));
  check(JSON.stringify(caps) === JSON.stringify([25, 25, 20, 4]),
    "t3 trần lượt/tuần = 25/25/20/4 (nhận " + caps.join("/") + ")");
  check(JSON.stringify(prices) === JSON.stringify([10, 10, 15, 15]),
    "t4 giá Mật Quyển = 10/10/15/15 (nhận " + prices.join("/") + ")");
  check(JSON.stringify(amounts) === JSON.stringify([10, 10, 10, 1]),
    "t5 số hồn mỗi lượt = 10/10/10/1 (nhận " + amounts.join("/") + ")");
  check(/25 lượt/.test(EX.content_note) && /20 lượt/.test(EX.content_note) && /4 lượt/.test(EX.content_note),
    "t6 content_note ghi trần mới");

  // 2. d3 rơi Mật Quyển: VIP0 = 3/đợt, có box_id riêng, cộng đúng kho.
  S.attr.vip_lv = 0;
  let o = open(3, 5);
  check(!o.err && mq(o.items) === 3 && o.got === 3, "t7 d3 đợt 5 VIP0 ⇒ +3 Mật Quyển (rương " + mq(o.items) + ", kho +" + o.got + ")");
  check(mqBox(o.items).length === 1, "t8 Mật Quyển d3 có box_id riêng " + APPLE_BOX);
  o = open(3, 10);
  check(!o.err && mq(o.items) === 3, "t9 d3 đợt 10 ⇒ +3 (nhận " + mq(o.items) + ")");

  // 3. Luật 15/11: Mật Quyển cố định theo tunable, không nhân VIP.
  S.attr.vip_lv = 9;
  o = open(3, 15);
  check(!o.err && mq(o.items) === 3 && o.got === 3 && mqBox(o.items).length === 1, "t10 d3 đợt 15 VIP9 ⇒ +3 cố định, box riêng (rương " + mq(o.items) + ", kho +" + o.got + ")");

  // 4. d4 = 11/đợt, d5 = 14/đợt (VIP0).
  S.attr.vip_lv = 0;
  o = open(4, 5);
  check(!o.err && mq(o.items) === 11, "t11 d4 đợt 5 ⇒ 11 (nhận " + mq(o.items) + ")");
  o = open(5, 10);
  check(!o.err && mq(o.items) === 14, "t12 d5 đợt 10 ⇒ 14 (nhận " + mq(o.items) + ")");

  // 5. Đối chứng âm: d2 không rơi; đợt không thuộc 5/10/15 không rơi.
  o = open(2, 5);
  check(!o.err && mq(o.items) === 0 && mqBox(o.items).length === 0, "t13 d2 đợt 5 KHÔNG rơi Mật Quyển (nhận " + mq(o.items) + ")");
  o = open(3, 4);
  check(!o.err && mq(o.items) === 0, "t14 d3 đợt 4 (ngoài 5/10/15) KHÔNG rơi (nhận " + mq(o.items) + ")");

  // 6. d3_apple = 0 ⇒ tắt rơi ở d3 (d4/d5 vẫn theo tunable của chúng).
  await pin(0, 11, 14);
  o = open(3, 5);
  check(!o.err && mq(o.items) === 0 && mqBox(o.items).length === 0, "t15 d3_apple=0 ⇒ d3 không rơi Mật Quyển (nhận " + mq(o.items) + ")");
  o = open(4, 5);
  check(!o.err && mq(o.items) === 11, "t16 d3_apple=0 không ảnh hưởng d4 (nhận " + mq(o.items) + ")");
  await pin(3, 11, 14);

  // 7. Càn quét d3 dùng chung đường ninjaWaveDrops (đợt 5..15 ⇒ 3 đợt × 3 = 9, VIP0).
  S.attr.vip_lv = 0;
  S.misc.ninja = { difficult: 3, cleared: { 3: 1 }, waves: [{ wave: 5, is_win: 0, has_pick: 0, npc_info: "" }] };
  S.items[SWEEP_CARD] = 5;
  const sw = handlers.SweepNinja([]);
  const flat = (sw && sw.allItems ? sw.allItems : []).flatMap((x) => x || []);
  check(!(sw && sw.error), "t17 càn quét d3 chạy được: " + JSON.stringify((sw && sw.error) || "ok").slice(0, 80));
  check(mq(flat) === 9, "t18 càn quét d3 (VIP0) ⇒ 9 Mật Quyển = 3 đợt × 3 (nhận " + mq(flat) + ")");
  check(mqBox(flat).length === 3, "t19 càn quét d3: 3 món Mật Quyển đều box " + APPLE_BOX);

  // 8. Chữ luật: tunable nối vào rule_vars.build() để client thay {ninja_apple_d3...}.
  const RV = require(path.join(SERVER, "rule_vars")).build();
  check(RV.ninja_apple_d3 === 3 && RV.ninja_apple_d4 === 11 && RV.ninja_apple_d5 === 14,
    "t20 rule_vars.build() có ninja_apple_d3/d4/d5 = 3/11/14 (nhận " +
    [RV.ninja_apple_d3, RV.ninja_apple_d4, RV.ninja_apple_d5].join("/") + ")");

  // 9. Đổi hồn: nạp apple_exchange.json qua đường nạp event thật rồi gọi ReceivedEventAward.
  const ACT = require(path.join(SERVER, "activity_store"));
  const rl = ACT.reload();
  check(rl.ok && rl.count === LIVE_DOC.events.length - 1 + EX.tiers.length, "t21 nạp " + path.basename(EVENTS_FILE) + " qua activity_store.reload(): " +
    JSON.stringify({ ok: rl.ok, count: rl.count, error: rl.error }));
  const ID = { boruto: Number(EX.base_id), isshiki: Number(EX.base_id) + 1, baryon: Number(EX.base_id) + 2, chest: Number(EX.base_id) + 3 };
  S.attr.vip_lv = 0;
  S.misc.evProgress = {};
  for (const k of [APPLE, 21000, 21040, 21060, 11030]) S.items[k] = 0;
  S.items[APPLE] = 1000;
  const soul = (id) => Number(S.items[id]) || 0;
  const one = (id) => {
    const mq0 = Number(S.items[APPLE]) || 0;
    const s0 = [soul(21000), soul(21040), soul(21060), soul(11030)];
    const r = handlers.ReceivedEventAward([1, id]);
    return { err: r && r.error, mq: (Number(S.items[APPLE]) || 0) - mq0,
      d: [soul(21000) - s0[0], soul(21040) - s0[1], soul(21060) - s0[2], soul(11030) - s0[3]] };
  };
  let r = one(ID.boruto);
  check(!r.err && r.mq === -10 && r.d[0] === 10, "t22 đổi Boruto 1 lượt: -10 MQ, +10 hồn Boruto (nhận " +
    JSON.stringify({ err: r.err || "ok", mq: r.mq, soul: r.d[0] }) + ")");
  for (let i = 0; i < 24; i++) r = one(ID.boruto);
  check(!r.err && soul(21000) === 250, "t23 đủ 25 lượt Boruto: 250 hồn, còn " + soul(APPLE) + " MQ");
  r = one(ID.boruto);
  check(!!r.err && r.mq === 0 && soul(21000) === 250, "t24 lượt 26 Boruto bị TỪ CHỐI, không trừ MQ (lỗi " +
    JSON.stringify(r.err && r.err.code) + ")");
  const r2 = one(ID.isshiki);
  check(!r2.err && r2.mq === -10 && r2.d[1] === 10, "t25 đổi Isshiki: -10 MQ, +10 hồn Isshiki (nhận " +
    JSON.stringify({ err: r2.err || "ok", mq: r2.mq, soul: r2.d[1] }) + ")");
  const first = one(ID.baryon);
  for (let i = 0; i < 19; i++) r = one(ID.baryon);
  if (first.err) r = first;
  check(!first.err && soul(21060) === 200, "t26 đủ 20 lượt Baryon: 200 hồn (15 MQ/lượt ⇒ -300 MQ) — lượt 1 lỗi " +
    JSON.stringify(first.err || "ok") + ", nhận " + soul(21060));
  r = one(ID.baryon);
  check(!!r.err && soul(21060) === 200, "t27 lượt 21 Baryon bị TỪ CHỐI (lỗi " + JSON.stringify(r.err && r.err.code) + ")");
  const before = soul(21000);
  S.items[APPLE] = 9;
  r = one(ID.boruto);
  check(!!r.err && r.d[0] === 0 && soul(21000) === before, "t28 thiếu MQ (9<10) ⇒ báo lỗi, không trao hồn");

  console.log(fails === 0 ? "KẾT QUẢ: PASS (0 FAIL)" : "KẾT QUẢ: FAIL " + fails);
  try { fs.unlinkSync(EVENTS_FILE); } catch (e) { /* bỏ */ }
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("t197_mq_balance lỗi: " + ((e && e.stack) || e)); process.exit(1); });
