// J373 — Chat Liên server hiện server người gửi: "[S<số>] Tên". Một nhân vật ở server KHÁC gửi tin LSV qua WS,
// nhân vật chính (Chrome) gửi 1 tin, mở tab Liên SV ⇒ thấy cả "[S<khác>]" và "[S<mình>]"; tab Thế giới KHÔNG có nhãn.
//   node work/tools/click/scenarios/t373_lsv_chat_server.js --slot 41 --shots work/tools/reports/T373
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const fixture = require("../fixture");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "t373_lsv_chat_server", fixture: { lv: 40, stone: 1000 } });
  const mySv = Number(acc.server || (await lib.defaultServer(c)));
  const rows = lib.dbSql(c, "SELECT id FROM servers ORDER BY id", []) || [];
  const other = (rows.map((r) => Number(r.id)).filter((x) => x !== mySv)[0]) || (mySv === 1 ? 2 : 1);

  // 1) Nhân vật ở server khác gửi tin LSV qua WS (đúng đường client thật: LsvChatSend [text, 0]).
  const tag = "J373-" + Date.now() % 100000;
  const acc2 = await fixture.build({ slot: c.slot, out: path.join(shots, "acc2.json"), lv: 40, server: other, guide: "done" });
  const conn = await lib.connect(c);
  const lg = await conn.ask("Login", [acc2.account_id || acc2.accountId, acc2.session || acc2.sessionKey, other]);
  let sent = null;
  if (lg && lg.data && lg.data.player_id) sent = await conn.ask("LsvChatSend", ["xin chao tu S" + other + " " + tag, 0]);
  conn.close();
  const okSend = !!(sent && sent.data && sent.data.chat && Number(sent.data.chat.source_server) === other);
  result.check("server khác gửi LSV ⇒ source_server = " + other, okSend, JSON.stringify(sent && (sent.error || sent.data)).slice(0, 200));

  // 2) Nhân vật chính gửi 1 tin LSV + mở tab Liên SV.
  await ev(c, "(function(){Netty.shared().sendPackage('LsvChatSend',['tin cua minh " + tag + "',0]);return 1})()");
  await sleep(1200);
  await ev(c, "(function(){MainSceneLayer.chatSelectTable=ChatConst.TAB_LSV;var s=cc.director.getRunningScene();" +
    "var f=function(n){if(!n)return null;if(n.openChatView)return n;var ch=n.getChildren();for(var i=0;i<ch.length;i++){var r=f(ch[i]);if(r)return r;}return null};" +
    "var m=f(s);if(m)m.openChatView();return !!m})()");
  await sleep(3500);
  let labs = await common.labels(c);
  result.check("tab Liên SV có nhãn [S" + other + "] (người server khác)", labs.indexOf("[S" + other + "]") >= 0, labs.filter((t) => /^\[S/.test(t)).join(" "));
  result.check("tab Liên SV có nhãn [S" + mySv + "] (tin của mình)", labs.indexOf("[S" + mySv + "]") >= 0);
  result.check("tin của server khác hiện trong tab", labs.some((t) => t.indexOf(tag) >= 0 && t.indexOf("S" + other) >= 0));
  await lib.shot(c, path.join(shots, "1_lsv_tab.png"));

  // 3) Tab Thế giới: không có nhãn [S..] (chỉ kênh Liên SV mới cần).
  await ev(c, "(function(){var s=cc.director.getRunningScene();var f=function(n){if(!n)return null;if(n instanceof ChatView)return n;var ch=n.getChildren();for(var i=0;i<ch.length;i++){var r=f(ch[i]);if(r)return r;}return null};" +
    "var v=f(s);if(!v)return 0;MainSceneLayer.chatSelectTable=ChatConst.TAB_WORLD;v._isChangeTablt=true;v.init_data();return 1})()");
  await sleep(2500);
  labs = await common.labels(c);
  result.check("tab Thế giới không có nhãn [S..]", !labs.some((t) => /^\[S\d+\]$/.test(t)), labs.filter((t) => /^\[S/.test(t)).join(" "));
  await lib.shot(c, path.join(shots, "2_world_tab.png"));
  result.check("không lỗi JS", (await common.problems(c)).length === 0, (await common.problems(c)).slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
