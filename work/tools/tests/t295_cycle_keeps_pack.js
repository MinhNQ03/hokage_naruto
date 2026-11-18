// J294 — LƯU LỊCH SỰ KIỆN Ở CONSOLE KHÔNG ĐƯỢC XOÁ KHOÁ PHỤ CỦA DÒNG.
//
// Sự cố 17/11 (người dùng báo): account Eiji (id 19) mua gói 25.000 KC ($252) mà "Single Recharge"
// vẫn 0/1. Nguyên nhân: console Chu kỳ (cycNormalize bản cũ) dựng lại dòng chỉ với các khoá UI biết ⇒
// mỗi lần bấm "Lưu lịch sự kiện" là 7 dòng kind 1830 MẤT `pack_usd`/`pack_days`; activity_store lúc đó
// coi dòng là sự kiện types 14 thường (bộ đếm evProgress) nên tiến độ luôn 0.
//
// Test này ghim cả 2 lưới:
//   · CLIENT (admin/public/t7b.js cycNormalize): đọc dòng có khoá phụ ⇒ giữ nguyên khi lưu.
//   · SERVER (admin/api/cycle.js PRESERVED_KEYS): dòng gửi lên thiếu pack_usd/pack_days ⇒ lấy lại từ
//     dòng cùng id của file hiện tại (cứu cả trình duyệt còn cache JS cũ).
//   · Kèm đối chứng: tiến độ mốc đọc SỔ VÍ đúng goods 3001-3007 (t225), thẻ/gói khác không tính.
//
// Chạy tay: PGDATABASE=ninja_test MOCK_PORT=62820 node work/tools/tests/t295_cycle_keeps_pack.js
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T295_SCHEMA || PORTS.schema("t295", "T295_SCHEMA");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const ROOT = path.join(__dirname, "../..");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "t295_"));
fs.mkdirSync(path.join(DIR, "data"));
fs.symlinkSync(path.join(ROOT, "server/events_schema.js"), path.join(DIR, "events_schema.js"));
const EVENTS_FILE = path.join(DIR, "data/events.json");
fs.copyFileSync(path.join(ROOT, "server/data/events.json"), EVENTS_FILE);
// Ghi 7 dòng Single Recharge CÓ pack_usd/pack_days (đúng đường deploy: set_recharge_tiers.py + spec).
execFileSync("python3", ["-I", path.join(ROOT, "deploy/events/set_recharge_tiers.py"),
  path.join(ROOT, "deploy/events/single_recharge.json"), "--file=" + EVENTS_FILE], { stdio: "pipe" });
process.env.GAME_EVENTS_FILE = EVENTS_FILE;

const { Harness, sql } = require("../t7b_harness");
const SERVER = path.join(ROOT, "server");
const S = require(path.join(SERVER, "state"));
const ACT = require(path.join(SERVER, "activity_store"));

const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(0, "T295_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T295_ADMIN_PORT"),
  // admin/api/cycle.js đọc đúng file qua env này (cùng biến game dùng cho lịch sự kiện).
});
const readEvents = () => JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8")).events;
const rowOf = (id) => readEvents().find((e) => Number(e.id) === Number(id));
const PACK_IDS = [1830101, 1830102, 1830103, 1830104, 1830105, 1830106, 1830107, 1830108, 1830109, 1830110]; // 18/11: 10 mốc

// Sổ ví giả: mua gói KC 3003 giá $252 (đúng dòng log của nhân vật thật ngày 17/11).
function fakeStateWith(purchases) {
  const st = S.makeState();
  st.player.id = 1;
  st.attr.team_name = "Eiji";
  st.misc.wallet = { balance: 231.78, log: purchases.map((p) => ({
    t: p.t, usd: -p.usd, goods_id: p.goods_id, kind: "buy", balance: 0,
  })) };
  return st;
}

(async () => {
  try {
    await H.prepare();
    await H.startAdmin({ GAME_EVENTS_FILE: EVENTS_FILE });
    await H.loginAdmin();

    // ============ (1) FILE BAN ĐẦU CÓ pack_usd (đúng đường deploy) ============
    H.check("(1) 10 dòng Single Recharge có pack_usd/pack_days sau khi chạy spec deploy",
      PACK_IDS.every((id) => Number(rowOf(id).pack_usd) > 0 && Number(rowOf(id).pack_days) === 30),
      JSON.stringify(PACK_IDS.map((id) => rowOf(id).pack_usd)));

    // ============ (2) MỞ TRANG CHU KỲ: console ĐỌC thấy khoá phụ ============
    const page = await H.api.get("/api/cycle");
    const rows = (page.body && page.body.events) || [];
    H.check("(2) GET /api/cycle trả đủ 10 dòng kèm pack_usd (console mới đọc được)",
      page.status === 200 && PACK_IDS.every((id) => {
        const r = rows.find((e) => Number(e.id) === id);
        return r && Number(r.pack_usd) > 0;
      }), page.status + " " + JSON.stringify(PACK_IDS.map((id) => (rows.find((e) => Number(e.id) === id) || {}).pack_usd)));

    // ============ (3) LƯU LỊCH BẰNG CONSOLE CŨ (payload THIẾU khoá phụ) ============
    // Trình duyệt còn cache JS cũ sẽ gửi đúng như vầy: chỉ các khoá UI biết.
    const stripped = rows.map((e) => {
      const r = Object.assign({}, e);
      delete r.pack_usd; delete r.pack_days;
      return r;
    });
    const save = await H.api.post("/api/cycle/events", { events: stripped, reason: "T295: lưu bằng console cũ" });
    H.check("(3) lưu lịch thành công (200) dù payload thiếu pack_usd", save.status === 200,
      save.status + " " + JSON.stringify(save.body && (save.body.error || save.body.changes && save.body.changes.length)));
    H.check("(3) SERVER tự giữ lại pack_usd/pack_days cho cả 7 dòng (lưới an toàn PRESERVED_KEYS)",
      PACK_IDS.every((id) => Number(rowOf(id).pack_usd) > 0 && Number(rowOf(id).pack_days) === 30),
      JSON.stringify(PACK_IDS.map((id) => { const r = rowOf(id); return r.pack_usd + "/" + r.pack_days; })));

    // ============ (4) CONSOLE MỚI: payload CÓ khoá phụ ⇒ giữ, và giá trị console gửi được tôn trọng ============
    const kept = rows.map((e) => Object.assign({}, e));
    kept.find((e) => Number(e.id) === 1830101).pack_usd = 1.5;   // console sửa tay (nếu sau này có ô)
    const save2 = await H.api.post("/api/cycle/events", { events: kept, reason: "T295: lưu bằng console mới" });
    H.check("(4) payload có pack_usd: file giữ đúng 7 dòng, giá trị console gửi không bị ghi đè",
      save2.status === 200 && Number(rowOf(1830101).pack_usd) === 1.5 &&
      PACK_IDS.slice(1).every((id) => Number(rowOf(id).pack_usd) > 0),
      save2.status + " " + rowOf(1830101).pack_usd);
    // Trả lại 0.99 để các phép dưới tính đúng mốc.
    const back = rows.map((e) => Object.assign({}, e));
    back.find((e) => Number(e.id) === 1830101).pack_usd = 0.99;
    await H.api.post("/api/cycle/events", { events: back, reason: "T295: trả lại 0.99" });

    // ============ (5) TIẾN ĐỘ MỐC ĐỌC ĐÚNG SỔ VÍ (bản chất sự cố 17/11) ============
    const row1999 = ACT.activityById(1830103); // $19.99
    const row4999 = ACT.activityById(1830104); // $49.99
    const st = fakeStateWith([{ t: 1794927647, usd: 252, goods_id: 3003 }]); // 25.000 KC, 17/11 15:00
    H.check("(5) đơn mua 25.000 KC ($252) mở mốc $19.99 ⇒ tiến độ 1",
      Number(ACT.processOf(row1999, {}, st)) === 1, "process=" + ACT.processOf(row1999, {}, st));
    H.check("(5) cùng đơn đó đủ mốc $49.99 (và đủ cả $149.99) nhưng KHÔNG đủ mốc $299",
      ACT.processOf(row4999, {}, st) === 1 && ACT.processOf(ACT.activityById(1830106), {}, st) === 1 &&
      ACT.processOf(ACT.activityById(1830107), {}, st) === 0,
      "49.99=" + ACT.processOf(row4999, {}, st) + " 299=" + ACT.processOf(ACT.activityById(1830107), {}, st));
    const cardOnly = fakeStateWith([{ t: 1794927647, usd: 120, goods_id: 3101 }]); // thẻ tháng
    H.check("(5) đối chứng âm: mua THẺ 3101 $120 KHÔNG mở mốc (T225)",
      ACT.processOf(row1999, {}, cardOnly) === 0, "process=" + ACT.processOf(row1999, {}, cardOnly));
    const small = fakeStateWith([{ t: 1794927647, usd: 24.75, goods_id: 3001 }]); // gói 2.500 KC
    H.check("(5) gói 2.500 KC ($24.75) mở mốc $19.99 nhưng KHÔNG mở $49.99",
      ACT.processOf(row1999, {}, small) === 1 && ACT.processOf(row4999, {}, small) === 0,
      "19.99=" + ACT.processOf(row1999, {}, small) + " 49.99=" + ACT.processOf(row4999, {}, small));

    // ============ (6) 18/11: ô "Giá gói tối thiểu ($)" của console (t7b.js packOf) ============
    const src = fs.readFileSync(path.join(ROOT, "admin/public/t7b.js"), "utf8");
    const m = src.match(/function packOf\(box, ty, e\) \{[\s\S]*?\n\}/);
    const packOf = m && new Function(m[0] + "; return packOf;")();
    const box = (v) => ({ querySelector: (q) => (q === ".cyc-pack" && v !== null ? { value: v } : null) });
    H.check("(6) console: ô giá 1252 ⇒ pack_usd 1252 + pack_days giữ 30; types khác / ô trống ⇒ không gửi (server giữ cũ)",
      !!packOf && JSON.stringify(packOf(box("1252"), 14, { pack_days: 30 })) === '{"pack_usd":1252,"pack_days":30}' &&
      JSON.stringify(packOf(box("499,75"), "14", {})) === '{"pack_usd":499.75,"pack_days":30}' &&
      JSON.stringify(packOf(box("1252"), 1, {})) === "{}" && JSON.stringify(packOf(box(""), 14, {})) === "{}" &&
      JSON.stringify(packOf(box(null), 14, {})) === "{}");
    H.check("(6) console vẽ ô .cyc-pack chỉ cho types 14 + collect gộp packOf + nhân bản mốc chép pack_usd",
      /Number\(e\.types\) === 14 \? '<div class="field"><label[^>]*>Giá gói tối thiểu/.test(src) && /\}, packOf\(box, ty, e\)\);/.test(src) &&
      /Number\(src\.pack_usd\) > 0 \? \{ pack_usd/.test(src));
    // Lưu từ console với giá mới cho mốc $1.252 ⇒ file + game đọc đúng.
    const p2 = await H.api.get("/api/cycle");
    const ed = p2.body.events.map((e) => Object.assign({}, e));
    ed.find((e) => Number(e.id) === 1830108).pack_usd = 1200;
    const s3 = await H.api.post("/api/cycle/events", { events: ed, reason: "T295: sửa giá mốc" });
    const st1200 = fakeStateWith([{ t: Math.floor(Date.now() / 1000) - 60, usd: 1200, goods_id: 3005 }]);
    await new Promise((r) => setTimeout(r, 300));
    ACT.reloadIfChanged && ACT.reloadIfChanged(true);
    H.check("(6) admin sửa mốc 1830108 thành $1200 ⇒ file đổi, đơn $1200 mở mốc đó",
      s3.status === 200 && Number(rowOf(1830108).pack_usd) === 1200 &&
      ACT.processOf(ACT.activityById(1830108), {}, st1200) === 1,
      s3.status + " file=" + rowOf(1830108).pack_usd + " process=" + ACT.processOf(ACT.activityById(1830108), {}, st1200));

    await H.finish();
  } catch (e) {
    console.log("FAIL  test không chạy hết: " + (e && (e.stack || e.message)));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
