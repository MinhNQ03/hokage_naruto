// J169 — CLICK KIỂM: Shop → tab "Shop Tranh Bá" (shop_type 5, Đổi thưởng) phải dựng ĐỦ 7 ô (6 ô cũ
// 25-30 + ô Rương Nhẫn cụ huyền thoại item 11030 ×1 giá 1500 điểm Tranh Bá) và vùng cuộn đủ rộng để
// thấy ô 7 (không đè), không lỗi JS. Hàng thêm bằng BẢN VÁ CÂN BẰNG rows_add (ConfigData.json không
// sửa) ⇒ đây là đường chứng minh CLIENT đọc được hàng vá. Tab Tranh Bá mở ở cấp đội ≥ 70 (WAR_OPEN_LV).
//
//   bash work/tools/click/env.sh up 6
//   node work/tools/click/scenarios/j169_tb_shop.js --slot 6
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const TAB = "Shop Tranh Bá";
const ITEM_NAME = "Rương Nhẫn cụ huyền thoại";
// Đọc ĐÚNG lớp ShopNinja của tab đang xem: ô hàng nằm trong innerContainer của scrollView.
const READ_SHOP = "(function(){var out=null;"
  + "function texts(x,acc){if(!x)return;if(x.getString)acc.push(x.getString());"
  + "var cs=x._children||[];for(var k=0;k<cs.length;k++)texts(cs[k],acc);}"
  + "function w(n,d){if(!n||d>60||out)return;"
  + "if(n.shopItems&&n.shopItems.length&&n.scrollView){var sv=n.scrollView;"
  + "var ic=sv.getInnerContainer?sv.getInnerContainer():null;var kids=(ic&&ic._children)||[];"
  + "if(!kids.length)return;var cells=[];"
  + "for(var i=0;i<kids.length;i++){var t=[];texts(kids[i],t);cells.push(t.join('/'));}"
  + "out={ok:true,type:n.shop_type,items:n.shopItems.length,cells:kids.length,"
  + "svW:sv.width,inner:sv.getInnerContainerSize?sv.getInnerContainerSize().width:null,"
  + "ids:n.shopItems.map(function(it){return it.id;}),texts:cells};}"
  + "var ch=n._children||[];for(var i=0;i<ch.length;i++)w(ch[i],d+1);}"
  + "w(cc.director.getRunningScene(),0);return JSON.stringify(out||{ok:false});})()";

(async () => {
  const { c, shots, result } = await common.prepare({
    name: "j169_tb_shop",
    fixture: { lv: 80, gold: 1000000, stone: 10000, vip: 8 }, // ≥ 70 để mở tab Tranh Bá
  });
  const opened = await openMod.open(c, "shop", {});
  result.check("mở được Shop", opened.ok, opened.how + (opened.why ? " — " + opened.why : ""));
  if (!opened.ok) { result.summary(); process.exit(1); }

  await lib.hookCmds(c);
  await lib.cmdsTake(c);
  const tab = await act.click(c, TAB, { byLabel: true, wait: 1800, shot: path.join(shots, "tab_tranh_ba.png") });
  const cmdsAfter = await lib.cmdsTake(c);
  result.check("bấm được tab '" + TAB + "' (client gửi ShopInfo của shop 5)",
    tab.ok && tab.reaction !== "dead" && cmdsAfter.some((x) => x && x.cmd === "ShopInfo" && Number((x.params || [])[0]) === 5),
    tab.reaction + " " + JSON.stringify(cmdsAfter.slice(0, 4)));

  const ev = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(READ_SHOP));
  const s = JSON.parse(String((ev && ev.value) || "{}")) || {};
  const cells = s.texts || [];
  const first = cells[0] || "";
  result.check("SHOP_WAR dựng đủ 7 ô (6 ô cũ + ô Rương Nhẫn cụ), không đè",
    s.ok === true && s.type === 5 && s.items === 7 && s.cells === 7, "type=" + s.type + " items=" + s.items + " cells=" + s.cells);
  result.check("ô ĐẦU TIÊN (id 55) = giá 1500 + '" + ITEM_NAME + "'; 6 ô cũ ở ô 2–7 giữ giá 1000/1000/1000/2000/2000/2000",
    first === "1500/" + ITEM_NAME && cells.length === 7
    && [1, 2, 3, 4, 5, 6].every((i) => String(cells[i]).indexOf(["1000", "1000", "1000", "2000", "2000", "2000"][i - 1] + "/") === 0),
    JSON.stringify(cells));
  result.check("ô đầu tiên của danh sách shop là id 55 (sort 0)", Number((s.ids || [])[0]) === 55,
    "ids=" + JSON.stringify(s.ids));
  result.check("vùng cuộn đủ rộng cho 7 ô (inner 1086 > khung 832 ⇒ cuộn ngang, không chồng)",
    s.inner === 1086 && s.svW === 832, "inner=" + s.inner + " khung=" + s.svW);
  result.check("không lỗi JS/listener/console", (await common.problems(c)).length === 0, JSON.stringify(await common.problems(c)));

  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
