// T310 — GÓI "80.000 Kim cương" $800 (goods 3008) + mốc Single Recharge $799.99 (18/11).
//
// Người chơi báo: không có gói giữa $500 và $1.252; mốc $799.99 mới thêm (J-cũ) không có GÓI NÀO mở được.
// Gói 3008 KHÔNG có trong ConfigData.json (file này không đi qua cập nhật nóng) ⇒ tạo bằng ghi đè admin:
//   · hàng dữ liệu: migration 020 (recharge_packages + goods_override), idempotent cho `update.sh`;
//   · client: Config.applyGoodsOverride dựng dòng goods từ template 3004 khi ConfigData thiếu id
//     (Config.js `cloneGoodsOf`), màn Nạp sắp theo GIÁ (ShopStone.js);
//   · server: wallet.goodsRow đọc goods_override khi ConfigData thiếu; DIAMOND_PACK_GOODS thêm 3008.
// Kiểm ở đây (server thật, handler thật):
//   (1) dữ liệu: 1 dòng goods_override + 1 dòng recharge_packages (trang admin đọc dòng này);
//   (2) giá/quà: priceOf = $800/200.000đ, dropRows = KC 80.000, "Nhận ngay" = KC 80.000;
//   (3) ví 0 ⇒ CreateOrder trả CK + QR, KHÔNG lỗi; đủ tiền ⇒ trừ đúng $800, sổ ví kind "buy" goods 3008;
//   (4) đơn $800 mở ĐÚNG 8 mốc (0.99…799.99), mốc $1.252 còn đóng; nhận từng mốc: KC/vàng/từng món/
//       ngọc KHỚP đúng dữ liệu mốc (hứa = nhận) + gói trao 80.000 KC (+80.000 lần đầu theo J166);
//   (5) nhận lại khi chưa có đơn mới ⇒ từ chối; đơn 3005 ($1.252) mở 9 mốc;
//   (6) tổng KC thưởng $800 (69.600) < $1.252 (99.600); 1 gói $1.252 > 2 gói $500; tỉ lệ 95>87>80>62>52%;
//   (7) J282: gói 3008 mua 1 lần/ngày; T225: mua THẺ không mở mốc; 3 sự kiện nạp cộng $800;
//   (8) J310 dịch misc.packBuys: người đã nhận mốc CŨ $1.252 (1830108) ⇒ mốc 8 ($800) + 9 ($1.252) đều
//       "đã nhận", không nhận 2 lần; người chưa nhận gì ⇒ không đổi; chạy 2 lần không dịch tiếp;
//   (9) admin sửa giá (price_cents) ⇒ server thu + client nhận cùng một số.
//
// Chạy tay: MOCK_PORT=53810 PGDATABASE=ninja_test node work/tools/tests/t310_pack_800.js
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T310_SCHEMA || PORTS.schema("t310");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const ROOT = path.join(__dirname, "../..");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "t310_"));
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
  const claim = (n) => handlers.ReceivedEventAward([0, ID(n)]);
  const row = (n) => ACT.ALL.find((a) => a.id === ID(n));
  const buyReal = async (g) => {
    const h = handlers.CreateOrder([g]);
    return h.done(await h.__async, null);
  };

  // (1) DỮ LIỆU — migration 020 phải có cả 2 bảng: trang admin đọc recharge_packages, ví/quà đọc goods_override.
  const ovRows = await sql("SELECT goods_id,name,price_cents,first_buy_stone,drops,daily FROM goods_override WHERE goods_id=3008", [], SCHEMA);
  const ov = ovRows[0] || {};
  const d0 = (ov.drops || [])[0] || {};
  check(ovRows.length === 1 && ov.name === "80.000 Kim cương" && Number(ov.price_cents) === 80000 &&
    Number(ov.first_buy_stone) === 80000 && Number(d0.type) === 5 && Number(d0.item_id) === 0 &&
    Number(d0.amount) === 80000 && Array.isArray(ov.daily) && ov.daily.length === 0,
    "t1 goods_override 3008: '80.000 Kim cương', $800, quà KC 80.000, quà ngày rỗng (" + JSON.stringify(ov).slice(0, 120) + ")");
  const pkRows = await sql("SELECT id,name,price_cents,enabled FROM recharge_packages WHERE id=3008", [], SCHEMA);
  check(pkRows.length === 1 && pkRows[0].enabled === true && Number(pkRows[0].price_cents) === 80000,
    "t2 recharge_packages 3008 có mặt + bật (trang admin 'Nạp & các gói' liệt kê từ bảng này)");
  await OV.load(true);
  check(!(S.CONFIG.goods || []).some((g) => Number(g.id) === 3008), "t3 ConfigData KHÔNG có 3008 (đúng: gói chỉ sống bằng ghi đè, không sửa file tĩnh)");
  const gr = W.goodsRow(3008);
  check(gr && gr.name === "80.000 Kim cương" && Number(gr.price) === 80000 && gr.category === 114 && gr.price_type === 3,
    "t4 wallet.goodsRow(3008) dựng dòng goods từ goods_override (" + JSON.stringify(gr) + ")");
  const price = W.priceOf(3008);
  check(price && price.kind === "goods" && price.usd === 800 && price.vnd === 200000 && price.need_vnd === 200000,
    "t5 priceOf(3008) = $800 = 200.000đ (" + JSON.stringify(price) + ")");
  const dr = W.dropRows(3008);
  check(Array.isArray(dr) && dr.length === 1 && Number(dr[0].amount) === 80000 && Number(dr[0].type) === 5,
    "t6 dropRows(3008) = KC 80.000 (" + JSON.stringify(dr) + ")");
  const clientOv = (OV.forClient().goods || []).find((g) => Number(g.id) === 3008);
  check(clientOv && Number(clientOv.price_cents) === 80000 && Number(clientOv.drops[0].amount) === 80000 &&
    Number(clientOv.drops[0].first_buy_extra_stone) === 80000,
    "t7 gói Login gửi client: price_cents 80000 + quà 80.000 + lần đầu 80.000 (Config.js dựng dòng goods từ đây)");
  check(ACT.DIAMOND_PACK_GOODS.has(3008), "t8 DIAMOND_PACK_GOODS có 3008 (đơn 3008 mới mở được mốc)");
  check(LS.MISC_KINDS.packBuysV && LS.MISC_KINDS.packBuysV[0] === "progress", "t9 misc.packBuysV khai báo 'progress' (sống qua logout)");
  const rowsOk = ACT.ALL.filter((a) => a.kind === 1830);
  check(rowsOk.length === 12 && row(8).pack_usd === 799.99, "t10 dải 12 mốc (J396 thêm $200 id 1830112), mốc 8 = $799.99 (có " + rowsOk.length + ")");

  // (3)(4) ĐƠN THẬT bằng handler CreateOrder, ví $ thật trong state.
  S.misc.wallet = { balance: 0, log: [] };
  if (S.misc.recharge) S.misc.recharge.log = [];
  const broke = await buyReal(3008);
  check(broke && broke.paid === 0 && broke.price_usd === 800 && broke.need_vnd === 200000 && !!broke.content,
    "t11 ví 0: trả CK + QR $800, KHÔNG phải lỗi (" + JSON.stringify(broke).slice(0, 110) + ")");
  W.setCents(S.getState(), 100000, { usd: 1000, kind: "topup" });   // ví $1.000
  // T225: mua THẺ không mở mốc.
  const card = await buyReal(3104);
  check(card && card.paid === 1 && [1, 2, 3, 4, 5, 6, 7, 8].every((n) => proc(n).process === 0),
    "t12 mua thẻ 3104 ($120) KHÔNG mở mốc nào (" + JSON.stringify(card).slice(0, 60) + ")");

  const usd0 = RG.rechargeUsdOf(S.getState(), 0, 4e9);
  const bal0 = W.balanceOf(S.getState());
  const before = snap();
  const promisedPack = expectOf(W.rewardsOf(3008, S.getState(), true));   // lần đầu: 80.000 + 80.000
  const ob = await buyReal(3008);
  check(ob && ob.paid === 1 && ob.price_usd === 800 && (ob.rewards || []).some((r) => Number(r.type) === 5 && Number(r.amount) === 80000),
    "t13 CreateOrder 3008: paid 1, giá thu $800, reply kèm quà KC 80.000 (need_vnd chỉ trả khi thiếu tiền: t11)");
  check(Math.round((bal0 - W.balanceOf(S.getState())) * 100) === 80000, "t14 ví trừ đúng $800 (" + (bal0 - W.balanceOf(S.getState())) + "$)");
  // Gói trao KC ngay trong đơn (type 5 của goods_override + "Nhận ngay" lần đầu) — chốt TRƯỚC khi nhận mốc.
  const afterBuy = snap();
  check(afterBuy.stone - before.stone === promisedPack.stone && afterBuy.stone - before.stone === 160000 &&
    afterBuy.gold === before.gold, "t14b gói $800 trao KC hứa " + promisedPack.stone + " = nhận " + (afterBuy.stone - before.stone) +
    " (80.000 + 80.000 lần đầu), không kèm vàng");
  const log = (S.misc.wallet.log || []).filter((e) => String(e.kind) === "buy" && Number(e.goods_id) === 3008);
  check(log.length === 1 && Number(log[0].usd) === -800 && Number(log[0].vnd) === -200000,
    "t15 sổ ví: kind 'buy' goods_id 3008 usd -800 vnd -200000 (" + JSON.stringify(log[0]) + ")");
  check(RG.rechargeUsdOf(S.getState(), 0, 4e9) - usd0 === 800, "t16 đơn $800 cộng vào 3 sự kiện nạp (Days/Weekly/Nạp Mỗi Ngày)");
  const open = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => proc(n).process);
  check(open.join(",") === "1,1,1,1,1,1,1,1,0,0,0", "t17 đơn $800 mở ĐÚNG 8 mốc 0.99…799.99, chưa mở $1.252 trở lên (" + open + ")");
  check([1, 2, 3, 4, 5, 6, 7, 8].every((n) => proc(n).has_received === 0), "t18 8 mốc chưa nhận ⇒ has_received 0");
  // Nhận từng mốc: so TỪNG món với dữ liệu mốc (client hiện đúng danh sách này).
  let claimBad = [];
  for (let n = 1; n <= 8; n++) {
    const b = snap();
    const r = claim(n);
    if (!r || r.error) { claimBad.push(n + ":" + JSON.stringify(r && r.error)); continue; }
    cmpBag(b, snap(), expectOf(row(n).rewards), "t19." + n);
  }
  check(claimBad.length === 0, "t19 nhận được cả 8 mốc (lỗi: " + JSON.stringify(claimBad) + ")");
  // Gói 3008 trao KC "Nhận ngay" 80.000 + 80.000 lần đầu — hứa = nhận.
  const packGot = snap();
  check(packGot.stone - before.stone === 160000 + 69600, "t20 tổng KC nhận = 160.000 của gói + 69.600 của 8 mốc (" + (packGot.stone - before.stone) + ")");
  check(packGot.gold - before.gold === expectOf(rowsOk.filter((a) => a.id <= ID(8)).flatMap((a) => a.rewards)).gold,
    "t21 tổng vàng 8 mốc khớp dữ liệu (" + (packGot.gold - before.gold) + ")");
  check(claim(8).error && claim(1).error, "t23 nhận lại mốc khi CHƯA có đơn mới ⇒ từ chối");
  check(proc(8).has_received === 1 && proc(9).has_received === 0, "t24 mốc 8 đã nhận, mốc 9 ($1.252) chưa");
  // J282: gói KC 1 lần/ngày (3008 y như 3001-3007).
  const againSameDay = await buyReal(3008);
  check(againSameDay && againSameDay.error && /hôm nay đã mua/.test(JSON.stringify(againSameDay.error)),
    "t25 mua 3008 lần 2 trong cùng ngày bị chặn (" + JSON.stringify(againSameDay && againSameDay.error) + ")");

  // (5) Đơn $1.252 mở 9 mốc; mốc 9 nhận được.
  skew = 86400;
  W.setCents(S.getState(), 300000, { usd: 3000, kind: "topup" });   // nạp thêm ví
  const o5 = await buyReal(3005);
  const open5 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => proc(n).process);
  // Giá 3005 ở đây = ConfigData ($1.249,75); VPS đặt $1.252 bằng ghi đè admin — t218 kiểm đường đó.
  check(o5 && o5.paid === 1 && Math.round(o5.price_usd * 100) === 124975 && open5.join(",") === "1,1,1,1,1,1,1,1,1,0,0",
    "t26 đơn 3005 ($1.252) mở ĐỦ 9 mốc (" + open5 + " / " + JSON.stringify(o5).slice(0, 90) + ")");
  const b9 = snap();
  const r9 = claim(9);
  check(r9 && !r9.error, "t27 nhận mốc 9 ($1.252)" + (r9 && r9.error ? " " + JSON.stringify(r9.error) : ""));
  cmpBag(b9, snap(), expectOf(row(9).rewards), "t28");

  // (6) Cân bằng thưởng: mốc $800 phải nằm GIỮA $500 và $1.252 (không phá luật chống lạm phát).
  const kcOf = (a) => (a.rewards || []).filter((r) => Number(r.type) === 4).reduce((x, r) => x + Number(r.amount), 0);
  const cum = (usd) => rowsOk.filter((a) => a.pack_usd <= usd).reduce((x, a) => x + kcOf(a), 0);
  check(cum(799.99) === 71600 && cum(1249.75) === 101600, "t29 tổng KC thưởng tới $800 = 71.600 < tới $1.252 = 101.600 (J396: +2.000 mốc $200)");
  const PK = [[499.75, 50000], [799.99, 80000], [1249.75, 125000], [2499.75, 250000], [3749.75, 375000]];
  const ratio = PK.map(([u, kc]) => cum(u) / kc);
  check(ratio.every((r, i) => i === 0 || r < ratio[i - 1]) &&
    ratio.map((r) => Math.round(r * 100)).join(",") === "99,90,81,63,52",
    "t30 tỉ lệ thưởng/giá giảm dần " + ratio.map((r) => Math.round(r * 100) + "%").join(" > "));
  check(cum(1249.75) > 2 * cum(499.75), "t31 1 gói $1.252 (" + cum(1249.75) + " KC) > 2 gói $500 (" + 2 * cum(499.75) + ")");

  // (8) DỊCH misc.packBuys: người ĐÃ nhận mốc cũ 1830108 ($1.252 cũ) — nay mốc đó tách thành 8 ($800) + 9 ($1.252).
  const nowT = Math.floor(Date.now() / 1000);
  S.misc.packBuys = { 1830108: nowT };
  delete S.misc.packBuysV;
  const pl = ACT.processList();
  check(S.misc.packBuysV === 2 && S.misc.packBuys[1830108] === nowT && S.misc.packBuys[1830109] === nowT,
    "t32 người đã nhận mốc CŨ $1.252 ⇒ dịch sang mốc 8 + 9 (" + JSON.stringify(S.misc.packBuys) + ")");
  check(ACT.processOf(row(8), ACT.progress(), S.getState()) === 0 && ACT.processOf(row(9), ACT.progress(), S.getState()) === 0,
    "t33 sau dịch: mốc 8 và 9 KHÔNG mở lại (không nhận 2 lần cho đơn cũ)");
  const dbNow = await sql("SELECT progress FROM activity_progress WHERE player_id=$1 AND event_id=$2", [S.currentPlayerId(), ID(8)], SCHEMA).catch(() => []);
  check(ACT.packActive(S.getState(), row(8)) && ACT.packActive(S.getState(), row(9)),
    "t34 packActive(8) + packActive(9) = đã nhận" + (dbNow && dbNow.length ? " (DB " + JSON.stringify(dbNow[0]) + ")" : ""));
  check(pl.find((x) => x.event_id === ID(8)).has_received === 1, "t35 danh sách trả client: mốc 8 has_received 1");
  S.misc.packBuys = { 1830108: nowT };
  delete S.misc.packBuysV;
  ACT.processList();
  ACT.processList();   // chạy lần 2
  check(S.misc.packBuys[1830109] === nowT && S.misc.packBuys[1830110] === undefined,
    "t36 chạy 2 lần KHÔNG dịch tiếp (1830109 không thành 1830110)");
  // Người CHƯA nhận gì: không thêm rác, không lỗi.
  const fresh = { misc: {} };
  ACT.migratePackBuys(fresh);
  check(fresh.misc.packBuysV === 2 && Object.keys(fresh.misc.packBuys).length === 0 &&
    ACT.packActive(fresh, row(8)) === false, "t37 người chưa nhận gì ⇒ packBuys rỗng, chưa nhận mốc nào");
  // Người đã ở BẢN MỚI (packBuysV=2) nhận mốc id mới 9 ⇒ không dịch gì thêm.
  S.misc.packBuys = { 1830109: nowT };
  S.misc.packBuysV = 2;
  ACT.migratePackBuys(S.getState());
  check(S.misc.packBuys[1830109] === nowT && S.misc.packBuys[1830110] === undefined,
    "t38 đã ở bản mới (packBuysV=2) ⇒ id 9 giữ nguyên, không dịch thành 10");

  // Review J310: code lên VPS TRƯỚC khi áp file 11 mốc (file còn 10 mốc cũ) ⇒ KHÔNG dịch, cờ chưa đặt;
  // áp file 11 mốc xong ⇒ dịch đúng 1 lần.
  {
    const oldJson = path.join(DIR, "old10.json");
    fs.writeFileSync(oldJson, execFileSync("git", ["-C", ROOT, "show", "074a0907~1:work/deploy/events/single_recharge.json"]));
    execFileSync("python3", ["-I", path.join(ROOT, "deploy/events/set_recharge_tiers.py"), oldJson, "--file=" + EVENTS_FILE], { stdio: "pipe" });
    ACT.reload();
    const early = { misc: { packBuys: { 1830108: nowT, 1830109: nowT } } };
    ACT.migratePackBuys(early);
    check(early.misc.packBuysV === undefined && early.misc.packBuys[1830108] === nowT && early.misc.packBuys[1830110] === undefined,
      "t38b file còn 10 mốc ⇒ KHÔNG dịch, chưa đặt cờ (" + JSON.stringify(early.misc) + ")");
    execFileSync("python3", ["-I", path.join(ROOT, "deploy/events/set_recharge_tiers.py"),
      path.join(ROOT, "deploy/events/single_recharge.json"), "--file=" + EVENTS_FILE], { stdio: "pipe" });
    ACT.reload();
    ACT.migratePackBuys(early);
    check(early.misc.packBuysV === 2 && early.misc.packBuys[1830109] === nowT && early.misc.packBuys[1830110] === nowT,
      "t38c áp file 11 mốc ⇒ dịch đúng 1 lần (" + JSON.stringify(early.misc.packBuys) + ")");
  }

  // (9) ADMIN sửa giá gói 3008 (J162: một số cho cả server thu và client hiện).
  await sql("UPDATE goods_override SET price_cents=90000 WHERE goods_id=3008", [], SCHEMA);
  await OV.load(true);
  const p9 = W.priceOf(3008);
  const c9 = (OV.forClient().goods || []).find((g) => Number(g.id) === 3008);
  check(p9.usd === 900 && p9.need_vnd === 225000 && Number(c9.price_cents) === 90000,
    "t39 admin đặt $900 ⇒ server thu $900/225.000đ, client nhận price_cents 90000");
  await sql("UPDATE goods_override SET price_cents=80000 WHERE goods_id=3008", [], SCHEMA);
  await OV.load(true);
  check(W.priceOf(3008).usd === 800, "t40 trả giá $800 ⇒ về đúng");

  S.misc.packBuys = {};
  delete S.misc.packBuysV;
  skew = 0;
  Date.now = real;
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* bỏ */ }
  console.log("\nT310 " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
