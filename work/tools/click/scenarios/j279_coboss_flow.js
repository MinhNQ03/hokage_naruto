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
    const { c, acc, shots, result } = await common.prepare({ name: "j279_coboss_flow", fixture: { lv: 70, heroes: [10010, 10020, 10030] } });
    // Cùng SERVER với người chơi A (phòng CoBoss lưu theo server_id; A có thể ở server khác 1).
    const { execFileSync } = require("child_process");
    const q = (sqlText) => JSON.parse(execFileSync(process.execPath,
        [path.join(__dirname, "../db.js"), "--slot", String(c.slot), "--sql", sqlText],
        { env: Object.assign({}, process.env, { PGDATABASE: "ninja_test" }), encoding: "utf8" }));
    const aSrv = Number((q("SELECT server_id FROM characters WHERE id = " + Number(acc.character_id)).shift() || {}).server_id) || 1;
    const mock = "http://127.0.0.1:" + c.mock;

    // (1) A mở hub; nếu còn phòng cũ từ lần chạy trước thì RỜI trước, rồi tạo phòng và đọc ĐÚNG reply.
    await ev(c, "(function(){CoBoss.open();return 1})()");
    await sleep(1600);
    // Rời phòng cũ (nếu có) rồi tạo mới; đọc ĐÚNG reply của CoBossCreate (kèm msg lỗi nếu có).
    await ev(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()");
    await sleep(1600);
    await ev(c, "(function(){window.__cbCreate=null;window.__cbMsg='';CoBoss.view.request('CoBossCreate',[1,1],function(d){window.__cbCreate=d&&d.room});return 1})()");
    await sleep(2400);
    const room = JSON.parse(await ev(c, "(function(){var r=window.__cbCreate;return JSON.stringify({room:r?{code:r.code,version:r.version,diff:r.diff}:null,msg:CoBoss.view._msg||'',infoRoom:!!(CoBoss.view._info&&CoBoss.view._info.room)})})()"));
    if (!room.room && room.infoRoom) {
        // Create lỗi nhưng vẫn còn phòng hiện tại ⇒ dùng phòng đó (trường hợp đang ở phòng từ trước).
        const cur = JSON.parse(await ev(c, "(function(){var r=CoBoss.view._info.room;return JSON.stringify({code:r.code,version:r.version,diff:r.diff})})()"));
        room.room = cur;
    }
    const roomInfo = room.room;
    result.check("A tạo phòng (mã + version)", !!roomInfo && /^[0-9]{6}$/.test(String(roomInfo.code)), JSON.stringify(room));
    if (!roomInfo) { result.summary(); process.exit(1); }

    // (2) B vào phòng bằng mã, chọn ninja, sẵn sàng.
    const B = await makeBot(mock, "cb279b" + Date.now().toString(36).slice(-5), c.slot, aSrv);
    B.rpc = async (name2, params) => {
        B.ws.send(JSON.stringify({ func_name: name2, params: params || [] }));
        return B.wait(name2);
    };
    const join = await B.rpc("CoBossJoin", [String(roomInfo.code)]);
    result.check("bot B vào phòng bằng mã", !!(join.data && join.data.room && join.data.room.code === roomInfo.code), JSON.stringify(join.error || (join.data && join.data.room && join.data.room.code)));
    const bHero = B.heroes[0] || 10070;
    const bSel = await B.rpc("CoBossSelect", [bHero]);
    const bVer = bSel.data && bSel.data.room ? bSel.data.room.version : roomInfo.version;
    const bReady = await B.rpc("CoBossReady", [1, bVer]);
    result.check("bot B chọn ninja + sẵn sàng", !bReady.error, JSON.stringify(bReady.error || "ok"));

    // (3) A thấy 2 người, chọn ninja + sẵn sàng.
    await ev(c, "(function(){CoBoss.view.request('CoBossInfo',[]);return 1})()");
    await sleep(1500);
    const aHeroes = JSON.parse(await ev(c, "(function(){var out=[];(gamePlayer.getHeros||[]).forEach(function(h){var id=Number(h.id); if(id!==10070&&out.length<2) out.push(id);}); if(!out.length) out=[10070]; return JSON.stringify(out)})()"));
    const aSel = await ev(c, `(function(){CoBoss.view.request('CoBossSelect',[${aHeroes.join(",")}].slice(0,${2}));return 1})()`);
    await sleep(1800);
    const selMsg = await ev(c, "(function(){return String(CoBoss.view._msg||'')})()");
    const version2 = JSON.parse(await ev(c, "(function(){return JSON.stringify((CoBoss.view._info&&CoBoss.view._info.room&&CoBoss.view._info.room.version)||0)})()"));
    await ev(c, `(function(){CoBoss.view.request('CoBossReady',[1,${version2}]);return 1})()`);
    await sleep(1600);
    const readyMsg = await ev(c, "(function(){var r=CoBoss.view._info&&CoBoss.view._info.room;return JSON.stringify({msg:String(CoBoss.view._msg||''),ver:(r&&r.version)||0,selMsg:" + JSON.stringify(String(0)) + "})})()");
    const members = JSON.parse(await ev(c, "(function(){var r=CoBoss.view._info&&CoBoss.view._info.room;return JSON.stringify(r?{n:(r.members||[]).length,ready:(r.members||[]).filter(function(m){return m.ready}).length}:null)})()"));
    result.check("phòng có 2 người, cả 2 sẵn sàng", !!members && members.n === 2 && members.ready === 2,
        JSON.stringify({ members, selMsg, readyMsg, version2, aHeroes }));
    await lib.shot(c, path.join(shots, "phong_2_nguoi.png"));

    // (4) Chủ phòng BẮT ĐẦU ⇒ cả hai nhận CoBossBattle (replay + đếm ngược).
    const battleB = B.wait("CoBossBattle", 12000).catch(() => null);
    await ev(c, "(function(){CoBoss.view.request('CoBossStart',[]);return 1})()");
    const pushed = await battleB;
    result.check("bot B nhận push CoBossBattle (có battleId + playAt)", !!(pushed && pushed.data && (pushed.data.battleId || pushed.data.battle)), JSON.stringify(pushed && pushed.data && { id: pushed.data.battleId, playAt: pushed.data.playAt }));
    await sleep(7000);   // chờ đếm ngược playAt + tải replay
    const battle = JSON.parse(await ev(c, "(function(){var b=CoBoss.lastBattle;return JSON.stringify(b?{id:b.battleId,playAt:b.playAt}:null)})()"));
    const scene = JSON.parse(await ev(c, "(function(){var s=cc.director.getRunningScene();return JSON.stringify({replay:!!(s && s.setReplayData), name:(s&&s.constructor&&s.constructor.name)||''})})()"));
    result.check("A nhận CoBossBattle và mở ReplayScene", !!battle && scene.replay === true, JSON.stringify({ battle, scene }));
    await sleep(1200);
    await lib.shot(c, path.join(shots, "tran_dang_chieu.png"));

    // (5) BỎ QUA ⇒ bàn kết quả (thắng/chưa hạ + bảng sát thương + thưởng) hiện.
    await ev(c, "(function(){var b=CoBoss.lastBattle; if(b) CoBoss.finishBattle(b.battleId); return 1})()");
    await sleep(3500);
    const res = JSON.parse(await ev(c, `(function(){
        var out={title:'',rows:0,reward:''};
        (function w(n){ var txt=''; try{ txt=String(n.getString?n.getString():(n._string||'')); }catch(e){}
            if(/CHIẾN THẮNG|CHƯA HẠ ĐƯỢC BOSS/.test(txt)) out.title=txt;
            if(/sát thương/.test(txt)) out.rows++;
            if(/Thưởng/.test(txt)) out.reward=txt;
            var ch=(n.getChildren?n.getChildren():[]); for(var i=0;i<ch.length;i++)w(ch[i]); })(cc.director.getRunningScene());
        return JSON.stringify(out);
    })()`));
    result.check("bàn kết quả hiện: kết quả trận + bảng sát thương + thưởng",
        !!res.title && res.rows > 0 && !!res.reward, JSON.stringify(res));
    await lib.shot(c, path.join(shots, "ket_qua.png"));

    // (6) log không lỗi trong cả luồng
    const bad = (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError/i.test(String(t)));
    result.check("không lỗi JS trong luồng 2 người", bad.length === 0, bad.slice(0, 3).join(" | "));
    try { B.ws.close(); } catch (e) { /* đóng */ }
    await ev(c, "(function(){try{CoBoss.view&&CoBoss.view.request('CoBossLeave',[]);}catch(e){};return 1})()");
    await sleep(800);
    result.summary();
    process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
