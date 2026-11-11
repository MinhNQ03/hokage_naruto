// J136 — popup NẠP VÍ $ bằng chuyển khoản. Bấm THẬT ô gói Thẻ tháng (3101) trong màn kim cương:
// gọi đúng onBuy của ShopStoneItemRender ⇒ CreateOrder ⇒ server trả paid:0 ⇒ WalletPayView.
//   node work/tools/click/scenarios/t84_wallet.js --slot 7 --fresh
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "j136_wallet", fixture: {} });

  const shop = await openMod.open(c, "shop:stone", {});
  result.check("mở màn cửa hàng kim cương", shop.ok, shop.why || shop.how);
  if (!shop.ok) { result.summary(); process.exit(1); }

  const js = `(function(){ var b=null;
    (function w(n){ if(b||!n||typeof n.getChildren!=='function')return;
      if(n._good && Number(n._good.id)===3101 && typeof n.onBuy==='function'){b=n;return;}
      var ch=n.getChildren(); for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
    if(!b) return {ok:false,why:"no-card-3101"};
    b.onBuy(); return {ok:true}; })()`;
  const clicked = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js));
  result.check("bấm ô Thẻ tháng 3101 (onBuy)", !!(clicked && clicked.value && clicked.value.ok), JSON.stringify(clicked).slice(0, 200));

  await new Promise((r) => setTimeout(r, 2500));
  const lab = await lib.labels(c);
  const has = (s) => lab.some((t) => String(t).indexOf(s) >= 0);
  const nr = "NR" + acc.account_id;
  // Nội dung CK nằm trong cc.EditBox (không phải Label): duyệt cây node lấy getString() của EditBox.
  const jsEb = `(function(){var r=[];(function w(n){if(!n||typeof n.getChildren!=='function')return;if(n instanceof cc.EditBox)r.push(n.getString());var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());return r;})()`;
  const eb = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(jsEb));
  const ebs = (eb && Array.isArray(eb.value)) ? eb.value.map(String) : [];
  const all = lab.concat(ebs);
  const nrOk = all.some((t) => { const k = String(t).indexOf(nr); return k >= 0 && !/\d/.test(String(t).charAt(k + nr.length)); });
  result.check("có nội dung CK NR + id tài khoản thật", nrOk, nr + " | editbox=" + JSON.stringify(ebs) + " | " + lab.join(" | ").slice(0, 200));
  result.check("có số tiền cần CK", has("30.000"), "");
  result.check("có câu hướng dẫn", has("chụp ảnh gửi admin"), "");

  // J143: web PHẢI giữ nút Sao chép (đường execCommand) — nhánh native Android không được làm mất.
  const copy = await act.click(c, "Sao chép nội dung", { wait: 800, shot: path.join(shots, "copy_web.png") });
  result.check("web còn nút Sao chép + bấm được", copy.ok && copy.reaction !== "dead", copy.reaction || copy.why);
  const after = await lib.labels(c);
  result.check("web báo Đã sao chép (execCommand)",
    after.some((t) => String(t).indexOf("Đã sao chép") >= 0), after.join(" | ").slice(0, 160));

  await lib.shot(c, path.join(lib.DIR, "logs", String(c.slot), "t84_wallet.png"));
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
