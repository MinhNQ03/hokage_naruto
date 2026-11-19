// J321 — kiểm số người TỐI THIỂU theo độ khó bằng thao tác thật: phòng độ khó 3 với 2 người ⇒ thẻ "Cần ≥3 người",
// nút "CẦN ≥3 NGƯỜI", bấm ra thông báo, KHÔNG có trận; người thứ 3 vào ⇒ bắt đầu được. 3 lượt. + trang Thể lệ.
//   bash work/tools/click/env.sh up 12 ; node work/tools/click/scenarios/j321_coboss_min.js --slot 12 --shots /tmp/j321/shots
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const ROOT = path.join(__dirname, "../../..");
const WS = require(path.join(ROOT, "server/node_modules/ws"));
const { execFileSync } = require("child_process");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const a = process.argv.slice(2); const si = a.indexOf("--slot"); const slot = si < 0 ? 12 : Number(a[si + 1]);
    const hi = a.indexOf("--shots"); const shots = path.resolve(hi < 0 ? "/tmp/j321/shots" : a[hi + 1]); fs.mkdirSync(shots, { recursive: true });
    const c = lib.cfg(slot);
    const dbq = (sqlText) => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "../db.js"), "--slot", String(slot), "--sql", sqlText], { env: Object.assign({}, process.env, { PGDATABASE: "ninja_test" }), encoding: "utf8" }));
    // A: dựng tài khoản, mở sẵn độ khó 1..2 (thắng) TRƯỚC khi đăng nhập Chrome.
    const fixture = require("../fixture");
    const accFile = path.join(shots, "acc.json");
    const acc = await fixture.build({ slot, out: accFile, lv: 70, gold: 1000000, stone: 10000, vip: 8, guide: "done", heroes: [10760, 10010, 10020] });
    await sleep(4000);   // chờ server ghi nhân vật mới xong rồi mới sửa DB
    dbq("UPDATE characters SET data = jsonb_set(data, '{misc,coboss}', coalesce(data#>'{misc,coboss}','{}'::jsonb) || '{\"win\":{\"1\":1,\"2\":1}}'::jsonb) WHERE id = " + Number(acc.character_id));
    process.argv.push("--acc", accFile);
    const common = require("./common");
    const { result } = await common.prepare({ name: "j321_coboss_min", fixture: {} });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    let lastAct = {};
    const clk = async (label) => { try { const o = execFileSync(process.execPath, [path.join(__dirname, "../act.js"), "--slot", String(slot), "--click", label, "--json"], { encoding: "utf8", timeout: 40000 }); try { lastAct = JSON.parse(o.slice(o.indexOf("{"))); } catch (e) { lastAct = {}; } return !!lastAct.ok; } catch (e) { return false; } };
    const texts = async () => (await common.labels(c));
    const aSrv = Number((dbq("SELECT server_id FROM characters WHERE id = " + Number(acc.character_id)).shift() || {}).server_id) || 1;
    const mock = "http://127.0.0.1:" + c.mock;
    async function bot(i, hid) {
        const fx = await fixture.build({ slot, lv: 70, gold: 1000000, guide: "done", heroes: [hid], out: path.join(shots, "bot" + i + ".json") });
        const ws = new WS(mock.replace("http", "ws") + "/rpc"); const msgs = [];
        ws.on("message", (raw) => { try { msgs.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
        await new Promise((r, j) => { ws.on("open", r); ws.on("error", j); });
        ws.send(JSON.stringify({ func_name: "Login", params: [fx.account_id, fx.session, aSrv] })); await sleep(1500);
        const B = { ws, msgs, heroes: [hid], rpc: async (n, p, ms) => { ws.send(JSON.stringify({ func_name: n, params: p || [] })); const end = Date.now() + (ms || 8000); while (Date.now() < end) { const k = msgs.findIndex((x) => x.func_name === n); if (k >= 0) return msgs.splice(k, 1)[0]; await sleep(60); } return {}; } };
        return B;
    }
    const joinReady = async (B, code) => { const j = await B.rpc("CoBossJoin", [String(code)]); await B.rpc("CoBossSelect", [B.heroes[0]]); const inf = await B.rpc("CoBossInfo", []); const rd = await B.rpc("CoBossReady", [1, inf.data && inf.data.room ? inf.data.room.version : 1]); return !(j.error || rd.error); };
    const bots = [await bot(1, 10760), await bot(2, 11010)];
    await ev("(function(){CoBoss.open();return 1})()"); await sleep(1800);
    const hub = (await texts()).join("|");
    result.check("thẻ độ khó hiện 'Cần ≥N người' (1/2/3/3)", /Cần ≥1 người/.test(hub) && /Cần ≥2 người/.test(hub) && /Cần ≥3 người/.test(hub), (hub.match(/Cần ≥\d người/g) || []).join(","));
    await lib.shot(c, path.join(shots, "hub_cards.png"));
    for (let rep = 1; rep <= 3; rep += 1) {
        await sleep(rep > 1 ? 6000 : 0);   // để trận trước chốt xong, rồi dọn
        bots.forEach((B) => { B.msgs.length = 0; });
        for (let k = 0; k < 3 && /CHƯA HẠ|CHIẾN THẮNG/.test((await texts()).join("|")); k += 1) { await clk("ĐÓNG"); await sleep(1000); }
        await ev("(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()"); await sleep(1500);
        await ev("(function(){CoBoss.view.request('CoBossCreate',[3,1]);return 1})()"); await sleep(2200);
        if (rep > 1) await lib.shot(c, path.join(shots, "r" + rep + "_start.png"));
        const code = await ev("(function(){var r=CoBoss.view._info&&CoBoss.view._info.room;return r?r.code:''})()");
        result.check("rep" + rep + " tạo phòng độ khó 3", /^\d{6}$/.test(String(code)), String(code));
        for (const B of bots.slice(0, 1)) await B.rpc("CoBossLeave", []);
        const ok = await joinReady(bots[0], code);
        await ev("(function(){CoBoss.view.request('CoBossSelect',[10010]);return 1})()"); await sleep(1500);
        console.log("  dbg afterSelect " + await ev("(function(){var v=CoBoss.view;return JSON.stringify({p:v._pending,m:v._msg})})()"));
        const ver = await ev("(function(){return CoBoss.view._info.room.version})()");
        await ev("(function(){CoBoss.view.request('CoBossReady',[1," + ver + "]);return 1})()"); await sleep(1500);
        const dbg = async (tag) => console.log("  dbg " + tag + " " + await ev("(function(){var v=CoBoss.view;return JSON.stringify({p:v._pending,m:v._msg,ml:v._msgLabel&&v._msgLabel.getString(),mem:v._info&&v._info.room&&v._info.room.members.map(function(m){return [m.pid,m.heroes.length,m.ready]})})})()"));
        await dbg("afterReady");
        const t2 = (await texts()).join("|");
        result.check("rep" + rep + " 2 người: nút 'CẦN ≥3 NGƯỜI'", ok && /CẦN ≥3 NGƯỜI/.test(t2) && !/BẮT ĐẦU/.test(t2), String((t2.match(/CẦN ≥\d NGƯỜI|BẮT ĐẦU/g) || []).join(",")));
        const battle = bots[0].rpc("CoBossBattle", [], 5000).then(() => true).catch(() => false);
        bots[0].msgs.length = 0;
        const clicked = await clk("CẦN ≥3 NGƯỜI");
        await sleep(1200);
        const msg = await ev("(function(){return CoBoss.view._msg||''})()");
        await dbg("afterClick");
        const t3 = (await texts()).join("|");
        result.check("rep" + rep + " bấm nút thật ⇒ KHÔNG gửi CoBossRank/lệnh nào", clicked && !(lastAct.cmds || []).length, JSON.stringify(lastAct.cmds || []));
        result.check("rep" + rep + " bấm nút ⇒ thông báo hiện, chưa có trận", /cần ít nhất 3 người/.test(String(msg)) && /cần ít nhất 3 người/.test(t3), String(msg));
        if (rep === 1) await lib.shot(c, path.join(shots, "r1_blocked_msg.png"));
        const gotB = bots[0].msgs.some((m) => m.func_name === "CoBossBattle");
        result.check("rep" + rep + " không có CoBossBattle", !gotB, String(clicked));
        // người thứ 3 vào ⇒ bắt đầu được
        const ok3 = await joinReady(bots[1], code);
        await sleep(1500);
        const t4 = (await texts()).join("|");
        result.check("rep" + rep + " 3 người: nút BẮT ĐẦU", ok3 && /BẮT ĐẦU/.test(t4) && !/CẦN ≥3/.test(t4), (t4.match(/CẦN ≥\d NGƯỜI|BẮT ĐẦU/g) || []).join(","));
        if (rep === 1) await lib.shot(c, path.join(shots, "r1_three_start.png"));
        bots[0].msgs.length = 0;
        await clk("BẮT ĐẦU");
        let got = false; for (let i = 0; i < 60 && !got; i += 1) { await sleep(250); got = bots[0].msgs.some((m) => m.func_name === "CoBossBattle"); }
        result.check("rep" + rep + " 3 người bấm BẮT ĐẦU ⇒ trận chạy", got);
        await bots[1].rpc("CoBossLeave", []); await bots[0].rpc("CoBossLeave", []);
        await sleep(1500);
        await ev("(function(){var b=CoBoss.lastBattle; if(b) CoBoss.finishBattle(b.battleId); return 1})()"); await sleep(2500);
        await ev("(function(){CoBoss.open();return 1})()"); await sleep(1500);
    }
    // Trang Thể lệ
    await ev("(function(){CoBoss.openRule();return 1})()"); await sleep(1200);
    const rt = (await texts()).join("\n");
    await lib.shot(c, path.join(shots, "rules.png"));
    const r1 = (rt.match(/1\. Mở từ cấp[^\n]*/) || [""])[0], r3 = (rt.match(/3\. Có [^\n]*/) || [""])[0];
    result.check("Thể lệ: không '{' hay '?', có 'tối thiểu … 1 / 2 / 3 / 3'", !/[{}]/.test(rt) && !/\?\?/.test(rt) && /1 \/ 2 \/ 3 \/ 3/.test(rt), (r1 + " || " + r3).slice(0, 200));
    result.summary();
    process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
