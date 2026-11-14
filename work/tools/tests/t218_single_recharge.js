// T218 — Single Recharge (kind 1830): 7 gói Diamond Pack mua bằng VÍ $ (14/11).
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
  check(rowsOk.length === 7 && rowsOk.every((a) => a.types === 14 && a.pack_usd > 0 && a.pack_days === 30),
    "t1 7 dòng kind 1830 types 14 có pack_usd/pack_days=30 (có " + rowsOk.length + ")");
  check(LS.MISC_KINDS && LS.MISC_KINDS.packBuys && LS.MISC_KINDS.packBuys[0] === "progress", "t2 packBuys khai báo 'progress' (không bị xoá khi logout)");

  // Ví 0
  S.misc.wallet = { balance: 0, log: [] };
  const gold0 = Number(S.attr.gold) || 0, stone0 = Number(S.attr.stone) || 0;
  check(proc(1).process === 0 && proc(1).has_received === 0, "t3 ví 0 ⇒ process 0, chưa nhận");
  let r = claim(1);
  check(r && r.error && /Số dư ví không đủ/.test(JSON.stringify(r.error)) && W.balanceOf(S.getState()) === 0 &&
    Number(S.attr.gold) === gold0, "t4 ví 0 ⇒ Nhận bị từ chối (thiếu ví), ví/vàng không đổi");

  // Nạp ví $5
  W.setCents(S.getState(), 500, { usd: 5, kind: "topup" });
  check(proc(1).process === 1 && proc(2).process === 1 && proc(3).process === 0, "t5 ví $5 ⇒ process 1 cho 0.99 & 4.99, 0 cho 19.99");

  // Mua 0.99
  const before = JSON.stringify([S.items, S.attr]);
  const usd0 = RG.rechargeUsdOf(S.getState(), 0, 4e9), cnt0 = RG.rechargeCountOf(S.getState());
  r = claim(1);
  check(r && !r.error && Array.isArray(r.process_list), "t6 mua 0.99 thành công" + (r && r.error ? " " + JSON.stringify(r.error) : ""));
  check(Math.abs(W.balanceOf(S.getState()) - 4.01) < 1e-9, "t7 ví còn 4.01 (có " + W.balanceOf(S.getState()) + ")");
  check(Number(S.attr.gold) - gold0 === 100000, "t8 vàng +100.000");
  check(Number(S.attr.stone) - stone0 === 100, "t9 kim cương +100");
  check((S.items[10430] || 0) >= 10, "t10 chìa vàng 10430 +10 (túi " + (S.items[10430] || 0) + ")");
  const after = JSON.stringify([S.items, S.attr]);
  const secrets = S.secretsList().map((x) => x.equip_id);
  for (const g of [40101, 40201, 40301]) check(secrets.includes(g) && after !== before, "t11 trao ngọc " + g + " (secretsList)");
  check(proc(1).has_received === 1, "t12 has_received 1 sau khi mua");
  const log = S.misc.recharge.log;
  check(log.length && log[log.length - 1].usd === 1, "t13 misc.recharge.log có dòng usd 1 (0.99 làm tròn)");
  check(RG.rechargeUsdOf(S.getState(), 0, 4e9) === usd0 + 1 && RG.rechargeCountOf(S.getState()) === cnt0 + 1,
    "t14 rechargeUsdOf +1 và count +1 (3 Days types 1 thấy)");
  const wl = S.misc.wallet.log; const last = wl[wl.length - 1];
  check(last.kind === "buy" && last.event_id === ID(1) && last.usd === -0.99, "t15 sổ ví ghi buy event_id");
  // Mua lại
  const bal1 = W.balanceOf(S.getState());
  r = claim(1);
  check(r && r.error && W.balanceOf(S.getState()) === bal1, "t17 mua lại trong 30 ngày ⇒ từ chối, ví không đổi");
  // Logout/login: packBuys sống qua JSON
  const copy = JSON.parse(JSON.stringify(S.misc));
  check(copy.packBuys && copy.packBuys[ID(1)] > 0, "t18 packBuys còn sau tuần tự hoá misc (lưu DB)");
  ACT.resetIfNewCycle(Math.floor(Date.now() / 1000) + 40 * 86400, S.getState());
  check(S.misc.packBuys && S.misc.packBuys[ID(1)] > 0, "t19 resetIfNewCycle KHÔNG xoá packBuys");
  // +29 ngày vẫn khoá, +31 ngày mua lại được
  skew = 29 * 86400;
  check(proc(1).has_received === 1, "t20 +29 ngày: vẫn đã mua");
  skew = 31 * 86400;
  check(proc(1).has_received === 0, "t21 +31 ngày: has_received 0 (hết khoá trượt)");
  r = claim(1);
  check(r && !r.error && Math.abs(W.balanceOf(S.getState()) - 3.02) < 1e-9, "t22 +31 ngày: mua lại được, ví 3.02 (có " + W.balanceOf(S.getState()) + ")");
  // Làm tròn 4.99 -> 5
  skew = 0;
  W.setCents(S.getState(), 1999, { usd: 19.99, kind: "topup" });
  const u1 = RG.rechargeUsdOf(S.getState(), 0, 4e9);
  claim(3);
  check(RG.rechargeUsdOf(S.getState(), 0, 4e9) === u1 + 20, "t23 gói 19.99 cộng 20$ (round)");
  check(RG.rechargeUsdOf(S.getState(), 0, 4e9) >= 0, "t24 sổ hợp lệ");
  Date.now = real;
  try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) { /* bỏ */ }
  console.log("\nT218 " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
