// J279b4 — LUỒNG TRỌN 2 NGƯỜI: người chơi A (Chrome) tạo phòng → bot B (WebSocket) vào bằng mã, chọn ninja,
// sẵn sàng → A chọn ninja + sẵn sàng → A BẮT ĐẦU → cả hai nhận CoBossBattle (replay + đếm ngược playAt) →
// BỎ QUA → bàn kết quả (thắng/chưa hạ + bảng sát thương + thưởng).
//   bash work/tools/click/env.sh up 12
//   node work/tools/click/scenarios/j279_coboss_flow.js --slot 12 --shots work/tools/reports/T279/shots
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const common = require("./common");
const act = require("../act");
const ROOT = path.join(__dirname, "../../..");
const WS = require(path.join(ROOT, "server/node_modules/ws"));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Bot WS tối giản: đăng ký → Login → chờ Reply đúng func_name.
async function makeBot(base, name, cfgSlot, serverId) {
    const reg = await (await fetch(base + "/auth?api=signup", { method: "POST", body: JSON.stringify([name, "pw_bot_123"]) })).json();
    if (!reg || !reg[0]) throw new Error("signup bot lỗi: " + JSON.stringify(reg));
    const WSURL = base.replace("http", "ws") + "/rpc";
    // 1) Login lần đầu để TẠO nhân vật, giữ kết nối đủ lâu cho server ghi DB rồi mới đóng.
    const w1 = new WS(WSURL);
    const q1 = [];
    w1.on("message", (raw) => { try { q1.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    await new Promise((r, j) => { w1.on("open", r); w1.on("error", j); });
    w1.send(JSON.stringify({ func_name: "Login", params: [reg[0], reg[1], Number(serverId) || 1] }));
    let lg = null;
    for (let i = 0; i < 100 && !lg; i += 1) { await sleep(100); lg = q1.find((x) => x.func_name === "Login"); }
    if (!lg || !lg.data || !lg.data.player_id) throw new Error("bot Login lỗi: " + JSON.stringify(lg));
    const pid = Number(lg.data.player_id);
    await sleep(2500);                       // chờ persist nhân vật mới
    try { w1.close(); } catch (e) { /* đóng */ }
    await sleep(1200);
    // 2) Nâng cấp đội lên 70 (Huyết Nguyệt mở từ cấp 40 — gate đọc attr.team_lv) SAU khi đã persist.
    const { execFileSync } = require("child_process");
    execFileSync(process.execPath, [path.join(__dirname, "../db.js"), "--slot", String(cfgSlot), "--sql",
        "UPDATE characters SET level = 70, data = jsonb_set(data, '{attr,team_lv}', '70') WHERE id = " + pid],
        { env: Object.assign({}, process.env, { PGDATABASE: "ninja_test" }), stdio: "pipe" });
    // 3) Kết nối chơi thật: Login lại để nạp state từ DB.
    const ws = new WS(WSURL);
    const msgs = [], heroes = [];
    ws.on("message", (raw) => {
        let p; try { p = JSON.parse(raw.toString()); } catch (e) { return; }
        msgs.push(p);
        if (p.func_name === "Hero" && p.data && p.data.hero) heroes.push(Number(p.data.hero.hero_id));
    });
    await new Promise((r, j) => { ws.on("open", r); ws.on("error", j); });
    ws.send(JSON.stringify({ func_name: "Login", params: [reg[0], reg[1], Number(serverId) || 1] }));
    await sleep(1200);
    return { ws, msgs, heroes, pid,
        wait: async (name2, ms) => {
            const end = Date.now() + (ms || 8000);
            while (Date.now() < end) {
                const i = msgs.findIndex((x) => x.func_name === name2);
                if (i >= 0) return msgs.splice(i, 1)[0];
                await sleep(60);
            }
            throw new Error("bot không nhận " + name2);
        } };
}



(async () => {
    const { c, acc, shots, result } = await common.prepare({ name: "j319_chat_tap", fixture: { lv: 70, heroes: [10010, 10020, 10030] } });
    const { execFileSync } = require("child_process");
    const q = (sqlText) => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "../db.js"), "--slot", String(c.slot), "--sql", sqlText],
        { env: Object.assign({}, process.env, { PGDATABASE: "ninja_test" }), encoding: "utf8" }));
    const aSrv = Number((q("SELECT server_id FROM characters WHERE id = " + Number(acc.character_id)).shift() || {}).server_id) || 1;
    const mock = "http://127.0.0.1:" + c.mock;
    const jv = async (js) => JSON.parse(await ev(c, js));
    // bot chủ phòng
    const fx = await require("../fixture").build({ slot: c.slot, lv: 70, gold: 1000000, guide: "done", heroes: [10040], out: path.join(shots, "host.json") });
    const ws = new WS(mock.replace("http", "ws") + "/rpc"); const msgs = [];
    ws.on("message", (raw) => { try { msgs.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    await new Promise((r, j) => { ws.on("open", r); ws.on("error", j); });
    ws.send(JSON.stringify({ func_name: "Login", params: [fx.account_id, fx.session, aSrv] })); await sleep(1500);
    const rpc = async (n, p) => { ws.send(JSON.stringify({ func_name: n, params: p || [] })); const end = Date.now() + 8000; while (Date.now() < end) { const k = msgs.findIndex((x) => x.func_name === n); if (k >= 0) return msgs.splice(k, 1)[0]; await sleep(60); } throw new Error("không nhận " + n); };
    const cr = await rpc("CoBossCreate", [1, 0]);   // phòng RIÊNG (đóng) — chỉ vào được nhờ link mời Thế giới
    const code = cr.data && cr.data.room && cr.data.room.code;
    result.check("host tạo phòng riêng", /^\d{6}$/.test(String(code)), JSON.stringify(cr.error || code));
    const iv = await rpc("CoBossInvite", ["world"]);
    result.check("host mời Thế giới", !!(iv.data && iv.data.sent), JSON.stringify(iv.error || iv.data));
    await ev(c, "(function(){try{CoBoss.view&&CoBoss.view.request('CoBossLeave',[])}catch(e){};return 1})()"); await sleep(800);
    await ev(c, "(function(){try{CoBoss.close()}catch(e){};return 1})()"); await sleep(500);
    // mở chat bằng click thật
    await require("../open").ensureHome(c, acc, {}); await sleep(800);
    const pos = await jv(`(function(){var m=null;(function w(n){if(m||!n||!n.getChildren)return;if(n.btn_chat){m=n.btn_chat;return}n.getChildren().forEach(w)})(cc.director.getRunningScene());
        if(!m)return JSON.stringify(null);var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();
        var sz=m.getContentSize(),p=m.convertToWorldSpace(cc.p(sz.width/2,sz.height/2));var x=p.x*sx+vp.x,y=cv.height-(p.y*sy+vp.y);
        return JSON.stringify({x:Math.round(r.left+x*r.width/cv.width),y:Math.round(r.top+y*r.height/cv.height)})})()`);
    result.check("thấy nút chat", !!pos, JSON.stringify(pos));
    await ev(c, "(function(){var m=null;(function w(n){if(m||!n||!n.getChildren)return;if(n.btn_chat){m=n.btn_chat;return}n.getChildren().forEach(w)})(cc.director.getRunningScene());if(m)m.activate();return 1})()"); await sleep(2500);
    await sleep(1500);
    await act.click(c, null, { at: [900, 145], label: 'dong_popup', wait: 1200 });   // đóng bảng thông tin người chơi nếu còn mở
    const FIND = `(function(){try{var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect();var vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();
        var hit=null;(function w(n){ if(hit||!n||!n.getChildren)return; if(n._obj&&n._obj.coboss_room){hit=n;return;} n.getChildren().forEach(w)})(cc.director.getRunningScene());
        if(!hit)return JSON.stringify(null);var s=hit.getContentSize();var p=hit.convertToWorldSpace(cc.p(0,0));
        var x=p.x*sx+vp.x,y=cv.height-(p.y*sy+vp.y);return JSON.stringify({x:Math.round(r.left+x*r.width/cv.width),y:Math.round(r.top+y*r.height/cv.height),code:hit._obj.coboss_room,msg:hit._obj.msg})}catch(e){return JSON.stringify({err:String(e)})}})()`;
    let row = await jv(FIND);
    if (!row) { // thử tab Thế giới
        await sleep(1500); row = await jv(FIND);
    }
    result.check("dòng mời hiện trong chat (có coboss_room)", !!(row && row.code), JSON.stringify(row));
    await lib.shot(c, path.join(shots, "c1_chat.png"));
    if (row && row.code) {
        for (let k = 1; k <= 3; k++) {
            row = await jv(FIND);
            await act.click(c, null, { at: [row.x, row.y], label: "dong_moi", wait: 2500 });
            const cur = await ev(c, "(function(){var r=CoBoss.view&&CoBoss.view._info&&CoBoss.view._info.room;return r?r.code:''})()");
            result.check("lần " + k + ": bấm dòng chat vào đúng phòng", String(cur) === String(code), String(cur) + " vs " + code);
            if (k === 1) await lib.shot(c, path.join(shots, "c2_da_vao_phong.png"));
            await ev(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()"); await sleep(1500);
            await ev(c, "(function(){CoBoss.close();return 1})()"); await sleep(600);
        }
    }
    // luật
    await ev(c, "(function(){CoBoss.openRule();return 1})()"); await sleep(1000);
    const rule = await ev(c, "(function(){var t='';(function w(n){var s='';try{s=String(n.getString?n.getString():'')}catch(e){} if(/^1\\. /.test(s))t=s;(n.getChildren?n.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return t})()");
    fs.writeFileSync(path.join(shots, "rule.txt"), String(rule));
    result.check("luật không còn '?' / '{'", !/\?|\{/.test(String(rule).replace(/\?\)/g, "")) && rule.length > 300, String(rule).length + "");
    await lib.shot(c, path.join(shots, "r1_luat.png"));
    await ev(c, "(function(){var s=cc.director.getRunningScene();(function w(n){if(n._cobossRule){n.removeFromParent(true);return}(n.getChildren?n.getChildren().slice():[]).forEach(w)})(s);return 1})()");
    await ev(c, "(function(){CoBoss.open();return 1})()"); await sleep(1500);
    await lib.shot(c, path.join(shots, "h1_hub.png"));
    await ev(c, "(function(){CoBoss.close();return 1})()"); await sleep(600);
    const h = await require("../open").ensureHome(c, acc, {});
    result.check("về làng sau khi đóng popup", !!h.ok, JSON.stringify(h.why || ""));
    await lib.shot(c, path.join(shots, "v1_lang.png"));
    const bad = (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError|Invalid Native/i.test(String(t)));
    result.check("không lỗi JS/JSB", bad.length === 0, bad.slice(0, 3).join(" | "));
    try { ws.close(); } catch (e) { /* đóng */ }
    result.summary(); process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
