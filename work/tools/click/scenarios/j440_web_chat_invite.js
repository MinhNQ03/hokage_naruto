// J440 (web) — bấm "[Bấm để vào]" dòng mời Huyết Nguyệt trong chat KHÔNG ăn trên web (iOS/Android vẫn được).
// Gốc: engine web CCEGLView._convertTouchesWithScale quy đổi touch._startPoint ở MỌI sự kiện ⇒ lúc nhả tay
// getStartLocation lệch > 15 px ⇒ vá J435b (kéo cuộn ≠ bấm) bỏ mọi cú bấm.
// Kiểm 3 màn (desk chuột · iphone chạm dpr3 · ipad chạm + chuột giả): bấm ⇒ vào phòng đúng 1 lần; KÉO 60 px ⇒ KHÔNG vào;
// + desk: lời mời THẬT (bot lập phòng, CoBossInvite world qua server) hiện trong chat Thế giới và bấm vào được.
//   WEB_LIKE=1 bash work/tools/click/env.sh up 23 ; node work/tools/click/scenarios/j440_web_chat_invite.js --slot 23 --shots <dir> [--only desk]
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ROOT = path.join(__dirname, "../../..");
const WS = require(path.join(ROOT, "server/node_modules/ws"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_IPAD_DESK = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const PROFILES = {
    desk: { w: 1280, h: 720, dpr: 1, mobile: false, touch: false },
    iphone: { w: 844, h: 390, dpr: 3, mobile: true, touch: true, ua: UA_IPHONE },
    ipad: { w: 1180, h: 820, dpr: 2, mobile: false, touch: true, ua: UA_IPAD_DESK, ghost: true },
};
// thế giới → toạ độ client (giống j425g, có dpr + J397 _k)
const W2C = `window.__w2c=function(wx,wy){var v=cc.view,vp=v._viewPortRect,dpr=v._devicePixelRatio||1,cv=cc._canvas,r=cv.getBoundingClientRect();
 var k=cv.width/(r.width*dpr);if(!(k>0.25&&k<4))k=1;var X=r.left+(wx*v._scaleX+vp.x)/dpr,Y=r.top+r.height-(wy*v._scaleY+vp.y)/dpr;
 return [r.left+(X-r.left)/k, r.top+r.height-(r.top+r.height-Y)/k]};1`;
const HOOK = `(function(){window.__jc=[];if(!CoBoss.__j440){CoBoss.__j440=1;CoBoss.__join=CoBoss.joinByCode;CoBoss.joinByCode=function(c){window.__jc.push(String(c));if(window.__realJoin)return CoBoss.__join.call(CoBoss,c)};}return 1})()`;
const OPEN_CHAT = "(function(){var m=null;(function w(n){if(m||!n||!n.getChildren)return;if(n.btn_chat){m=n.btn_chat;return}n.getChildren().forEach(w)})(cc.director.getRunningScene());if(m)m.activate();return !!m})()";
const VIEW = "var v=null;(function w(n){if(v||!n||!n.getChildren)return;if(n._chat_arr&&n._scroll_W&&n.isVisible()&&n.isRunning()){v=n;return}n.getChildren().forEach(w)})(cc.director.getRunningScene());";
const ROWPOS = "var it=null;(function w(n){if(it||!n||!n.getChildren)return;if(n._obj&&n._obj.coboss_room){it=n;return}n.getChildren().forEach(w)})(v);if(!it)return JSON.stringify({err:'không thấy dòng mời'});" +
    "var p=it.convertToWorldSpace(cc.p(200,-29)),q=window.__w2c(p.x,p.y);return JSON.stringify({x:Math.round(q[0]),y:Math.round(q[1]),code:String(it._obj.coboss_room)})";

(async () => {
    const { c, acc, shots, result } = await common.prepare({ name: "j440_web_chat_invite", fixture: { lv: 70, heroes: [10010, 10020, 10030] } });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    const cdp = (method, params) => lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + method + "&params=" + encodeURIComponent(JSON.stringify(params || {})), 60000);
    const only = process.argv.indexOf("--only") > 0 ? process.argv[process.argv.indexOf("--only") + 1] : null;
    const tap = async (pf, x, y) => {
        if (pf.touch) {
            await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] }); await sleep(60);
            await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
            if (pf.ghost) { await sleep(300); await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); }
        } else {
            await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
            await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await sleep(40);
            await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
        }
        await sleep(900);
    };
    const drag = async (pf, x, y, dy) => {
        const N = 8;
        if (pf.touch) {
            await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
            for (let i = 1; i <= N; i++) { await cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + dy * i / N, id: 1 }] }); await sleep(16); }
            await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        } else {
            await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
            for (let i = 1; i <= N; i++) { await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y: y + dy * i / N, button: "left" }); await sleep(16); }
            await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y: y + dy, button: "left", clickCount: 1 });
        }
        await sleep(900);
    };

    for (const name of Object.keys(PROFILES)) {
        if (only && only !== name) continue;
        const pf = PROFILES[name];
        await cdp("Emulation.setDeviceMetricsOverride", { width: pf.w, height: pf.h, deviceScaleFactor: pf.dpr, mobile: pf.mobile });
        await cdp("Emulation.setTouchEmulationEnabled", { enabled: pf.touch, maxTouchPoints: pf.touch ? 5 : 0 });
        await cdp("Emulation.setUserAgentOverride", pf.ua ? { userAgent: pf.ua, platform: pf.mobile ? "iPhone" : "MacIntel" } : { userAgent: "" });
        await lib.getJson("http://127.0.0.1:" + c.player + "/touchmode?on=" + (pf.mobile ? 1 : 0));   // isMobile ⇒ cocos chỉ nghe chạm
        await lib.nav(c).get("/reload"); await sleep(3500);
        let lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
        if (!lr.ok) { await lib.nav(c).get("/reload"); await sleep(6000); lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false }); }
        if (!lr.ok) { await lib.shot(c, path.join(shots, name + "_login_fail.png")); result.check(name + ": đăng nhập", false, lr.why); continue; }
        await sleep(4500);
        await require("../open").ensureHome(c, acc, {}); await sleep(800);
        await ev(W2C); await ev(HOOK);
        result.check(name + ": mở khung chat", await ev(OPEN_CHAT));
        for (let i = 0; i < 40 && !(await ev("(function(){" + VIEW + "return !!v})()")); i++) await sleep(250);
        // dòng mời (dữ liệu dựng sẵn) — 3 dòng để khung có chỗ kéo
        const r = JSON.parse(await ev(`(function(){${VIEW}if(!v)return JSON.stringify({err:'không thấy khung chat'});
            var row=function(code,t){return {player_id:999,name:'Bot',msg:'[Huyết Nguyệt Thảo Phạt] Phòng '+code,fight_record_id:0,coboss_room:code,create_time:t,lv:52,vip:12,icon:1}};
            var now=Date.now()/1000;v._chat_arr=[row(283042,now),row(283043,now-1),row(283044,now-2),row(283045,now-3),row(283046,now-4),row(283047,now-5)];
            (v.showContent||ChatSocietyView.prototype.showContent).call(v);${ROWPOS}})()`));
        result.check(name + ": dòng mời hiện trong chat", !r.err, JSON.stringify(r));
        if (r.err) continue;
        await lib.shot(c, path.join(shots, name + "_chat.png"));
        await ev("window.__jc=[]"); await tap(pf, r.x, r.y);
        let jc = JSON.parse(await ev("JSON.stringify(window.__jc)"));
        result.check(name + ": bấm dòng mời ⇒ vào phòng " + r.code + " đúng 1 lần", jc.length === 1 && jc[0] === r.code, JSON.stringify(jc));
        await ev("window.__jc=[]"); await drag(pf, r.x, r.y, 60);
        jc = JSON.parse(await ev("JSON.stringify(window.__jc)"));
        result.check(name + ": KÉO 60px trên dòng mời ⇒ KHÔNG vào phòng (cuộn chat)", jc.length === 0, JSON.stringify(jc));
    }   // lượt sau tải lại trang ⇒ sạch

    // Lời mời THẬT qua server (desk): bot lập phòng riêng + mời Thế giới ⇒ dòng chat do server phát ⇒ bấm ⇒ vào phòng thật.
    if (!only || only === "desk") {
        const pf = PROFILES.desk;
        await cdp("Emulation.setDeviceMetricsOverride", { width: pf.w, height: pf.h, deviceScaleFactor: 1, mobile: false });
        await cdp("Emulation.setTouchEmulationEnabled", { enabled: false, maxTouchPoints: 0 });
        await cdp("Emulation.setUserAgentOverride", { userAgent: "" });
        await lib.getJson("http://127.0.0.1:" + c.player + "/touchmode?on=0");
        await lib.nav(c).get("/reload"); await sleep(3500);
        const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
        result.check("thật: đăng nhập lại", !!lr.ok, lr.why);
        await sleep(4500);
        await require("../open").ensureHome(c, acc, {}); await sleep(800);
        await ev(W2C); await ev(HOOK); await ev("window.__realJoin=1");
        const fx = await require("../fixture").build({ slot: c.slot, lv: 70, gold: 1000000, guide: "done", heroes: [10040], out: path.join(shots, "host.json") });
        const ws = new WS("ws://127.0.0.1:" + c.mock + "/rpc"); const msgs = [];
        ws.on("message", (raw) => { try { msgs.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
        await new Promise((ok, no) => { ws.on("open", ok); ws.on("error", no); });
        const rpc = async (n, p) => { ws.send(JSON.stringify({ func_name: n, params: p || [] })); const end = Date.now() + 8000; while (Date.now() < end) { const k = msgs.findIndex((x) => x.func_name === n); if (k >= 0) return msgs.splice(k, 1)[0]; await sleep(60); } throw new Error("không nhận " + n); };
        await rpc("Login", [fx.account_id, fx.session, acc.server || 1]); await sleep(800);
        const cr = await rpc("CoBossCreate", [1, 0]);
        const code = String(cr.data && cr.data.room && cr.data.room.code);
        result.check("thật: bot lập phòng riêng", /^\d{6}$/.test(code), JSON.stringify(cr.error || code));
        const iv = await rpc("CoBossInvite", ["world"]);
        result.check("thật: bot mời Thế giới", !!(iv.data && iv.data.sent), JSON.stringify(iv.error || iv.data));
        await sleep(1500);
        result.check("thật: mở khung chat", await ev(OPEN_CHAT));
        for (let i = 0; i < 40 && !(await ev("(function(){" + VIEW + "return !!v})()")); i++) await sleep(250);
        await sleep(1000);
        const r = JSON.parse(await ev(`(function(){${VIEW}if(!v)return JSON.stringify({err:'không thấy khung chat'});${ROWPOS}})()`));
        result.check("thật: dòng mời của server hiện trong chat Thế giới", !r.err && r.code === code, JSON.stringify(r));
        await lib.shot(c, path.join(shots, "real_chat.png"));
        if (!r.err) {
            await ev("window.__jc=[]"); await tap(pf, r.x, r.y); await sleep(1500);
            const cur = await ev("(function(){var r=CoBoss.view&&CoBoss.view._info&&CoBoss.view._info.room;return r?String(r.code):''})()");
            result.check("thật: bấm chuột ⇒ đang ở phòng " + code, String(cur) === code, String(cur));
            await lib.shot(c, path.join(shots, "real_room.png"));
        }
        try { ws.close(); } catch (e) { /* đóng */ }
    }
    const bad = ((await lib.log(c)).events || []).map(String).filter((t) => /error|undefined|exception|TypeError/i.test(t));
    result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | ").slice(0, 1500));
    result.summary(); process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
