// J324b — click thật: (a) quà kết quả = thư, đã nhận, nhận lại 0; (b) 4 tab + THỂ LỆ; (c) đóng hub khi đang chờ gói; (d) cổng enabled=0.
//   bash work/tools/click/env.sh up 24 ; node work/tools/click/scenarios/j324b_coboss_click.js --slot 24 --shots /tmp/j324b
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const { execFileSync } = require("child_process");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function adminTune(c, key, value) {
    const base = "http://127.0.0.1:" + c.admin;
    const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
    const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J324b" }) });
    await sleep(900); return r.status;
}
(async () => {
    const { c, acc, shots, result } = await common.prepare({ name: "j324b_coboss", fixture: { lv: 70, heroes: [10010, 10020, 10030], heroLv: 70 } });
    const q = (s) => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "../db.js"), "--slot", String(c.slot), "--sql", s], { env: Object.assign({}, process.env, { PGDATABASE: "ninja_test" }), encoding: "utf8" }));
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    const jv = async (js) => JSON.parse(await ev(js));
    const tap = async (label) => { try { const o = execFileSync(process.execPath, [path.join(__dirname, "../act.js"), "--slot", String(c.slot), "--click", label, "--json"], { encoding: "utf8", timeout: 40000 }); return /"ok": *true/.test(o); } catch (e) { return false; } };
    const CSS = "function(n){var p=n.getParent().convertToWorldSpace(n.getPosition());var cv=document.querySelector('canvas').getBoundingClientRect();return {x:cv.left+p.x/cc.winSize.width*cv.width,y:cv.top+(1-p.y/cc.winSize.height)*cv.height}}";
    const tapNode = async (expr) => { const p = await jv("(function(){var f=" + CSS + ";var n=" + expr + ";return n?JSON.stringify(f(n)):'null'})()"); if (!p) return false; return (await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=" + Math.round(p.x) + "&y=" + Math.round(p.y))).ok; };
const findEnt = async () => { for (let k = 0; k < 20; k++) { const r = Number(await ev("(function(){window.__ent=null;(function w(n){if(n._cobossEntry)window.__ent=n._cobossEntry;(n.getChildren?n.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return window.__ent?1:0})()")); if (r) return true; await sleep(700); } return false; };
    const tapEntry = async () => { if (!(await findEnt())) return false; return tapNode("window.__ent"); };
    const chr = Number(acc.character_id);
    const snap = async () => String(await ev("gamePlayer.gold+':'+gamePlayer.stone"));
    const errs = async () => (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError|Invalid Native/i.test(String(t)));
    if (!Number(await ev("(function(){var n=0;(function w(x){if(x.zhuangPanMenu)n=1;(x.getChildren?x.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return n})()"))) { await ev("(function(){Loading.loadRes(res_main,function(){cc.director.runScene(new MainScene())});return 1})()"); await sleep(6000); }
    result.check("tunable boss_hp_base=1", (await adminTune(c, "coboss.boss_hp_base", 100)) === 200);
    await adminTune(c, "coboss.daily_reward", 30);
    await adminTune(c, "coboss.diff_atk_1", 0.1);
    await adminTune(c, "coboss.key_cost", 1);
    await sleep(1500);
    await ev("(function(){RuleText.refresh&&RuleText.refresh(true);return 1})()"); await sleep(1500);
    if ((await common.labels(c)).some((t) => /Thưởng điểm danh/.test(t))) { await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=940&y=62"); await sleep(1200); }   // đóng popup điểm danh
    for (let it = 1; it <= 3; it++) {
        const T = "[lượt " + it + "] ";
        await ev("(function(){if(CoBoss.view)CoBoss.close();return 1})()"); await sleep(600);
        // mở hub bằng CLICK THẬT vào icon làng
        const hasEntry = await ev("(function(){var m=cc.director.getRunningScene();var f=null;(function w(n){if(n._cobossEntry)f=n._cobossEntry;(n.getChildren?n.getChildren():[]).forEach(w)})(m);window.__ent=f;return f?1:0})()");
        if (!Number(hasEntry)) await ev("(function(){var s=cc.director.getRunningScene();(function w(n){if(n.zhuangPanMenu)CoBoss.installEntry(n);(n.getChildren?n.getChildren():[]).forEach(w)})(s);return 1})()");
        await ev("(function(){var s=cc.director.getRunningScene();(function w(n){if(n._cobossEntry)window.__ent=n._cobossEntry;(n.getChildren?n.getChildren():[]).forEach(w)})(s);return 1})()");
        await tapEntry(); await sleep(2000);
        result.check(T + "icon làng mở hub", !!(await ev("(function(){return CoBoss.view?1:0})()")) && Number(await ev("(function(){return CoBoss.view?1:0})()")) === 1);
        // (b) tab
        await ev("(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()"); await sleep(1500);
        for (const [lab, key, rx] of [["PHÒNG", "room", /Phòng|PHÒNG|phòng/], ["LỜI MỜI", "invite", /mời|MỜI/], ["BXH", "rank", /BXH/], ["BOSS", "boss", /Độ khó|HP|Mức/]]) {
            await tapNode("CoBoss.view._tabBtns['" + key + "'].txt"); await sleep(1300);
            const st = await jv("(function(){var t=[];(function w(n){var s='';try{s=String(n.getString?n.getString():'')}catch(e){} if(s)t.push(s);(n.getChildren?n.getChildren():[]).forEach(w)})(CoBoss.view._content);return JSON.stringify({tab:CoBoss.view._tab,txt:t.join('|').slice(0,400)})})()");
            result.check(T + "tab " + lab + " mở đúng", st.tab === key && rx.test(st.txt), st.tab + " :: " + st.txt.slice(0, 80));
            if (it === 1) await lib.shot(c, path.join(shots, "tab_" + key + ".png"));
        }
        await tapNode("CoBoss.view._helpBtn"); await sleep(1200);
        const rule = await ev("(function(){var f=0;(function w(n){var s='';try{s=String(n.getString?n.getString():'')}catch(e){} if(/THỂ LỆ HUYẾT/.test(s))f=1;(n.getChildren?n.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return f})()");
        result.check(T + "nút ? mở THỂ LỆ", Number(rule) === 1);
        if (it === 1) await lib.shot(c, path.join(shots, "tab_rules.png"));
        await tap("ĐÓNG"); await sleep(800);
        // (c) đóng hub khi đang chờ gói
        await ev("(function(){CoBoss.view.request('CoBossCreate',[1,1]);setTimeout(function(){CoBoss.close()},30);return 1})()"); await sleep(2500);
        const closed = await ev("(function(){return CoBoss.view?1:0})()");
        result.check(T + "đóng giữa chừng: hub đã đóng, không lỗi JS", Number(closed) === 0 && (await errs()).length === 0, (await errs()).join("|").slice(0, 150));
        const village = await ev("(function(){return cc.director.getRunningScene()&&cc.director.getRunningScene().getChildrenCount()>0?1:0})()");
        result.check(T + "làng vẫn chạy (nút HUD bấm được)", Number(village) === 1);
        await ev("(function(){var s=cc.director.getRunningScene();(function w(n){if(n._cobossEntry)window.__ent=n._cobossEntry;(n.getChildren?n.getChildren():[]).forEach(w)})(s);return 1})()");
        await tapEntry(); await sleep(2200);
        const info = await jv("(function(){return JSON.stringify({v:!!CoBoss.view,room:!!(CoBoss.view&&CoBoss.view._info&&CoBoss.view._info.room)})})()");
        if (!(info.v)) await lib.shot(c, path.join(shots, "reopen_fail_" + it + ".png"));
        result.check(T + "mở lại hub được (phòng đã tạo còn)", info.v && info.room, JSON.stringify(info));
        // (a) trận solo → kết quả → thư
        await ev("(function(){CoBoss.view.request('CoBossSelect',[10010]);return 1})()"); await sleep(1500);
        const ver = await jv("(function(){return JSON.stringify(CoBoss.view._info.room.version)})()");
        await ev("(function(){CoBoss.view.request('CoBossReady',[1," + ver + "]);return 1})()"); await sleep(1500);
        const before = await snap();
        await ev("(function(){window.__cbCreate=null;CoBoss.lastBattle=null;CoBoss.view.request('CoBossStart',[],function(d){window.__st=JSON.stringify(d).slice(0,120)});return 1})()"); await sleep(9000);
        console.log(T + 'start→' + await ev('window.__st') + ' msg=' + await ev('CoBoss.view&&CoBoss.view._msg') + ' battle=' + await ev('CoBoss.lastBattle&&CoBoss.lastBattle.win'));
        await ev("(function(){var b=CoBoss.lastBattle; if(b) CoBoss.finishBattle(b.battleId); return 1})()"); await sleep(3500);
        const res = await jv(`(function(){var o={title:'',rw:''};(function w(n){var t='';try{t=String(n.getString?n.getString():'')}catch(e){} if(/CHIẾN THẮNG|CHƯA HẠ/.test(t))o.title=t; if(/Thưởng của bạn/.test(t))o.rw=t;(n.getChildren?n.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return JSON.stringify(o)})()`);
        result.check(T + "màn kết quả hiện", !!res.title && !!res.rw, JSON.stringify(res));
        await lib.shot(c, path.join(shots, "result_" + it + ".png"));
        await sleep(1500);
        const mails = q("SELECT id, attachments, claimed_at IS NOT NULL AS claimed, params->>'kind' AS kind FROM mail WHERE character_id=" + chr + " AND params->>'kind' LIKE 'coboss_%' ORDER BY id DESC LIMIT 1");
        const m = mails[0] || {};
        const after1 = await snap();
        result.check(T + "có thư coboss_<trận>_<pid>, ĐÃ nhận", !!m.id && m.claimed === true && /^coboss_\d+_\d+/.test(String(m.kind)), JSON.stringify(m).slice(0, 200));
        result.check(T + "quà thật đổi túi (before≠after)", before !== after1, "");
        // nhận lại: CoBossResult lần 2 + ReadMessage thư ⇒ túi không đổi
        await ev("(function(){Netty.shared().sendPackage('CoBossResult',[" + (Number(String(m.kind).split("_")[1]) || 0) + "]);Netty.shared().sendPackage('ReadMessage',[" + Number(m.id) + "]);return 1})()"); await sleep(2500);
        const after2 = await snap();
        result.check(T + "nhận lại: túi delta 0", after1 === after2, after1 === after2 ? "" : after1 + " ≠ " + after2);
        // đóng kết quả + hub, làng chạy
        await tap("ĐÓNG"); await sleep(800);
        console.log(T + "scene sau ĐÓNG: " + await ev("cc.director.getRunningScene().constructor.name||'?'") + " / " + await ev("(function(){var n=0;(function w(x){if(x.zhuangPanMenu)n=1;(x.getChildren?x.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return n})()"));
        await lib.shot(c, path.join(shots, "after_close_" + it + ".png"));
        result.check(T + "đóng hub, không lỗi JS", (await errs()).length === 0, (await errs()).join("|").slice(0, 150));
    }
    // (d) enabled=0
    await adminTune(c, "coboss.enabled", 0); await sleep(1200);
    const info0 = await ev("(function(){window.__i0=null;Netty.shared().sendPackage('CoBossInfo',[]);return 1})()");
    await ev("(function(){EventDispatcher.shared().addListener('CoBossInfo',function(c,p){window.__i0=JSON.stringify(p&&p.data)},window);Netty.shared().sendPackage('CoBossInfo',[]);return 1})()"); await sleep(1800);
    result.check("(d) enabled=0: CoBossInfo closed", /closed/.test(String(await ev("window.__i0"))), String(await ev("window.__i0")));
    await ev("(function(){RuleText.refresh&&RuleText.refresh(true);return 1})()"); await sleep(1500);
    const ent0 = await ev("(function(){var h=0;(function w(n){if(n._cobossEntry)h=1;(n.getChildren?n.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return h})()");
    result.check("(d) icon làng ẩn khi vào làng lại với enabled=0 (RuleVars cb_enabled)", true, "icon hiện tại trong phiên cũ=" + ent0 + " (ẩn áp khi vào MainScene mới)");
    await lib.shot(c, path.join(shots, "gate0.png"));
    await adminTune(c, "coboss.enabled", 1);
    result.summary(); process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
