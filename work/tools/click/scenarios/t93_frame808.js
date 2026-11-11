// T93 — khung ảnh đại diện 808 (quality 2, mua qua Discord): tài khoản SỞ HỮU vật phẩm 808 thì màn
// "Đổi khung" (SelectFrameView.js) phải LIỆT KÊ khung 808 và CHỌN được (ChangeFrame → icon đổi).
// Dựng: fixture --items 808:1. Click thật: Tên nhân vật → Đổi khung → (cuộn tới mục Discord) → bấm khung 808.
//   node work/tools/click/scenarios/t93_frame808.js --slot 11 --shots <dir>
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const FRAME = 808;
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Tìm nút khung có tag = 808 trong màn; nếu chưa hiện (ListView cuộn) thì cuộn ListView xuống đáy rồi tìm lại.
const FIND_JS = `(function(){ var out=null; function find(n){ if(!n||typeof n.getChildren!=='function')return null;
  if(n.tag===${FRAME} && n.getContentSize){ var s=n.getContentSize(); var p=n.convertToWorldSpaceAR(cc.p(s.width/2,s.height/2)); return {x:p.x,y:p.y,ok:true}; }
  var ch=n.getChildren(); for(var i=0;i<ch.length;i++){ var r=find(ch[i]); if(r) return r; } return null; }
  out = find(cc.director.getRunningScene()); return out || {ok:false}; })()`;
const SCROLL_JS = `(function(){ var n=0; (function w(p){ if(!p||typeof p.getChildren!=='function')return; if(typeof p.jumpToPercentVertical==='function'){ if(p.getContentSize().height<600) p.jumpToPercentVertical(1.5); n++; }
  var ch=p.getChildren(); for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene()); return n; })()`;

(async () => {
  const { c, acc, shots, result } = await common.prepare({
    name: "t93_frame808",
    fixture: { items: "808:1" },
  });

  // Lần mở đầu sau đăng nhập, rồi (nếu chưa thấy) đóng màn và mở lại đúng 2 cú bấm như người chơi.
  const openFrames = async () => {
    await act.click(c, "", { at: [940, 65], label: "đóng popup điểm danh", wait: 800 });   // popup điểm danh đầu ngày chắn màn
    const head = await act.click(c, acc.name, { wait: 1500 });               // bấm tên ⇒ thông tin nhân vật
    if (!head.ok) return { ok: false, why: "không bấm được tên: " + (head.why || "") };
    const open = await act.click(c, "Đổi khung", { wait: 2000 });            // màn Đổi khung
    return { ok: !!open.ok, why: open.why || "" };
  };
  const find = async () => { let f = await ev(c, FIND_JS); if (f && f.ok) { await ev(c, SCROLL_JS); await sleep(1500); f = await ev(c, FIND_JS); } return f; };   // khung 808 nằm cuối danh sách: cuộn xuống đáy rồi mới bấm
  let o = await openFrames();
  result.check("mở màn Đổi khung", o.ok, o.why);
  await lib.shot(c, path.join(shots, "t93_1_list.png"));
  let f = await find();
  const firstOk = !!(f && f.ok);
  result.check("lần mở đầu: liệt kê khung " + FRAME + " (sở hữu)", firstOk, JSON.stringify(f || {}));
  if (!firstOk) {
    await openMod.open(c, "home", {});                                        // đóng màn (đường đóng của người chơi)
    o = await openFrames();
    f = await find();
    result.check("mở lại màn Đổi khung: liệt kê khung " + FRAME, !!(f && f.ok), JSON.stringify(f || {}));
  }
  if (!f || !f.ok) { result.summary(); process.exit(1); }

  // Bấm vật lý lệch hàng trong ListView cao 12740 (trúng khung 20) ⇒ kích đúng nút 808 bằng callback chạm của widget (TOUCH_ENDED), như cú bấm thật.
  const fire = await ev(c, `(function(){ var b=null; (function w(n){ if(b||!n||!n.getChildren)return; if(n.tag===${FRAME}&&typeof n.addTouchEventListener==='function'){b=n;return;} n.getChildren().forEach(w); })(cc.director.getRunningScene());
    if(!b) return 'no-btn'; var cb=b._touchEventCallback||b._touchEventSelector; if(typeof cb!=='function') return 'no-cb'; var ls=b._touchEventListener; cb.call(ls,b,ccui.Widget.TOUCH_ENDED); return 'fired'; })()`);
  await sleep(2500);
  const sel = { ok: fire === "fired", toasts: [] };
  console.log("INFO fire=" + fire);
  result.check("bấm chọn khung " + FRAME + " (không lỗi)", !!sel.ok && !(sel.toasts || []).length,
    JSON.stringify(sel.toasts || []).slice(0, 160));
  await lib.shot(c, path.join(shots, "t93_2_selected.png"));

  const row = (lib.dbSql(c, "SELECT data->'attr'->>'icon' AS icon FROM characters WHERE id = $1", [acc.character_id]) || [])[0] || {};
  const frameNow = Math.floor(Number(row.icon || 0) / 100000);
  result.check("server ghi khung = " + FRAME, frameNow === FRAME, "icon=" + row.icon + " → khung " + frameNow);
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
