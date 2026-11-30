// J457 (web WebGL) — 30/11 pid 38 S1: làng web VỠ HÌNH (mảng chữ nhật ảnh khác, xoay/lệch) mỗi 3–4 phút khi đổi qua lại
// trang bị/bí kíp rồi đi tháp. Prod web chạy WebGL (build_web.sh renderMode 0) — click kit cũ chạy Canvas (index.html
// renderMode 1) nên J456c (vá Canvas) không chạm lỗi thật.
// Đo: đánh dấu texture bị texGC xoá GPU (releaseTexture), đếm lần BIND texture đã xoá khi vẽ (= vẽ bằng ảnh đang bind
// sẵn ⇒ mảng ảnh khác). texGC chạy dồn dập (BUDGET 0, dọn ép) để lộ lỗi nhanh như máy prod tex ~1,3 GB.
//   CLICK_PAGE=index_gl.html bash work/tools/click/env.sh up 23
//   node work/tools/click/scenarios/j457_gl_dead_tex.js --slot 23 --n 6 --shots <dir>
const path = require("path"), fs = require("fs");
const lib = require("../lib");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const { c, shots } = await common.prepare({ name: "j457_gl_dead_tex", fixture: { lv: 60 } });
    const ev = async (js) => { const r = (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js), 60000)) || {}; return r.error ? { __err: r.error } : r.value; };
    const N = Number((process.argv[process.argv.indexOf("--n") + 1]) || 6);
    let fail = 0;
    const ok = (cond, name) => { console.log((cond ? "PASS " : "FAIL ") + name); if (!cond) fail++; };
    const gl = await ev("String(cc._renderType)+'/'+String(cc.game.RENDER_TYPE_WEBGL)");
    ok(/^(\d+)\/\1$/.test(String(gl)), "client chạy WebGL như prod (" + gl + ")");
    // Bộ đo: tex đã xoá + lần bind tex đã xoá (kèm url, lớp node gần nhất không biết được ở đây ⇒ url là đủ).
    await ev(`(function(){ if (window.__j457) return 1; var R=window.__j457={rel:0,bad:0,urls:{}};
      var P=cc.Texture2D.prototype, orel=P.releaseTexture;
      P.releaseTexture=function(){ this.__dead=1; R.rel++; return orel.apply(this,arguments); };
      var ob=cc.glBindTexture2DN;
      cc.glBindTexture2DN=function(u,t){ if(t&&t.__dead){R.bad++; R.urls[t.url]=(R.urls[t.url]||0)+1;} return ob.apply(this,arguments); };
      cc.glBindTexture2D=function(t){ cc.glBindTexture2DN(0,t); };
      var G=DragonBonesNode.texGC; G.BUDGET=0;
      window.__j457t=setInterval(function(){ try{ G.collect(0, true); }catch(e){} }, 700);
      return 1; })()`);
    const heroes = await ev("(gamePlayer.getHeros||[]).map(function(h){return Number(h.config.id)}).slice(0,6)");
    ok(Array.isArray(heroes) && heroes.length >= 1, "có ninja để mở màn đồng đội " + JSON.stringify(heroes));
    const openPartner = (idx) => ev(`(function(){ try { var hs=gamePlayer.getHeros||[]; var s=cc.director.getRunningScene();
        var v=new PartnerMain(hs, ${idx}); v.__j457=1; s.addChild(v, 9999); return 1; } catch(e) { return String(e); } })()`);
    const closeAll = () => ev(`(function(){ var s=cc.director.getRunningScene(), n=0; (s.getChildren()||[]).slice().forEach(function(ch){
        if (ch.__j457 || (typeof PartnerMain!=='undefined' && ch instanceof PartnerMain)) { ch.removeFromParent(true); n++; } }); return n; })()`);
    const stat = () => ev("JSON.stringify(window.__j457)");
    for (let r = 0; r < N; r++) {
        for (let i = 0; i < Math.min(heroes.length, 4); i++) {
            await openPartner(i); await sleep(900);
            await closeAll(); await sleep(900);
        }
        const s = JSON.parse(await stat());
        console.log("vòng " + (r + 1) + ": xoá GPU " + s.rel + " lần, BIND tex đã xoá " + s.bad + " " + JSON.stringify(s.urls).slice(0, 300));
        if (shots) await lib.shot(c, path.join(shots, "j457_r" + (r + 1) + ".png"));
    }
    const s = JSON.parse(await stat());
    ok(s.rel > 0, "texGC có xoá ảnh model (" + s.rel + ")");
    ok(s.bad === 0, "KHÔNG vẽ bằng texture đã xoá (bind chết " + s.bad + ")");
    await ev("clearInterval(window.__j457t),1");
    console.log("TỔNG: " + (fail ? fail + " FAIL" : "PASS"));
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
