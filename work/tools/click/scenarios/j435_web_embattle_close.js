// J435 (web) — 3 lỗi chỉ có trên web:
//  A. Bấm X Huyết Nguyệt ⇒ Hub đóng trong onTouchBegan ⇒ engine web không nuốt chạm ⇒ lọt xuống nút ở làng (mở BXH).
//  B. Ô ninja mặc skin (đầu skin tải bất đồng bộ) lần đầu cỡ 0 ⇒ ô lệch lên nửa ô (ExpeditionEmbattleHeroItem…).
//  C. Thanh máu cc.ProgressTimer không đi theo khi cuộn danh sách (đỉnh tính theo toạ độ thế giới chỉ khi đổi %).
//   bash work/tools/click/env.sh up 13 ; node work/tools/click/scenarios/j435_web_embattle_close.js --slot 13 --shots <dir>
const lib = require("../lib");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const { c, shots, result } = await common.prepare({ name: "j435_web_embattle_close", fixture: { lv: 70 } });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    let pass = 0, fail = 0;
    const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); cond ? pass++ : fail++; };

    // A — click THẬT vào X; ghi lại mọi màn mới được thêm vào cảnh trong 1,5 s sau đó.
    await ev("(function(){var s=cc.director.getRunningScene();window.__j435=[];var o=s.addChild;s.addChild=function(n){window.__j435.push((n&&n.__instanceId)+':'+(n&&n.constructor&&n.constructor.name||'')+':'+(n&&n._className||''));return o.apply(this,arguments)};CoBoss.open();return 1})()");
    await sleep(2500);
    const xs = (await lib.findNodes(c, "X")).filter((n) => n.text === "X");
    ok(xs.length > 0, "thấy nút X của Hub");
    if (xs.length) {
        const n0 = await ev("cc.director.getRunningScene().getChildrenCount()");
        await ev("window.__j435=[]");
        await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=" + xs[0].x + "&y=" + xs[0].y);
        await sleep(1500);
        const st = JSON.parse(await ev("JSON.stringify({view:!!CoBoss.view,added:window.__j435,n:cc.director.getRunningScene().getChildrenCount()})"));
        ok(!st.view, "Hub đã đóng sau khi bấm X");
        ok(st.added.length === 0, "không màn nào bị mở thêm sau X (added=" + JSON.stringify(st.added) + ", con cảnh " + n0 + "→" + st.n + ")");
        await lib.shot(c, shots + "/a_after_x.png");
    }

    // B — ô ninja skin khi ảnh đầu CHƯA nạp (xoá cache để giống lần đầu).
    const b = JSON.parse(await ev("(function(){var k='10190s1',f='head_'+k+'.jpg',p='res/skin_art/heads/head_'+k+'.png';try{cc.spriteFrameCache.removeSpriteFrameByName(f)}catch(e){};try{cc.textureCache.removeTextureForKey(p)}catch(e){};" +
        "var h={config:{icon:'10190',name:'t',id:10190},quality:{quality:5},level:70,skinWear:1,ischoosed:false};" +
        "var w={hero:h,getHp:function(){return 50},getMaxHp:function(){return 100},getPower:function(){return 10},getMaxPower:function(){return 100}};" +
        "var out={};['ExpeditionEmbattleHeroItem'].forEach(function(cn){try{var it=new window[cn](w);out[cn]=[it.width,it.height]}catch(e){out[cn]='ERR '+e.message}});return JSON.stringify(out)})()"));
    ok(Array.isArray(b.ExpeditionEmbattleHeroItem) && b.ExpeditionEmbattleHeroItem[0] >= 90 && b.ExpeditionEmbattleHeroItem[1] >= 90, "ô ninja skin lần đầu có cỡ thật " + JSON.stringify(b));

    // B2 — J435c gốc chung: lần đầu (ảnh chưa nạp) trả đầu GỐC, nút dựng từ đó có cỡ thật; nạp xong mới dùng đầu skin.
    const b2a = JSON.parse(await ev("(function(){var k='10191s1',f='head_'+k+'.jpg',p='res/skin_art/heads/head_'+k+'.png';try{cc.spriteFrameCache.removeSpriteFrameByName(f)}catch(e){};try{cc.textureCache.removeTextureForKey(p)}catch(e){};try{cc.loader.release(p)}catch(e){};" +
        "window.__j435h={config:{icon:'10190',name:'t',id:10190},quality:{quality:Hero.QUALITY_JUEXING||5},level:70,skinWear:1};var id=Hero.getHeroAwakenIconId(window.__j435h);var b=NumUnit.initButtonUI('#head_'+id+'.jpg','#head_'+id+'.jpg',function(){},null);return JSON.stringify({id:id,w:b.width,h:b.height})})()"));
    await sleep(1500);
    const b2b = await ev("Hero.getHeroAwakenIconId(window.__j435h)");
    ok(b2a.w >= 90 && b2a.h >= 90, "lần đầu nút đầu ninja có cỡ thật " + JSON.stringify(b2a));
    ok(/s1$/.test(String(b2b)), "nạp xong dùng đầu skin (" + b2a.id + " → " + b2b + ")");

    // C — ProgressTimer trong cha di chuyển: đỉnh phải dời theo.
    const cRes = JSON.parse(await ev("(function(){var s=cc.director.getRunningScene();var par=new cc.Node();par.setPosition(100,100);s.addChild(par,99999);" +
        "var pt=cc.ProgressTimer.create(cc.Sprite.create(ExpeditionRes.bar_green_80x10));pt.setType(cc.ProgressTimer.TYPE_BAR);pt.midPoint=cc.p(0,0.5);pt.barChangeRate=cc.p(1,0);pt.setPercentage(60);pt.setPosition(50,50);par.addChild(pt);" +
        "window.__j435pt={par:par,pt:pt};return JSON.stringify({gl:!!pt._renderCmd._vertexData})})()"));
    await sleep(300);
    const v0 = await ev("(function(){var d=window.__j435pt.pt._renderCmd._vertexData;return d?d[0].vertices.y:null})()");
    await ev("window.__j435pt.par.setPosition(100,300),1");
    await sleep(300);
    const v1 = await ev("(function(){var d=window.__j435pt.pt._renderCmd._vertexData;var y=d?d[0].vertices.y:null;window.__j435pt.par.removeFromParent(true);return y})()");
    if (!cRes.gl) console.log("SKIP C: không phải WebGL");
    else ok(v0 !== null && Math.abs((v1 - v0) - 200) < 1, "thanh ProgressTimer dời theo cha (y " + v0 + " → " + v1 + ")");

    // D — J435b: listener tự viết trên node trong ccui.ScrollView (cắt hình). Phát chạm THẬT qua engine ở 3 điểm.
    const d = JSON.parse(await ev("(function(){var s=cc.director.getRunningScene();var sv=ccui.ScrollView.create();sv.setDirection(ccui.ScrollView.DIR_VERTICAL);sv.setSize(cc.size(300,100));sv.setPosition(200,200);sv.setInnerContainerSize(cc.size(300,400));s.addChild(sv,99999);" +
        "var hits=[];function row(name,y){var n=new cc.Node();n.setContentSize(300,60);n.setPosition(0,y);sv.addChild(n);cc.eventManager.addListener(cc.EventListener.create({event:cc.EventListener.TOUCH_ONE_BY_ONE,swallowTouches:false,onTouchBegan:function(t){var p=n.convertToNodeSpace(t.getLocation());return p.x>=0&&p.y>=0&&p.x<=300&&p.y<=60},onTouchEnded:function(){hits.push(name)}}),n);return n}" +
        "var a=row('in',300),b=row('out',200);" +   // inner container cao 400, mặc định hiện phần TRÊN (y 300..400) ⇒ 'in' hiện, 'out' khuất
        "var tap=function(x,y){var t=new cc.Touch(x,y,1);t._startPoint=cc.p(x,y);t._prevPoint=cc.p(x,y);var e=new cc.EventTouch([t]);e._eventCode=cc.EventTouch.EventCode.BEGAN;cc.eventManager.dispatchEvent(e);e=new cc.EventTouch([t]);e._eventCode=cc.EventTouch.EventCode.ENDED;cc.eventManager.dispatchEvent(e)};" +
        "var wa=a.convertToWorldSpace(cc.p(150,30)),wb=b.convertToWorldSpace(cc.p(150,30));tap(wa.x,wa.y);tap(wb.x,wb.y);var r={hits:hits,a:[wa.x,wa.y],b:[wb.x,wb.y]};sv.removeFromParent(true);return JSON.stringify(r)})()"));
    ok(d.hits.indexOf("in") >= 0, "dòng đang hiện trong khung cuộn vẫn bấm được " + JSON.stringify(d));
    ok(d.hits.indexOf("out") < 0, "dòng đã cuộn khuất KHÔNG nhận chạm " + JSON.stringify(d.hits));

    const errs = (await common.problems(c).catch(() => [])).filter((e) => !/^HTTP 404/.test(e));   // 404 ảnh có sẵn, không do J435
    ok(!errs || !errs.length, "không lỗi JS " + JSON.stringify(errs).slice(0, 300));
    console.log("KẾT QUẢ " + pass + " PASS / " + fail + " FAIL");
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("LỖI", e && e.stack || e); process.exit(2); });
