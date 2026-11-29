// J429/J441 — Tiệm Boruto: ĐỔI 20 mảnh ninja Lục Đạo (phẩm ≥ 11, có ≥ 20 mảnh) lấy rương; 3 lượt/ngày (00:00 VN);
// mỗi lần mở tiệm bốc lại ô chưa đổi; popup hiện bao nhiêu kẹo thì túi nhận bấy nhiêu.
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
  grant: (d) => { granted.push(d.id); items[d.item_id] = (items[d.item_id] || 0) + d.amount; }, currentPlayerId: () => 32 };
const stPath = require.resolve(W + "/server/state");
require.cache[stPath] = { id: stPath, filename: stPath, loaded: true, exports: S };
const H = require(W + "/server/handlers/" + (process.env.T429_OLD ? "zz_fix_lists.js" : "zzz_soul_shop.js"));
const realNow = Date.now; let fake = Date.UTC(2026, 10, 28, 16, 30) ; // 28/11 23:30 VN
Date.now = () => fake;
const log = console.log; console.log = (s) => { if (!/^\[soulshop\]/.test(String(s))) log(s); };

const sid = (h) => CONFIG.item.find((x) => x.item_type === 2 && Number(x.merge_id) === h).id;
for (const h of [A, B, C, D, LOW]) items[sid(h)] = 25;
items[sid(D)] = 19;                         // D Lục Đạo nhưng thiếu mảnh
misc.soulShop = { bought: soulHeroes.slice(0, 12) };   // dữ liệu cũ không có day
let r = H.GetSoulShopInfo();
ok(r.buyedHeroIds.length === 0 && r.heroIds.length === 3, "dữ liệu cũ được làm mới: 0 đã đổi, 3 ô — " + r.heroIds.length);
ok(r.heroIds.every((id) => [A, B, C].includes(id)), "chỉ ninja Lục Đạo CÓ ≥ 20 mảnh (bỏ D 19 mảnh, bỏ LOW phẩm 9)");
const nextVN = Math.floor(Date.UTC(2026, 10, 28, 17, 0) / 1000);
ok(r.refresh_time === nextVN, "refresh_time = 00:00 giờ VN kế tiếp");
// Bốc lại mỗi lần vào: với pool lớn, nhiều lần mở phải ra bộ khác nhau.
const many = {}; S.heroes[D].quality = 11; items[sid(D)] = 40;
const E2 = soulHeroes.slice(30, 40); for (const h of E2) { S.heroes[h] = { quality: 11 }; items[sid(h)] = 30; }
for (let k = 0; k < 30; k++) many[H.GetSoulShopInfo().heroIds.slice().sort().join(",")] = 1;
ok(Object.keys(many).length > 5, "mở lại tiệm ⇒ bốc lại (30 lần mở ra " + Object.keys(many).length + " bộ khác nhau)");
r = H.GetSoulShopInfo();
const first = r.heroIds[0]; const before = items[sid(first)]; const candy0 = items[10210] || 0;
const b = H.BuySoulShopItem([first, 1, 32]);
const shown = 3 + ((b.extraItems || []).reduce((a, x) => a + (x.item_id === 10210 ? x.amount : 0), 0));
ok(!b.error && items[sid(first)] === before - 20, "đổi: TRỪ 20 mảnh (" + before + " → " + items[sid(first)] + ")");
ok((items[10210] || 0) - candy0 === shown && shown === 6, "popup hiện " + shown + " kẹo (rương ô + extraItems) = túi nhận " + ((items[10210] || 0) - candy0));
r = H.GetSoulShopInfo();
ok(r.buyedHeroIds.includes(first) && !r.heroIds.includes(first) && r.heroIds.length === 2, "trong ngày: ô đã đổi hiện 'đã bán', 2 ô còn lại bốc lại");
ok(!!H.BuySoulShopItem([first, 1, 32]).error, "đổi lại cùng ninja trong ngày bị từ chối");
ok(!!H.BuySoulShopItem([LOW, 2, 32]).error, "ninja phẩm 9 bị từ chối");
// Có trong offer nhưng mảnh bị tiêu chỗ khác trước khi bấm ⇒ từ chối, không trừ âm.
const tgt = r.heroIds[0]; items[sid(tgt)] = 5;
const nb = H.BuySoulShopItem([tgt, 2, 32]);
ok(!!nb.error && items[sid(tgt)] === 5, "thiếu mảnh lúc bấm ⇒ từ chối, mảnh giữ nguyên");
items[sid(tgt)] = 30;
r = H.GetSoulShopInfo(); H.BuySoulShopItem([r.heroIds[0], 2, 32]);
r = H.GetSoulShopInfo(); H.BuySoulShopItem([r.heroIds[0], 3, 32]);
r = H.GetSoulShopInfo();
ok(r.buyedHeroIds.length === 3 && r.heroIds.length === 0, "đủ 3 lượt/ngày ⇒ hết ô");
fake = Date.UTC(2026, 10, 28, 17, 0, 5);
r = H.GetSoulShopInfo();
ok(r.buyedHeroIds.length === 0 && r.heroIds.length === 3, "00:00 VN ngày mới: 3 lượt mới");
for (const k of Object.keys(S.heroes)) S.heroes[k].quality = 8;
ok(H.GetSoulShopInfo().heroIds.length === 0, "không có ninja Lục Đạo ⇒ rỗng ('Không có mảnh để đổi')");
Date.now = realNow; console.log = log;
console.log("t429: " + pass + " PASS / " + fail + " FAIL"); process.exit(fail ? 1 : 0);
