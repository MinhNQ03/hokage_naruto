// T218 — Single Recharge (kind 1830): 11 mốc Diamond Pack mua bằng VÍ $ (14/11; 18/11 thêm mốc $800).
// J310 (18/11): gói $800 (goods 3008) là gói THẬT trong ví ⇒ mốc 8 = $799.99 mở bằng đơn 3008 (test riêng:
// t310_pack_800.js). Ở đây chỉ cần dải mốc đúng 11 dòng và các mốc lớn vẫn khớp gói 3004–3007.
// Dòng spec do deploy/events/set_recharge_tiers.py ghi vào BẢN SAO events.json (không đụng file thật).
//   MOCK_PORT=62800 PGDATABASE=ninja_test node work/tools/tests/t218_single_recharge.js
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T218_SCHEMA || PORTS.schema("t218");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const ROOT = path.join(__dirname, "../..");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "t218_"));
fs.mkdirSync(path.join(DIR, "data"));
fs.symlinkSync(path.join(ROOT, "server/events_schema.js"), path.join(DIR, "events_schema.js"));
const EVENTS_FILE = path.join(DIR, "data/events.json");
fs.copyFileSync(path.join(ROOT, "server/data/events.json"), EVENTS_FILE);
execFileSync("python3", ["-I", path.join(ROOT, "deploy/events/set_recharge_tiers.py"),
  path.join(ROOT, "deploy/events/single_recharge.json"), "--file=" + EVENTS_FILE], { stdio: "pipe" });
process.env.GAME_EVENTS_FILE = EVENTS_FILE;

const { sql } = require("../t7b_harness");
const SERVER = path.join(ROOT, "server");
const S = require(path.join(SERVER, "state"));
const W = require(path.join(SERVER, "wallet"));
const RG = require(path.join(SERVER, "recharge_gifts"));
const ACT = require(path.join(SERVER, "activity_store"));
const LS = require(path.join(SERVER, "live_state"));
const TUNE = require(path.join(SERVER, "tunables"));

let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const ID = (n) => 1830100 + n; // gói n (1..7)

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
  global.__player = S.attr;
  // Đá mới ô 4/5/6 (40103.. 40207..) chỉ trao khi gems.new_enabled=1 (state.newGemHidden, J170): test bật để kiểm quà.
  await TUNE.reload({ query: async () => ({ rows: [{ key: "gems.new_enabled", value: "1" }] }) });
  const real = Date.now.bind(Date);
  let skew = 0;
  Date.now = () => real() + skew * 1000;

  const proc = (n) => ACT.processList().find((x) => x.event_id === ID(n));
  const claim = (n) => handlers.ReceivedEventAward([0, ID(n)]);
  const rowsOk = ACT.ALL.filter((a) => a.kind === 1830);
  check(rowsOk.length === 12 && rowsOk.every((a) => a.types === 14 && a.pack_usd > 0 && a.pack_days === 30),
    "t1 12 dòng (J396 +$200) kind 1830 types 14 có pack_usd/pack_days=30 (có " + rowsOk.length + ")");
  // 18/11 (người chơi: "không có $800, mốc cao quá"): 1 gói $1.252 phải lời hơn 2 gói $500 cộng lại; tỉ lệ thưởng/$
  // của các gói lớn vẫn GIẢM dần (luật chống lạm phát 17/11); ghi chú nói rõ không có gói $800.
  {
    const kcOf = (a) => (a.rewards || []).filter((r) => Number(r.type) === 4).reduce((x, r) => x + Number(r.amount), 0);
    const cum = (usd) => rowsOk.filter((a) => a.pack_usd <= usd).reduce((x, a) => x + kcOf(a), 0);
    const PK = [[499.75, 50000], [799.99, 80000], [1249.75, 125000], [2499.75, 250000], [3749.75, 375000]];
    const ratio = PK.map(([u, kc]) => cum(u) / kc);
    check(cum(1249.75) > 2 * cum(499.75), "t2b 1 gói $1.252 (" + cum(1249.75) + " KC) > 2 gói $500 (" + 2 * cum(499.75) + ")");
    check(ratio.every((r, i) => i === 0 || r < ratio[i - 1]), "t2c tỉ lệ thưởng/gói giảm dần " + ratio.map((r) => Math.round(r * 100) + "%").join(" > "));
    const r1252 = rowsOk.find((a) => a.pack_usd === 1249.75);
    check(r1252 && /2 gói \$500/.test(r1252.content), "t2d ghi chú mốc $1.252 nói rõ lời hơn 2 gói $500");
  }
  check(LS.MISC_KINDS && LS.MISC_KINDS.packBuys && LS.MISC_KINDS.packBuys[0] === "progress", "t2 packBuys khai báo 'progress' (không bị xoá khi logout)");

  // Ví 0
  // T220: mốc NHẬN MIỄN PHÍ khi có một đơn mua gói ≥ giá mốc (sổ misc.recharge.log); không trừ ví.
  S.misc.wallet = { balance: 0, log: [] };
  if (S.misc.recharge) S.misc.recharge.log = [];
  const gold0 = Number(S.attr.gold) || 0, stone0 = Number(S.attr.stone) || 0;
  check(proc(1).process === 0 && proc(1).has_received === 0, "t3 chưa có đơn ⇒ process 0, chưa nhận");
  let r = claim(1);
  check(r && r.error && Number(S.attr.gold) === gold0, "t4 chưa có đơn ⇒ Nhận bị từ chối, vàng không đổi");
  // nạp ví $200 rồi mua gói KC $124.75 (3002) + 2 gói $24.75 (3001) như người chơi Eiji
  W.setCents(S.getState(), 50000, { usd: 500, kind: "topup" });
  check(proc(1).process === 0, "t5 chỉ nạp ví (chưa mua gói) ⇒ chưa mở mốc");
  // T225: mua THẺ (3104 Thẻ tuần vàng) KHÔNG mở mốc — chỉ gói kim cương lẻ 3001-3008.
  const oc = W.createOrder(S.getState(), 3104, {});
  check(oc && oc.paid === 1 && proc(1).process === 0, "t5c mua thẻ 3104 ⇒ KHÔNG mở mốc (" + JSON.stringify(oc).slice(0, 60) + ")");
  let o = W.createOrder(S.getState(), 3002, {});
  check(o && o.paid === 1, "t5b mua gói 3002 bằng ví " + JSON.stringify(o).slice(0, 80));
  W.createOrder(S.getState(), 3001, {}); W.createOrder(S.getState(), 3001, {});
  const bal = W.balanceOf(S.getState());
  const open = [1, 2, 3, 4, 5, 6, 7].map((n) => proc(n).process);
  check(open.join(",") === "1,1,1,1,1,0,0", "t6 đơn $124.75 mở mốc 0.99..99.99, không mở 149.99 trở lên (" + open + ")");
  r = claim(1);
  check(r && !r.error && Array.isArray(r.process_list), "t7 nhận mốc 0.99" + (r && r.error ? " " + JSON.stringify(r.error) : ""));
  check(W.balanceOf(S.getState()) === bal, "t8 nhận mốc KHÔNG trừ ví (" + W.balanceOf(S.getState()) + ")");
  check(Number(S.attr.gold) - gold0 === 100000 && Number(S.attr.stone) - stone0 >= 100, "t9 vàng +100.000, KC +100");
  check((S.items[10430] || 0) >= 10, "t10 chìa vàng 10430 +10");
  const secrets = S.secretsList().map((x) => x.equip_id);
  for (const g of [40101, 40201, 40301]) check(secrets.includes(g), "t11 trao ngọc " + g);
  check(proc(1).has_received === 1, "t12 has_received 1 sau khi nhận");
  const usd0 = RG.rechargeUsdOf(S.getState(), 0, 4e9);
  for (const n of [2, 3, 4, 5]) { r = claim(n); check(r && !r.error, "t13 nhận mốc " + n + (r && r.error ? " " + JSON.stringify(r.error) : "")); }
  check(RG.rechargeUsdOf(S.getState(), 0, 4e9) === usd0, "t14 nhận mốc không cộng thêm 3 Days/Weekly");
  r = claim(6);
  check(r && r.error, "t15 mốc 149.99 bị từ chối (đơn lớn nhất 124.75)");
  r = claim(1);
  check(r && r.error, "t17 nhận lại khi CHƯA có đơn mới ⇒ từ chối");
  // J296 (người dùng chốt 17/11): mua ĐƠN MỚI ⇒ mốc mở lại NGAY, không chờ 30 ngày (gói KC đã bị
  // J282 giới hạn 1 lần/ngày nên không cày được trong ngày).
  W.setCents(S.getState(), 50000, { usd: 500, kind: "topup" });   // nạp thêm ví để mua tiếp
  // Nhích đồng hồ 2 giây để đơn mới CHẮC CHẮN mới hơn lần nhận vừa rồi (sổ ví ghi theo GIÂY; người
  // chơi thật mua và nhận không bao giờ cùng một giây, còn test chạy liền nhau).
  skew = 2;
  const o3 = W.createOrder(S.getState(), 3003, {});   // 25.000 KC = $252
  check(o3 && o3.paid === 1, "t17b mua thêm gói 3003 ($252) trong cùng ngày — " + JSON.stringify(o3).slice(0, 160));
  const reopened = [1, 6, 7].map((n) => proc(n).process);
  check(reopened.join(",") === "1,1,0", "t17c đơn mới mở lại mốc 0.99 + 149.99 ngay (không chờ ngày), chưa đủ 299 (" + reopened + ")");
  r = claim(6);
  check(r && !r.error, "t17d nhận được mốc 149.99 nhờ ĐƠN MỚI" + (r && r.error ? " " + JSON.stringify(r.error) : ""));
  // Đơn $252 mở lại CẢ 6 mốc ≤ 149.99 (1..5 chưa nhận cho đơn này) ⇒ nhận nốt để trạng thái "đã nhận".
  const again = [1, 2, 3, 4, 5].map((n) => claim(n)).filter((x) => x && x.error);
  check(again.length === 0, "t17d2 đơn mới mở lại ĐỦ 6 mốc, nhận được cả 6 (lỗi: " + JSON.stringify(again) + ")");
  r = claim(6);
  check(r && r.error, "t17e nhận lại mốc 149.99 khi chưa có đơn mới hơn ⇒ từ chối");
  skew = 0;
  const copy = JSON.parse(JSON.stringify(S.misc));
  check(copy.packBuys && copy.packBuys[ID(1)] > 0, "t18 packBuys còn sau tuần tự hoá misc (lưu DB)");
  ACT.resetIfNewCycle(Math.floor(Date.now() / 1000) + 40 * 86400, S.getState());
  check(S.misc.packBuys && S.misc.packBuys[ID(1)] > 0, "t19 resetIfNewCycle KHÔNG xoá packBuys");
  skew = 31 * 86400;
  check(proc(1).has_received === 1 && proc(1).process === 0, "t20 +31 ngày KHÔNG có đơn mới: vẫn 'đã nhận', process 0");
  W.createOrder(S.getState(), 3001, { now: Math.floor(Date.now() / 1000) });
  check(proc(1).has_received === 0 && proc(1).process === 1 && proc(3).process === 1 && proc(4).process === 0,
    "t21 đơn mới $24.75 mở lại 0.99/4.99/19.99 ngay, không 49.99");
  r = claim(1);
  check(r && !r.error, "t22 +31 ngày + đơn mới: nhận lại được");
  skew = 0;
  check(RG.rechargeLogOf(S.getState()).some((e) => e.usd === 25), "t23 đơn 24.75 ghi sổ 25$ (round)");
  // 18/11: 4 mốc lớn khớp gói 3004–3007 (ngưỡng .75 = giá ConfigData; giá VPS 500/1252/2500/3752 ≥ ngưỡng).
  skew = 32 * 86400;
  W.setCents(S.getState(), 1000000, { usd: 10000, kind: "topup" });
  const o4 = W.createOrder(S.getState(), 3004, {});
  const op4 = [6, 7, 8].map((n) => proc(n).process);
  check(o4 && o4.paid === 1 && op4.join(",") === "1,1,0", "t24 đơn 3004 (50.000 KC) mở mốc $500, chưa mở $1.252 (" + op4 + ")");
  skew = 33 * 86400;
  const o7 = W.createOrder(S.getState(), 3007, {});
  const op7 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => proc(n).process);
  check(o7 && o7.paid === 1 && op7.every((x) => x === 1), "t25 đơn 3007 (375.000 KC) mở ĐỦ 11 mốc (" + op7 + ")");
  const mq0 = S.items[10040] || 0, st0 = Number(S.attr.stone) || 0;
  const sec0 = S.secretsList().filter((x) => x.equip_id === 40108).length;
  r = claim(11);
  check(r && !r.error, "t26 nhận mốc $3.752 (mốc 11)" + (r && r.error ? " " + JSON.stringify(r.error) : ""));
  check((S.items[10040] || 0) - mq0 === 15, "t27 Mật Quyển Ngày Lễ 10040 +15");
  check(Number(S.attr.stone) - st0 >= 40000, "t28 KC +40.000");
  check(S.secretsList().filter((x) => x.equip_id === 40108).length - sec0 === 2, "t29 Lục ngọc lv8 ×2");
  // t30: GIÁ THẬT VPS (goods_override.price_cents 18/11: 2800/12800/25200/50000/80000/125200/250000/375200) đi qua
  // đúng đường người chơi bấm mua: handler CreateOrder → wallet.prepare (đọc override) → createOrder.
  const OV = require(path.join(SERVER, "goods_override"));
  const VPS = { 3001: 2800, 3002: 12800, 3003: 25200, 3004: 50000, 3005: 125200, 3006: 250000, 3007: 375200, 3008: 80000 };
  for (const g of Object.keys(VPS)) {
    await sql("INSERT INTO goods_override(goods_id,name,drops,first_buy_stone,daily,price_cents) VALUES($1,'t218','[]',0,'[]',$2) " +
      "ON CONFLICT (goods_id) DO UPDATE SET price_cents=EXCLUDED.price_cents", [Number(g), VPS[g]], SCHEMA);
  }
  await OV.load(true);
  const buyReal = async (g) => {
    const h = handlers.CreateOrder([g]);
    const ctx = await h.__async;
    return h.done(ctx, null);
  };
  // gói → [mốc phải MỞ cao nhất, mốc KẾ TIẾP phải còn đóng]
  for (let n = 1; n <= 11; n++) if (proc(n).process === 1) claim(n); // dọn: nhận hết mốc đơn 3007 (t25) còn mở
  const want = [[3004, 7, 8], [3008, 8, 9], [3005, 9, 10], [3006, 10, 11], [3007, 11, null]];
  let day = 40;
  for (const [g, top, next] of want) {
    skew = (day++) * 86400;
    W.setCents(S.getState(), 2000000, { usd: 20000, kind: "topup" });
    const ob = await buyReal(g);
    const ok = ob && ob.paid === 1 && Math.round(ob.price_usd * 100) === VPS[g] && proc(top).process === 1 && (next === null || proc(next).process === 0);
    check(ok, "t30 bấm mua " + g + " giá VPS $" + VPS[g] / 100 + " ⇒ mở mốc " + top + (next ? ", mốc " + next + " còn đóng" : "") +
      " (" + JSON.stringify(ob).slice(0, 90) + " / " + [top, next].map((n) => n && proc(n).process) + ")");
    r = claim(top);
    check(r && !r.error, "t31 nhận được mốc " + top + " sau đơn " + g + (r && r.error ? " " + JSON.stringify(r.error) : ""));
  }
  await sql("DELETE FROM goods_override WHERE name='t218'", [], SCHEMA);
  OV.clear();
  skew = 0;
  Date.now = real;
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* bỏ */ }
  console.log("\nT218 " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
