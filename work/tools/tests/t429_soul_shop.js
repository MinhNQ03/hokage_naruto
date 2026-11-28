// J429 — Tiệm Boruto: làm mới mỗi ngày 00:00 giờ VN, chỉ bán mảnh ninja ĐÃ Lục Đạo (phẩm ≥ 11) của chính mình.
//   node work/tools/tests/t429_soul_shop.js   (T429_OLD=1 ⇒ chạy handler cũ zz_fix_lists = đối chứng âm, phải FAIL)
const path = require("path");
const W = path.resolve(__dirname, "../..");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS " + m); } else { fail++; console.log("FAIL " + m); } };
const CONFIG = require(W + "/decoded/res_vn/res/ConfigData.json");
const soulHeroes = CONFIG.item.filter((r) => r.item_type === 2).map((r) => Number(r.merge_id));
const [A, B, C, D, LOW] = soulHeroes.slice(20, 25);
const misc = {}, items = {}, granted = [];
const S = { heroes: { [A]: { quality: 11 }, [B]: { quality: 12 }, [C]: { quality: 13 }, [D]: { quality: 14 }, [LOW]: { quality: 9 } },
  items, miscGet: (k, f) => (misc[k] = misc[k] || f()), addItem: (id, n) => { items[id] = (items[id] || 0) + n; },
  grant: (d) => granted.push(d.id), currentPlayerId: () => 32 };
const stPath = require.resolve(W + "/server/state");
require.cache[stPath] = { id: stPath, filename: stPath, loaded: true, exports: S };
const H = require(W + "/server/handlers/" + (process.env.T429_OLD ? "zz_fix_lists.js" : "zzz_soul_shop.js"));
const realNow = Date.now; let fake = Date.UTC(2026, 10, 28, 16, 30) ; // 28/11 23:30 VN
Date.now = () => fake;
const log = console.log; console.log = (s) => { if (!/^\[soulshop\]/.test(String(s))) log(s); };

// Dữ liệu CŨ trên prod: {bought:[...]} không có day ⇒ phải làm mới ngay.
misc.soulShop = { bought: soulHeroes.slice(0, 12) };
let r = H.GetSoulShopInfo();
ok(r.buyedHeroIds.length === 0 && r.heroIds.length === 3, "dữ liệu cũ (bought vĩnh viễn) được làm mới: 0 đã mua, 3 ô mở — " + JSON.stringify(r.buyedHeroIds.length) + "/" + r.heroIds.length);
ok(r.heroIds.every((id) => [A, B, C, D].includes(id)), "chỉ bán mảnh ninja Lục Đạo (phẩm ≥ 11) của mình, không bán ninja phẩm 9");
const nextVN = Math.floor(Date.UTC(2026, 10, 28, 17, 0) / 1000);   // 29/11 00:00 VN
ok(r.refresh_time === nextVN, "refresh_time = 00:00 giờ VN kế tiếp (luật 'Cập nhật hàng ngày lúc 24:00')");
const first = r.heroIds[0];
const b = H.BuySoulShopItem([first, 1, 32]);
ok(!b.error && items[CONFIG.item.find((x) => x.item_type === 2 && Number(x.merge_id) === first).id] === 20 && granted.length === 1, "mua ô 1: +20 mảnh + rương 4204");
r = H.GetSoulShopInfo();
ok(r.buyedHeroIds.includes(first) && !r.heroIds.includes(first) && r.heroIds.length === 2, "trong ngày: ô đã mua hiện 'đã bán', 2 ô còn lại");
const again = H.BuySoulShopItem([first, 1, 32]);
ok(!!(again && again.error), "mua lại cùng ninja trong ngày bị từ chối");
const bad = H.BuySoulShopItem([LOW, 2, 32]);
ok(!!(bad && bad.error), "mua ninja không có trong danh sách hôm nay (phẩm 9) bị từ chối");
fake = Date.UTC(2026, 10, 28, 16, 59);   // 23:59 VN cùng ngày
ok(H.GetSoulShopInfo().buyedHeroIds.includes(first), "23:59 VN: chưa làm mới");
fake = Date.UTC(2026, 10, 28, 17, 0, 5); // 00:00:05 VN ngày 29
r = H.GetSoulShopInfo();
ok(r.buyedHeroIds.length === 0 && r.heroIds.length === 3, "00:00 VN ngày mới: làm mới, mua lại được");
// Không có ninja Lục Đạo ⇒ heroIds rỗng (client hiện 'Không có mảnh để đổi').
for (const k of Object.keys(S.heroes)) S.heroes[k].quality = 8;
fake = Date.UTC(2026, 10, 29, 17, 0, 5);
r = H.GetSoulShopInfo();
ok(r.heroIds.length === 0 && r.buyedHeroIds.length === 0, "không có ninja Lục Đạo ⇒ danh sách rỗng");
S.heroes[A].quality = 11;   // trong ngày vừa đạt Lục Đạo ⇒ có hàng ngay
ok(H.GetSoulShopInfo().heroIds.includes(A), "vừa đạt Lục Đạo trong ngày ⇒ tiệm có mảnh ngay, không chờ hôm sau");
Date.now = realNow; console.log = log;
console.log("t429: " + pass + " PASS / " + fail + " FAIL"); process.exit(fail ? 1 : 0);
