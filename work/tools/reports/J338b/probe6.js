// probe tạm (J338b) 6: bắt gói về (dispatchEvent) quanh lúc Mua để xem server trả gì.
const lib = require("../../click/lib");
const act = require("../../click/act");
const openMod = require("../../click/open");
const fixture = require("../../click/fixture");
const c = lib.cfg(18);
(async () => {
  const acc = await fixture.build({ slot: 18, out: "/tmp/j338b_probe6.json", lv: 60, gold: 2000000, stone: 20000, vip: 6,
    noEnd: { 10: { layer: 5, max_layer: 7, chest: 0 }, 11: { layer: 5, max_layer: 7, chest: 0 } } });
  await openMod.ensureHome(c, acc, {});
  console.log("hook", JSON.stringify(await lib.hookReplies(c)));
  await openMod.open(c, "noendex11", { timeout: 20000 });
  await lib.sleep(1200);
  await lib.repliesTake(c);
  await act.click(c, "Làm mới", { wait: 1500 });
  const r2 = await act.click(c, "Mua", { wait: 3000 });
  console.log("click Mua", r2.ok);
  const reps = await lib.repliesTake(c);
  console.log("SOGOI", reps.length);
  for (const r of reps) {
    const d = r.data || {};
    const keys = typeof d === "object" && d ? Object.keys(d) : [];
    const pi = (d.data && d.data.playerInfo) || null;
    const summ = pi ? Object.keys(pi).filter((k) => k.indexOf("GOODS2") >= 0).map((k) => k + "=" + pi[k]) : keys.slice(0, 6);
    console.log(" -", r.cmd, "err", JSON.stringify(d.pkg ? d.pkg.error : undefined), "|", JSON.stringify(summ).slice(0, 200));
  }
  const errs = await lib.getJson("http://127.0.0.1:" + c.player + "/log");
  console.log("LOI", JSON.stringify(errs.listenerErrors || []), "toast", JSON.stringify(errs.toasts || []));
})().catch((e) => console.error("LỖI", e && e.stack));
