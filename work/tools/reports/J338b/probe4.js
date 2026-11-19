// probe tạm (J338b) 4: sau khi Mua, đọc thẳng view.left / refresh_txt qua /eval (không qua /ui).
const lib = require("../../click/lib");
const act = require("../../click/act");
const openMod = require("../../click/open");
const fixture = require("../../click/fixture");
const c = lib.cfg(18);
const V = "(function(){var s=cc.director.getRunningScene(),o=[];var w=function(n){if(!n)return;" +
  "if(n.refresh_txt)o.push({d:n._difficult,left:n.left,txt:n.refresh_txt.getString()});" +
  "var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)w(k[i]);};w(s);return o;})()";
const ev = async () => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(V))).value;
(async () => {
  const acc = await fixture.build({ slot: 18, out: "/tmp/j338b_probe4.json", lv: 60, gold: 2000000, stone: 20000, vip: 6,
    noEnd: { 10: { layer: 5, max_layer: 7, chest: 0 }, 11: { layer: 5, max_layer: 7, chest: 0 } } });
  await openMod.ensureHome(c, acc, {});
  await openMod.open(c, "noendex11", { timeout: 20000 });
  await lib.sleep(1200);
  console.log("truoc", JSON.stringify(await ev()));
  await act.click(c, "Làm mới", { wait: 1500 });
  const r2 = await act.click(c, "Mua", { wait: 500 });
  console.log("mua", r2.ok, "toasts", JSON.stringify(r2.toasts || []));
  for (let i = 0; i < 6; i++) { await lib.sleep(800); console.log("sau" + i, JSON.stringify(await ev())); }
  const errs = await lib.getJson("http://127.0.0.1:" + c.player + "/log");
  console.log("LOI", JSON.stringify(errs.listenerErrors || []), "toast", JSON.stringify(errs.toasts || []));
})().catch((e) => console.error("LỖI", e && e.stack));
