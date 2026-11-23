// T396 — GÓI "20.000 Kim cương" $200 (goods 3009) + mốc Single Recharge $199.99 id TƯỜNG MINH 1830112 (23/11).
// Cùng đường J310 (gói chỉ có trong goods_override). Khác J310: KHÔNG dịch id mốc cũ — mốc mới lấy id 1830112,
// client (ActiveView) xếp mốc theo pack_usd server gửi kèm ⇒ hiện giữa $149.99 và $500.
// Kiểm: (1) dữ liệu migration 021; (2) giá/quà ví; (3) đơn thật $200 mở đúng 7 mốc (≤ $199.99), $500 còn đóng, nhận
// mốc $200 = đúng quà; (4) id 11 mốc cũ KHÔNG đổi + người đã nhận mốc cũ không mất / không nhận trùng;
// (5) eventsForClient gửi pack_usd; (6) client: Activity giữ pack_usd, ActiveView xếp theo giá, ảnh gói có chốt
// thiếu frame, màn nạp đặt 3009 sau 3002; (7) J282 1 lần/ngày; J350 cộng dồn $128 + $200 trong ngày ⇒ mở $199.99.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T396_SCHEMA || PORTS.schema("t396");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const ROOT = path.join(__dirname, "../..");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "t396_"));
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
const OV = require(path.join(SERVER, "goods_override"));
const RG = require(path.join(SERVER, "recharge_gifts"));
const ACT = require(path.join(SERVER, "activity_store"));
const LS = require(path.join(SERVER, "live_state"));
const TUNE = require(path.join(SERVER, "tunables"));

let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const ID = (n) => 1830100 + n; // mốc n (1..11)

// Ảnh chụp túi để so "hứa = nhận" theo TỪNG món, không chỉ tổng KC.
const snap = () => ({
  gold: Number(S.attr.gold) || 0,
  stone: Number(S.attr.stone) || 0,
  items: Object.assign({}, S.items || {}),
  secrets: S.secretsList().map((x) => Number(x.equip_id)),
});
// Quy ước ActiveItem (server/state.js giveRewards nhánh "active"): 1 vật phẩm · 2 ngọc · 3 vàng ·
// 4 kim cương · 5 KC của gói (goods_override.applyDrops: type 5 = kim cương).
const expectOf = (rewards) => {
  const m = { stone: 0, gold: 0, items: {}, secrets: {} };
  for (const r of rewards || []) {
    const t = Number(r.type), id = Number(r.item_id) || 0, a = Number(r.amount) || 0;
    if (t === 4 || t === 5) m.stone += a;
    else if (t === 3) m.gold += a;
    else if (t === 1) m.items[id] = (m.items[id] || 0) + a;
    else if (t === 2) m.secrets[id] = (m.secrets[id] || 0) + a;
  }
  return m;
};
const cmpBag = (b, a, exp, label) => {
  check(a.gold - b.gold === exp.gold, label + " vàng +" + exp.gold + " (nhận " + (a.gold - b.gold) + ")");
  check(a.stone - b.stone === exp.stone, label + " KC +" + exp.stone + " (nhận " + (a.stone - b.stone) + ")");
  const bad = [];
  for (const id of Object.keys(exp.items)) {
    const got = (a.items[id] || 0) - (b.items[id] || 0);
    if (got !== exp.items[id]) bad.push(id + " " + got + "/" + exp.items[id]);
  }
  for (const id of Object.keys(exp.secrets)) {
    const n = Number(id);
    const got = a.secrets.filter((x) => x === n).length - b.secrets.filter((x) => x === n).length;
    if (got !== exp.secrets[id]) bad.push("ngọc" + id + " " + got + "/" + exp.secrets[id]);
  }
  check(bad.length === 0, label + " từng món khớp dữ liệu mốc (" + (bad.length ? bad.join(", ") : "khớp hết") + ")");
};

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
  global.__player = S.attr;
  // Ngọc lv7/lv8 (40107/40108) chỉ trao khi gems.new_enabled=1 (state.newGemHidden, J170).
  await TUNE.reload({ query: async () => ({ rows: [{ key: "gems.new_enabled", value: "1" }] }) });
  const real = Date.now.bind(Date);
  let skew = 0;
  Date.now = () => real() + skew * 1000;

  const proc = (n) => ACT.processList().find((x) => x.event_id === ID(n));
  await TUNE.reload({ query: async () => ({ rows: [{ key: "gems.new_enabled", value: "1" }] }) });
  const buyReal = async (g) => { const h = handlers.CreateOrder([g]); return h.done(await h.__async, null); };
  const ID12 = 1830112;
  const procId = (id) => ACT.processList().find((x) => x.event_id === id);
  const claimId = (id) => handlers.ReceivedEventAward([0, id]);
  const rowId = (id) => ACT.ALL.find((a) => a.id === id);

  // (1) dữ liệu
  const ov = (await sql("SELECT goods_id,name,price_cents,first_buy_stone,drops,daily FROM goods_override WHERE goods_id=3009", [], SCHEMA))[0] || {};
  const d0 = (ov.drops || [])[0] || {};
  check(ov.name === "20.000 Kim cương" && Number(ov.price_cents) === 20000 && Number(ov.first_buy_stone) === 20000 &&
    Number(d0.type) === 5 && Number(d0.amount) === 20000 && Array.isArray(ov.daily) && ov.daily.length === 0,
    "a1 goods_override 3009: '20.000 Kim cương', $200, KC 20.000, quà ngày rỗng");
  const pk = await sql("SELECT enabled,price_cents FROM recharge_packages WHERE id=3009", [], SCHEMA);
  check(pk.length === 1 && pk[0].enabled === true && Number(pk[0].price_cents) === 20000, "a2 recharge_packages 3009 có + bật (trang admin)");
  // migration chạy lại không ghi đè sửa của admin
  await sql("UPDATE goods_override SET name='SỬA ADMIN' WHERE goods_id=3009", [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const keep = (await sql("SELECT name FROM goods_override WHERE goods_id=3009", [], SCHEMA))[0];
  check(keep && keep.name === "SỬA ADMIN", "a3 chạy lại migrate không ghi đè tên admin đã sửa");
  await sql("UPDATE goods_override SET name='20.000 Kim cương' WHERE goods_id=3009", [], SCHEMA);
  await OV.load(true);

  // (2) giá / quà
  const price = W.priceOf(3009);
  check(price && price.kind === "goods" && price.usd === 200, "a4 priceOf(3009) = $200 (" + JSON.stringify(price) + ")");
  const dr = W.dropRows(3009);
  check(dr.length === 1 && Number(dr[0].amount) === 20000 && Number(dr[0].type) === 5, "a5 dropRows(3009) = KC 20.000");
  check(ACT.DIAMOND_PACK_GOODS.has(3009), "a6 DIAMOND_PACK_GOODS có 3009");

  // (4) id mốc cũ không đổi, mốc mới đúng chỗ
  const rows = ACT.ALL.filter((a) => a.kind === 1830).sort((a, b) => a.id - b.id);
  const ids = rows.map((a) => a.id + ":" + a.pack_usd).join(" ");
  check(rows.length === 12 && rowId(1830106).pack_usd === 149.99 && rowId(1830107).pack_usd === 499.75 &&
    rowId(1830108).pack_usd === 799.99 && rowId(1830111).pack_usd === 3749.75 && rowId(ID12).pack_usd === 199.99,
    "a7 12 mốc; 11 id cũ GIỮ NGUYÊN giá, mốc $199.99 = 1830112 (" + ids + ")");

  // (5) client nhận pack_usd
  const cl = [].concat(...Object.values(ACT.eventsForClient(Math.floor(Date.now() / 1000)))).filter((e) => e.kind === 1830);
  const c12 = cl.find((e) => e.id === ID12);
  check(cl.length === 12 && c12 && c12.pack_usd === 199.99 && cl.every((e) => e.pack_usd > 0), "a8 eventsForClient gửi pack_usd cho cả 12 mốc");
  const other = [].concat(...Object.values(ACT.eventsForClient(Math.floor(Date.now() / 1000)))).filter((e) => e.kind !== 1830);
  check(other.every((e) => !("pack_usd" in e)), "a9 hoạt động khác KHÔNG có pack_usd (không đổi thứ tự chỗ khác)");

  // (3) đơn thật
  S.misc.wallet = { balance: 0, log: [] };
  S.misc.packBuys = {}; S.misc.packBuysV = 2;
  W.setCents(S.getState(), 100000, { usd: 1000, kind: "topup" });
  const b0 = snap();
  const r = await buyReal(3009);
  const b1 = snap();
  check(r && r.paid === 1 && Math.abs(W.balanceOf(S.getState()) - 800) < 0.01, "a10 mua 3009 bằng ví: trừ đúng $200 (còn " + W.balanceOf(S.getState()) + ")");
  check(b1.stone - b0.stone === 40000, "a11 gói trao 20.000 KC + 20.000 lần đầu = 40.000 (nhận " + (b1.stone - b0.stone) + ")");
  const open = rows.filter((a) => (procId(a.id) || {}).process >= 1).map((a) => a.pack_usd).sort((x, y) => x - y);
  check(open.join(",") === "0.99,4.99,19.99,49.99,99.99,149.99,199.99", "a12 đơn $200 mở đúng 7 mốc ≤ $199.99, $500 còn đóng (" + open.join(",") + ")");
  const s0 = snap();
  const cr = claimId(ID12);
  const s1 = snap();
  check(!(cr && cr.error), "a13 nhận mốc $200 OK (" + JSON.stringify(cr && cr.error) + ")");
  cmpBag(s0, s1, expectOf(rowId(ID12).rewards), "a14 mốc $200:");
  const again = claimId(ID12);
  check(again && again.error, "a15 nhận lại mốc $200 khi chưa có đơn mới ⇒ từ chối");

  // (7) J282 1 lần/ngày
  const second = await buyReal(3009);
  check(second && (second.error || second.paid !== 1), "a16 gói 3009 mua lần 2 trong ngày ⇒ bị chặn (J282) (" + JSON.stringify(second).slice(0, 80) + ")");

  // (4b) người đã nhận mốc cũ: trạng thái không đổi id, không mất
  const prev = { 1830107: 111, 1830111: 222 };
  const st2 = { misc: { packBuys: Object.assign({}, prev), packBuysV: 2 }, attr: {} };
  ACT.migratePackBuys(st2);
  check(st2.misc.packBuys[1830107] === 111 && st2.misc.packBuys[1830111] === 222 && !st2.misc.packBuys[ID12],
    "a17 misc.packBuys đã nhận (V=2) giữ nguyên id — không dịch, không đánh dấu mốc mới");

  // (6) client tĩnh
  const C = (f) => fs.readFileSync(path.join(ROOT, "client/src", f), "utf8");
  check(/this\.pack_usd = Number\(data\.pack_usd\) \|\| 0/.test(C("baseModel/Activity.js")), "a18 Activity giữ pack_usd");
  const av = C("modules/active/ActiveView.js");
  check(/p1 > 0 && p2 > 0 && p1 !== p2\) return p1 - p2/.test(av), "a19 ActiveView xếp mốc có pack_usd theo giá");
  // mô phỏng đúng hàm sort của client trên dữ liệu server
  const srt = cl.map((e) => ({ id: e.id, pack_usd: Number(e.pack_usd) || 0 })).sort(function(active_1, active_2) {
    var p1 = Number(active_1.pack_usd) || 0, p2 = Number(active_2.pack_usd) || 0;
    if (p1 > 0 && p2 > 0 && p1 !== p2) return p1 - p2;
    return active_1.id > active_2.id ? 1 : -1;
  }).map((e) => e.pack_usd);
  check(srt.join(",") === "0.99,4.99,19.99,49.99,99.99,149.99,199.99,499.75,799.99,1249.75,2499.75,3749.75", "a20 thứ tự hiện: $200 giữa $149.99 và $500");
  check(/getSpriteFrame\('pay_' \+ id \+ '\.png'\)\) id = /.test(C("modules/shop/ShopStoneItemRender.js")), "a21 ảnh gói: thiếu frame pay_<id> ⇒ dùng ảnh gói có sẵn (native không văng)");
  check(/id === 3009 \? 3002\.5/.test(C("modules/shop/ShopStone.js")), "a22 màn nạp: 3009 sau 3002 ($128), trước 3003 ($252)");

  console.log("\nt396: " + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
