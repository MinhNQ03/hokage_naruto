// T291 — LÀM TRÒN GIÁ pack kim cương (J291). Người dùng 17/11: "2.500 KC 24.75$ = 6.188 VND → làm tròn
// lên 7k = 28$; 124.75$ = 31.188 VND → 32k = $128; các gói KC lẻ cũng vậy".
//
// Luật: LÀM TRÒN VND LÊN bậc 1.000 (1.000 VND = 4$ theo tỉ lệ ví, wallet.js RATE_USD/RATE_VND) ⇒ giá vừa
// tròn nghìn VND vừa tròn đô. Ghi vào `goods_override.price_cents` (server thu + client hiện cùng một
// nguồn, J162) và `recharge_packages.price_cents`; quà của gói CHÉP NGUYÊN từ ConfigData `goods_drop`.
//
// Kiểm: (a) mặc định chỉ nhóm kim cương (category 114), dry-run KHÔNG ghi; (b) --apply ghi đúng giá;
// (c) quà không đổi (drops chép từ ConfigData, first_buy giữ); (d) giá ví thu = giá hiện = 28$/7.000 VND;
// (e) chạy lại không đổi gì; (f) gói "Siêu giảm giá" (category 1) không bị đụng.
//
// Cách chạy: PGDATABASE=ninja_test MOCK_PORT=53931 node work/tools/tests/t291_round_goods_prices.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const ROOT = path.join(__dirname, "../..");
// Module game (wallet/goods_override) đọc PG* lúc require ⇒ phải trỏ schema test TRƯỚC khi require.
const SCHEMA = process.env.T291_SCHEMA || PORTS.schema("j291", "T291_SCHEMA");
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(51, "T291_MOCK_PORT"),
  adminPort: PORTS.adminPort(51, "T291_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const SCRIPT = path.join(ROOT, "deploy/round_goods_prices.js");
const run = (args) => execFileSync(process.execPath, [SCRIPT].concat(args || []), {
  cwd: ROOT,
  encoding: "utf8",
  env: Object.assign({}, process.env, {
    PGDATABASE: PORTS.testDatabase(),
    PGOPTIONS: "-c search_path=" + H.schema + ",public",
  }),
  timeout: 120000,
});
const ov = async (id) => (await pg("SELECT goods_id, name, drops, first_buy_stone, price_cents FROM goods_override WHERE goods_id = $1", [id]))[0] || null;

(async () => {
  try {
    // ===== (a) TĨNH: script chỉ đụng nhóm kim cương, có --dry-run mặc định =========
    const src = fs.readFileSync(SCRIPT, "utf8");
    H.check("(a) mặc định chỉ nhóm KIM CƯƠNG (category 114), gói khác cần --all",
      /DIAMOND_CATEGORY = 114/.test(src) && /!ALL_GOODS && Number\(g\.category\) !== DIAMOND_CATEGORY/.test(src), "");
    H.check("(a) mặc định KHÔNG ghi DB (phải có --apply) + có in bảng giá cũ → mới",
      /const APPLY = opt\.apply === true/.test(src) && /→/.test(src), "");
    H.check("(a) quy đổi đúng tỉ lệ ví 1.000 VND = 4$ (không hard-code giá từng gói)",
      /Math\.round\(\(vnd \* 4\) \/ 10\)/.test(src) && /vndOf/.test(src), "");

    await H.prepare();
    // Bảng giá gốc: ConfigData 3001 = 2.475 cent (24.75$), 3002 = 12.475 cent (124.75$).
    const before = await pg("SELECT id, price_cents FROM recharge_packages WHERE id IN (3001,3002) ORDER BY id");

    // ===== (b) DRY-RUN không ghi gì =====
    const dry = run([]);
    H.check("(b) dry-run in đúng ví dụ người dùng: 24.75$ = 6.188 → 28.00$ = 7.000 VND",
      /3001[^\n]*24\.75\$[^\n]*6\.188 VND[^\n]*28\.00\$[^\n]*7\.000 VND/.test(dry), dry.split("\n").slice(0, 3).join(" | "));
    H.check("(b) dry-run in đúng ví dụ 2: 124.75$ = 31.188 → 128.00$ = 32.000 VND",
      /3002[^\n]*124\.75\$[^\n]*31\.188 VND[^\n]*128\.00\$[^\n]*32\.000 VND/.test(dry), "");
    H.check("(b) dry-run KHÔNG tạo dòng goods_override nào", (await ov(3001)) === null && (await ov(3002)) === null, JSON.stringify(await ov(3001)));
    H.check("(b) dry-run KHÔNG đổi giá gói trong DB",
      JSON.stringify((await pg("SELECT id, price_cents FROM recharge_packages WHERE id IN (3001,3002) ORDER BY id"))) === JSON.stringify(before), "");

    // ===== (c) --apply: ghi giá + quà giữ nguyên =====
    run(["--apply"]);
    const o1 = await ov(3001), o2 = await ov(3002);
    H.check("(c) --apply: #3001 = 2.800 cent ($28), #3002 = 12.800 cent ($128)",
      Number(o1 && o1.price_cents) === 2800 && Number(o2 && o2.price_cents) === 12800,
      JSON.stringify({ o1: o1 && o1.price_cents, o2: o2 && o2.price_cents }));
    H.check("(c) quà KHÔNG đổi: #3001 vẫn 2.500 kim cương + first-buy 2.500 (drops chép từ ConfigData.goods_drop)",
      Array.isArray(o1 && o1.drops) && o1.drops.length === 1 && Number(o1.drops[0].type) === 5 &&
      Number(o1.drops[0].amount) === 2500 && Number(o1.first_buy_stone) === 2500,
      JSON.stringify({ drops: o1 && o1.drops, first: o1 && o1.first_buy_stone }));
    H.check("(c) #3002 vẫn 12.500 kim cương + first-buy 12.500",
      Number(o2.drops[0].amount) === 12500 && Number(o2.first_buy_stone) === 12500, JSON.stringify(o2 && o2.drops));
    H.check("(c) bảng giá của màn admin/thư cấp tay cũng đổi theo (recharge_packages.price_cents)",
      Number((await pg("SELECT price_cents FROM recharge_packages WHERE id = 3001"))[0].price_cents) === 2800, "");
    H.check("(c) gói 'Siêu giảm giá' (category 1, #1001) KHÔNG bị đụng",
      (await ov(1001)) === null && Number((await pg("SELECT price_cents FROM recharge_packages WHERE id = 1001"))[0].price_cents) === 495,
      JSON.stringify(await ov(1001)));

    // ===== (d) GIÁ THU = GIÁ HIỆN: ví đọc đúng 28$ / 7.000 VND, mua vẫn nhận 2.500 KC =====
    const GOODS = require(path.join(ROOT, "server/goods_override"));
    const WALLET = require(path.join(ROOT, "server/wallet"));
    await GOODS.load(true);
    const price = WALLET.priceOf(3001);
    H.check("(d) wallet.priceOf(3001) = 28$ · cần 7.000 VND (ví đổi 4$ = 1.000 VND)",
      price && price.usd === 28 && price.need_vnd === 7000, JSON.stringify(price));
    H.check("(d) priceOf(3002) = 128$ · 32.000 VND", (WALLET.priceOf(3002) || {}).need_vnd === 32000, JSON.stringify(WALLET.priceOf(3002)));
    const drops = GOODS.dropsOf(3001);
    H.check("(d) quà của gói khi MUA vẫn đúng (dropsOf trả 2.500 KC, không rỗng)",
      Array.isArray(drops) && drops.length === 1 && Number(drops[0].type) === 5 && Number(drops[0].amount) === 2500,
      JSON.stringify(drops));

    // ===== (e) chạy lại KHÔNG đổi gì =====
    run(["--apply"]);
    H.check("(e) chạy --apply lần 2: giá vẫn 2.800 / 12.800 (không cộng dồn)",
      Number((await ov(3001)).price_cents) === 2800 && Number((await ov(3002)).price_cents) === 12800, "");
  } catch (e) {
    console.log("FAIL  test dừng vì exception: " + (e && e.message) + "\n" + String(e && e.stdout || "").slice(-600));
    H.fail += 1; H.failures.push("exception: " + (e && e.message));
  } finally {
    await H.finish();
  }
})();
