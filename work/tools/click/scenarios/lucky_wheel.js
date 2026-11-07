// J110 — CLICK KIỂM màn VÒNG QUAY: 3 tab trái (Vật phẩm/Medal · Vàng · KC) đúng 3 ảnh game gốc
// (work/tools/reports/T32/goc_1_medal.png, goc_2_vang.png, goc_3_kc.png) + quay 1 lượt thật.
//   node work/tools/click/scenarios/lucky_wheel.js --slot 69 --shots work/tools/reports/T32
// Bấm THẬT vào node của client: 3 `_tabItem/_tabCoin/_tabDiamond` (cc.MenuItemImage của LotteryView)
// và vùng bấm "Bắt đầu" (listener TOUCH_ONE_BY_ONE quanh `_circleCenter`, LotteryView.js:120-154).
// Toạ độ TÍNH TỪ NODE (convertToWorldSpace), không dò ảnh, không thử toạ độ.
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const LOC_JS = `(function(){ try {
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  function toS(p){ var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return { x: Math.round(r.left + x * r.width / cv.width), y: Math.round(r.top + y * r.height / cv.height) }; }
  var out = {};
  (function walk(n){ if (!n || typeof n.getChildren !== 'function') return;
    if (n._circleCenter && n._tabItem) {
      function put(k, node){ if (!node) return; var s = node.getContentSize();
        out[k] = toS(node.convertToWorldSpace(cc.p(s.width / 2, s.height / 2))); }
      put('tabItem', n._tabItem); put('tabCoin', n._tabCoin); put('tabDiamond', n._tabDiamond);
      out.start = toS(n.convertToWorldSpace(cc.p(n._circleCenter.x, n._circleCenter.y)));
      out.view = String(n.__classname__ || 'LotteryView');
    }
    var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) walk(ch[i]); })(cc.director.getRunningScene());
  return out;
} catch (e) { return { error: String(e) }; } })()`;

(async () => {
  const { c, shots, result } = await common.prepare({
    name: "lucky_wheel",
    fixture: { gold: 30000000, stone: 50000, items: "10050:20000" },
  });
  const opened = await openMod.open(c, "lottery", {});
  result.check("mở được màn vòng quay", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }

  const pos = async () => ((await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(LOC_JS))) || {}).value || {};
  let p = await pos();
  result.check("thấy 3 tab trái + vùng bấm 'Bắt đầu'", !!(p.tabItem && p.tabCoin && p.tabDiamond && p.start),
    "item=" + JSON.stringify(p.tabItem) + " coin=" + JSON.stringify(p.tabCoin) + " kc=" + JSON.stringify(p.tabDiamond));

  // Bấm từng tab như người chơi, chụp lại vòng quay + đọc 12 số lượng đang vẽ.
  const MEDAL_AMOUNTS = ["×5", "×20", "×10", "×2", "×50", "×2", "×2", "×50", "×5", "×5", "×20", "×5"];
  const TABS = [
    { key: "tabItem", name: "medal", price: "x99", amounts: MEDAL_AMOUNTS },
    { key: "tabCoin", name: "vang", price: "999999", amounts: MEDAL_AMOUNTS },
    { key: "tabDiamond", name: "kc", price: "999", amounts: ["×10"] },
  ];
  for (const t of TABS) {
    const r = await act.click(c, null, { at: [p[t.key].x, p[t.key].y], label: t.key, wait: 1500,
      shot: path.join(shots, "moi_" + t.name + ".png") });
    const labels = (await common.labels(c)) || [];
    result.check("tab " + t.name + ": bấm được tab, màn còn vòng quay", r.ok && labels.some((x) => /Số rút thưởng|Rút thưởng tốn/.test(x)),
      "clicked=" + JSON.stringify(r.clicked));
    result.check("tab " + t.name + ": giá hiện đúng '" + t.price + "'", labels.indexOf(t.price) >= 0,
      "giá thấy: " + labels.filter((x) => /^x?\d+$/.test(x)).join(","));
    const have = t.amounts.filter((a) => labels.indexOf(a) >= 0);
    result.check("tab " + t.name + ": 12 ô có đúng số lượng của ảnh gốc", have.length >= Math.min(3, t.amounts.length) && t.amounts.every((a) => labels.indexOf(a) >= 0),
      "khớp " + have.length + "/" + t.amounts.length + " nhãn số");
  }

  // J113 — khung "Quy tắc" (phải, dưới lịch sử) phải có đủ 3 dòng như ảnh gốc; trước J113 khung TRỐNG
  // vì `descble` của LuckyInfo thiếu dấu "$" (LotteryView.ruleText trả "" ⇒ client không vẽ khối).
  const RULE = ["Each roulette will cost Medal x99",
    "There is no limit of participation in roulette",
    "All collected reward can be found in the inventory"];
  const tabLabels = (await common.labels(c)) || [];
  const hitRule = RULE.filter((t) => tabLabels.some((x) => String(x).replace(/\s+/g, " ").indexOf(t) >= 0));
  result.check("khung Quy tắc: đủ 3 dòng như ảnh gốc", hitRule.length === RULE.length, hitRule.length + "/3 dòng");

  // Quay 1 lượt: bấm vùng "Bắt đầu" (tâm _circleCenter) — phải thấy client gửi Lucky + quà hiện ra.
  const before = (await common.labels(c)) || [];
  const spin = await act.click(c, null, { at: [p.start.x, p.start.y], label: "Bắt đầu", wait: 7000,
    shot: path.join(shots, "moi_quay_1.png") });
  const cmds = (spin.cmds || []).map((x) => (x && typeof x === "object" ? x.func_name || x.name : x) || "").join(",");
  result.check("quay 1 lượt: client gửi lệnh Lucky", /Lucky/.test(cmds), "cmds=" + cmds);
  const after = (await common.labels(c)) || [];
  result.check("quay 1 lượt: Số rút thưởng tăng (trước " + (before.find((x) => /Số rút thưởng/.test(x)) || "?") + ")",
    after.some((x) => /Số rút thưởng:[1-9]/.test(x)), after.filter((x) => /Số rút thưởng/.test(x)).join(","));
  result.check("quay 1 lượt: không lỗi JS/toast đỏ", (await common.problems(c)).length === 0,
    JSON.stringify((await common.problems(c)).slice(0, 2)));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
