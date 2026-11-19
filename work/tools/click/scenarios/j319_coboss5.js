// J279b4 — LUỒNG TRỌN 2 NGƯỜI: người chơi A (Chrome) tạo phòng → bot B (WebSocket) vào bằng mã, chọn ninja,
// sẵn sàng → A chọn ninja + sẵn sàng → A BẮT ĐẦU → cả hai nhận CoBossBattle (replay + đếm ngược playAt) →
// BỎ QUA → bàn kết quả (thắng/chưa hạ + bảng sát thương + thưởng).
//   bash work/tools/click/env.sh up 12
//   node work/tools/click/scenarios/j279_coboss_flow.js --slot 12 --shots work/tools/reports/T279/shots
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const common = require("./common");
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
    const { c, acc, shots, result } = await common.prepare({ name: "j319_coboss5", fixture: { lv: 70, heroes: [10010, 10020, 10030] } });
    const { execFileSync } = require("child_process");
    const q = (sqlText) => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "../db.js"), "--slot", String(c.slot), "--sql", sqlText],
        { env: Object.assign({}, process.env, { PGDATABASE: "ninja_test" }), encoding: "utf8" }));
    const aSrv = Number((q("SELECT server_id FROM characters WHERE id = " + Number(acc.character_id)).shift() || {}).server_id) || 1;
    const mock = "http://127.0.0.1:" + c.mock;
    const jv = async (js) => JSON.parse(await ev(c, js));
    const rpc = async (B, n, p) => { B.ws.send(JSON.stringify({ func_name: n, params: p || [] })); return B.wait(n); };

    await ev(c, "(function(){CoBoss.open();return 1})()"); await sleep(1600);
    await ev(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()"); await sleep(1500);
    await ev(c, "(function(){window.__cbCreate=null;CoBoss.view.request('CoBossCreate',[1,1],function(d){window.__cbCreate=d&&d.room});return 1})()"); await sleep(2400);
    const code = await ev(c, "(function(){var r=CoBoss.view._info&&CoBoss.view._info.room;return r?r.code:''})()");
    result.check("A tạo phòng", /^\d{6}$/.test(String(code)), String(code));
    const slots1 = await jv("(function(){return JSON.stringify(CoBoss.view._info.room.slots)})()");
    result.check("1 người: slots [5]", JSON.stringify(slots1) === "[5]", JSON.stringify(slots1));
    await lib.shot(c, path.join(shots, "p1_phong_1nguoi.png"));

    // Nút mời: bấm THẬT bằng nhãn
    const clk = async (label) => (await lib.getJson("http://127.0.0.1:" + c.player + "/click?label=" + encodeURIComponent(label))).ok;
    const btns = await ev(c, "(function(){var o=[];(function w(n){var t='';try{t=String(n.getString?n.getString():(n._string||''))}catch(e){} if(/MỜI/.test(t))o.push(t);(n.getChildren?n.getChildren():[]).forEach(w)})(CoBoss.view);return JSON.stringify(o)})()");
    result.check("có nút MỜI BANG + MỜI THẾ GIỚI, không có MỜI BẠN", /MỜI BANG/.test(btns) && /MỜI THẾ GIỚI/.test(btns) && !/MỜI BẠN/.test(btns), btns);
    await ev(c, "(function(){window.__inv=null;CoBoss.view.request('CoBossInvite',['world'],function(d){window.__inv=d});return 1})()"); await sleep(1800);
    const invMsg = await ev(c, "(function(){return JSON.stringify({msg:CoBoss.view._msg,inv:window.__inv||null})})()");
    result.check("mời Thế giới trả lời ok", /sent|world/.test(invMsg), invMsg);
    await lib.shot(c, path.join(shots, "p3_moi_the_gioi.png"));

    // 4 bot vào, chọn 1 ninja, sẵn sàng
    const bots = [];
    for (let i = 0; i < 4; i++) {
        const hid = [10040, 10250, 10070, 10100][i];
        const fx = await require("../fixture").build({ slot: c.slot, lv: 70, gold: 1000000, guide: "done", heroes: [hid], out: path.join(shots, "bot" + i + ".json") });
        const ws = new WS(mock.replace("http", "ws") + "/rpc"); const msgs = [];
        ws.on("message", (raw) => { try { msgs.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
        await new Promise((r, j) => { ws.on("open", r); ws.on("error", j); });
        ws.send(JSON.stringify({ func_name: "Login", params: [fx.account_id, fx.session, aSrv] })); await sleep(1500);
        const B = { ws, msgs, heroes: [hid], wait: async (n2, ms) => { const end = Date.now() + (ms || 8000); while (Date.now() < end) { const k = msgs.findIndex((x) => x.func_name === n2); if (k >= 0) return msgs.splice(k, 1)[0]; await sleep(60); } throw new Error("bot không nhận " + n2); } };
        const j = await rpc(B, "CoBossJoin", [String(code)]);
        result.check("bot " + i + " vào phòng", !!(j.data && j.data.room), JSON.stringify(j.error || ""));
        bots.push(B);
    }
    const sl = await jv("(function(){CoBoss.view.request('CoBossInfo',[]);return 1})()").catch(() => null);
    await sleep(1500);
    for (const B of bots) {
        const s1 = await rpc(B, "CoBossSelect", [B.heroes[0] || 10070]);
        const inf = await rpc(B, "CoBossInfo", []);
        const ver = inf.data && inf.data.room ? inf.data.room.version : 1;
        const rd = await rpc(B, "CoBossReady", [1, ver]);
        result.check("bot chọn 1 ninja + sẵn sàng", !rd.error, JSON.stringify(rd.error || (s1.error || "ok")));
    }
    await ev(c, "(function(){CoBoss.view.request('CoBossInfo',[]);return 1})()"); await sleep(1500);
    const st5 = await jv("(function(){var r=CoBoss.view._info.room;return JSON.stringify({n:r.members.length,slots:r.slots})})()");
    result.check("5 người, slots 1 mỗi người", st5.n === 5 && JSON.stringify(st5.slots) === "[1,1,1,1,1]", JSON.stringify(st5));
    await ev(c, "(function(){CoBoss.view.request('CoBossSelect',[10010]);return 1})()"); await sleep(1500);
    const ver = await jv("(function(){return JSON.stringify(CoBoss.view._info.room.version)})()");
    await ev(c, "(function(){CoBoss.view.request('CoBossReady',[1," + ver + "]);return 1})()"); await sleep(1800);
    await lib.shot(c, path.join(shots, "p2_phong_5nguoi.png"));

    // Bắt đầu
    const battles = bots.map((B) => B.wait("CoBossBattle", 14000).catch(() => null));
    await ev(c, "(function(){CoBoss.view.request('CoBossStart',[]);return 1})()");
    const got = await Promise.all(battles);
    result.check("5 bot/người nhận CoBossBattle", got.filter(Boolean).length === 4, got.filter(Boolean).length + "/4");
    await sleep(7000);
    await ev(c, "(function(){var b=CoBoss.lastBattle; if(b) CoBoss.finishBattle(b.battleId); return 1})()"); await sleep(3500);
    const res = await jv(`(function(){var out={title:'',txt:[]};(function w(n){var t='';try{t=String(n.getString?n.getString():(n._string||''))}catch(e){}
        if(/CHIẾN THẮNG|CHƯA HẠ/.test(t))out.title=t; if(/Đóng góp|đồng đội|Điểm BXH|sát thương/.test(t))out.txt.push(t);
        (n.getChildren?n.getChildren():[]).forEach(w)})(cc.director.getRunningScene());return JSON.stringify(out)})()`);
    result.check("kết quả hiện, có >=5 dòng sát thương", !!res.title && res.txt.filter((t) => /sát thương/.test(t)).length >= 5, JSON.stringify(res).slice(0, 700));
    await lib.shot(c, path.join(shots, "p4_ket_qua.png"));
    fs.writeFileSync(path.join(shots, "p4_texts.json"), JSON.stringify(res, null, 1));
    const bad = (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError/i.test(String(t)));
    result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
    bots.forEach((B) => { try { B.ws.close(); } catch (e) { /* đóng */ } });
    result.summary();
    process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
