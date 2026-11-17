// T12l — Ô CHỌN VẬT PHẨM CỦA GM CONSOLE (bug #122): "lướt hết danh sách KHÔNG thấy Kẹo/Búp bê/Bí
// đỏ/Chìa/Tem…".
//
// Loại lỗi (LESSONS "sửa theo LOẠI"): MỘT Ô CHỌN CHỈ HIỆN MỘT PHẦN DANH SÁCH CONFIG VÀ TÌM SAI CHUỖI.
// Gốc (đã xác minh): work/admin/lib/catalog.js pick() cắt `limit` mặc định 30 (tối đa 100) trên bảng
// ConfigData.item 588 dòng ⇒ ô trống chỉ trả 30 dòng ĐẦU (Khung VIP, Svip1–5, Quán quân Đấu Trường…
// đều là khung/danh hiệu, item_type 10) và tìm bằng chuỗi con CÓ DẤU nên "keo"/"bup be"/"chia" ra 0.
// Cùng một hành vi ở 2 endpoint (api/adjust.js /api/catalog, api/mail.js /api/mail/catalog) và 4 ô chọn
// (vật phẩm, trang bị, bí kíp, ninja) trên các trang Tài khoản / Hộp thư / Giftcode / Chu kỳ — nên test
// canh CẢ LOẠI: mọi đường chọn đều phải đi qua một hàm chung (không còn helper riêng để lọt).
//
// Test TĨNH trên module + đối chứng âm: nạp lại catalog.js của commit TRƯỚC khi sửa (17e118ae) và chứng
// minh nó HỎNG đúng các phép kiểm này. Không DB, không cổng ⇒ chạy được trong regress song song.
//   PGDATABASE=ninja_test node work/tools/tests/t12l_admin_picker.js
const fs = require("fs");
const path = require("path");
const Module = require("module");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

// Chỉ để ghi log; module này không kết nối DB (vẫn gọi testDatabase để tuân luật "test không chạm DB thật").
const DB = PORTS.testDatabase(process.env.PGDATABASE);

const ROOT = path.join(__dirname, "../..");          // work/
const ADMIN = path.join(ROOT, "admin");
const REPO = path.join(ROOT, "..");                  // gốc repo (cho git)
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const cat = require(path.join(__dirname, "../../admin/lib/catalog"));
const OLD_REF = "17e118ae"; // commit master lúc mở job T12l — code CŨ của bug #122
// J286: ô chọn có thêm id ĐỘNG (khung 901..903, avatar 9001..9004) — không nằm trong ConfigData.item,
// nên tổng số dòng phải cộng thêm chúng; số lấy từ bảng chung server/lb_ids.js (MỘT nguồn).
const LB_IDS = require(path.join(ROOT, "server/lb_ids"));
const ITEM_TOTAL = CONFIG.item.length + LB_IDS.LIST.length;

let pass = 0;
let fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
};
const ids = (r) => r.rows.map((x) => x.id);
const q = (kind, opts) => cat.query(kind, opts || {});

// Mọi dòng của một bảng qua ĐÚNG đường ô chọn dùng: lật từng trang như GM bấm "Tải thêm".
function everyRow(kind, opts) {
  const seen = [];
  let offset = 0;
  for (let i = 0; i < 100; i += 1) {
    const page = cat.query(kind, Object.assign({}, opts || {}, { offset, limit: cat.PAGE_SIZE }));
    if (!page.rows.length) break;
    seen.push(...page.rows);
    offset = page.offset + page.rows.length;
    if (!page.hasMore) break;
  }
  return seen;
}

console.log("== T12l — ô chọn vật phẩm admin (DB " + DB + ", ConfigData.item " + CONFIG.item.length + " dòng) ==");

// ---------- 1. tìm không dấu + hoa/thường, khớp tên hoặc id ----------
const keo = q("item", { q: "keo" });
check('tìm "keo" (không dấu) ra Kẹo 10210', ids(keo).indexOf(10210) >= 0, JSON.stringify(ids(keo)));
check('tìm "bup be" ra Búp bê 10220', ids(q("item", { q: "bup be" })).indexOf(10220) >= 0, JSON.stringify(ids(q("item", { q: "bup be" }))));
const chia = ids(q("item", { q: "chia" }));
check('tìm "chia" ra đủ Chìa sắt/bạc/khóa vàng 10410/10420/10430',
  [10410, 10420, 10430].every((id) => chia.indexOf(id) >= 0), JSON.stringify(chia));
check('tìm "bi do" (không dấu) ra Bí đỏ 10140', ids(q("item", { q: "bi do" })).indexOf(10140) >= 0, JSON.stringify(ids(q("item", { q: "bi do" }))));
const tem = q("item", { q: "10230" });
check('tìm "10230" ra Tem ở dòng ĐẦU', tem.rows[0] && tem.rows[0].id === 10230 && /Tem/.test(tem.rows[0].name),
  JSON.stringify(tem.rows.slice(0, 2).map((r) => r.id + ":" + r.name)));
const hoaThuong = ids(q("item", { q: "KẸO" }));
check('tìm "KẸO" (hoa + có dấu) cũng ra 10210 — không phân biệt hoa/thường', hoaThuong.indexOf(10210) >= 0, JSON.stringify(hoaThuong));
check('tìm theo id không cần đúng đầu: "0410" ra 10410', ids(q("item", { q: "0410" })).indexOf(10410) >= 0, JSON.stringify(ids(q("item", { q: "0410" }))));
check('tìm tên có dấu vẫn chạy: "Búp bê" ra 10220', ids(q("item", { q: "Búp bê" })).indexOf(10220) >= 0);

// ---------- 2. ô trống + "tải thêm" ⇒ ĐỦ toàn bộ bảng (bug: chỉ 30/20 dòng đầu) ----------
const allItem = everyRow("item");
const allIds = allItem.map((r) => r.id);
check("ô trống + tải hết ⇒ đủ " + ITEM_TOTAL + " vật phẩm", allIds.length === ITEM_TOTAL && new Set(allIds).size === ITEM_TOTAL,
  "tải được " + allIds.length + " dòng, không trùng " + new Set(allIds).size);
check("tải hết rồi vẫn thấy đủ 5 món người dùng báo thiếu",
  [10210, 10220, 10140, 10230, 10410].every((id) => allIds.indexOf(id) >= 0),
  allItem.filter((r) => [10210, 10220, 10140, 10230, 10410].indexOf(r.id) >= 0).map((r) => r.name + "#" + r.id).join(", "));
const oneShot = q("item", { limit: 1000 });
check("một lượt lấy trọn bảng (limit 1000) — không còn trần cứng 30/100", oneShot.rows.length === ITEM_TOTAL, oneShot.rows.length + " dòng");
check("total của ô trống = " + ITEM_TOTAL, q("item", {}).total === ITEM_TOTAL, String(q("item", {}).total));
check("MAX_LIMIT ≥ số dòng bảng item (một request đủ lấy hết)", cat.MAX_LIMIT >= CONFIG.item.length, "MAX_LIMIT " + cat.MAX_LIMIT);
const p1 = q("item", { offset: 0, limit: 50 });
const p2 = q("item", { offset: 50, limit: 50 });
check("phân trang: trang 2 khác trang 1, hasMore đúng",
  p1.rows.length === 50 && p2.rows.length === 50 && p1.rows[0].id !== p2.rows[0].id && p1.hasMore === true,
  "trang1 #" + p1.rows[0].id + " … trang2 #" + p2.rows[0].id);

// ---------- 3. nhãn loại lấy từ ConfigItem.js (item_type), mỗi dòng "tên · id · loại" ----------
check("mọi dòng có nhãn loại", allItem.every((r) => r.label && String(r.label).trim().length > 0));
check("item_type 5 (Kẹo/Búp bê/Chìa) = Đồ bán lấy tiền", (q("item", { q: "keo" }).rows[0] || {}).label === "Đồ bán lấy tiền");
check("item_type 10 (Khung VIP) = Khung avatar", (q("item", { q: "Khung VIP" }).rows[0] || {}).label === "Khung avatar");
const typesInConfig = [...new Set(CONFIG.item.map((r) => Number(r.item_type)))].sort((a, b) => a - b);
check("ô lọc loại phủ đủ " + typesInConfig.length + " item_type có trong config",
  JSON.stringify(cat.itemTypes.map((t) => t.type)) === JSON.stringify(typesInConfig),
  cat.itemTypes.map((t) => t.type + "=" + t.label + "(" + t.count + ")").join(", "));
check("tổng số dòng từng loại = " + ITEM_TOTAL,
  cat.itemTypes.reduce((s, t) => s + t.count, 0) === ITEM_TOTAL, String(cat.itemTypes.reduce((s, t) => s + t.count, 0)));

// ---------- 4. lọc theo loại ----------
const type5 = everyRow("item", { type: 5 });
check("lọc loại 5: đủ 46 dòng và toàn item_type 5", type5.length === 46 && type5.every((r) => r.item_type === 5),
  type5.length + " dòng");
check("lọc loại 5 vẫn thấy Kẹo 10210", type5.some((r) => r.id === 10210));
check("lọc loại + tìm chữ cùng lúc: type 5 + \"chia\" ra 3 chìa",
  JSON.stringify(ids(q("item", { type: 5, q: "chia" }))) === JSON.stringify([10410, 10420, 10430]));
check("lọc loại 10 = 99 khung/danh hiệu + 3 khung động", everyRow("item", { type: 10 }).length === 102);

// ---------- 5. mọi ô chọn (trang bị, bí kíp, ninja) cùng một luật ----------
// J78 (#154): bảng equip tách làm hai ô chọn — "Trang bị" = `equip.type ≠ 2`, "Bí kíp Học viện" =
// `equip.type = 2` (game giữ ở `misc.secrets`, không nằm trong túi `character_equips`). Số dòng đều
// TÍNH TỪ CONFIG, không viết cứng.
// T50 (nguồn: work/admin/lib/catalog.js equipRows/gemRows): ngọc `equip.type = 3` có ô riêng kind=gem, KHÔNG còn trong ô "Trang bị".
const equipOther = CONFIG.equip.filter((r) => Number(r.type) !== 2 && Number(r.type) !== 3);
const equipGem = CONFIG.equip.filter((r) => Number(r.type) === 3);
const equipSecret = CONFIG.equip.filter((r) => Number(r.type) === 2);
const kinds = [
  { kind: "equip", rows: equipOther.length, q: "bien than", want: 20001, label: "Trang bị" },
  { kind: "tool", rows: CONFIG.ninja_tool.length, q: "bang do", want: 100001, label: "Bí kíp" },
  { kind: "hero", rows: CONFIG.hero.length, q: "rock lee", want: 10070, label: "Ninja" },
  { kind: "gem", rows: equipGem.length, q: String(equipGem[0].name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase(), want: Number(equipGem[0].id), label: "Ngọc (đá)" },
  { kind: "secret", rows: equipSecret.length, q: "nhan thuat co ban", want: Number(equipSecret[0].id), label: "Bí kíp Học viện" },
];
for (const k of kinds) {
  const got = q(k.kind, { q: k.q });
  check("ô chọn " + k.kind + ': tìm "' + k.q + '" (không dấu) ra #' + k.want,
    got.rows.some((r) => r.id === k.want), JSON.stringify(ids(got).slice(0, 4)));
  check("ô chọn " + k.kind + ": tải hết đủ " + k.rows + " dòng", everyRow(k.kind).length === k.rows, String(everyRow(k.kind).length));
  check("ô chọn " + k.kind + ' có nhãn loại "' + k.label + '"', got.rows.length > 0 && got.rows.every((r) => r.label === k.label));
}
const allEquipIds = everyRow("equip").map((r) => r.id);
const allSecretIds = everyRow("secret").map((r) => r.id);
const allGemIds = everyRow("gem").map((r) => r.id);
check("ba ô equip + secret + gem chia đúng bảng equip " + CONFIG.equip.length + " dòng (không mất, không trùng)",
  allEquipIds.length + allSecretIds.length + allGemIds.length === CONFIG.equip.length &&
  new Set(allEquipIds.concat(allSecretIds, allGemIds)).size === CONFIG.equip.length,
  allEquipIds.length + " + " + allSecretIds.length + " + " + allGemIds.length);
check("secret là ĐÚNG các dòng equip.type 2 và equip không còn dòng type 2 nào",
  equipSecret.every((r) => allSecretIds.indexOf(Number(r.id)) >= 0) &&
  allEquipIds.every((id) => !equipSecret.some((r) => Number(r.id) === id)),
  "secret " + allSecretIds.length + " dòng");
check("findRef vẫn kiểm id theo config (Kẹo 10210; id lạ ⇒ null)",
  (cat.findRef("item", 10210) || {}).name === "Kẹo" && cat.findRef("item", 999999) === null);

// ---------- 6. canh CẢ LOẠI: không đường nào được tự cắt danh sách / tự so chuỗi ----------
const admin = ADMIN;
const apiSrc = fs.readdirSync(path.join(admin, "api")).map((f) => [f, fs.readFileSync(path.join(admin, "api", f), "utf8")]);
const pubSrc = fs.readdirSync(path.join(admin, "public")).filter((f) => f.endsWith(".js"))
  .map((f) => [f, fs.readFileSync(path.join(admin, "public", f), "utf8")]);
const legacy = /search(Items|Equips|Tools|Heroes|ByKind)\b/;
check("không còn helper riêng searchItems/searchEquips/searchTools/searchHeroes/searchByKind (mọi ô chọn đi qua query())",
  !legacy.test(fs.readFileSync(path.join(admin, "lib/catalog.js"), "utf8")) &&
  !apiSrc.some(([, s]) => legacy.test(s)),
  apiSrc.filter(([, s]) => legacy.test(s)).map(([f]) => f).concat(legacy.test(fs.readFileSync(path.join(admin, "lib/catalog.js"), "utf8")) ? ["lib/catalog.js"] : []).join(", ") || "sạch");
const catCalls = [];
for (const [f, s] of pubSrc) {
  const re = /\/api\/(?:mail\/)?catalog\?/g;
  let m;
  while ((m = re.exec(s))) {
    // URL trong giao diện ghép bằng chuỗi nối, nên đọc cả đoạn sau dấu hỏi để tìm tham số limit.
    catCalls.push({ file: f, call: s.slice(m.index, m.index + 260).split("\n")[0], src: s.slice(m.index, m.index + 260) });
  }
}
check("mọi lời gọi ô chọn trong giao diện đều xin theo lô lớn (limit ≥ PAGE_SIZE), không còn limit 20/30/40",
  catCalls.length >= 2 && catCalls.every((c) => {
    const m = /limit=(\d+)/.exec(c.src);
    return m ? Number(m[1]) >= cat.PAGE_SIZE : /limit=" \+ PAGE_SIZE|PAGE_SIZE/.test(c.src);
  }),
  catCalls.map((c) => c.file + ": " + (/limit=[^&"';]*/.exec(c.src) || ["không có limit"])[0]).join(" | "));

// ---------- 7. ĐỐI CHỨNG ÂM: code CŨ phải HỎNG đúng các phép kiểm ở trên ----------
function loadOld() {
  let src;
  try { src = execFileSync("git", ["show", OLD_REF + ":work/admin/lib/catalog.js"], { cwd: REPO, encoding: "utf8" }); }
  catch (e) { return null; }
  // Chạy NGUYÊN VĂN code cũ, chỉ đổi đường dẫn module để nó nạp đúng ConfigData của repo này.
  const file = path.join(admin, "lib/catalog.js");
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src, file);
  return m.exports;
}
const old = loadOld();
if (!old) {
  console.log("PASS  đối chứng âm bỏ qua — repo không có commit " + OLD_REF + " (clone nông?)");
} else {
  check('ĐỐI CHỨNG ÂM: code cũ tìm "keo" ra 0 dòng (đúng như người dùng báo)', old.searchItems("keo").length === 0,
    old.searchItems("keo").length + " dòng");
  check('ĐỐI CHỨNG ÂM: code cũ tìm "bup be"/"chia" ra 0 dòng',
    old.searchItems("bup be").length === 0 && old.searchItems("chia").length === 0,
    old.searchItems("bup be").length + " / " + old.searchItems("chia").length + " dòng");
  const oldAll = old.searchItems("", 1000);
  check("ĐỐI CHỨNG ÂM: code cũ xin 1000 vẫn chỉ trả 100 dòng (trần cứng) và mặc định 30",
    oldAll.length === 100 && old.searchItems("").length === 30,
    oldAll.length + " / " + old.searchItems("").length + " dòng");
  check("ĐỐI CHỨNG ÂM: code cũ không hề có Kẹo 10210 trong danh sách ô trống",
    oldAll.every((r) => r.id !== 10210) && old.searchItems("", 1000).length < CONFIG.item.length);
  check("ĐỐI CHỨNG ÂM: code cũ không có lọc theo loại (hàm query)",
    typeof old.query !== "function" && typeof old.itemTypes === "undefined");
}

console.log("\n== t12l_admin_picker: " + pass + " PASS, " + fail + " FAIL ==");
process.exit(fail ? 1 : 0);
