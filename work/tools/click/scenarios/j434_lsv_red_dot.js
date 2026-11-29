// J434 — CHẤM ĐỎ khi có tin Liên SV mới (như Thế giới/Bang/Riêng). Nhân vật ở server KHÁC gửi LSV qua WS,
// nhân vật chính (Chrome, ở làng):
//   1) khung chat đóng ⇒ chấm đỏ nút chat hiện; mở chat ở tab Thế giới ⇒ chấm tắt ở nút, HIỆN ở tab Liên SV;
//   2) bấm tab Liên SV ⇒ chấm tab tắt + thấy tin; đang ở tab Liên SV có tin mới ⇒ hiện ngay, không chấm;
//   3) ở tab Thế giới có tin LSV ⇒ chấm tab Liên SV, tin KHÔNG lọt vào danh sách Thế giới;
//   4) chính mình gửi LSV ⇒ KHÔNG chấm đỏ.
//   5–7) J434b: về làng giữ chấm không tốn lệnh; tin lúc offline ⇒ đăng nhập có chấm; đã xem ⇒ không chấm.
//   node work/tools/click/scenarios/j434_lsv_red_dot.js --slot 43 --shots work/tools/reports/J434
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const fixture = require("../fixture");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
// Tìm MainSceneLayer (có openChatView + mark_chat) và ChatView đang mở.
const FIND = "var s=cc.director.getRunningScene();var f=function(n,t){if(!n)return null;if(t(n))return n;var ch=n.getChildren();" +
  "for(var i=0;i<ch.length;i++){var r=f(ch[i],t);if(r)return r;}return null};" +
  "var M=f(s,function(n){return !!n.openChatView&&!!n.mark_chat&&n.btn_chat});var V=f(s,function(n){return n instanceof ChatView});";
const state = (c) => ev(c, "(function(){" + FIND + "return JSON.stringify({hub:!!(M&&M.mark_chat.isVisible()),open:!!(M&&M.isOpenChat)," +
  "tab:V&&V.mark_lsv?V.mark_lsv.isVisible():null,flag:!!MainSceneLayer.lsvUnread,sel:MainSceneLayer.chatSelectTable})})()").then(JSON.parse);

(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "j434_lsv_red_dot", fixture: { lv: 40, stone: 1000 } });
  const mySv = Number(acc.server || (await lib.defaultServer(c)));
  const rows = lib.dbSql(c, "SELECT id FROM servers ORDER BY id", []) || [];
  const other = (rows.map((r) => Number(r.id)).filter((x) => x !== mySv)[0]) || (mySv === 1 ? 2 : 1);
  const acc2 = await fixture.build({ slot: c.slot, out: path.join(shots, "acc2.json"), lv: 40, server: other, guide: "done" });
  const conn = await lib.connect(c);
  const lg = await conn.ask("Login", [acc2.account_id || acc2.accountId, acc2.session || acc2.sessionKey, other]);
  result.check("nhân vật thứ 2 vào server " + other, !!(lg && lg.data && lg.data.player_id));
  const tag = "J434-" + Date.now() % 100000;
  const say = async (txt) => { const r = await conn.ask("LsvChatSend", [txt + " " + tag, 0]); await sleep(900); return r; };

  // Bắt đầu sạch: khung chat đóng, tab chọn = Thế giới, chấm nút chat tắt.
  await ev(c, "(function(){" + FIND + "MainSceneLayer.chatSelectTable=ChatConst.TAB_WORLD;MainSceneLayer.lsvUnread=false;if(M)M.mark_chat.setVisible(false);return 1})()");
  let st = await state(c);
  result.check("đầu: chat đóng, chấm nút chat tắt", !st.open && !st.hub, JSON.stringify(st));

  // 1) khung chat đóng ⇒ chấm nút chat
  await say("tin lsv 1 tu S" + other);
  st = await state(c);
  result.check("tin LSV của người khác (server khác) ⇒ CHẤM ĐỎ nút chat", st.hub && st.flag, JSON.stringify(st));
  await lib.shot(c, path.join(shots, "1_hub_dot.png"));

  await ev(c, "(function(){" + FIND + "M.openChatView();return 1})()");
  await sleep(2500);
  st = await state(c);
  result.check("mở chat (tab Thế giới) ⇒ chấm nút chat tắt, chấm tab Liên SV HIỆN", st.open && !st.hub && st.tab === true, JSON.stringify(st));
  await lib.shot(c, path.join(shots, "2_tab_dot.png"));

  // 2) bấm tab Liên SV
  await ev(c, "(function(){" + FIND + "V.onTableSelect({tag:ChatConst.TAB_LSV});return 1})()");
  await sleep(2500);
  st = await state(c);
  let labs = await common.labels(c);
  result.check("bấm tab Liên SV ⇒ chấm tab tắt, cờ xoá", st.tab === false && !st.flag && st.sel === 4, JSON.stringify(st));
  result.check("tab Liên SV thấy tin vừa nhận", labs.some((t) => t.indexOf("tin lsv 1") >= 0 && t.indexOf(tag) >= 0));
  await say("tin lsv 2 khi dang xem");
  labs = await common.labels(c);
  st = await state(c);
  result.check("đang xem tab Liên SV: tin mới hiện trong ~1 s (push), KHÔNG chấm", labs.some((t) => t.indexOf("tin lsv 2") >= 0) && st.tab === false && !st.flag, JSON.stringify(st));
  await lib.shot(c, path.join(shots, "3_lsv_tab.png"));

  // 3) tab Thế giới + tin LSV
  await ev(c, "(function(){" + FIND + "V.onTableSelect({tag:ChatConst.TAB_WORLD});return 1})()");
  await sleep(1800);
  await say("tin lsv 3 khi o the gioi");
  st = await state(c);
  labs = await common.labels(c);
  result.check("ở tab Thế giới có tin LSV ⇒ chấm tab Liên SV", st.tab === true && st.flag, JSON.stringify(st));
  result.check("tin LSV KHÔNG lọt vào danh sách Thế giới", !labs.some((t) => t.indexOf(tag) >= 0), labs.filter((t) => t.indexOf(tag) >= 0).join(" | "));
  await lib.shot(c, path.join(shots, "4_world_tab_dot.png"));

  // 4) đóng chat; chính mình gửi ⇒ không chấm
  await ev(c, "(function(){" + FIND + "V.onTableSelect({tag:ChatConst.TAB_LSV});M.openChatView();return 1})()");
  await sleep(1500);
  await ev(c, "(function(){" + FIND + "M.mark_chat.setVisible(false);MainSceneLayer.lsvUnread=false;Netty.shared().sendPackage('LsvChatSend',['tin cua minh " + tag + "',0]);return 1})()");
  await sleep(1500);
  st = await state(c);
  result.check("chính mình gửi LSV ⇒ KHÔNG chấm đỏ", !st.open && !st.hub && !st.flag, JSON.stringify(st));
  await say("tin lsv 4 sau khi dong");
  st = await state(c);
  result.check("đóng chat rồi có tin LSV mới ⇒ chấm lại", st.hub && st.flag, JSON.stringify(st));

  // 5) J434b — về làng (MainScene dựng lại, như sau mỗi trận): chấm còn nhờ cờ RAM, KHÔNG gửi LsvChatHistory.
  await ev(c, "(function(){window.__lsvAsk=0;if(!Netty.shared().__j434){var o=Netty.shared().sendPackage;Netty.shared().sendPackage=function(cmd){if(cmd==='LsvChatHistory')window.__lsvAsk++;return o.apply(this,arguments)};Netty.shared().__j434=1;}" +
    "cc.director.runScene(new MainScene());return 1})()");
  await sleep(3500);
  st = await state(c);
  const asks = await ev(c, "window.__lsvAsk");
  result.check("về làng lại: chấm nút chat VẪN hiện (cờ RAM)", st.hub && st.flag, JSON.stringify(st));
  result.check("về làng lại: 0 lệnh LsvChatHistory (chỉ hỏi 1 lần mỗi đăng nhập)", asks === 0, "asks=" + asks);

  // 6) J434b — offline lúc có tin: tải lại trang (mất kết nối), người khác gửi, đăng nhập lại ⇒ vẫn chấm.
  const n = lib.nav(c);
  await n.get("/reload");
  await sleep(1500);
  await say("tin lsv 5 luc offline");
  let lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  result.check("đăng nhập lại", lr.ok, lr.why || "");
  await sleep(2500);
  st = await state(c);
  result.check("tin Liên SV gửi lúc OFFLINE ⇒ vào làng có CHẤM ĐỎ", st.hub && st.flag, JSON.stringify(st));
  await lib.shot(c, path.join(shots, "5_relogin_dot.png"));

  // 7) J434b — xem tab Liên SV rồi đăng nhập lại ⇒ KHÔNG chấm (đã đọc).
  await ev(c, "(function(){" + FIND + "MainSceneLayer.chatSelectTable=ChatConst.TAB_LSV;M.openChatView();return 1})()");
  await sleep(3500);
  const rt = await ev(c, "Number(gameArmy.lsv_read_time)||0");
  st = await state(c);
  result.check("mở thẳng tab Liên SV: cờ xoá, lưu mốc đã đọc", !st.flag && rt > 0, JSON.stringify(st) + " read=" + rt);
  await ev(c, "(function(){" + FIND + "M.openChatView();return 1})()");
  await sleep(1200);
  await n.get("/reload");
  await sleep(1500);
  lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  await sleep(2500);
  st = await state(c);
  result.check("đã xem hết rồi đăng nhập lại ⇒ KHÔNG chấm", lr.ok && !st.hub && !st.flag, JSON.stringify(st));
  conn.close();
  result.check("không lỗi JS", (await common.problems(c)).length === 0, (await common.problems(c)).slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
