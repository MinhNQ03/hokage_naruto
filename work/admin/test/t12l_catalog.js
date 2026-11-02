// T12l — API ô chọn vật phẩm của GM console (bug #122) chạy trên console thật + ninja_test.
//
// Người dùng báo: ô chọn vật phẩm ở trang Tài khoản ("thêm vật phẩm"), Hộp thư, Giftcode… lướt hết
// danh sách KHÔNG thấy Kẹo/Búp bê/Bí đỏ/Chìa/Tem. Gốc: work/admin/lib/catalog.js pick() cắt 30 dòng
// (tối đa 100) trên bảng ConfigData.item 588 dòng và so chuỗi CÓ DẤU. Test này kiểm ĐÚNG hai endpoint
// mà giao diện gọi (/api/catalog của trang Tài khoản và /api/mail/catalog của Hộp thư/Giftcode/Chu kỳ):
//   (1) tìm "keo"/"bup be"/"chia"/"10230" ra đúng id (không phân biệt dấu + hoa/thường, khớp tên/id);
//   (2) ô trống + lật hết trang ⇒ đủ 588 vật phẩm (đúng đường "Tải thêm" của GM, không còn trần 30/100);
//   (3) lọc theo loại item_type, mỗi dòng có nhãn loại "tên · id · loại";
//   (4) trang bị / bí kíp / ninja dùng CÙNG luật (một hàm chung, cùng cách phân trang).
// Chạy riêng:
//   PGDATABASE=ninja_test PGOPTIONS="-c search_path=j93,public" ADMIN_PORT=17790 \
//     node work/admin/test/t12l_catalog.js
const path = require("path");
const u = require("./_util");
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const cat = require("../lib/catalog");

const ids = (body) => (body.rows || []).map((r) => r.id);
// Lật từng trang đúng như nút "Tải thêm" của giao diện (offset += số dòng đã nhận) tới khi hết.
async function pageAll(get, base) {
  const seen = [];
  let offset = 0;
  for (let i = 0; i < 100; i += 1) {
    const body = await get(base + "&offset=" + offset + "&limit=" + cat.PAGE_SIZE);
    if (body.status !== 200) return { err: body };
    seen.push(...body.body.rows);
    offset = body.body.offset + body.body.rows.length;
    if (!body.body.hasMore) break;
  }
  return { rows: seen };
}

module.exports = {
  name: "t12l_catalog",
  async run() {
    const owner = await u.makeAdmin("t12l_cat", "viewer");   // ô chọn chỉ cần quyền đọc
    const c = new u.Client();
    await c.login(owner.username, owner.password);
    const one = async (url) => { const res = await c.get(url); return { status: res.status, body: res.body }; };

    // ---------- 1. tìm theo tên (không dấu) hoặc id ----------
    let r = await one("/api/catalog?kind=item&q=keo");
    u.check('ô chọn Tài khoản: "keo" ra Kẹo 10210', r.status === 200 && ids(r.body).indexOf(10210) >= 0, JSON.stringify(ids(r.body)));
    u.check('dòng Kẹo có nhãn "tên · id · loại"', r.status === 200 && (r.body.rows[0] || {}).name === "Kẹo" &&
      r.body.rows[0].id === 10210 && r.body.rows[0].label === "Đồ bán lấy tiền",
      JSON.stringify(r.body.rows[0]));

    r = await one("/api/catalog?kind=item&q=" + encodeURIComponent("bup be"));
    u.check('"bup be" ra Búp bê 10220', ids(r.body).indexOf(10220) >= 0, JSON.stringify(ids(r.body)));
    r = await one("/api/catalog?kind=item&q=chia");
    u.check('"chia" ra đủ 10410/10420/10430', [10410, 10420, 10430].every((id) => ids(r.body).indexOf(id) >= 0), JSON.stringify(ids(r.body)));
    r = await one("/api/catalog?kind=item&q=10230");
    u.check('"10230" ra Tem ở dòng đầu', r.status === 200 && r.body.rows[0] && r.body.rows[0].name === "Tem" &&
      r.body.rows[0].id === 10230, JSON.stringify((r.body.rows || []).slice(0, 2)));
    r = await one("/api/catalog?kind=item&q=" + encodeURIComponent("BÍ ĐỎ"));
    u.check('"BÍ ĐỎ" (hoa + có dấu) ra 10140', ids(r.body).indexOf(10140) >= 0, JSON.stringify(ids(r.body)));

    // ---------- 2. ô trống + tải hết ⇒ ĐỦ 588 vật phẩm ----------
    r = await one("/api/catalog?kind=item");
    u.check("ô trống: báo total = " + CONFIG.item.length, r.status === 200 && r.body.total === CONFIG.item.length, "total=" + (r.body && r.body.total));
    u.check("ô trống: trang đầu chỉ " + cat.PAGE_SIZE + " dòng nhưng còn hasMore (không cắt cứng 30)",
      r.body.rows.length === cat.PAGE_SIZE && r.body.hasMore === true,
      r.body.rows.length + " dòng, hasMore=" + r.body.hasMore);
    const all = await pageAll(one, "/api/catalog?kind=item&q=");
    const unique = new Set((all.rows || []).map((x) => x.id));
    u.check("lật hết trang ⇒ đủ " + CONFIG.item.length + " vật phẩm, không trùng", !!all.rows && all.rows.length === CONFIG.item.length && unique.size === CONFIG.item.length,
      (all.rows || []).length + " dòng / " + unique.size + " id");
    u.check("lật hết trang ⇒ với tới Kẹo/Búp bê/Bí đỏ/Tem/Chìa",
      !!all.rows && [10210, 10220, 10140, 10230, 10410, 10420, 10430].every((id) => unique.has(id)),
      (all.rows || []).filter((x) => [10210, 10220, 10140, 10230, 10410, 10420, 10430].indexOf(x.id) >= 0).map((x) => x.name + "#" + x.id).join(", "));
    u.check("mọi dòng của danh sách đầy đủ đều có nhãn loại", !!all.rows && all.rows.every((x) => x.label && String(x.label).trim().length > 0));

    // ---------- 3. lọc theo loại (item_type) ----------
    r = await one("/api/catalog?kind=item&type=5");
    u.check("lọc loại 5 = Đồ bán lấy tiền: 46 dòng, toàn loại 5",
      r.status === 200 && r.body.total === 46 && r.body.rows.every((x) => x.item_type === 5),
      "total=" + (r.body && r.body.total));
    u.check("ô lọc có đủ danh sách loại + nhãn + số dòng (GM chọn nhanh)",
      r.status === 200 && r.body.types.length === cat.itemTypes.length &&
      r.body.types.reduce((s, t) => s + t.count, 0) === CONFIG.item.length,
      (r.body.types || []).map((t) => t.type + ":" + t.label + "(" + t.count + ")").join(", "));
    r = await one("/api/catalog?kind=item&type=5&q=chia");
    u.check("lọc loại 5 + tìm \"chia\" ⇒ đúng 3 chìa", JSON.stringify(ids(r.body)) === JSON.stringify([10410, 10420, 10430]), JSON.stringify(ids(r.body)));

    // ---------- 4. trang bị / bí kíp / ninja dùng CÙNG luật ----------
    // J78 (#154): ô "Trang bị" BỎ các dòng `equip.type = 2` (bí kíp Học viện — game giữ ở
    // `misc.secrets`, không phải túi `character_equips`); chúng có ô chọn riêng kind=secret.
    const SECRET_ROWS = CONFIG.equip.filter((x) => Number(x.type) === 2);
    const kinds = [
      { kind: "equip", rows: CONFIG.equip.length - SECRET_ROWS.length, q: "bien than", want: 20001, label: "Trang bị" },
      { kind: "tool", rows: CONFIG.ninja_tool.length, q: "bang do", want: 100001, label: "Bí kíp" },
      { kind: "hero", rows: CONFIG.hero.length, q: "rock lee", want: 10070, label: "Ninja" },
      { kind: "secret", rows: SECRET_ROWS.length, q: "vien co", want: 30106, label: "Bí kíp Học viện" },
    ];
    for (const k of kinds) {
      r = await one("/api/catalog?kind=" + k.kind + "&q=" + encodeURIComponent(k.q));
      u.check("ô chọn " + k.kind + ': tìm "' + k.q + '" (không dấu) ra #' + k.want, ids(r.body).indexOf(k.want) >= 0, JSON.stringify(ids(r.body).slice(0, 4)));
      const rows = await pageAll(one, "/api/catalog?kind=" + k.kind + "&q=");
      u.check("ô chọn " + k.kind + ": lật hết ⇒ đủ " + k.rows + " dòng", !!rows.rows && rows.rows.length === k.rows, (rows.rows || []).length + " dòng");
      u.check("ô chọn " + k.kind + ' có nhãn loại "' + k.label + '"', (r.body.rows || []).length > 0 && r.body.rows.every((x) => x.label === k.label));
    }
    // J78 (#154): 4 cuộn EXP tìm được theo tên KHÔNG DẤU trong ô "Bí kíp Học viện", và KHÔNG còn
    // trong ô "Trang bị" (chọn nhầm ở đó chỉ thêm dòng túi mà Học viện → Ghép Bí Kíp không thấy).
    for (const q of ["tham y", "vien co", "ancient"]) {
      r = await one("/api/catalog?kind=secret&q=" + encodeURIComponent(q));
      u.check('ô chọn Bí kíp Học viện: tìm "' + q + '" ra cuộn EXP 30104-30107',
        r.status === 200 && ids(r.body).some((id) => [30104, 30105, 30106, 30107].indexOf(id) >= 0),
        JSON.stringify(ids(r.body).slice(0, 6)));
    }
    r = await one("/api/catalog?kind=equip&q=" + encodeURIComponent("vien co"));
    u.check("ô chọn Trang bị KHÔNG còn dòng equip type 2 (30106)", r.status === 200 && ids(r.body).length === 0, JSON.stringify(ids(r.body)));
    r = await one("/api/catalog?kind=equip&q=30104");
    u.check("ô chọn Trang bị: tìm id 30104 ra rỗng", r.status === 200 && ids(r.body).length === 0, JSON.stringify(ids(r.body)));
    r = await one("/api/catalog?kind=khong-co");
    u.check("kind lạ ⇒ 400", r.status === 400, "status=" + r.status);

    // ---------- 5. Hộp thư / Giftcode / Chu kỳ: /api/mail/catalog ----------
    r = await one("/api/mail/catalog?type=1&limit=1000");
    u.check("Hộp thư: ô chọn vật phẩm trả TRỌN " + CONFIG.item.length + " dòng",
      r.status === 200 && r.body.rows.length === CONFIG.item.length && r.body.total === CONFIG.item.length,
      r.status + " " + ((r.body && r.body.rows) || []).length + " dòng");
    const keo = (r.body.rows || []).find((x) => x.id === 10210);
    u.check("Hộp thư: Kẹo 10210 có trong danh sách + nhãn loại", !!keo && keo.name === "Kẹo" && keo.label === "Đồ bán lấy tiền", JSON.stringify(keo));
    r = await one("/api/mail/catalog?type=1&q=chia");
    u.check("Hộp thư: tìm không dấu \"chia\" (không dùng select, dùng API lọc) ra 3 chìa",
      [10410, 10420, 10430].every((id) => ids(r.body).indexOf(id) >= 0), JSON.stringify(ids(r.body)));
    r = await one("/api/mail/catalog?type=2&limit=1000");
    u.check("Hộp thư: trang bị trả đủ " + CONFIG.equip.length + " dòng, nhãn Trang bị",
      r.body.rows.length === CONFIG.equip.length && r.body.rows.every((x) => x.label === "Trang bị"), r.body.rows.length + " dòng");
    r = await one("/api/mail/catalog?type=12&limit=1000");
    u.check("Giftcode/Chu kỳ: bí kíp trả đủ " + CONFIG.ninja_tool.length + " dòng, nhãn Bí kíp",
      r.body.rows.length === CONFIG.ninja_tool.length && r.body.rows.every((x) => x.label === "Bí kíp"), r.body.rows.length + " dòng");
    r = await one("/api/mail/catalog?type=3");
    u.check("Hộp thư: loại phần thưởng không có ô chọn (vàng) ⇒ 400", r.status === 400, "status=" + r.status);
  },
};
