// J445 — admin "Vòng quay" sửa ô quà/trọng số/giá ⇒ game dùng NGAY (cùng file data/lucky_wheels.json).
//   A. API đọc đúng file, 0 lỗi luật.            B. Sai luật ⇒ 400 và KHÔNG ghi file.
//   C. Lưu hợp lệ ⇒ file đổi + nhật ký GM + NOTIFY ⇒ game nạp lại (log [admin-notify]).
//   D. Người chơi đang online (KHÔNG đăng nhập lại): LuckyInfo thấy ô/giá mới, quay trúng đúng ô mới, nhận đúng quà.
//   E. File hỏng sửa tay ⇒ game giữ bản đang chạy, không sập.
//   F. Bấm thật trang admin (Chrome): đổi 1 ô, Lưu ⇒ chỉ ô đó đổi, 35 ô còn lại giữ nguyên id/số lượng/trọng số.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t445_lucky_admin.js
const fs = require("fs");
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness } = require(path.join(__dirname, "../t7b_harness"));
const { cdp } = require(path.join(__dirname, "../cdp_page"));

const H = new Harness({ schema: PORTS.schema("t445", process.env.T7B_SCHEMA), mockPort: PORTS.mockPort(6, "T7B_MOCK_PORT"), adminPort: PORTS.adminPort(6, "T7B_ADMIN_PORT") });
const DIR = path.join(__dirname, "../reports/J445");
const LUCKY = path.join(DIR, "lucky_work.json");
const EVENTS = path.join(DIR, "events_work.json");
const read = () => JSON.parse(fs.readFileSync(LUCKY, "utf8"));
const raw = () => fs.readFileSync(LUCKY, "utf8");
const clone = (x) => JSON.parse(JSON.stringify(x));

(async () => {
  const B = cdp();
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.copyFileSync(path.join(__dirname, "../../server/data/lucky_wheels.json"), LUCKY);
    fs.copyFileSync(path.join(__dirname, "../../server/data/events.json"), EVENTS);
    const ENV = { GAME_LUCKY_FILE: LUCKY, GAME_EVENTS_FILE: EVENTS };
    const wheelId = JSON.parse(fs.readFileSync(EVENTS, "utf8")).events.find((e) => Number(e.types) === 101 && e.off !== true).id;
    await H.prepare();
    await H.startAdmin(ENV);
    await H.startMock(ENV);
    await H.loginAdmin();

    // ---------- A ----------
    const g = await H.api.get("/api/lucky");
    H.check("A. GET /api/lucky đọc đúng file game (" + path.basename(g.body.path || "") + "), 3 vòng × 12 ô, 0 lỗi",
      g.status === 200 && g.body.path === LUCKY && g.body.data.rings.length === 3 && g.body.data.rings.every((r) => r.cells.length === 12) && g.body.errors.length === 0,
      JSON.stringify(g.body).slice(0, 200));
    const base = g.body.data;

    // ---------- D0: người chơi thấy bản gốc ----------
    const P = await H.playAs(1, "t445");
    const info0 = await H.rpc("LuckyInfo", [wheelId], P.ws);
    const pool0 = info0.data.items[wheelId];
    H.check("D0. LuckyInfo ban đầu = file (tab 1 ô 1 #" + base.rings[0].cells[0].item_id + ")",
      pool0.find((x) => x.seq === 100).item_id === base.rings[0].cells[0].item_id);

    // ---------- B: sai luật ----------
    const before = raw();
    const bad = async (label, mut, reason) => {
      const d = clone(base); mut(d);
      const r = await H.api.post("/api/lucky", Object.assign(d, { reason: reason === undefined ? "test sai luật" : reason }));
      H.check("B. " + label + " ⇒ 400, không ghi file", r.status === 400 && raw() === before, r.status + " " + String(r.body && r.body.error).slice(0, 160));
    };
    await bad("thiếu lý do", () => {}, "");
    await bad("vòng chỉ 11 ô", (d) => d.rings[0].cells.pop());
    await bad("gửi thiếu 1 vòng (xoá vòng)", (d) => d.rings.pop());
    await bad("id vật phẩm bịa (999999)", (d) => { d.rings[1].cells[0].item_id = 999999; });
    await bad("ô chưa chọn món (item_id 0)", (d) => { d.rings[1].cells[2].item_id = 0; });
    await bad("trọng số 0", (d) => { d.rings[2].cells[0].weight = 0; });
    await bad("quy tắc có '$'", (d) => { d.rule = "a$b"; });
    await bad("giá 0", (d) => { d.rings[0].cost.amount = 0; });
    await bad("vật phẩm quay bịa", (d) => { d.rings[2].cost.item_id = 999999; });

    // ---------- C: lưu hợp lệ ----------
    const d = clone(base);
    d.rings[0].cost.amount = 1;                                        // tab vàng: 1 vàng / lượt
    d.rings[0].cells.forEach((c, i) => { c.weight = i === 3 ? 1000000 : 0.0001; });
    d.rings[0].cells[3] = Object.assign(d.rings[0].cells[3], { item_type: 1, item_id: 10140, amount: 42 });
    d.rule = "Dòng 1;Dòng 2 J445";
    const logMark = H.mockSvc.logs.length;
    const ok = await H.api.post("/api/lucky", Object.assign(d, { reason: "J445 test đổi ô" }));
    const f = read();
    H.check("C. Lưu hợp lệ ⇒ 200 + danh sách thay đổi", ok.status === 200 && ok.body.changes.length >= 3, JSON.stringify(ok.body).slice(0, 200));
    H.check("C. File: tab 1 ô 4 = #10140 ×42, giá 1, quy tắc mới; giữ _doc/_sources/limits",
      f.rings[0].cells[3].item_id === 10140 && f.rings[0].cells[3].amount === 42 && f.rings[0].cost.amount === 1 && f.rings[0].cost.kind === "gold" &&
      f.rule === "Dòng 1;Dòng 2 J445" && !!f._doc && Array.isArray(f._sources) && !!f.limits);
    H.check("C. Ghi nguyên tử: không còn file .tmp-*", fs.readdirSync(DIR).every((n) => !n.includes(".tmp-")));
    let notified = false;
    for (let k = 0; k < 40 && !notified; k++) { await H.sleep(100); notified = H.mockSvc.logs.slice(logMark).join("").includes("[admin-notify] nạp lại vòng quay"); }
    H.check("C. Game nhận NOTIFY và nạp lại vòng quay", notified, H.mockSvc.logs.slice(logMark).join("").slice(-300));
    const au = await H.api.get("/api/audit?action=lucky_save&limit=3");
    const row = (au.body.rows || [])[0];
    H.check("C. Nhật ký GM: lucky_save có trước/sau + lý do", !!row && !!row.before && JSON.stringify(row.after).includes("changes") && row.reason === "J445 test đổi ô",
      JSON.stringify(row || au.body).slice(0, 160));

    // ---------- D: người chơi đang online ----------
    const info1 = await H.rpc("LuckyInfo", [wheelId], P.ws);
    const b1 = info1.data.luckys[wheelId], c1 = info1.data.items[wheelId].find((x) => x.seq === 103);
    H.check("D. LuckyInfo (không đăng nhập lại): ô 4 = #10140 ×42, giá vàng 1, quy tắc mới",
      c1.item_id === 10140 && c1.item_amount === 42 && b1.gold_cost === 1 && b1.descble.endsWith("$Dòng 1;Dòng 2 J445"), JSON.stringify({ c1, gold_cost: b1.gold_cost, descble: b1.descble }));
    const spin = await H.rpc("Lucky", [wheelId, 1, 1], P.ws);
    const won = spin.data && spin.data.logs && spin.data.logs[0];
    H.check("D. Quay tab vàng ⇒ trúng ô 4 (seq 103, trọng số ~100%) và thành công", !spin.error && won && won.seq === 103 && won.item === 10140, JSON.stringify(spin.error || spin.data).slice(0, 160));

    // ---------- D2: ô loại 2 (Bí Kíp Ninja 30105 = bí kíp, cấp bằng addSecret) — chắc chắn trúng ----------
    {
      const d2 = clone(read()); const ed = { rings: d2.rings, discount_x10: d2.discount_x10, rule: d2.rule };
      ed.rings[0].cells.forEach((c, i) => { c.weight = i === 5 ? 1000000 : 0.0001; });
      Object.assign(ed.rings[0].cells[5], { item_type: 2, item_id: 30105, amount: 3 });
      const r2 = await H.api.post("/api/lucky", Object.assign(ed, { reason: "J445 test ô bí kíp" }));
      const nSec = async () => ((await H.rpc("GetSecrets", [], P.ws)).data.secrets || []).filter((x) => Number(x.equip_id) === 30105).length;
      const s0 = await nSec();
      const sp2 = await H.rpc("Lucky", [wheelId, 1, 1], P.ws);
      const s1 = await nSec();
      H.check("D2. Ô bí kíp (loại 2 #30105 ×3): trúng seq 105, GetSecrets +3", r2.status === 200 && !sp2.error && sp2.data.logs[0].seq === 105 && s1 - s0 === 3,
        JSON.stringify({ st: r2.status, err: sp2.error, logs: sp2.data && sp2.data.logs, s0, s1 }));
    }

    // ---------- E: file hỏng ----------
    const good = raw();
    fs.writeFileSync(LUCKY, good.replace('"amount": 42', '"amount": 0'));
    const info2 = await H.rpc("LuckyInfo", [wheelId], P.ws);
    const c2 = info2.data && info2.data.items[wheelId].find((x) => x.seq === 103);
    H.check("E. File sai luật (sửa tay) ⇒ game giữ bản đang chạy (×42), không sập", !info2.error && c2 && c2.item_amount === 42, JSON.stringify(info2.error || c2));
    const g2 = await H.api.get("/api/lucky");
    H.check("E. Admin báo lỗi luật của file hiện tại", g2.status === 200 && g2.body.errors.length > 0, JSON.stringify(g2.body.errors).slice(0, 160));
    // Admin khởi động lại khi file đang hỏng: KHÔNG được sập (còn chỗ để sửa), vẫn đọc + báo lỗi.
    await H.stopAdmin();
    await H.startAdmin(ENV);
    await H.loginAdmin();
    const g3 = await H.api.get("/api/lucky");
    H.check("E. Admin khởi động được khi file hỏng, vẫn hiện lỗi luật", g3.status === 200 && g3.body.errors.length > 0, String(g3.status));
    fs.writeFileSync(LUCKY, good);

    // ---------- F: bấm thật ----------
    const ref = read();
    await B.open(H.adminBase + "/#/lucky", H.api.cookie);
    let ready = false;
    for (let k = 0; k < 60 && !ready; k++) {
      await H.sleep(250);
      ready = await B.ev("document.querySelectorAll('#lk-root tr[data-tab]').length === 36 && [...document.querySelectorAll('#lk-root .rw-item')].every((s) => s.value !== '0' || s.options.length > 1)").catch(() => false);
    }
    await H.sleep(800); // ô chọn nạp danh mục
    const pct = await B.ev("document.querySelector('#lk-root tr[data-tab=\"1\"][data-i=\"5\"] .lk-pct').textContent");
    H.check("F. Trang Vòng quay: 3 vòng × 12 dòng, tỉ lệ tính sẵn (ô 6 tab 1 = " + pct + ")", ready && /^100\.00%|^99\.99%/.test(pct), pct);
    const ids = await B.ev("[...document.querySelectorAll('#lk-root .rw-item')].map((s) => Number(s.value))");
    const fileIds = ref.rings.flatMap((r) => r.cells.filter((c) => [1, 2, 12].includes(c.item_type)).map((c) => c.item_id));
    H.check("F. Ô chọn giữ ĐÚNG món đang lưu (không về 0)", JSON.stringify(ids) === JSON.stringify(fileIds), JSON.stringify({ ids, fileIds }).slice(0, 200));
    await B.ev(`(async () => {
      const tr = document.querySelector('#lk-root tr[data-tab="3"][data-i="1"]');
      const a = tr.querySelector('.rw-amount'); a.value = '9'; a.dispatchEvent(new Event('input'));
      window.prompt = () => 'J445 bấm thật';
      document.querySelector('#lk-save').click();
    })()`);
    let after = null;
    for (let k = 0; k < 40; k++) { await H.sleep(150); const x = read(); if (x.rings[2].cells[1].amount === 9) { after = x; break; } }
    H.check("F. Bấm Lưu ⇒ file: tab 3 ô 2 ×9", !!after, JSON.stringify(read().rings[2].cells[1]));
    if (after) {
      const exp = clone(ref); exp.rings[2].cells[1].amount = 9;
      const strip = (x) => JSON.stringify(x.rings.map((r) => ({ tab: r.tab, name: r.name, cost: r.cost, cells: r.cells.map((c) => [c.item_type, c.item_id, c.amount, c.weight]) })));
      H.check("F. 35 ô còn lại + giá/tên giữ nguyên", strip(after) === strip(exp), strip(after).slice(0, 200));
    }
    H.check("F. Không lỗi JS trên trang", B.errs.length === 0, B.errs.join(" | "));
  } catch (e) {
    H.check("không ném lỗi", false, e.stack || String(e));
  } finally {
    B.kill();
    await H.finish();
  }
})();
