// J466 (web) — hộp đen mạng: người chơi báo "lỗi mạng http" mà không có log ⇒ client ghi lỗi HTTP / đứt WebSocket vào
// localStorage, gửi ClientDiag k:"net" sau lần đăng nhập kế; server ghi "[ws] đóng pid=…" cho socket người thật (có XFF).
//  A. đứt WS + lỗi HTTP thật ⇒ ghi vào localStorage (kèm lệnh cuối)
//  B. tải lại ⇒ tự đăng nhập ⇒ mock log có [diag] k:"net" đúng pid, localStorage được xoá
//  C. socket có x-forwarded-for đăng nhập rồi đóng ⇒ "[ws] đóng pid=… code=…"; socket nội bộ (bot) không ghi
//   bash work/tools/click/env.sh up 7 ; node work/tools/click/scenarios/j466_netbox.js --slot 7 --shots <dir>
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const WS = require(path.join(__dirname, "../../../server/node_modules/ws"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const { c, shots, acc } = await common.prepare({ name: "j466_netbox", fixture: { lv: 30 } });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    const mockLog = path.join(__dirname, "../logs/" + c.slot + "/mock.log");
    const logLen0 = fs.existsSync(mockLog) ? fs.statSync(mockLog).size : 0;
    const newLog = () => (fs.existsSync(mockLog) ? fs.readFileSync(mockLog, "utf8").slice(logLen0) : "");
    let fail = 0;
    const ok = (cond, name) => { console.log((cond ? "PASS " : "FAIL ") + name); if (!cond) fail++; };
    try {
        const pid0 = await ev("Number(Cache.currentPlayerId||0)");
        // A — lỗi HTTP thật (cổng đóng) + đứt WS thật
        await ev("(function(){cc.sys.localStorage.setItem('ndiag_j466','[]');window.__g=gateip;gateip='127.0.0.1:1';" +
            "Netty.shared().sendHttpRequest('signin',function(){},function(){},'x','y');return 1})()");
        await sleep(2500);
        await ev("(function(){gateip=window.__g;Netty.shared().sendPackage('GetHeros',[]);setTimeout(function(){Netty.shared()._socket&&Netty.shared()._socket.close(4001,'j466')},300);return 1})()");
        await sleep(2500);
        const box = JSON.parse(await ev("cc.sys.localStorage.getItem('ndiag_j466')") || "[]");
        const http = box.find((x) => x.e === "http"), cl = box.find((x) => x.e === "close");
        ok(http && http.api === "signin" && /network|0/.test(http.c), "lỗi HTTP được ghi " + JSON.stringify(http));
        ok(cl && cl.c === 4001 && cl.last, "đứt WS được ghi kèm mã + lệnh cuối " + JSON.stringify(cl));
        await lib.shot(c, shots + "/a_after_close.png");

        // B — tải lại ⇒ tự đăng nhập ⇒ gửi k:"net"
        await ev("(function(){try{sessionStorage.removeItem('j403_reload')}catch(e){};return WebMem.safeReload('test')})()");
        let got = null;
        for (let i = 0; i < 40 && !got; i++) { await sleep(1500); got = newLog().split("\n").find((l) => l.includes("[diag]") && l.includes('"k":"net"')); }
        ok(got && got.includes('"pid":' + pid0) && got.includes('"e":"close"') && got.includes('"e":"http"'), "server nhận k:\"net\" đúng pid " + pid0 + ": " + String(got).slice(0, 300));
        const left = await ev("cc.sys.localStorage.getItem('ndiag_j466')");
        ok(left === "[]", "hộp đen đã xoá sau khi gửi (" + left + ")");
        await lib.shot(c, shots + "/b_after_reload.png");

        // C — log đóng socket phía server: có XFF ⇒ ghi; không XFF (bot/nội bộ) ⇒ không ghi
        const s = await lib.postJson("http://127.0.0.1:" + c.mock + "/auth?api=signin", [acc.user, acc.pass]).catch(() => null);
        const sess = Array.isArray(s) ? s : (s && s.data) || null;
        for (const xff of ["203.0.113.7", null]) {
            const ws = new WS("ws://127.0.0.1:" + c.mock, xff ? { headers: { "x-forwarded-for": xff } } : {});
            await new Promise((r, j) => { ws.on("open", r); ws.on("error", j); });
            const done = new Promise((r) => ws.on("message", (m) => { if (String(m).includes('"Login"')) r(); }));
            ws.send(JSON.stringify({ func_name: "Login", params: [sess[0], sess[1], acc.server || 1] }));
            await Promise.race([done, sleep(5000)]);
            ws.close(1000, "j466");
            await sleep(800);
        }
        const closes = newLog().split("\n").filter((l) => l.includes("[ws] đóng"));
        ok(closes.some((l) => l.includes("ip=203.0.113.7") && l.includes("code=1000")), "server ghi [ws] đóng cho người thật: " + (closes[0] || "").slice(0, 200));
        ok(closes.filter((l) => l.includes("ip=")).length === closes.length && !closes.some((l) => /ip=undefined/.test(l)), "không ghi socket nội bộ (không XFF)");
    } catch (e) { console.log("FAIL exception " + (e && e.stack || e)); fail++; }
    console.log(fail ? "J466 FAIL " + fail : "J466 ALL PASS");
    process.exit(fail ? 1 : 0);
})();
