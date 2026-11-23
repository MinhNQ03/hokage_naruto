// J366 final A+B: khung 904 trong Đổi khung (động + đeo được) và nút NHẬN mốc Đua Tuyết.
//   node tools/click/scenarios/t366_final_ab.js --slot 41 --shots tools/reports/T366/final
// Cần server/data/xmas_2026.json có tuần chứa hôm nay (tạm thêm vào race.weeks khi chạy).
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
async function tune(c, pairs) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  for (const [key, value] of pairs) {
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J366 final" }) });
    if (r.status !== 200) throw new Error("tunable " + key + " → " + r.status);
  }
  await sleep(1500);
}
(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", 41));
  const shots = path.resolve(opt("shots", "tools/reports/T366/final"));
  const result = new lib.Result("t366_final_ab");
  const X = require("../../../server/xmas");
  const wk = X.raceWeek();
  if (!wk) throw new Error("hôm nay không nằm trong tuần Đua Tuyết nào (sửa race.weeks tạm)");
  const fixture = require("../fixture");
  const accF = path.join(shots, "acc.json"), reuse = require("fs").existsSync(accF) && !process.argv.includes("--fresh");
  const acc = reuse ? JSON.parse(require("fs").readFileSync(accF, "utf8")) : await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") }, common.BASE_FIXTURE, { heroes: [10010, 10020, 10030], items: "10160:5" }));
  await lib.nav(c).get("about:blank").catch(() => 0); await sleep(6000);   // ngắt phiên cũ: mock giữ state online, sửa DB lúc đang online sẽ bị đè
  const race = {}; race[wk.idx] = { n: 30, at: Math.floor(Date.now() / 1000) };
  if (!process.env.SKIPDB) lib.dbSql(c, "UPDATE characters SET data = jsonb_set(jsonb_set(data,'{misc,framesOwned}','[904]'::jsonb,true),'{misc,xmas}', COALESCE(data#>'{misc,xmas}','{}'::jsonb) || $2::jsonb, true) WHERE id = $1",
    [acc.character_id, JSON.stringify({ season: X.DATA.season, race, raceMs: {} })]);
  const now = new Date(Date.now() - 5 * 3600e3);
  await tune(c, [["xmas.enabled", 1], ["xmas.from", ymd(now)], ["xmas.to", ymd(new Date(now.getTime() + 30 * 864e5))], ["xmas.shop_end", ymd(new Date(now.getTime() + 32 * 864e5))]]);
  const home = await openMod.ensureHome(c, acc, {});
  if (!home.ok) throw new Error("home: " + home.why);

  // ---- A: Đổi khung 904
  await ev(c, `(function(){var v=new SelectFrameView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()`);
  await sleep(1200);
  const FIND = `(function(){var h=null;function walk(n){if(n._lbCfg&&n._lbCfg.kind==="frame"&&n._lbCfg.id===904&&!h)h={mini:!!n._lbMini,run:!!n._lbRun,acts:n.getNumberOfRunningActions()};var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i]);}walk(window.__v);return JSON.stringify(h)})()`;
  let hit = JSON.parse(await ev(c, FIND));
  for (const pct of [0, 20, 40, 60, 80, 100]) {
    if (hit && hit.acts > 0) break;
    await ev(c, `(function(){window.__v._listView.jumpToPercentVertical(${pct});return 1})()`); await sleep(500);
    hit = JSON.parse(await ev(c, FIND));
  }
  result.check("[A] ô khung 904 có trong Đổi khung, chạy, không mini", !!hit && hit.run && !hit.mini && hit.acts > 0, JSON.stringify(hit));
  for (let i = 1; i <= 3; i++) { await lib.shot(c, path.join(shots, "A_frame904_" + i + ".png")); await sleep(300); }
  // đeo bằng đường UI: gọi đúng handler ô (đã có _lbCfg id 904) — tìm node & phát touch qua act.click theo toạ độ
  const at = JSON.parse(await ev(c, `(function(){function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
    var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),o=null;
    walk(window.__v,function(n){if(n._lbCfg&&n._lbCfg.kind==="frame"&&n._lbCfg.id===904&&!o){var s=n.getContentSize(),p=n.convertToWorldSpace(cc.p(s.width/2,s.height/2));o={x:r.left+(p.x*sx+vp.x)*r.width/cv.width,y:r.top+(cv.height-(p.y*sy+vp.y))*r.height/cv.height};}});return JSON.stringify(o)})()`));
  const cl = await act.click(c, "KHUNG 904", { at: [at.x, at.y], wait: 1800 });
  result.check("[A] bấm ô 904 ⇒ ChangeFrame, không toast lỗi", /ChangeFrame/.test(JSON.stringify(cl.cmds || [])) && (cl.toasts || []).length === 0, JSON.stringify(cl.cmds || []) + " " + (cl.toasts || []).join("|"));
  await sleep(800);
  const icon = Number(await ev(c, "gamePlayer.icon"));
  result.check("[A] đeo xong: gamePlayer.icon khung 904", Math.floor(icon / 100000) === 904, "icon=" + icon);
  await lib.shot(c, path.join(shots, "A_lang_dao_904.png"));

  // ---- B: Đua Tuyết NHẬN mốc 30
  await lib.nav(c).get("/reload"); await sleep(3500);
  const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!lr.ok) throw new Error("login: " + lr.why);
  await sleep(4500);
  await act.click(c, "LỄ HỘI TUYẾT", { byLabel: true, wait: 2500 });
  await ev(c, "(function(){Xmas.view._tab='race';Xmas.view.loadRace();Xmas.view.render();return 1})()");
  await sleep(2500);
  await lib.shot(c, path.join(shots, "B_truoc.png"));
  const labs = await common.labels(c);
  result.check("[B] có nút NHẬN mốc 30", labs.indexOf("NHẬN") >= 0, labs.slice(0, 40).join("|"));
  const c0 = await ev(c, "gamePlayer.findItemNum(10160)");
  const r = await act.click(c, "NHẬN", { byLabel: true, wait: 2500 });
  const c1 = await ev(c, "gamePlayer.findItemNum(10160)");
  result.check("[B] NHẬN ⇒ XmasRaceClaim, Chocolate +2", /XmasRaceClaim/.test(JSON.stringify(r.cmds || [])) && Number(c1) - Number(c0) === 2, c0 + " → " + c1 + " " + JSON.stringify(r.cmds || []));
  await sleep(1200);
  await lib.shot(c, path.join(shots, "B_sau.png"));
  const labs2 = await common.labels(c);
  result.check("[B] nút NHẬN biến mất (thành tick)", labs2.indexOf("NHẬN") < 0, labs2.filter((t) => t === "NHẬN").length + " còn");
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0]]);
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
