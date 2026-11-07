// KỊCH BẢN — CỨ ĐIỂM: ninja VỪA ĐẶT THỦ MỎ hiện "Bận" NGAY khi bấm "Chiếm" tiếp (T29c / #174).
//
// Hành vi người chơi: mở Cứ Điểm → ô trống → nút ẢNH "chiếm" (trái) → chọn Làng → chọn ninja X →
// OK. KHÔNG thoát màn, sang trang ô trống cuối → "chiếm" tiếp → khung chọn ninja phải vẽ X đang BẬN
// (nhãn `Bận` = LANSTR.Mineral_defing, MineralTeamItem.js:79-105), không hiện id thô, và bấm X phải ra
// hộp thoại triệu hồi "đang phòng thủ" (Mineral_isdefback) — đúng trạng thái MINING_STATUS.
// Nguyên nhân cũ: server không push `Hero` nên `hero.idle` chỉ được làm mới khi MỞ LẠI màn
// (GetAllHeroStatus); khung chọn coi X là rảnh, bấm OK thì server từ chối bằng câu lỗi kèm id.
//
//   node work/tools/click/scenarios/mine_busy.js --slot 65 --fresh --shots work/tools/reports/T29c
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const enc = encodeURIComponent;
const evalJs = (c, js) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + enc(js));
const VIEW = "var sc=cc.director.getRunningScene(),V=null;(function w(n){if(V||!n||typeof n.getChildren!=='function')return;" +
  "if(n.pageView&&n.allData&&typeof n.updatePage==='function'){V=n;return;}var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(sc);";
// Trang CUỐI của màn cứ điểm = ô trống "chiếm/cướp" (client chèn một PlunderVo rỗng sau mỗi lần chiếm —
// MineralView.js:284-315). Chuyển trang bằng API của client, không phải hành vi đang kiểm.
const LAST_PAGE = `(function(){${VIEW} if(!V) return {ok:false,why:'không thấy MineralView'};` +
  ` var i=V.allData.length-1; V.page_now=i; V.pageView.scrollToPage(i); V.updatePage(); return {ok:true,pages:V.allData.length};})()`;
// Khung chọn ninja: đọc từng ô (MineralTeamItem giữ `_hero` + `_defTxt`) — vị trí THẬT của ô để bấm.
const TILES = `(function(){var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();
function toS(p){var x=p.x*sx+vp.x,y=cv.height-(p.y*sy+vp.y);return {x:Math.round(r.left+x*r.width/cv.width),y:Math.round(r.top+y*r.height/cv.height)};}
function vis(n){for(var c=n;c;c=c.getParent())if(c.isVisible&&!c.isVisible())return false;return true;}
var out=[];(function w(n){if(!n||typeof n.getChildren!=='function')return;
 if(n._hero&&n._defTxt){var s=n.getContentSize(),p=toS(n.convertToWorldSpace(cc.p(s.width/2,s.height/2)));
  out.push({id:Number(n._hero.id),name:String(n._hero.config&&n._hero.config.name||''),x:p.x,y:p.y,
    vis:vis(n),busy:!!n._defTxt.isVisible(),idle:Number(n._hero.idle)});}
 var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());return out;})()`;

// Hai nút ẢNH 257×257 của ô trống (MineralItemRender.js:49-58 `initSelect`): trái = chiếm, phải = cướp.
async function holdIcon(c) {
  const list = (await lib.nav(c).buttons()).filter((b) => b.enabled !== false && b.w > 200 && b.w < 300 && b.h > 200 && b.h < 300);
  const pick = list.sort((a, b) => a.x - b.x)[0];
  return pick ? [pick.x, pick.y] : null;
}
// Bảng chọn nơi chiếm (MineralSelectHold): 3 nút ảnh CÙNG CỠ, cùng hàng (MineralSelectHold.js:18-29)
// ⇒ nhóm cỡ xuất hiện ≥ 3 lần, trái nhất = Làng (HOLD_CUN).
async function villageIcon(c) {
  const list = (await lib.nav(c).buttons()).filter((b) => b.enabled !== false && b.w > 120 && b.w < 400);
  const groups = {};
  for (const b of list) groups[b.w + "x" + b.h] = (groups[b.w + "x" + b.h] || []).concat([b]);
  const row = Object.keys(groups).map((k) => groups[k]).filter((g) => g.length >= 3 && g.every((b) => Math.abs(b.y - g[0].y) < 8))
    .sort((a, b) => b.length - a.length)[0];
  if (!row) return null;
  const pick = row.sort((a, b) => a.x - b.x)[0];
  return pick ? [pick.x, pick.y] : null;
}
const tiles = async (c) => ((await evalJs(c, TILES)).value) || [];
const waitTiles = (c) => lib.waitFor(async () => { const t = await tiles(c); return t.length ? t : null; }, "khung chọn ninja", 8000, 250);

(async () => {
  const S = await common.prepare({
    name: "mine_busy",
    fixture: { lv: 30, vip: 8, gold: 1000000, stone: 10000, heroes: [10010, 10020, 10030, 10040, 10250] },
  });
  const { c, shots, result } = S;

  const opened = await openMod.open(c, "mineral", {});
  result.check("mở màn Cứ Điểm", opened.ok, opened.how + (opened.why ? " — " + opened.why : ""));
  if (!opened.ok) { result.summary(); process.exit(1); }
  await lib.hookReplies(c);

  // 1. Chiếm mỏ Làng với ninja đầu tiên (X) — bấm thật trên khung chọn ninja.
  await evalJs(c, LAST_PAGE);
  await lib.sleep(300);
  const hold = await holdIcon(c);
  result.check("thấy nút ẢNH 'chiếm' ở ô trống", !!hold, JSON.stringify(hold));
  const h1 = await act.click(c, "", { at: hold, label: "nút chiếm", wait: 1500 });
  result.check("bấm 'chiếm' mở bảng chọn nơi", h1.ok && h1.reaction !== "dead", h1.reaction || h1.why);
  const vil = await villageIcon(c);
  const h2 = await act.click(c, "", { at: vil, label: "chọn Làng", wait: 1500 });
  result.check("chọn Làng mở khung chọn ninja", h2.ok && h2.reaction !== "dead", (h2.reaction || h2.why) + " · làng=" + JSON.stringify(vil));
  const before = await waitTiles(c);
  result.check("khung chọn ninja có ninja và CHƯA ai bận", !!before && before.length >= 2 && before.every((t) => !t.busy),
    (before || []).map((t) => t.name + (t.busy ? "(Bận)" : "")).join(","));
  const X = (before || [])[1] || (before || [])[0];                  // ninja thứ 2, để còn ninja khác chọn được
  const pickX = await act.click(c, "", { at: [X.x, X.y], label: X.name, wait: 700 });
  result.check("chọn được ninja " + X.name + " (idle 0)", pickX.ok, pickX.reaction || pickX.why);
  await lib.repliesTake(c);
  const ok = await act.click(c, "OK", { wait: 2200, shot: path.join(shots, "busy_1_dat_xong.png") });
  const reps = (await lib.repliesTake(c)).filter((x) => x && x.cmd === "DugTreasure");
  result.check("bấm OK: server nhận DugTreasure và không lỗi", ok.ok && reps.length > 0 && !reps[reps.length - 1].error,
    reps.length ? JSON.stringify(reps[reps.length - 1].error || "ok") : "không có reply (reaction " + ok.reaction + ")");

  // 2. KHÔNG thoát màn: sang trang ô trống cuối rồi "chiếm" tiếp y như người chơi.
  await evalJs(c, LAST_PAGE);
  await lib.sleep(400);
  const hold2 = await holdIcon(c);
  await act.click(c, "", { at: hold2, label: "nút chiếm (lần 2)", wait: 1500 });
  await act.click(c, "", { at: await villageIcon(c), label: "chọn Làng (lần 2)", wait: 1600 });
  const after = await waitTiles(c);
  const xAfter = (after || []).find((t) => t.id === X.id);
  result.check("KHÔNG thoát màn: " + X.name + " hiện BẬN ngay (idle = " + (xAfter && xAfter.idle) + ", nhãn Bận = " + (xAfter && xAfter.busy) + ")",
    !!xAfter && xAfter.idle === 2 && xAfter.busy === true, JSON.stringify(xAfter));
  const busyCount = (after || []).filter((t) => t.busy).length;
  result.check("đúng 1 ninja bận (ninja khác vẫn chọn được)", busyCount === 1 && (after || []).filter((t) => !t.busy).length >= 1, busyCount + " ô Bận");
  const labels = (await lib.labels(c)).map((t) => String(t || "").trim());
  result.check("không có id thô trên khung chọn ninja (không có nhãn " + X.id + ")",
    labels.indexOf(String(X.id)) < 0 && !labels.some((t) => /^\d{5,}$/.test(t)), JSON.stringify(labels.filter((t) => /^\d{3,}$/.test(t))));
  await lib.shot(c, path.join(shots, "busy_2_khung_chon.png"));

  // 3. Bấm đúng ô đang bận: client đưa hộp thoại TRIỆU HỒI (chỉ xảy ra khi idle == MINING_STATUS —
  //    MineralTeamItem.js:106-121), chứng tỏ trạng thái bận thật chứ không phải chữ vẽ suông.
  await act.click(c, "", { at: [xAfter.x, xAfter.y], label: X.name + " (bận)", wait: 900 });
  const dlg = await lib.labels(c).then((a) => a.map((t) => String(t || "")).filter((t) => /phòng thủ|triệu/i.test(t)));
  result.check("bấm ô đang bận ra hộp thoại triệu hồi về ('đang phòng thủ')", dlg.length > 0, JSON.stringify(dlg));
  await lib.shot(c, path.join(shots, "busy_3_hoi_trieu_hoi.png"));

  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
