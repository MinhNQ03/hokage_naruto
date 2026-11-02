// KỊCH BẢN MẪU 3 — Shop: bấm tab BỊ KHOÁ rồi "Làm mới" KHÔNG được đổi sang shop khác (#121).
//
// Bug người chơi thấy: Shop Ninja → bấm tab bị khoá cấp ("Shop Lục Đạo") → bấm "Làm mới" ⇒ danh sách
// nhảy sang HÀNG CỦA SHOP KHÁC (đồ Lục Đạo) và trừ tiền/lượt của shop đang xem.
// Kiểm bằng chính thứ client GỬI ĐI (bắt lệnh + THAM SỐ qua lib.hookCmds) và nhãn trên màn:
//   * bấm tab bị khoá ⇒ KHÔNG gửi ShopInfo của shop đó, tab đang chọn KHÔNG đổi, danh sách hàng không đổi;
//   * bấm "Làm mới" ⇒ gửi ShopInfo ĐÚNG shop đang xem (shop Ninja), tiền/kim cương chỉ đổi theo giá làm mới;
//   * danh sách hàng sau khi làm mới vẫn là shop đó (có tên hàng ×N), không lỗi JS.
//
//   node work/tools/click/scenarios/shop_refresh_locked.js --slot 1
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const LOCKED_TAB = "Shop Lục Đạo";     // LIUDAO_SHOP_OPEN_LV = 30 ⇒ tài khoản cấp 20 bị khoá tab này
const OPEN_TAB = "Shop Ninja";         // shop_type 1 — shop đang xem

const goods = (labels) => labels.filter((t) => /×\d+$/.test(t)).sort();
const shopInfoCalls = (cmds) => (cmds || []).filter((x) => x && x.cmd === "ShopInfo")
  .map((x) => Number((x.params || [])[0]));

(async () => {
  const S = await common.prepare({
    name: "shop_refresh_locked",
    fixture: { lv: 20, gold: 1000000, stone: 10000, vip: 8 }, // cấp 20 < 30 ⇒ tab Lục Đạo bị khoá
  });
  const { c, shots, result } = S;
  const nav = lib.nav(c);

  // 1. Mở shop Ninja.
  const r = await openMod.open(c, "shop", {});
  result.check("mở được shop Ninja", r.ok, r.how + (r.why ? " — " + r.why : ""));
  if (!r.ok) { result.summary(); process.exit(1); }

  await lib.hookCmds(c);
  await lib.cmdsTake(c);
  let lb = await common.labels(c);
  const goodsBefore = goods(lb);
  const tabBefore = lb.filter((t) => t === OPEN_TAB).length;
  result.check("màn shop đang ở tab '" + OPEN_TAB + "'", tabBefore >= 1, tabBefore + " nhãn tab");
  result.check("shop có danh sách hàng", goodsBefore.length >= 3, goodsBefore.slice(0, 4).join(", "));

  // 2. Bấm tab BỊ KHOÁ: chỉ được báo lỗi "cần cấp …", KHÔNG đổi shop.
  // Tab là cc.MenuItemImage, chữ nằm ở NHÃN cạnh nút (không phải node nút) ⇒ bấm theo toạ độ NHÃN.
  const locked = await act.click(c, LOCKED_TAB, { byLabel: true, wait: 2200, shot: path.join(shots, "shop_1_tab_khoa.png") });
  result.check("bấm được tab bị khoá", locked.ok && locked.reaction !== "dead", locked.reaction || locked.why);
  const cmdsAfterLocked = await lib.cmdsTake(c);
  const lockedCalls = shopInfoCalls(cmdsAfterLocked);
  result.check("bấm tab khoá KHÔNG gửi ShopInfo của shop khác", lockedCalls.length === 0,
    lockedCalls.join(",") || "không gọi ShopInfo");
  const toastLocked = (locked.toasts || []).join(" / ");
  result.check("tab khoá báo đúng lý do (cần cấp)", /cấp|Cấp/.test(toastLocked), toastLocked || "(không có toast)");
  lb = await common.labels(c);
  result.check("tab đang chọn KHÔNG đổi", lb.filter((t) => t === OPEN_TAB).length >= 1,
    lb.filter((t) => /^Shop /.test(t)).slice(0, 6).join(", "));
  result.check("danh sách hàng KHÔNG đổi sau tab khoá", goods(lb).join("|") === goodsBefore.join("|"),
    goods(lb).slice(0, 3).join(", "));

  // 3. Bấm "Làm mới": game hỏi xác nhận (tốn kim cương) → bấm OK → phải hỏi ĐÚNG shop đang xem.
  const kcBefore = await common.hudNumber(c, common.HUD_STONE[0], common.HUD_STONE[1]);
  const refresh = await act.click(c, "Làm mới", { wait: 2200, shot: path.join(shots, "shop_2_hoi_xac_nhan.png") });
  result.check("bấm được 'Làm mới'", refresh.ok && refresh.reaction !== "dead", refresh.reaction || refresh.why);
  lb = await common.labels(c);
  result.check("'Làm mới' hỏi xác nhận trước khi trừ tiền", lb.some((t) => /Kim cương/i.test(t) && /Tiếp tục/i.test(t)),
    lb.filter((t) => /Kim cương|Tiếp tục/i.test(t)).join(" / "));
  const okBtn = await act.click(c, "OK", { wait: 3000, shot: path.join(shots, "shop_3_lam_moi.png") });
  result.check("xác nhận OK", okBtn.ok && okBtn.reaction !== "dead", okBtn.reaction || okBtn.why);
  const cmds = await lib.cmdsTake(c);
  const buys = (cmds || []).filter((x) => x && x.cmd === "BuyGoods2").map((x) => Number((x.params || [])[0]));
  const infos = shopInfoCalls(cmds);
  // ConfigGoods.js:99 — ID_SHOP_NINJA = 4001 (gói "làm mới" của shop Ninja, giá 10 KC ở lượt 1).
  result.check("'Làm mới' mua ĐÚNG gói của shop Ninja (BuyGoods2 #4001)", buys.length > 0 && buys.every((x) => x === 4001),
    "BuyGoods2 " + JSON.stringify(buys));
  result.check("'Làm mới' hỏi ShopInfo của ĐÚNG shop Ninja (#1)", infos.length > 0 && infos.every((x) => x === 1),
    "ShopInfo " + JSON.stringify(infos));
  lb = await common.labels(c);
  result.check("sau làm mới vẫn ở '" + OPEN_TAB + "'", lb.filter((t) => t === OPEN_TAB).length >= 1,
    lb.filter((t) => /^Shop /.test(t)).slice(0, 6).join(", "));
  const goodsAfter = goods(lb);
  result.check("sau làm mới vẫn có hàng của shop này", goodsAfter.length >= 3, goodsAfter.slice(0, 4).join(", "));
  const kcAfter = await common.hudNumber(c, common.HUD_STONE[0], common.HUD_STONE[1]);
  result.check("kim cương chỉ giảm đúng giá làm mới (10)", kcBefore === null || kcAfter === null || kcBefore - kcAfter === 10,
    kcBefore + " → " + kcAfter);

  // 4. Lỗi JS/listener trong cả quá trình.
  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));
  await lib.shot(c, path.join(shots, "shop_3_sau_kiem.png"));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
