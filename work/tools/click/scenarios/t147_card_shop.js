// J147 — GÓI/THẺ: admin sửa tên + quà thì NGƯỜI CHƠI thấy ngay trong shop, không build lại.
//
//   1. GM lưu ghi đè cho thẻ tháng 3101 (tên "Thẻ tháng J147" + 5 ngày + quà ngày KC 12.345)
//      QUA ĐÚNG API của console (đăng nhập bằng form /api/login như trình duyệt);
//   2. dựng nhân vật mới rồi đăng nhập → server gửi gói GoodsOverride ngay sau Login;
//   3. mở màn cửa hàng kim cương: ô thẻ 3101 hiện TÊN MỚI, Config.goodsDrop/Config.daily_task
//      trong client đã là quà mới (đúng thứ client vẽ + server trao);
//   4. "Về mặc định" → nạp lại trang (lần đăng nhập mới) → tên trong Config về như ConfigData;
//   5. không có lỗi JS/listener nào.
//   bash work/tools/click/env.sh up 23 && node work/tools/click/scenarios/t147_card_shop.js --slot 23 --fresh
//   bash work/tools/click/env.sh down 23
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const openMod = require("../open");
const common = require("./common");

const OUT = path.join(__dirname, "../../reports/T147");
const NAME_NEW = "Thẻ tháng J147";
const DROPS = [{ type: 11, item_id: 0, amount: 5 }, { type: 1, item_id: 10, amount: 7 }];
const DAILY = [{ type: 5, item_id: 0, amount: 12345 }, { type: 1, item_id: 10, amount: 9 }];

async function adminLogin(base, owner) {
  const login = await fetch(base + "/api/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: owner.user, password: owner.pass }),
  });
  if (login.status !== 200) throw new Error("đăng nhập console lỗi " + login.status + " " + (await login.text()).slice(0, 120));
  return String(login.headers.get("set-cookie") || "").split(";")[0];
}
async function adminPost(base, cookie, url, body) {
  const res = await fetch(base + url, {
    method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body),
  });
  const text = await res.text();
  if (res.status !== 200) throw new Error(url + " lỗi " + res.status + " " + text.slice(0, 200));
  return JSON.parse(text);
}
async function adminGet(base, cookie, url) {
  const res = await fetch(base + url, { headers: { cookie } });
  if (res.status !== 200) throw new Error(url + " lỗi " + res.status + " " + (await res.text()).slice(0, 120));
  return res.json();
}
const val = async (c, js) => ((await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))) || {}).value;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 23));
  const st = lib.loadState(c.slot);
  const owner = st.owner || { user: "click_owner", pass: "click-owner-pass" };
  const base = "http://127.0.0.1:" + c.admin;
  fs.mkdirSync(OUT, { recursive: true });

  // ---------- 1. GM sửa tên + quà của thẻ 3101 trên trang "Nạp & các gói" ----------
  const cookie = await adminLogin(base, owner);
  const saved = await adminPost(base, cookie, "/api/recharge/override", {
    goods_id: 3101, name: NAME_NEW, first_buy_stone: 111, drops: DROPS, daily: DAILY,
    reason: "J147: click kiểm tên + quà thẻ tháng",
  });
  if (!saved || Number(saved.goods_id) !== 3101) throw new Error("lưu ghi đè thất bại: " + JSON.stringify(saved).slice(0, 160));
  const listed = await adminGet(base, cookie, "/api/recharge");
  const pkg = (listed.packages || []).find((x) => Number(x.id) === 3101) || {};

  // ---------- 2. nhân vật mới + đăng nhập (nhận GoodsOverride) ----------
  const { acc, shots, result } = await common.prepare({ name: "j147_card_shop", fixture: {} });
  result.check("trang Nạp: gói 3101 hiện tên đã sửa + CẤP TAY ĐƯỢC (hết 'chưa model')",
    pkg.name === NAME_NEW && pkg.edited === true && pkg.grantable === true,
    "name=" + pkg.name + " edited=" + pkg.edited + " grantable=" + pkg.grantable);

  // ---------- 3. mở màn cửa hàng kim cương ----------
  const shop = await openMod.open(c, "shop:stone", {});
  result.check("mở màn cửa hàng kim cương", shop.ok, shop.why || shop.how);
  if (!shop.ok) { result.summary(); process.exit(1); }

  const cfg = await val(c, `(function(){var g=Config.goods[3101]||{},d=Config.goodsDrop[3101]||{},t=Config.daily_task[0]||{};
    return {name:String(g.name),drop_amount:Number(d.amount),drop_type:Number(d.type),
      fb:Number(d.first_buy_extra_stone),daily_type:Number(t.award_type_1),daily_amount:Number(t.award_amount_1)};})()`);
  const v = cfg || {};
  result.check("client đã nhận ghi đè TRƯỚC khi mở shop: Config.goods[3101].name = tên mới",
    v.name === NAME_NEW, "name=" + v.name);
  result.check("quà client vẽ = quà server trao: thẻ 5 ngày + KC nạp lần đầu 111 + quà ngày KC 12.345",
    v.drop_amount === 5 && v.drop_type === 11 && v.fb === 111 && v.daily_type === 5 && v.daily_amount === 12345,
    JSON.stringify(v));

  const lab = await common.labels(c);
  result.check("ô thẻ trong shop hiện TÊN MỚI người chơi thấy", lab.some((t) => t.indexOf(NAME_NEW) >= 0),
    lab.filter((t) => t.indexOf("Thẻ") >= 0).join(" | ").slice(0, 200));
  result.check("không còn hiện tên cũ đúng nguyên văn 'Thẻ tháng'",
    !lab.some((t) => t === "Thẻ tháng"), lab.join(" | ").slice(0, 160));
  await lib.shot(c, path.join(OUT, "card_shop_edited.png"));

  // ---------- 4. "Về mặc định" rồi vào lại game ----------
  const reset = await adminPost(base, cookie, "/api/recharge/override/reset", {
    goods_id: 3101, reason: "J147: click trả thẻ tháng về mặc định",
  });
  result.check("nút 'Về mặc định' xoá ghi đè", reset && reset.reset === true, JSON.stringify(reset).slice(0, 120));
  // Ghi đè chỉ gửi cho client lúc ĐĂNG NHẬP ⇒ nạp lại trang = lần đăng nhập mới, đúng đường người
  // chơi thật (mở lại game). Không có chuyện client tự sửa dữ liệu khi đang chơi.
  await val(c, "location.reload();'ok'");
  await new Promise((r) => setTimeout(r, 6000));
  try { await lib.loginBrowser(c, acc, {}); } catch (e) { /* trang tự vào bằng phiên cũ */ }
  await new Promise((r) => setTimeout(r, 3000));
  const back = await val(c, "(function(){return String((Config.goods[3101]||{}).name);})()");
  result.check("vào lại game: tên trong client về đúng ConfigData ('Thẻ tháng')",
    String(back) === "Thẻ tháng", "name=" + back);

  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);
  await lib.shot(c, path.join(shots, "t147_card_shop.png"));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
