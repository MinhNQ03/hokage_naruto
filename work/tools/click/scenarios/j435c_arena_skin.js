// J435c — đúng màn người dùng báo: Đấu trường → đội hình (PkTeamSet, tab Toàn/Trước/Giữa/Sau), ninja MẶC SKIN,
// ảnh đầu skin CHƯA nạp (xoá cache như lúc vừa mở web) ⇒ mọi ô cùng hàng phải cùng y, cỡ thật.
//   WEB_LIKE=1 bash work/tools/click/env.sh up 13 ; node work/tools/click/scenarios/j435c_arena_skin.js --slot 13 --shots <dir>
const path = require("path");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const { c, acc, shots } = await common.prepare({ name: "j435c_arena_skin", fixture: { lv: 70, heroes: [10190, 10010, 10020, 10030, 10040, 10050, 10060], arena: true } });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    let pass = 0, fail = 0;
    const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); cond ? pass++ : fail++; };
    try { execFileSync(process.execPath, [path.join(__dirname, "../open.js"), "--slot", String(c.slot), "--screen", "arena"], { encoding: "utf8", timeout: 90000 }); } catch (e) { console.log("open.js arena:", String(e.stdout || e.message).slice(-300)); }
    await sleep(1500);
    const r = JSON.parse(await ev("(function(){" +
        "var pv=null;(function f(n){if(pv)return;if(n._myPkData){pv=n;return}var ch=n.getChildren();for(var i=0;i<ch.length;i++)f(ch[i])})(cc.director.getRunningScene());if(!pv)return JSON.stringify({err:'không thấy PkView'});" +
        "var hs=gamePlayer.getHeros,h=null;for(var i in hs){if(String(hs[i].config.icon)==='10190'){h=hs[i];break}}if(!h)return JSON.stringify({err:'không có ninja icon 10190'});" +
        "h.skinWear=1;['10190s1','10191s1'].forEach(function(k){var p='res/skin_art/heads/head_'+k+'.png';try{cc.spriteFrameCache.removeSpriteFrameByName('head_'+k+'.jpg')}catch(e){};try{cc.textureCache.removeTextureForKey(p)}catch(e){};try{cc.loader.release(p)}catch(e){}});" +
        "var ts=new PkTeamSet(pv._myPkData,PkVo.TEAM_DEF);cc.director.getRunningScene().addChild(ts,99999);window.__j435ts=ts;" +
        "var rows={},bad=[];ts.hero_arr.forEach(function(it,j){var y=Math.round(it.y),row=Math.floor(j/5);(rows[row]=rows[row]||[]).push(y);var b=null;it.getChildren().forEach(function(ch){if(!b&&ch instanceof ccui.Button)b=ch});if(!b||b.width<90||Math.abs(b.x-it.width/2)>2||Math.abs(b.y-it.height/2)>2)bad.push(j+':'+(b?[b.width,b.height,Math.round(b.x),Math.round(b.y)].join(','):'no-btn'))});" +
        "return JSON.stringify({n:ts.hero_arr.length,rows:rows,bad:bad,icon:Hero.getHeroAwakenIconId(h)})})()"));
    if (r.err) { ok(false, r.err); }
    else {
        const rowsOk = Object.keys(r.rows).every((k) => new Set(r.rows[k]).size === 1);
        ok(r.n > 0 && r.bad.length === 0, "ảnh đầu nằm GIỮA ô, cỡ thật — mọi ô Đấu trường (" + r.n + " ô, lỗi=" + JSON.stringify(r.bad) + ")");
        ok(rowsOk, "các ô cùng hàng cùng độ cao " + JSON.stringify(r.rows));
    }
    await lib.shot(c, shots + "/arena_teamset.png");
    await sleep(1500);
    const later = await ev("(function(){var hs=gamePlayer.getHeros;for(var i in hs)if(String(hs[i].config.icon)==='10190')return Hero.getHeroAwakenIconId(hs[i]);return ''})()");
    ok(/s1$/.test(String(later)), "ảnh skin nạp xong ⇒ lần mở sau dùng đầu skin (" + (r.icon || "") + " → " + later + ")");
    console.log("KẾT QUẢ " + pass + " PASS / " + fail + " FAIL");
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("LỖI", e && e.stack || e); process.exit(2); });
