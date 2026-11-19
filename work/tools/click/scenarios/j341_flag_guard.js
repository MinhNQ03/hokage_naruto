// J341 — cờ localStorage=1 nhưng server theme=0 ⇒ KHÔNG dùng atlas tuyết (và cờ bị xoá).
const lib = require("../lib"), openMod = require("../open"), common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const { c, acc, result } = await common.prepare({ name: "j341_flag", fixture: { lv: 70, heroes: [10010], heroLv: 70 } });
  const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie() || []).map((x) => x.split(";")[0]).join("; ");
  await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key: "season.theme", value: 0, reason: "J341" }) });
  await sleep(1200);
  await ev("cc.sys.localStorage.setItem('season_snow_atlas','1');1");
  for (let k = 1; k <= 2; k++) {
    await lib.nav(c).get("/reload"); await sleep(3500);
    const r = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false }); if (!r.ok) throw new Error(r.why);
    await sleep(9000); await openMod.closeAll(c);
    const st = await ev("(function(){return {used:SeasonFx._atlUsed||0,state:SeasonFx._atlState||0,flag:cc.sys.localStorage.getItem('season_snow_atlas'),vars:RuleText.vars&&RuleText.vars.season_theme}})()");
    // Lần 1: vars có thể về SAU khi armature dựng (cờ chỉ để tăng tốc) ⇒ chỉ báo số liệu; lần 2 (cờ đã xoá) BẮT BUỘC 0.
    if (k === 1) console.log("INFO lần 1 (cờ=1, server theme 0): atlas tuyết dùng " + st.used + " lần " + JSON.stringify(st));
    else result.check("sau khi vars về theme=0, vào làng lần 2: atlas tuyết dùng 0 lần", st.used === 0 && String(st.vars) === "0" && st.flag === "0", JSON.stringify(st));
    if (k === 1) result.check("cờ bị xoá sau khi vars về", st.flag === "0", JSON.stringify(st));
  }
  result.summary(); process.exit(0);
})().catch((e) => { console.log("FAIL " + e.stack); process.exit(1); });
