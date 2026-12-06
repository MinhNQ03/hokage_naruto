// J492 — CLICK THẬT trên web: "đang ở màn khác lúc trận Huyết Nguyệt bắt đầu ⇒ treo ở ngoài" (06/12 id17).
//  1) vào phòng, chọn ninja, sẵn sàng, ĐÓNG Hub ⇒ phòng tự bắt đầu ⇒ client giữ trận (pendingBattle) + báo
//  2) mở lại Hub khi trận CÒN chiếu ⇒ vào màn trận (ReplayScene) đúng trận đó
//  3) lần 2: đóng Hub, để trận CHIẾU XONG rồi mới mở ⇒ hiện ngay bảng kết quả (gỡ "ĐANG XEM TRẬN")
//   bash work/tools/click/env.sh up 7 && node work/tools/click/scenarios/j492_coboss_away.js --slot 7
const lib = require("../lib");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (c, js) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js)).then((r) => r.value);
const jv = async (c, js) => JSON.parse(await ev(c, js));
async function tune(c, key, value) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J492 click" }) });
  await sleep(700);
  return r.status;
}
const SCENE = "(function(){var s=cc.director.getRunningScene();return JSON.stringify({scene:(s&&s.constructor&&s.constructor.name)||'',replay:s instanceof ReplayScene,load:!!Loading.loadscene&&s===Loading.loadscene,pend:(CoBoss.pendingBattle&&CoBoss.pendingBattle.battleId)||0,played:CoBoss._playedId||0,last:(CoBoss.lastBattle&&CoBoss.lastBattle.battleId)||0,fin:(window.__cbFinish&&window.__cbFinish.id)||0,view:!!CoBoss.view,res:!!(CoBoss.auditRoot&&CoBoss.auditRoot.getParent&&CoBoss.auditRoot.getParent())})})()";
async function toVillage(c) { await ev(c, "(function(){if(!(cc.director.getRunningScene() instanceof MainScene)){cc.director.runScene(new MainScene())}return 1})()"); await sleep(3500); }
async function readyAndLeave(c, tag) {
  await ev(c, "(function(){CoBoss.open();return 1})()"); await sleep(2500);
  await ev(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()"); await sleep(1200);
  await ev(c, "(function(){CoBoss.view.request('CoBossCreate',[1,0]);return 1})()"); await sleep(1500);
  await ev(c, "(function(){CoBoss.view.request('CoBossSelect',[[10010]]);return 1})()"); await sleep(1300);
  await ev(c, "(function(){var r=(CoBoss.view._info&&CoBoss.view._info.room)||{};CoBoss.view.request('CoBossReady',[1,r.version]);return 1})()"); await sleep(600);
  await ev(c, "(function(){CoBoss.view.close();return 1})()");                 // rời Hub ngay (như đi luyện ninja)
  console.log("  [" + tag + "] đã sẵn sàng + đóng Hub: " + JSON.stringify(await jv(c, SCENE)));
}

(async () => {
  const { c, shots, result } = await common.prepare({ name: "j492_coboss_away", fixture: { lv: 70, heroes: [10010, 10020], heroLv: 70 } });
  for (const [k, v] of [["coboss.room_size", 1], ["coboss.min_members_1", 1], ["coboss.autostart_sec", 4], ["coboss.boss_hp_base", 100000000], ["coboss.play_delay_sec", 3]]) console.log("  tune " + k + "=" + v + " → " + (await tune(c, k, v)));

  // 1) + 2) trận bắt đầu khi đang ở ngoài, mở Hub lúc còn chiếu
  await readyAndLeave(c, "lần 1");
  let st = null;
  for (let i = 0; i < 20; i += 1) { await sleep(1000); st = await jv(c, SCENE); if (st.pend) break; }
  result.check("1) Hub đóng: trận bắt đầu ⇒ client GIỮ trận (pendingBattle), vẫn ở làng", !!st.pend && !st.replay, JSON.stringify(st));
  const pend1 = st.pend;
  await lib.shot(c, shots + "/1_ngoai_lang.png").catch(() => {});
  await ev(c, "(function(){CoBoss.open();return 1})()");
  for (let i = 0; i < 15; i += 1) { await sleep(1000); st = await jv(c, SCENE); if (st.replay) break; }
  result.check("2) mở lại Hub khi trận còn chiếu ⇒ VÀO MÀN TRẬN đúng trận đó", st.replay && Number(st.played) === Number(pend1), JSON.stringify(st));
  await sleep(2500); await lib.shot(c, shots + "/2_vao_tran.png").catch(() => {});
  await ev(c, "(function(){CoBoss.finishBattle(CoBoss._playedId);return 1})()"); await sleep(2500);
  await toVillage(c);

  // 3) trận chiếu xong khi còn ở ngoài ⇒ mở Hub = bảng kết quả
  await readyAndLeave(c, "lần 2");
  for (let i = 0; i < 20; i += 1) { await sleep(1000); st = await jv(c, SCENE); if (st.pend && st.pend !== pend1) break; }
  const pend2 = st.pend;
  const len = await ev(c, "(function(){var d=CoBoss.pendingBattle;try{return Number(JSON.parse(d.fightData).maxframetime)||0}catch(e){return -1}})()");
  console.log("  trận 2 id=" + pend2 + " dài " + len + " ms ⇒ chờ chiếu xong");
  await sleep(Math.min(100000, Math.max(0, len)) + 6000);
  await ev(c, "(function(){CoBoss.open();return 1})()");
  for (let i = 0; i < 10; i += 1) { await sleep(1000); st = await jv(c, SCENE); if (st.res) break; }
  result.check("3) trận đã chiếu xong ⇒ mở Hub hiện BẢNG KẾT QUẢ (không kẹt ĐANG XEM)", !!pend2 && pend2 !== pend1 && st.res && Number(st.fin) === Number(pend2) && !st.replay, JSON.stringify(st));
  await lib.shot(c, shots + "/3_ket_qua.png").catch(() => {});
  const probs = (await common.problems(c)).filter((x) => /LISTENER|Error|TypeError/i.test(x));
  result.check("không lỗi JS/listener", probs.length === 0, probs.slice(0, 3).join(" | "));
  for (const [k, v] of [["coboss.room_size", 5], ["coboss.min_members_1", 2], ["coboss.boss_hp_base", 100000], ["coboss.play_delay_sec", 3], ["coboss.autostart_sec", 5]]) await tune(c, k, v).catch(() => {});
  result.summary();
})().catch((e) => { console.log("LỖI KỊCH BẢN: " + e.stack); process.exit(1); });
