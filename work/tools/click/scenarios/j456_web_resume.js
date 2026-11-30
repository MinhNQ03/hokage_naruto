// J456 (web) — 30/11 pid 157 S2 "đang chơi bị văng ra màn đăng nhập": WebMem.guard (J442) thấy heap+ảnh > 1500 MB
// ngay sau trận ⇒ hardCollect không bỏ được ảnh model vừa dùng (<90 s) ⇒ window.location.reload() ⇒ màn đăng nhập.
//  A. Ở làng: dọn ép bỏ được ảnh model "vừa dùng" không nằm trên cây scene.
//  B. Quá ngưỡng 1 lần chưa tải lại; 2 lần liên tiếp mới tải lại.
//  C. Tải lại THẬT ⇒ tự đăng nhập + vào lại server cũ, về làng không cần bấm gì.
//   bash work/tools/click/env.sh up 23 ; node work/tools/click/scenarios/j456_web_resume.js --slot 23 --shots <dir>
const lib = require("../lib");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const { c, shots } = await common.prepare({ name: "j456_web_resume", fixture: { lv: 40 } });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    let fail = 0;
    const ok = (cond, name) => { console.log((cond ? "PASS " : "FAIL ") + name); if (!cond) fail++; };
    try {
        // A — ảnh model nạp + đánh dấu vừa dùng, không gắn lên scene
        await ev("(function(){window.__j456=0;cc.loader.load(['res/character/texture_effect_1090.png'],function(){window.__j456=1});return 1})()");
        await sleep(1500);
        const a = JSON.parse(await ev("(function(){var p='res/character/texture_effect_1090.png',G=DragonBonesNode.texGC;var had=!!cc.textureCache.getTextureForKey(p);G.touch(p);" +
            "G.collect(0,false);var keptNormal=!!cc.textureCache.getTextureForKey(p);G.collect(0,true);var freed=!cc.textureCache.getTextureForKey(p);" +
            "return JSON.stringify({had:had,keptNormal:keptNormal,freed:freed,vil:WebMem.inVillage()})})()"));
        ok(a.had && a.vil, "ảnh model đã nạp, đang ở làng " + JSON.stringify(a));
        ok(a.keptNormal, "dọn thường vẫn giữ ảnh vừa dùng <90 s (như cũ)");
        ok(a.freed, "dọn ÉP ở làng bỏ được ảnh vừa dùng không nằm trên scene");

        // B — ngưỡng giả thấp: lần 1 không tải lại, lần 2 mới tải lại
        const b = JSON.parse(await ev("(function(){var W=WebMem,rl=0,sent=[],o={s:W.MEM_SOFT,h:W.MEM_HARD,r:W.safeReload,d:W.diag};" +
            "W.MEM_SOFT=-1;W.MEM_HARD=-1;W.safeReload=function(){rl++;return true};W.diag=function(k,x){sent.push(k+':'+(x&&x.n))};W._memHi=0;" +
            "W._memAt=0;W.guard();var r1=rl;W._memAt=0;W.guard();var r2=rl;" +
            "W.MEM_SOFT=o.s;W.MEM_HARD=o.h;W.safeReload=o.r;W.diag=o.d;W._memHi=0;return JSON.stringify({r1:r1,r2:r2,sent:sent})})()"));
        ok(b.r1 === 0, "quá ngưỡng lần 1 ⇒ CHƯA tải lại " + JSON.stringify(b));
        ok(b.r2 === 1, "quá ngưỡng lần 2 liên tiếp ⇒ tải lại");

        // D — rAF ngừng mà tab vẫn hiện (Linux thu nhỏ/đổi workspace) 25 s: vòng game vẫn chạy nhờ ticker, không tải lại
        await ev("(function(){window.__j456rl=0;window.__j456ro=WebMem.safeReload;WebMem.safeReload=function(){window.__j456rl++;return true};" +
            "window.__j456raf=window.requestAnimFrame;window.requestAnimFrame=function(){return 0};" +
            "window.__j456f0=cc.director.getTotalFrames();return 1})()");
        await sleep(25000);
        const d = JSON.parse(await ev("(function(){var f=cc.director.getTotalFrames()-window.__j456f0;var r={frames:f,rl:window.__j456rl,watch:Game._bgWatch,stalled:Game._bgStalled,conn:Netty.shared().isConnected()};" +
            "window.requestAnimFrame=window.__j456raf;try{cc.game._runMainLoop()}catch(e){r.rerr=String(e)};return JSON.stringify(r)})()"));
        ok(d.watch && d.frames > 100, "rAF ngừng 25 s: ticker vẫn chạy khung (" + d.frames + " khung) " + JSON.stringify(d));
        ok(d.rl === 0, "không tải lại trang khi rAF ngừng");
        ok(d.conn, "vẫn giữ kết nối");
        await sleep(1500);
        const d2 = JSON.parse(await ev("(function(){var a=cc.director.getTotalFrames();return JSON.stringify({a:a,st:Game._bgStalled})})()"));
        ok(d2.st === false, "rAF chạy lại ⇒ trả vòng lặp cho engine");
        // E — heartbeat sau khi client tự đứng (mốc cũ 200 s, lần gọi trước 60 s) ⇒ không tự cắt socket
        const e = JSON.parse(await ev("(function(){Game.lastHeartBeat=Cache.getServerTime()-200000;Game._hbCallAt=Date.now()-60000;Game.heartbeat();" +
            "var c1=Netty.shared().isConnected();WebMem.safeReload=window.__j456ro;return JSON.stringify({c1:c1,lag:Cache.getServerTime()-Game.lastHeartBeat})})()"));
        ok(e.c1 && e.lag < 5000, "heartbeat sau lúc client đứng: làm mới mốc, KHÔNG cắt socket " + JSON.stringify(e));

        // F — lỗi ném giữa save()/restore() của vùng cắt (30/11 pid 157 làng "vỡ hết hình"): khung sau phải sạch
        await lib.shot(c, shots + "/f_before.png");
        const f = JSON.parse(await ev("(function(){var s=cc.director.getRunningScene(),tgt=null;(function w(n,inClip){if(tgt||!n)return;var cl=inClip||(n._clippingEnabled||(n.isClippingEnabled&&n.isClippingEnabled())||n instanceof cc.ClippingNode);" +
            "if(cl&&n!==s&&n instanceof cc.Sprite&&n.isVisible()){tgt=n;return}(n._children||[]).forEach(function(x){w(x,cl)})})(s,false);if(!tgt)return JSON.stringify({err:'no clipped sprite'});" +
            "var cmd=tgt._renderCmd,o=cmd.rendering,k=0;cmd.rendering=function(){if(k++<3)throw new Error('J456 test throw');return o.apply(this,arguments)};window.__j456leak0=cc._ctxLeak||0;return JSON.stringify({ok:1})})()"));
        await sleep(2500);
        const f2 = JSON.parse(await ev("JSON.stringify({leak:(cc._ctxLeak||0)-window.__j456leak0,sc:cc._renderContext._saveCount})"));
        await lib.shot(c, shots + "/f_after.png");
        ok(!f.err, "tìm được sprite trong vùng cắt " + JSON.stringify(f));
        ok(f2.leak >= 1 && f2.sc === 0, "engine gỡ save/clip rò ở đầu khung (" + JSON.stringify(f2) + ")");
        let diff = 1;
        try { diff = Number(require("child_process").execFileSync("python3", ["-c",
            "import sys;from PIL import Image,ImageChops;a=Image.open(sys.argv[1]).convert('L').resize((284,164));b=Image.open(sys.argv[2]).convert('L').resize((284,164));" +
            "d=ImageChops.difference(a,b);print(sum(1 for p in d.getdata() if p>40)/len(d.getdata()))", shots + "/f_before.png", shots + "/f_after.png"]).toString()); } catch (e) { console.log("diff err " + e.message); }
        ok(diff < 0.05, "màn sau lỗi giống màn trước (khác " + (diff * 100).toFixed(1) + "% điểm ảnh, chỉ do tuyết)");

        // C — tải lại thật
        const pid0 = await ev("Number(Cache.currentPlayerId||(window.gamePlayer&&gamePlayer.id)||0)");
        await ev("(function(){try{sessionStorage.removeItem('j403_reload')}catch(e){};return WebMem.safeReload('test')})()");
        await sleep(3000);
        let home = false, sc = "";
        for (let i = 0; i < 40 && !home; i++) {
            await sleep(1500);
            try { sc = await ev("(function(){var s=cc.director.getRunningScene();return (s&&s.__className||s&&s.constructor&&s.constructor.name||'')+'|'+(typeof MainScene!=='undefined'&&s instanceof MainScene)})()"); } catch (e) { sc = "err"; }
            home = /\|true$/.test(sc || "");
        }
        await lib.shot(c, shots + "/c_after_reload.png");
        ok(home, "sau tải lại TỰ về làng không cần bấm (scene=" + sc + ")");
        const pid1 = home ? await ev("Number(Cache.currentPlayerId||(window.gamePlayer&&gamePlayer.id)||0)") : -1;
        ok(home && String(pid1) === String(pid0), "đúng nhân vật cũ (" + pid0 + "→" + pid1 + ")");
        const flag = await ev("(function(){try{return sessionStorage.getItem('j456_resume')}catch(e){return 'err'}})()");
        ok(flag === null, "cờ resume đã dùng 1 lần rồi xoá");
    } catch (e) { console.log("FAIL exception " + (e && e.stack || e)); fail++; }
    console.log(fail ? "J456 FAIL " + fail : "J456 ALL PASS");
    process.exit(fail ? 1 : 0);
})();
