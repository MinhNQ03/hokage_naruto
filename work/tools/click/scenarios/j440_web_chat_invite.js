// J440 (web) — bấm "[Bấm để vào]" dòng mời Huyết Nguyệt trong chat KHÔNG ăn trên web (iOS/Android vẫn được).
// Gốc: engine web CCEGLView._convertTouchesWithScale quy đổi touch._startPoint ở MỌI sự kiện ⇒ lúc nhả tay
// getStartLocation lệch > 15 px ⇒ vá J435b (kéo cuộn ≠ bấm) bỏ mọi cú bấm. Kiểm: click chuột THẬT ⇒ joinByCode được gọi.
//   WEB_LIKE=1 bash work/tools/click/env.sh up 23 ; node work/tools/click/scenarios/j440_web_chat_invite.js --slot 23 --shots <dir>
const lib = require("../lib");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const { c, shots, result } = await common.prepare({ name: "j440_web_chat_invite", fixture: { lv: 70 } });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    // mở khung chat (nút chat ở làng)
    await ev("(function(){var m=null;(function w(n){if(m||!n||!n.getChildren)return;if(n.btn_chat){m=n.btn_chat;return}n.getChildren().forEach(w)})(cc.director.getRunningScene());if(m)m.activate();return 1})()");
    await sleep(2500);
    for (const tab of ["world", "lsv"]) {
        const r = JSON.parse(await ev(`(function(){window.__jc=[];window.__tl=[];
            if(!CoBoss.__j440){CoBoss.__j440=1;CoBoss.joinByCode=function(c){window.__jc.push(c)};}
            var em=cc.eventManager;if(!em.__j440){em.__j440=em._onTouchEventCallback;em._onTouchEventCallback=function(l,a){var n=l._node;if(n&&n._obj&&n._obj.coboss_room&&a.event.getEventCode()===2){var s=a.selTouch.getStartLocation(),q=a.selTouch.getLocation();window.__tl.push(Math.round(cc.pDistance(s,q)));}return em.__j440.call(em,l,a)};}
            var v=null;(function w(n){if(v||!n||!n.getChildren)return;if(n._chat_arr&&n._scroll_W&&n._scrollView&&n.isVisible()){v=n;return}n.getChildren().forEach(w)})(cc.director.getRunningScene());
            if(!v)return JSON.stringify({err:'không thấy khung chat'});
            if('${tab}'==='lsv'&&v.unscheduleAllCallbacks)v.unscheduleAllCallbacks();
            v._chat_arr=[{player_id:999,name:'Bot',msg:'[Huyết Nguyệt Thảo Phạt] Phòng 283042',fight_record_id:0,coboss_room:283042,create_time:Date.now()/1000,lv:52,vip:12,icon:1,lsv:'${tab}'==='lsv'?1:0,source_server:3}];
            (v.showContent||ChatSocietyView.prototype.showContent).call(v);
            var it=null;(function w(n){if(it||!n||!n.getChildren)return;if(n._obj&&n._obj.coboss_room){it=n;return}n.getChildren().forEach(w)})(v);
            var p=it.convertToWorldSpace(cc.p(200,-29));var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();var px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);
            return JSON.stringify({x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height),scale:sx})})()`));
        result.check(tab + ": dòng mời hiện trong khung chat", !r.err, JSON.stringify(r));
        if (r.err) continue;
        await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=" + r.x + "&y=" + r.y);
        await sleep(800);
        const st = JSON.parse(await ev("JSON.stringify({jc:window.__jc,tl:window.__tl})"));
        result.check(tab + ": điểm đầu = điểm nhả khi bấm tại chỗ (lệch " + JSON.stringify(st.tl) + " px, scale " + r.scale + ")", st.tl.length > 0 && st.tl.every((d) => d <= 2));
        result.check(tab + ": bấm chuột thật vào dòng mời ⇒ vào phòng 283042", st.jc.length === 1 && Number(st.jc[0]) === 283042, JSON.stringify(st.jc));
        await lib.shot(c, shots + "/" + tab + ".png");
    }
    const bad = (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError/i.test(String(t)));
    result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
    result.summary(); process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
