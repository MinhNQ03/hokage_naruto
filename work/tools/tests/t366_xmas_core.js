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
  for (const t of [1, 2, 3, 4, 5, 6]) handlers.XmasClaimTask([t]);
  check(bag(SOCK) - s1 === 65, "6 nhiệm vụ ⇒ +65 Tất (nhận " + (bag(SOCK) - s1) + ")");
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
  check(!isErr(handlers.XmasShopBuy([2, 2])) && isErr(handlers.XmasShopBuy([2, 1])), "Chocolate 2/ngày");
  check(isErr(handlers.XmasShopBuy([3, 11])), "mua quá giới hạn mùa ⇒ lỗi");
  S.items[SOCK] = 10;
  const st0 = bag(SOCK);
  check(isErr(handlers.XmasShopBuy([7, 1])) && bag(SOCK) === st0, "thiếu Tất ⇒ lỗi, không trừ");
  const earnedBefore = handlers.XmasInfo().earned;
  S.items[SOCK] = 100; handlers.XmasShopBuy([7, 3]);
  check(handlers.XmasInfo().earned === earnedBefore, "tiêu Tất ở tiệm không cộng điểm Tất đã kiếm");

  // --- Mua Chocolate bằng KC ---
  S.attr.stone = 1000;
  const c2 = bag(CHOCO);
  r = handlers.XmasBuyChoco([2]);
  check(!isErr(r) && S.attr.stone === 900 && bag(CHOCO) - c2 === 2, "mua 2 Chocolate = 100 KC");
  check(isErr(handlers.XmasBuyChoco([2])) && S.attr.stone === 900, "vượt 3/ngày ⇒ lỗi, không trừ KC");
  S.attr.stone = 10;
  check(isErr(handlers.XmasBuyChoco([1])) && S.attr.stone === 10, "thiếu KC ⇒ lỗi");
  S.attr.stone = 1e5;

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
  // Bảo hiểm: lượt 50 chắc chắn ô lớn
  S.misc.xmas.spins = 45; S.items[CHOCO] = 20;
  const big = new Set(X.DATA.wheel.pity.big.map((i) => 300 + i));
  r = handlers.Lucky([W, 3, 10]);
  check(!isErr(r) && big.has(r.logs[4].seq), "lượt thứ 50 (vị trí 5 trong x10 từ 45) ra ô lớn — seq " + r.logs[4].seq);
  check(handlers.XmasInfo().pity.left === 45, "sau 55 lượt còn 45 lượt tới bảo hiểm kế");

  // --- Hết mùa ---
  at(2027, 1, 4, 10);
  check(X.phase() === "shop" && isErr(handlers.XmasClaimTask([1])) && isErr(handlers.Lucky([W, 3, 1])), "04/01 ⇒ chỉ còn tiệm, vòng quay đóng");
  S.items[SOCK] = 100;
  check(!isErr(handlers.XmasShopBuy([7, 1])), "04/01 vẫn đổi tiệm được");
  { const x = S.misc.xmas; x.cal = x.cal.filter((d) => d !== 14);
    check(!isErr(handlers.XmasClaimDay([14])), "04/01 (pha tiệm) vẫn nhận ô lịch đã đủ ngày chưa bấm"); }
  at(2027, 1, 5, 6);
  check(X.phase() === "closed" && isErr(handlers.XmasShopBuy([7, 1])), "05/01 06:00 ⇒ đóng hẳn");
  // Mùa khác ⇒ trạng thái tự làm mới
  S.misc.xmas.season = "2025";
  check(X.bag().spins === 0 && X.bag().season === "2026", "mã mùa khác ⇒ làm mới misc.xmas");

  Date.now = realNow;
  await setTune({});
  console.log(fails ? `FAIL ${fails}` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
