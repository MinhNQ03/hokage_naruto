// J366 — Lễ Hội Tuyết Trắng phần server (xmas.js + zzz_xmas + vòng quay riêng + Duyên khung động).
// Chạy: node work/tools/tests/t366_xmas_core.js   (trong tiến trình, không mock/DB)
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const X = require(path.join(__dirname, "../../server/xmas"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails += 1; };
global.__player = S.attr;
const setTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
const bag = (id) => Number(S.items[id]) || 0;
const realNow = Date.now;
// Đặt "bây giờ" = ngày YYYY-MM-DD giờ h (giờ VN; tiến trình ghim TZ qua vn_time khi nạp state).
const at = (y, m, d, h) => { const t = new Date(y, m - 1, d, h === undefined ? 12 : h).getTime(); Date.now = () => t; };
const errOf = (r) => (r && r.error) ? (r.error.message || r.error.msg || JSON.stringify(r.error)) : "";
const isErr = (r) => !!(r && r.error);
const SOCK = 10190, CHOCO = 10160;
const ON = { "xmas.enabled": 1 };

(async () => {
  S.attr.gold = 1e6; S.attr.stone = 1e5;
  S.attr.team_lv = 60;   // J366d: phần cũ kiểm đủ 6 nhiệm vụ ⇒ cấp mở Tháp vô tận (TOWER_OPEN_LV 60)
  delete S.misc.xmas;
  await setTune({});
  at(2026, 12, 13);
  check(X.phase() === "off" && handlers.XmasInfo().phase === "off", "mặc định xmas.enabled=0 ⇒ off");
  check(!S.misc.xmas, "XmasInfo là lệnh đọc: không tạo misc.xmas");
  check(isErr(handlers.XmasClaimDay([1])), "off ⇒ không nhận được ô lịch");

  await setTune(ON);
  at(2026, 12, 11, 23);
  check(X.phase() === "teaser", "11/12 ⇒ teaser");
  check(isErr(handlers.XmasBuyChoco([1])) && errOf(handlers.XmasBuyChoco([1])).includes("chưa mở"), "teaser ⇒ chưa mở");
  at(2026, 12, 12, 4);
  check(X.phase() === "teaser", "12/12 04:00 (trước reset 05:00) vẫn teaser");
  at(2026, 12, 12, 6);
  let info = handlers.XmasInfo();
  check(info.phase === "open" && info.days === 1 && !S.misc.xmas, "12/12 06:00 ⇒ open, hiện 1 ngày mà không ghi state");
  handlers.XmasInfo();
  check(handlers.XmasInfo().days === 1, "vào nhiều lần trong 1 ngày vẫn 1 ngày");

  // --- Lịch ---
  const s0 = bag(SOCK), c0 = bag(CHOCO);
  let r = handlers.XmasClaimDay([1]);
  check(!isErr(r) && bag(SOCK) - s0 === 40 && bag(CHOCO) - c0 === 1, "ô 1 ⇒ +40 Tất +1 Chocolate");
  check(isErr(handlers.XmasClaimDay([1])), "ô 1 nhận lại ⇒ lỗi");
  check(isErr(handlers.XmasClaimDay([2])) && errOf(handlers.XmasClaimDay([2])).includes("2 ngày"), "ô 2 khi mới vào 1 ngày ⇒ lỗi");
  check(isErr(handlers.XmasClaimDay([99])), "ô lạ ⇒ lỗi");
  // Vào lại 13 ngày nữa, bỏ 2 ngày (lỡ ngày không mất ô)
  let day = 13;
  for (let n = 2; n <= 14; n++) { if (n === 5) day += 2; at(2026, 12, day++, 10); X.noteLogin(S.getState()); X.noteLogin(S.getState()); }
  info = handlers.XmasInfo();
  check(S.misc.xmas.days === 14 && info.days === 14 && info.calendar.filter((c) => c.state === 1).length === 13, "lỡ 2 ngày vẫn đủ 14 ngày, 13 ô chờ nhận");
  const had100 = bag(100);
  for (let n = 2; n <= 14; n++) handlers.XmasClaimDay([n]);
  check(bag(100) === had100 + 1, "ô 14 ⇒ khung Tuyết Hoa 100");
  check(handlers.XmasInfo().calendar.every((c) => c.state === 2), "đủ 14 ô đã nhận");

  // --- Nhiệm vụ ngày (đọc tiến độ nhiệm vụ ngày side_effects) ---
  at(2026, 12, 29, 10);
  info = handlers.XmasInfo();
  check(info.tasks[0].state === 1 && info.tasks[1].state === 0, "nhiệm vụ 'vào Lễ Hội' xong, Đấu trường chưa");
  check(isErr(handlers.XmasClaimTask([2])), "chưa đánh đủ ⇒ không nhận");
  const sd = S.misc.sideDaily = S.misc.sideDaily || {};
  const p = new Date(Date.now() - 5 * 3600e3);
  sd.day = p.getFullYear() + "-" + String(p.getMonth() + 1).padStart(2, "0") + "-" + String(p.getDate()).padStart(2, "0");
  sd.progress = { 8: 5, 3: 12, 20: 3, 11: 1, 16: 1 };
  const s1 = bag(SOCK);
  for (const t of [1, 2, 3, 4, 21, 22]) handlers.XmasClaimTask([t]);   // J411: 29/12 = chặng 3 (Tranh bá/cứ điểm = id 21/22; Boss Guild ẩn khi chưa có bang)
  check(bag(SOCK) - s1 === 59, "6 nhiệm vụ (chặng 3, không bang) ⇒ +59 Tất (nhận " + (bag(SOCK) - s1) + ")");
  check(isErr(handlers.XmasClaimTask([2])), "nhận lại nhiệm vụ ⇒ lỗi");
  const c1 = bag(CHOCO);
  r = handlers.XmasClaimTask([0]);
  check(!isErr(r) && bag(CHOCO) - c1 === 1 && isErr(handlers.XmasClaimTask([0])), "quà đủ nhiệm vụ +1 Chocolate, 1 lần/ngày");
  sd.day = "2000-01-01";
  check(handlers.XmasInfo().tasks[1].state === 2, "cùng ngày game: nhiệm vụ giữ trạng thái đã nhận");
  at(2026, 12, 30, 10);
  info = handlers.XmasInfo();
  check(info.tasks[1].progress === 0 && info.tasks[1].state === 0 && info.task_all.state === 0, "sang ngày ⇒ nhiệm vụ làm mới, tiến độ cũ không tính");

  // --- Tiệm Tất ---
  S.items[SOCK] = 2000;
  r = handlers.XmasShopBuy([1, 1]);
  check(!isErr(r) && bag(SOCK) === 800 && bag(760) >= 1, "đổi khung 760 = 1.200 Tất");
  check(isErr(handlers.XmasShopBuy([1, 1])), "khung 760 giới hạn 1");
  // J381: Chocolate giá bậc thang (5 viên đầu/ngày 60 Tất, tới viên 20 giá 150), một ô; món chính giới hạn THEO TUẦN.
  { S.items[SOCK] = 5000; const sh = (id) => handlers.XmasInfo().shop.find((t) => t.id === id);
    check(sh(2).cost === 60 && sh(2).limit === 20 && sh(2).left === 20, "Chocolate: giá đầu 60, 20 viên/ngày");
    let t0 = bag(SOCK); check(!isErr(handlers.XmasShopBuy([2, 5])) && t0 - bag(SOCK) === 300, "5 viên đầu = 5×60");
    check(sh(2).cost === 150, "viên thứ 6 hiện giá 150 (client đọc it.cost)");
    t0 = bag(SOCK); check(!isErr(handlers.XmasShopBuy([2, 2])) && t0 - bag(SOCK) === 300, "viên 6–7 = 2×150");
    t0 = bag(SOCK); const c0 = bag(CHOCO); check(!isErr(handlers.XmasShopBuy([2, 13])) && t0 - bag(SOCK) === 13 * 150 && bag(CHOCO) - c0 === 13, "tới viên 20");
    const e21 = handlers.XmasShopBuy([2, 1]); check(isErr(e21) && /Hôm nay/.test(errOf(e21)), "viên 21 ⇒ hết lượt hôm nay");
    S.items[SOCK] = 120; t0 = bag(SOCK);
    at(2026, 12, 31, 10); check(sh(2).cost === 60 && isErr(handlers.XmasShopBuy([2, 3])) && bag(SOCK) === t0, "sang ngày: giá về 60; thiếu Tất cho 3 viên (180) ⇒ lỗi, không trừ");
    at(2026, 12, 30, 10);
    S.items[SOCK] = 5000;
    check(sh(3).per === "week" && sh(3).limit === 5 && /mỗi tuần/.test(sh(3).name), "Chìa vàng: 5 lần/tuần, tên ghi (mỗi tuần)");
    check(!isErr(handlers.XmasShopBuy([3, 5])) && sh(3).left === 0, "mua đủ 5 lần trong tuần");
    const e6 = handlers.XmasShopBuy([3, 1]); check(isErr(e6) && /Tuần này/.test(errOf(e6)), "lần 6 ⇒ 'Tuần này đã đổi hết… thứ Hai làm mới'");
    at(2027, 1, 4, 4); check(isErr(handlers.XmasShopBuy([3, 1])), "04:00 thứ Hai (trước 5:00) vẫn tuần cũ");
    at(2027, 1, 4, 6); check(sh(3).left === 5 && !isErr(handlers.XmasShopBuy([3, 1])), "06:00 thứ Hai: tuần mới, đổi lại được");
    at(2026, 12, 30, 10);
    // Chuyển đổi: lượt mua trước J381 (đếm MÙA ở x.shop) tính vào tuần 23/11, tuần khác không tính; XmasInfo không ghi state.
    const xs = S.misc.xmas, keepW = xs.shopWeek, keepS = Object.assign({}, xs.shop);
    delete xs.shopWeek; xs.shop[3] = 8; xs.shop[6] = 1;
    at(2026, 11, 25, 10);
    const snap = JSON.stringify(S.misc.xmas);
    check(sh(3).left === 0 && sh(6).left === 1 && JSON.stringify(S.misc.xmas) === snap, "tuần 23/11: đã mua 8 chìa (mùa cũ) ⇒ tuần này còn 0; Mật Quyển 1/2 ⇒ còn 1; XmasInfo không ghi state");
    at(2026, 12, 2, 10);
    check(sh(3).left === 5, "tuần sau: không mang lượt mùa cũ sang");
    xs.shopWeek = keepW; xs.shop = keepS; at(2026, 12, 30, 10);
  }
  check(isErr(handlers.XmasShopBuy([3, 6])), "mua quá giới hạn tuần ⇒ lỗi");
  S.items[SOCK] = 10;
  const st0 = bag(SOCK);
  check(isErr(handlers.XmasShopBuy([4, 1])) && bag(SOCK) === st0, "thiếu Tất ⇒ lỗi, không trừ");
  const earnedBefore = handlers.XmasInfo().earned;
  S.items[SOCK] = 400; handlers.XmasShopBuy([4, 2]);
  check(handlers.XmasInfo().earned === earnedBefore, "tiêu Tất ở tiệm không cộng điểm Tất đã kiếm");

  // --- Mua Chocolate bằng KC: THANG GIÁ ngày (50 ×3, 120 tới 10, 200 tới 20, 500 tới 50, 1.000 tới 100; trần 100/ngày) ---
  S.attr.stone = 1e6;
  const c2 = bag(CHOCO), k0 = S.attr.stone;
  let cb = handlers.XmasInfo().choco_buy;
  check(cb.on && cb.cap === 100 && cb.used === 0 && cb.price === 50 && cb.n10 === 10 && cb.price10 === 3 * 50 + 7 * 120, "info choco_buy: viên đầu 50, 10 viên = 990, trần 100");
  r = handlers.XmasBuyChoco([1]);
  check(!isErr(r) && k0 - S.attr.stone === 50 && bag(CHOCO) - c2 === 1, "viên đầu = 50 KC");
  r = handlers.XmasBuyChoco([3]);
  check(!isErr(r) && k0 - S.attr.stone === 50 + 50 + 50 + 120, "viên 2-3 = 50, viên 4 = 120 (đúng tổng qua ranh giới bậc)");
  cb = handlers.XmasInfo().choco_buy;
  check(cb.used === 4 && cb.price === 120, "info: đã mua 4, viên kế 120");
  r = handlers.XmasBuyChoco([16]);
  check(!isErr(r) && k0 - S.attr.stone === 3 * 50 + 7 * 120 + 10 * 200, "mua tới viên 20 = 3×50 + 7×120 + 10×200");
  cb = handlers.XmasInfo().choco_buy;
  check(cb.used === 20 && cb.price === 500 && cb.price10 === 5000, "info: bậc 4, 10 viên nữa = 5.000");
  const k1 = S.attr.stone;
  check(isErr(handlers.XmasBuyChoco([81])) && S.attr.stone === k1 && errOf(handlers.XmasBuyChoco([81])).includes("tối đa 100"), "vượt trần 100 ⇒ lỗi rõ, không trừ KC");
  r = handlers.XmasBuyChoco([80]);
  check(!isErr(r) && k1 - S.attr.stone === 30 * 500 + 50 * 1000 && bag(CHOCO) - c2 === 100, "đủ 100 viên ⇒ tổng ngày = 150+840+2.000+15.000+50.000 = 68.000 KC");
  cb = handlers.XmasInfo().choco_buy;
  check(cb.used === 100 && cb.price === 0 && cb.n10 === 0 && isErr(handlers.XmasBuyChoco([1])), "đạt trần ⇒ không mua nữa, giá kế = 0");
  // --- Chocolate bằng VÀNG: đếm riêng, 2tr ×5, 5tr tới 10, 10tr tới 20 ---
  S.attr.gold = 1e9; const cg = bag(CHOCO), g00 = S.attr.gold;
  let gb = handlers.XmasInfo().choco_buy_gold;
  check(gb.on && gb.cap === 20 && gb.price === 2e6 && gb.price10 === 5 * 2e6 + 5 * 5e6, "info choco_buy_gold: 2tr/viên, 10 viên = 35tr, trần 20");
  r = handlers.XmasBuyChoco([7, 1]);
  check(!isErr(r) && g00 - S.attr.gold === 5 * 2e6 + 2 * 5e6 && bag(CHOCO) - cg === 7, "7 viên vàng = 5×2tr + 2×5tr (đếm riêng với KC đã đạt trần)");
  r = handlers.XmasBuyChoco([13, 1]);
  check(!isErr(r) && g00 - S.attr.gold === 5 * 2e6 + 5 * 5e6 + 10 * 1e7 && bag(CHOCO) - cg === 20, "đủ 20 viên vàng = 135tr");
  check(isErr(handlers.XmasBuyChoco([1, 1])) && errOf(handlers.XmasBuyChoco([1, 1])).includes("tối đa 20"), "vượt trần vàng 20 ⇒ lỗi");
  at(2026, 12, 31, 10);
  S.attr.gold = 1e6;
  r = handlers.XmasBuyChoco([1, 1]);
  check(isErr(r) && S.attr.gold === 1e6 && /vàng/i.test(errOf(r)), "thiếu vàng ⇒ lỗi vàng, không trừ");
  S.attr.gold = 1e9; S.attr.stone = 1e6;
  await setTune({ "xmas.enabled": 1, "xmas.choco_gold_sell": 0 });
  check(!handlers.XmasInfo().choco_buy_gold.on && isErr(handlers.XmasBuyChoco([1, 1])) && !isErr(handlers.XmasBuyChoco([1])), "admin xmas.choco_gold_sell=0 ⇒ ngừng bán vàng, KC vẫn bán");
  await setTune({ "xmas.enabled": 1, "xmas.choco_sell": 0 });
  check(!handlers.XmasInfo().choco_buy.on && isErr(handlers.XmasBuyChoco([1])) && errOf(handlers.XmasBuyChoco([1])).includes("không bán"), "admin xmas.choco_sell=0 ⇒ ngừng bán KC");
  await setTune(ON);
  S.attr.stone = 10;
  check(isErr(handlers.XmasBuyChoco([1])) && S.attr.stone === 10, "thiếu KC ⇒ lỗi");
  S.attr.stone = 1e5;

  // --- Tiệm: món vàng "Túi Tất (vàng)" (id 8) + đã bỏ "Vàng ×100.000" (id 7) ---
  check(!X.DATA.shop.some((i) => i.id === 7) && isErr(handlers.XmasShopBuy([7, 1])), "đã bỏ món Tất → vàng (id 7)");
  check(!X.DATA.shop.some((i) => i.rewards.some((rw) => rw[0] === 3)) && !X.DATA.wheel.cells.some((cl) => cl[0] === 3 || cl[0] === 4), "tiệm + vòng quay không có ô trả vàng/KC ⇒ Tất không thành vàng");
  S.attr.gold = 1e6; S.items[SOCK] = 0;
  const g0 = S.attr.gold, eb = handlers.XmasInfo().earned;
  let gi = handlers.XmasInfo().shop.find((i) => i.id === 8);
  check(gi.gold_price === 100000 && gi.limit === 3 && gi.per === "day" && gi.left === 3, "info: giá vàng kế 100.000, 3/ngày");
  r = handlers.XmasShopBuy([8, 1]);
  check(!isErr(r) && g0 - S.attr.gold === 100000 && bag(SOCK) === 10, "lần 1 = 100.000 vàng → 10 Tất");
  r = handlers.XmasShopBuy([8, 1]);
  check(!isErr(r) && g0 - S.attr.gold === 300000 && bag(SOCK) === 20, "lần 2 = 200.000 (giá tăng)");
  gi = handlers.XmasInfo().shop.find((i) => i.id === 8);
  check(gi.gold_price === 300000, "info: giá kế 300.000");
  r = handlers.XmasShopBuy([8, 1]);
  check(!isErr(r) && g0 - S.attr.gold === 600000 && bag(SOCK) === 30, "lần 3 = 300.000");
  check(isErr(handlers.XmasShopBuy([8, 1])) && g0 - S.attr.gold === 600000, "lần 4 trong ngày ⇒ hết lượt, không trừ vàng");
  check(handlers.XmasInfo().earned === eb, "mua Tất bằng vàng không tính Tất đã kiếm");
  at(2027, 1, 2, 10);
  S.attr.gold = 1e6;
  r = handlers.XmasShopBuy([8, 2]);
  check(!isErr(r) && 1e6 - S.attr.gold === 300000 && bag(SOCK) === 50, "sang ngày: reset lượt; mua 2 cùng lúc = 100.000 + 200.000");
  S.attr.gold = 250000; const so = bag(SOCK);
  r = handlers.XmasShopBuy([8, 1]);
  check(isErr(r) && S.attr.gold === 250000 && bag(SOCK) === so && r.error && /vàng/i.test(errOf(r)), "thiếu vàng (lần 3 cần 300.000) ⇒ lỗi vàng, không trừ");
  S.attr.gold = 1e6;
  at(2026, 12, 30, 10);

  // --- Vòng quay Giáng sinh ---
  const W = X.DATA.wheel.id;
  const li = handlers.LuckyInfo([W]);
  check(li.luckys[W] && li.luckys[W].item_enable === 1 && li.luckys[W].gold_enable === 0 && li.items[W].length === 12 &&
    li.luckys[W].item_id === CHOCO, "LuckyInfo vòng GS: chỉ tab vật phẩm, 12 ô, giá Chocolate");
  const normal = handlers.LuckyInfo([]);
  check(!normal.luckys[W], "LuckyInfo thường không lẫn vòng GS (không chiếm icon làng)");
  S.items[CHOCO] = 20;
  check(isErr(handlers.Lucky([W, 2, 1])), "vòng GS quay tab KC ⇒ lỗi");
  r = handlers.Lucky([W, 3, 10]);
  check(!isErr(r) && r.logs.length === 10 && bag(CHOCO) === 11 && r.logs.every((l) => l.seq >= 300 && l.seq < 312),
    "x10 = trừ 9 Chocolate, 10 ô trúng thuộc vòng GS");
  check(handlers.XmasInfo().wheel.spins === 10 && handlers.XmasInfo().wheel.milestones[0].state === 1, "đếm 10 lượt ⇒ mốc 10 mở");
  S.items[CHOCO] = 0;
  check(isErr(handlers.Lucky([W, 3, 1])), "hết Chocolate ⇒ lỗi");
  const s3 = bag(SOCK);
  r = handlers.XmasClaimSpin([10]);
  check(!isErr(r) && bag(SOCK) - s3 === 100 && isErr(handlers.XmasClaimSpin([10])), "mốc 10 ⇒ 100 Tất, 1 lần");
  check(isErr(handlers.XmasClaimSpin([30])), "mốc 30 chưa đủ ⇒ lỗi");
  // Mốc 150 skin khi skin.enabled=0 ⇒ ghi nợ, bật xong mở Lễ Hội là cấp
  S.misc.xmas.spins = 150;
  r = handlers.XmasClaimSpin([150]);
  check(!isErr(r) && r.skin === 2 && handlers.XmasInfo().skin_pending === 1, "mốc 150 khi skin tắt ⇒ giữ chỗ (pending)");
  check(isErr(handlers.XmasClaimSpin([150])), "mốc 150 không nhận 2 lần");

  // --- Duyên đọc khung động ---
  const C = S.CONFIG;
  C.friendship.push({ id: 2999, type: 2, name: "t366", heros: "100/903", hp: 300, atk: 0, mp: 0, def: 0, mp_def: 0 });
  const LB = require(path.join(__dirname, "../../server/lb_ids"));
  const fake = { heroes: {}, items: { 100: 1 }, attr: { vip_lv: 0 }, misc: { framesOwned: [903] } };
  const base = S.friendshipBonus({ heroes: {}, items: { 100: 1 }, attr: { vip_lv: 0 }, misc: {} }).hp;
  check(LB.cfg(903) && S.friendshipBonus(fake).hp - base === 300, "Duyên: khung động (903) trong framesOwned được tính");
  check(S.friendshipBonus({ heroes: {}, items: { 100: 1 }, attr: { vip_lv: 0 }, misc: { framesOwned: [] } }).hp === base, "Duyên: chưa có khung động ⇒ không tính");
  C.friendship.pop();

  // --- Kích nạp: gói ví, ×2 Chocolate lần đầu, giới hạn, Tích Nạp Lễ Hội, bảo hiểm vòng quay ---
  const W2 = require(path.join(__dirname, "../../server/wallet"));
  const buy = (g) => W2.createOrder(S.getState(), g, { now: Math.floor(Date.now() / 1000) });
  at(2026, 12, 20, 10);
  S.misc.wallet = { balance: 0, log: [] };
  if (S.misc.recharge) S.misc.recharge.log = [];
  check(W2.priceOf(3301).usd === 40 && W2.priceOf(3301).kind === "xmas" && W2.priceOf(3301).need_vnd === 10000, "gói 3301 giá $40 = 10.000đ (kind xmas)");
  r = buy(3301);
  check(r && r.paid === 0 && !!r.content, "ví 0 ⇒ trả cú pháp CK/QR, không lỗi");
  W2.setCents(S.getState(), 500000, { usd: 5000, kind: "topup" });
  let infoM = handlers.XmasInfo();
  check(infoM.packs.find((p) => p.goods_id === 3301).first_double === true, "chưa mua gói nào ⇒ hiện ×2 Chocolate lần đầu");
  const ch0 = bag(CHOCO), so0 = bag(SOCK), kc0 = S.attr.stone;
  r = buy(3301);
  check(r && r.paid === 1 && bag(CHOCO) - ch0 === 8 && bag(SOCK) - so0 === 60 && S.attr.stone - kc0 === 4000,
    "mua Túi Tuần Lộc lần đầu ⇒ 8 Chocolate (×2) + 60 Tất + 4.000 KC (nhận " + (bag(CHOCO) - ch0) + "/" + (bag(SOCK) - so0) + "/" + (S.attr.stone - kc0) + ")");
  const bal1 = W2.balanceOf(S.getState());
  r = buy(3301);
  check(r && r.error && W2.balanceOf(S.getState()) === bal1, "Túi Tuần Lộc 2 lần/ngày ⇒ lỗi, KHÔNG trừ ví");
  at(2026, 12, 21, 10);
  const ch1 = bag(CHOCO);
  r = buy(3301);
  check(r && r.paid === 1 && bag(CHOCO) - ch1 === 4, "ngày sau mua lại được, hết ×2 (4 Chocolate)");
  r = buy(3303);
  check(r && r.error && /24\/12/.test(errOf(r)), "Gói Đêm Thánh trước 24/12 ⇒ chưa bán (" + errOf(r) + ")");
  at(2026, 12, 24, 10);
  const had540 = bag(540);
  r = buy(3303);
  check(r && r.paid === 1 && bag(540) === had540 + 1, "24/12 mua Gói Đêm Thánh ⇒ khung 540");
  check(buy(3303).error, "Gói Đêm Thánh 1 lần/mùa");
  at(2026, 12, 26, 10);
  check(buy(3303).error, "26/12 Gói Đêm Thánh hết bán");
  infoM = handlers.XmasInfo();
  check(infoM.recharge.usd === 160 && infoM.recharge.tiers[0].state === 1 && infoM.recharge.tiers[1].state === 0, "Tích Nạp mùa = $160 (40+40+80) ⇒ mốc $100 mở, $400 chưa (" + infoM.recharge.usd + ")");
  for (let i = 0; i < 3; i++) buy(3302);
  check(buy(3302).error, "Hộp Quà Ông Già Noel tối đa 3 lần/mùa");
  infoM = handlers.XmasInfo();
  check(infoM.recharge.usd === 760 && infoM.recharge.tiers[1].state === 1 && infoM.recharge.tiers[2].state === 0, "Tích Nạp $760 ⇒ mốc $400 mở, $1.000 chưa");
  const ch2 = bag(CHOCO);
  r = handlers.XmasClaimRecharge([100]);
  check(!isErr(r) && bag(CHOCO) - ch2 === 10 && isErr(handlers.XmasClaimRecharge([100])) && isErr(handlers.XmasClaimRecharge([1000])), "nhận mốc $100 một lần; $1.000 chưa đủ");
  check(W2.rewardsOf(3304, S.getState(), false).find((r) => r.item_id === CHOCO).amount === 120, "đã mua gói ⇒ Rương không còn ×2 (120 Chocolate)");
  { const st0 = S.misc.xmas.packFirst; S.misc.xmas.packFirst = 0; check(W2.rewardsOf(3304, S.getState(), false).find((r) => r.item_id === CHOCO).amount === 140, "gói đầu ×2 có trần +20 ⇒ Rương 120+20 = 140"); S.misc.xmas.packFirst = st0; }
  // Đơn ngoài mùa không tính
  S.misc.recharge.log.push({ t: Math.floor(new Date(2026, 11, 1).getTime() / 1000), usd: 999 });
  check(handlers.XmasInfo().recharge.usd === 760, "đơn trước mùa không tính vào Tích Nạp");
  // Skin nợ là BỘ ĐẾM: mốc quay 150 đã nợ 1; mốc nạp $2.000 (cũng cho skin) khi Skin còn tắt ⇒ nợ 2, không nuốt.
  S.misc.recharge.log.push({ t: Math.floor(Date.now() / 1000), usd: 1300 });
  r = handlers.XmasClaimRecharge([2000]);
  check(!isErr(r) && r.skin === 2 && S.misc.xmas.skinPending === 2, "mốc $2.000 khi Skin tắt ⇒ nợ skin = 2 (" + S.misc.xmas.skinPending + ")");
  // --- Đua Tuyết: điểm = lượt quay Giáng sinh trong tuần ---
  {
    const RC = require(path.join(__dirname, "../../server/xmas_race"));
    const ws = X.raceWeeks();
    const NW = X.DATA.race.weeks.length;
    check(ws.length === NW && NW === 6 && ws.every((w, i) => w.end - w.start === 7 * 86400 && (!i || ws[i].start === ws[i - 1].end)), NW + " tuần Đua Tuyết liền nhau, mỗi tuần 7 ngày");
    check(ws[0].start === Date.UTC(2026, 10, 22, 17) / 1000, "tuần 1 bắt đầu T2 23/11 00:00 giờ VN (mở sớm 23/11)");
    S.misc.xmas.race = {}; S.misc.xmas.raceMs = {};
    at(2026, 11, 22, 10);
    X.noteSpins(5, []);
    check(Object.keys(S.misc.xmas.race).length === 0, "22/11 (trước tuần 1) quay không tính điểm Đua Tuyết");
    const PT0 = X.DATA.race.pt_from_week; X.DATA.race.pt_from_week = 0;   // J412: mốc lượt cũ kiểm ở đây; Điểm Tuyết kiểm ở t412
    at(2026, 12, 29, 10);
    const wk = X.raceWeek();
    X.noteSpins(10, []); X.noteSpins(25, []);
    check(wk.key === 20261228 && X.raceN(S.misc.xmas, wk.idx) === 35, "29/12 thuộc tuần 28/12; đếm 10+25 = 35");
    const mine = handlers.XmasInfo().race_me;
    check(mine.weeks.length === NW && mine.weeks.find((w) => w.idx === wk.idx).spins === 35 && mine.min === 30, "XmasInfo.race_me: lượt tuần này");
    // Quay thật qua Lucky cũng đếm
    const nb = X.raceN(S.misc.xmas, wk.idx); S.items[CHOCO] = 5;
    handlers.Lucky([W, 3, 1]);
    check(X.raceN(S.misc.xmas, wk.idx) === nb + 1, "Lucky vòng Giáng sinh ⇒ +1 điểm Đua Tuyết");
    S.misc.xmas.race[wk.idx].n = 35;
    // Mốc cho mọi người (30 / 60 / 100), mỗi mốc một lần
    const cc = bag(CHOCO);
    r = handlers.XmasRaceClaim([wk.idx, 30]);
    check(!isErr(r) && bag(CHOCO) - cc === 2 && isErr(handlers.XmasRaceClaim([wk.idx, 30])), "mốc 30 ⇒ Chocolate ×2, nhận một lần");
    check(isErr(handlers.XmasRaceClaim([wk.idx, 60])) && isErr(handlers.XmasRaceClaim([wk.idx, 999])) && isErr(handlers.XmasRaceClaim([1, 30])), "mốc 60 chưa đủ / mốc lạ / tuần lạ ⇒ lỗi");
    S.misc.xmas.race[wk.idx].n = 100;
    const s60 = bag(SOCK), k100 = bag(10430);
    check(!isErr(handlers.XmasRaceClaim([wk.idx, 60])) && bag(SOCK) - s60 === 80, "mốc 60 ⇒ Tất ×80");
    check(!isErr(handlers.XmasRaceClaim([wk.idx, 100])) && bag(10430) - k100 === 5 && isErr(handlers.XmasRaceClaim([wk.idx, 100])), "mốc 100 ⇒ Chìa vàng ×5, một lần");
    check(handlers.XmasInfo().race_me.weeks.find((w) => w.idx === wk.idx).ms.every((m) => m.state === 2), "info: 3 mốc đã nhận");
    X.DATA.race.pt_from_week = PT0;
    // Xếp hạng: lượt giảm dần; hòa ⇒ ai đạt trước; dưới 30 lượt không có hạng
    const rk = RC.rankRows([{ id: 1, n: 50, at: 100 }, { id: 2, n: 50, at: 90 }, { id: 3, n: 29, at: 1 }, { id: 4, n: 80, at: 500 }, { id: 5, n: 30, at: 7 }]);
    check(rk.map((x) => x.id).join() === "4,2,1,5" && rk.map((x) => x.rank).join() === "1,2,3,4", "xếp hạng 4,2,1,5; hòa 50 lượt: id2 đạt trước; 29 lượt không hạng");
    check(RC.rewardOf(1).length === 3 && RC.rewardOf(1)[0].type === 4 && RC.rewardOf(1)[0].amount === 8000 && RC.rewardOf(7)[0].amount === 1000 && RC.rewardOf(11).length === 0, "quà hạng: 1 = 8.000 KC (active 4) + chìa + mật quyển; 6-10 = 1.000 KC; hạng 11 không có");
    check(Number(require(path.join(__dirname, "../../server/lb_ids")).cfg(904).kind === "frame") === 1, "khung 904 là khung động (lb_ids)");
    // Chốt tuần: ghi sổ trước, chạy hai lần chỉ trả một lần (kể cả "khởi động lại" = xoá bộ nhớ)
    const log = { paid: {}, mails: [], frames: [], writes: 0 };
    Object.assign(RC.deps, {
      board: async (sid, idx) => [{ id: 11, name: "a", n: 40, at: 5 }, { id: 12, name: "b", n: 40, at: 4 }, { id: 13, name: "c", n: 31, at: 1 }, { id: 14, name: "d", n: 30, at: 2 }, { id: 15, name: "e", n: 12, at: 1 }],
      readPaid: async () => JSON.parse(JSON.stringify(log.paid)),
      writePaid: async (sid, p) => { log.paid = p; log.writes++; },
      mail: async (pid, kind, intro, att) => { log.mails.push([pid, kind, att.length]); },
      grantFrame: async (pid, id) => { log.frames.push([pid, id]); },
      loadRewards: async () => {},
    });
    at(2026, 12, 22, 6);
    await RC.settleServer(1, Math.floor(Date.now() / 1000));
    check(log.writes === 4 && log.mails.length === 16 && log.frames.length === 12 && log.frames.every((f) => f[1] === 904) && log.frames[0][0] === 12, "22/12: chốt bù 4 tuần đã hết (23/11→20/12), mỗi tuần 4 người có hạng nhận thư, hạng 1-3 khung 904 (hạng 1 = id12 đạt trước)");
    await RC.settleServer(1, Math.floor(Date.now() / 1000));
    RC.knownPaid.clear();
    await RC.settleServer(1, Math.floor(Date.now() / 1000));
    check(log.writes === 4 && log.mails.length === 16 && log.frames.length === 12, "chốt lại 2 lần (có cả 'khởi động lại') ⇒ không phát thêm");
    at(2027, 1, 5, 6);
    await RC.settleServer(1, Math.floor(Date.now() / 1000));
    await RC.settleServer(1, Math.floor(Date.now() / 1000));
    check(log.writes === NW && log.mails.length === 4 * NW && new Set(log.mails.map((m) => m[1])).size === NW, "05/01: chốt nốt 2 tuần cuối, mỗi tuần một lần (" + NW + " khoá thư)");
    S.misc.xmas.season = "2026"; at(2026, 12, 29, 10);
  }

  // Bảo hiểm: lượt 50 chắc chắn ô lớn
  S.misc.xmas.spins = 45; S.items[CHOCO] = 20;
  const big = new Set(X.DATA.wheel.pity.big.map((i) => 300 + i));
  r = handlers.Lucky([W, 3, 10]);
  check(!isErr(r) && big.has(r.logs[4].seq), "lượt thứ 50 (vị trí 5 trong x10 từ 45) ra ô lớn — seq " + r.logs[4].seq);
  check(handlers.XmasInfo().pity.left === 45, "sau 55 lượt còn 45 lượt tới bảo hiểm kế");

  // --- J366d: điều kiện cấp xmas.min_lv (mặc định 10) + nhiệm vụ ẩn theo cấp mở tính năng ---
  {
    check(TUNE.get("xmas.min_lv") === 10, "xmas.min_lv mặc định 10");
    const st = S.getState(), x = S.misc.xmas, keep = JSON.stringify(x), lv0 = S.attr.team_lv;
    S.attr.team_lv = 9; S.items[CHOCO] = 5; S.items[SOCK] = 500;
    const before = JSON.stringify([bag(SOCK), bag(CHOCO), S.attr.stone, S.attr.gold, bag(100)]);
    info = handlers.XmasInfo();
    check(info.phase === "off" && info.min_lv === 10 && !info.tasks && !info.calendar, "cấp 9 ⇒ XmasInfo phase off + min_lv 10, không lộ dữ liệu (client ẩn biểu tượng)");
    const cmds = { XmasClaimDay: [1], XmasClaimTask: [1], XmasClaimTask0: [0], XmasShopBuy: [4, 1], XmasBuyChoco: [1], XmasBuyChocoG: [1, 1],
      XmasClaimSpin: [10], XmasRaceClaim: [1, 30], XmasClaimRecharge: [10] };
    for (const [k, p] of Object.entries(cmds)) {
      const r2 = handlers[k.replace(/0$|G$/, "")](p);
      check(isErr(r2) && errOf(r2).includes("cấp 10"), "cấp 9 ⇒ " + k + " bị từ chối 'Đạt cấp 10…' (" + errOf(r2) + ")");
    }
    const rl = handlers.Lucky([W, 3, 1]);
    check(isErr(rl) && errOf(rl).includes("cấp 10"), "cấp 9 ⇒ quay vòng GS bị từ chối, không trừ Chocolate (" + errOf(rl) + ")");
    const pk = (X.DATA.packs || [])[0];
    check(!pk || X.packDeny(st, pk.goods_id).includes("cấp 10"), "cấp 9 ⇒ gói nạp Lễ Hội bị từ chối TRƯỚC khi trừ ví");
    check(JSON.stringify([bag(SOCK), bag(CHOCO), S.attr.stone, S.attr.gold, bag(100)]) === before && JSON.stringify(S.misc.xmas) === keep,
      "cấp 9: không lệnh nào đổi túi/tiền/trạng thái mùa");
    at(2026, 12, 30, 10); X.noteLogin(st);
    check(S.misc.xmas.lastDay === x.lastDay && S.misc.xmas.days === x.days, "cấp 9 đăng nhập ngày mới ⇒ chưa đếm ngày lịch");
    S.attr.team_lv = 10;
    check(handlers.XmasInfo().phase === "open", "lên cấp 10 ⇒ XmasInfo open ngay (về làng sau trận = MainScene mới hỏi lại)");
    await setTune(Object.assign({}, ON, { "xmas.min_lv": 0 }));
    S.attr.team_lv = 1;
    check(handlers.XmasInfo().phase === "open", "xmas.min_lv=0 ⇒ cấp 1 vẫn tham gia (công tắc tắt giới hạn)");
    await setTune(ON);
    // Nhiệm vụ theo cấp: 10 ⇒ vào/Đấu trường/ải; 30 ⇒ +Tranh Bá +Cứ điểm; 60 ⇒ +Tháp vô tận
    const ids = (lv) => { S.attr.team_lv = lv; return handlers.XmasInfo().tasks.filter((t) => t.id !== 99).map((t) => t.id).join(","); };
    check(ids(10) === "1,2,3" && ids(29) === "1,2,3" && ids(30) === "1,2,3,21,22" && ids(59) === "1,2,3,21,22" && ids(60) === "1,2,3,4,21,22",
      "nhiệm vụ hiện theo cấp mở: 10→1,2,3 · 30→+5,6 · 60→+4 (" + ids(10) + " | " + ids(30) + " | " + ids(60) + ")");
    at(2026, 12, 31, 10);
    const q = new Date(Date.now() - 5 * 3600e3);
    sd.day = q.getFullYear() + "-" + String(q.getMonth() + 1).padStart(2, "0") + "-" + String(q.getDate()).padStart(2, "0");
    sd.progress = { 8: 5, 3: 12, 20: 3, 11: 1, 16: 1 };
    S.attr.team_lv = 10;
    const r4 = handlers.XmasClaimTask([4]);
    check(isErr(r4) && errOf(r4).includes("cấp 60"), "cấp 10 nhận nhiệm vụ Tháp vô tận (ẩn) ⇒ 'mở ở cấp 60'");
    check(isErr(handlers.XmasClaimTask([0])), "chưa nhận đủ nhiệm vụ đang hiện ⇒ chưa nhận quà đủ");
    const s2 = bag(SOCK), c2 = bag(CHOCO);
    for (const t of [1, 2, 3]) handlers.XmasClaimTask([t]);
    info = handlers.XmasInfo();
    check(bag(SOCK) - s2 === 35 && info.task_all.state === 1, "cấp 10: 3 nhiệm vụ đang hiện ⇒ +35 Tất, quà đủ nhiệm vụ SẴN SÀNG");
    r = handlers.XmasClaimTask([0]);
    check(!isErr(r) && bag(CHOCO) - c2 === 1 && handlers.XmasInfo().task_all.state === 2, "cấp 10 nhận quà đủ nhiệm vụ +1 Chocolate (trước đây chỉ cấp 60+)");
    S.attr.team_lv = lv0; at(2026, 12, 29, 10);
  }

  // --- Hết mùa ---
  at(2027, 1, 4, 10);
  check(X.phase() === "shop" && isErr(handlers.XmasClaimTask([1])) && isErr(handlers.Lucky([W, 3, 1])), "04/01 ⇒ chỉ còn tiệm, vòng quay đóng");
  S.items[SOCK] = 200;
  check(!isErr(handlers.XmasShopBuy([4, 1])), "04/01 vẫn đổi tiệm được");
  { const x = S.misc.xmas; x.cal = x.cal.filter((d) => d !== 14);
    check(!isErr(handlers.XmasClaimDay([14])), "04/01 (pha tiệm) vẫn nhận ô lịch đã đủ ngày chưa bấm"); }
  at(2027, 1, 5, 6);
  check(X.phase() === "closed" && isErr(handlers.XmasShopBuy([4, 1])), "05/01 06:00 ⇒ đóng hẳn");
  // Mùa khác ⇒ trạng thái tự làm mới
  S.misc.xmas.season = "2025";
  check(X.bag().spins === 0 && X.bag().season === "2026", "mã mùa khác ⇒ làm mới misc.xmas");

  Date.now = realNow;
  await setTune({});
  console.log(fails ? `FAIL ${fails}` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
