// J475d — click kiểm dòng Hiệu triệu trên màn Boss Guild (hiệu triệu 2 lần/ngày): A chủ bang hiệu triệu THẬT qua WS,
// mở UI Boss Guild, đọc dòng chữ: lúc đang hiệu triệu phải xen "Hiệu triệu lần 2: sau H:MM"; hết lượt ⇒ "hết lượt hôm nay".
//   CLICK_SLOT=9 node work/tools/click/scenarios/t475d_rally_label.js --fresh --shots work/tools/reports/T475d
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const ev = (c, js) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js));
const evv = async (c, js) => ((await ev(c, "(function(){try{return {v:(" + js + ")};}catch(e){return {e:String(e.message||e)};}})()")).value || {});
const VIEW = "(function(){var r=null;(function w(n){if(n instanceof GuildBossMainView)r=n;var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length&&!r;i++)w(ch[i]);})(cc.director.getRunningScene());return r;})()";
const label = async (c) => { const o = {}; for (let i = 0; i < 9; i++) { const r = await evv(c, "(function(){var v=" + VIEW + ";return v?v._rRally.getString():null;})()"); o[r.v] = 1; await lib.sleep(1000); } return { v: Object.keys(o) }; };

(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "t475d_rally_label", fixture: { lv: 40, gold: 100000000, stone: 10000, vip: 8, heroes: [10010, 10020, 10030] } });
  const shot = (n) => lib.shot(c, path.join(shots, n)).catch(() => null);
  const tune = async (k, v) => {
    await lib.dbSql(c, "INSERT INTO server_tunables(server_id,key,value) VALUES (0,$1,$2) ON CONFLICT (server_id,key) DO UPDATE SET value=EXCLUDED.value", [k, v]);
  };
  await tune("guild_boss.rally_hi_tier", 1); await tune("guild_boss.rally_gap_h", 4);
  await tune("guild_boss.open_guild_lv", 1); await tune("guild_boss.join_hours", 0);
  await lib.dbSql(c, "SELECT pg_notify('ninja_tunables@' || current_schema(), 'x')", []);
  await lib.sleep(1500);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("về làng", home.ok, home.why || "");
  const A = await lib.wsLogin(c, acc);
  let r = await A.conn.ask("CreateGroup", ["R" + String(Date.now()).slice(-6), 20806]);
  result.check("A lập bang", !r.error, JSON.stringify(r.error || {}));
  r = await A.conn.ask("GuildBossInfo", []);
  const d0 = r.data || {};
  result.check("bậc 1 (tunable hi_tier=1) ⇒ rally_max 2", d0.rally_max === 2, JSON.stringify({ max: d0.rally_max, used: d0.rally_used, tier: d0.tier }));
  r = await A.conn.ask("GuildBossRally", []);
  result.check("hiệu triệu lần 1", !r.error, JSON.stringify(r.error || r.data || {}).slice(0, 200));
  try { A.conn.close(); } catch (e) {}

  let k = await openMod.open(c, "union", {});
  result.check("mở màn Bang", k.ok, k.why || k.how);
  await lib.sleep(1500);
  k = await act.click(c, "Boss Guild", { wait: 3500 });
  result.check("bấm Boss Guild", k.ok, k.why || "");
  await lib.sleep(2000);
  const L = (await label(c)).v || [];
  result.check("đang hiệu triệu: có 'còn mm:ss'", L.some((t) => /^Hiệu triệu \+\d+%: còn \d\d:\d\d$/.test(t)), JSON.stringify(L));
  result.check("đang hiệu triệu: xen 'Hiệu triệu lần 2: sau 3:5x/4:00'", L.some((t) => /^Hiệu triệu lần 2: sau (3:5\d|4:00)$/.test(t)), JSON.stringify(L));
  await shot("t475d_01_active.png");
  // giả lập đã hết 60 phút + đã dùng 2/2 (chỉ đổi dữ liệu màn, không đổi server) để xem chữ hết lượt
  const L2 = (await evv(c, "(function(){var v=" + VIEW + ";var n=GuildBossUtil.nowSec();v._info.rally_until=n-5;v._info.rally_used=2;v._info.rally_max=2;v._info.rally_next_at=0;v.onTick();return v._rRally.getString();})()")).v;
  result.check("hết lượt ⇒ 'hết lượt hôm nay (2/2)'", L2 === "Hiệu triệu: hết lượt hôm nay (2/2)", String(L2));
  const L3 = (await evv(c, "(function(){var v=" + VIEW + ";var n=GuildBossUtil.nowSec();v._info.rally_until=n-5;v._info.rally_used=1;v._info.rally_max=2;v._info.rally_next_at=n+3*3600+60;v.onTick();return v._rRally.getString();})()")).v;
  result.check("chờ giãn cách ⇒ 'lần 2: sau 3:01'", L3 === "Hiệu triệu lần 2: sau 3:01", String(L3));
  await shot("t475d_02_wait.png");
  const W = (await evv(c, "(function(){var v=" + VIEW + ";var s=v._rRally;var b=s.getBoundingBoxToWorld();return [Math.round(b.x),Math.round(b.x+b.width),Math.round(cc.winSize.width)];})()")).v;
  result.check("chữ không tràn màn", W && W[1] <= W[2], JSON.stringify(W));
  const pr = await common.problems(c);
  result.check("không lỗi JS", pr.length === 0, JSON.stringify(pr.slice(0, 3)));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
