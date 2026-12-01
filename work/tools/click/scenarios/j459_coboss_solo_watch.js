// J459 — Huyết Nguyệt ĐÁNH ĐƠN trên web: tạo phòng đơn mức 1 → chọn 3 ninja → sẵn sàng → (bắt đầu) ⇒
// PHẢI vào ReplayScene xem trận rồi ra bàn kết quả. Báo cáo 01/12: pid 195 (Linux chrome) đứng ở hub "ĐANG XEM TRẬN".
//   bash work/tools/click/env.sh up 14
//   node work/tools/click/scenarios/j459_coboss_solo_watch.js --slot 14 --shots work/tools/reports/J459/shots
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HEROES = [10020, 10110, 10120];

(async () => {
    const { c, shots, result } = await common.prepare({ name: "j459_coboss_solo_watch", fixture: { lv: 70, heroes: HEROES } });
    const st = async () => JSON.parse(await ev(c, "(function(){var v=CoBoss.view,r=v&&v._info&&v._info.room,s=cc.director.getRunningScene();return JSON.stringify({msg:v?String(v._msg||''):'',room:r?{code:r.code,solo:r.solo,state:r.state,ver:r.version,m:(r.members||[]).map(function(m){return {ready:m.ready,watching:m.watching,h:(m.heroes||[]).length}})}:null,scene:(s&&s.setReplayData)?'Replay':'other',last:CoBoss.lastBattle?CoBoss.lastBattle.battleId:0,cb:window.__cbBattle||null,fin:window.__cbFinish||null})})()"));
    if (process.env.STALE) {   // tái hiện prod: màn Loading cũ bị thay trước khi vào ⇒ Loading.loadscene mồ côi
        console.log("STALE:", await ev(c, "(function(){var a=new Loading.loadingScene();a.initBg(false);a.initWithResources([],function(){});Loading.loadscene=a;Loading._loadAt=Date.now()-60000;return 'set'})()"));
    }
    await ev(c, "(function(){CoBoss.open();return 1})()");
    await sleep(1800);
    await ev(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()");
    await sleep(1500);
    await ev(c, "(function(){CoBoss.view.request('CoBossCreate',[1,0,1]);return 1})()");
    await sleep(2000);
    let s = await st();
    result.check("tạo phòng Đánh Đơn", !!(s.room && s.room.solo), JSON.stringify(s));
    await ev(c, "(function(){CoBoss.view.request('CoBossSelect'," + JSON.stringify(HEROES) + ");return 1})()");
    await sleep(1500);
    s = await st();
    await ev(c, "(function(){CoBoss.view.request('CoBossReady',[1," + ((s.room && s.room.ver) || 0) + "]);return 1})()");
    await sleep(1500);
    s = await st();
    console.log("sau sẵn sàng:", JSON.stringify(s));
    if (s.room && s.room.state === "wait" && !s.last) { await ev(c, "(function(){CoBoss.view.request('CoBossStart',[]);return 1})()"); }
    let seen = null;
    for (let i = 0; i < 30; i += 1) {
        await sleep(500);
        s = await st();
        if (s.scene === "Replay") { seen = s; break; }
    }
    if (!seen) console.log("không vào Replay:", JSON.stringify(s));
    await lib.shot(c, path.join(shots, "solo_sau_bat_dau.png"));
    result.check("nhận CoBossBattle", !!s.last, JSON.stringify(s.cb));
    result.check("vào ReplayScene xem trận", !!seen, JSON.stringify(s));
    const bad = (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError|Không mở được/i.test(String(t)));
    result.check("không lỗi JS", bad.length === 0, bad.slice(0, 5).join(" | "));
    result.summary();
    process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
