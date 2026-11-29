// J436 — Huyết Nguyệt LIÊN SERVER, click THẬT: bot ở server KHÁC lập phòng công khai; người chơi trên Chrome
// mở Hub → tab PHÒNG thấy phòng có nhãn "S<x>·" → bấm VÀO → ghế bot có nhãn server, nút mời là "MỜI LIÊN SV".
//   WEB_LIKE=1 bash work/tools/click/env.sh up 13 ; node work/tools/click/scenarios/j436_coboss_lsv_ui.js --slot 13 --shots <dir>
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const ROOT = path.join(__dirname, "../../..");
const WS = require(path.join(ROOT, "server/node_modules/ws"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const a = process.argv.slice(2); const si = a.indexOf("--slot"); const slot = si < 0 ? 13 : Number(a[si + 1]);
    const hi = a.indexOf("--shots"); const shots = path.resolve(hi < 0 ? "/tmp/j436/shots" : a[hi + 1]); fs.mkdirSync(shots, { recursive: true });
    const c = lib.cfg(slot);
    const fixture = require("../fixture");
    const accFile = path.join(shots, "acc.json");
    await fixture.build({ slot, out: accFile, lv: 70, gold: 1000000, guide: "done", heroes: [10760, 10010] });
    process.argv.push("--acc", accFile);
    const common = require("./common");
    await common.prepare({ name: "j436_coboss_lsv_ui", fixture: {} });
    const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
    let pass = 0, fail = 0;
    const ok = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); cond ? pass++ : fail++; };
    const mySid = Number(await ev("Number((gamePlayer && (gamePlayer.server_id || gamePlayer.serverId)) || (typeof Macro!=='undefined' && Macro.serverId) || 0)")) || Number(await lib.defaultServer(c));
    const botSid = mySid === 1 ? 2 : 1;
    // bot ở server khác: tài khoản riêng, đăng nhập WS vào botSid, lập phòng CÔNG KHAI mức 1
    const fx = await fixture.build({ slot, server: botSid, lv: 70, gold: 1000000, guide: "done", heroes: [11010], out: path.join(shots, "bot.json") });
    const ws = new WS("ws://127.0.0.1:" + c.mock + "/rpc"); const msgs = [];
    ws.on("message", (raw) => { try { msgs.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    await new Promise((r, j) => { ws.on("open", r); ws.on("error", j); });
    const rpc = async (n, p) => { ws.send(JSON.stringify({ func_name: n, params: p || [] })); const end = Date.now() + 8000; while (Date.now() < end) { const k = msgs.findIndex((x) => x.func_name === n); if (k >= 0) return msgs.splice(k, 1)[0]; await sleep(60); } return {}; };
    await rpc("Login", [fx.account_id, fx.session, botSid]);
    const cr = await rpc("CoBossCreate", [1, 1]);
    const code = cr.data && cr.data.room && cr.data.room.code;
    ok(!!code && Number(cr.data.room.sid) === botSid, "bot S" + botSid + " lập phòng công khai " + code + " (người chơi ở S" + mySid + ")");

    // mở Hub, sang tab PHÒNG bằng click thật
    await ev("CoBoss.open(),1"); await sleep(2500);
    const tab = (await lib.findNodes(c, "PHÒNG")).filter((n) => n.text === "PHÒNG")[0];
    if (tab) await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=" + tab.x + "&y=" + tab.y);
    await sleep(2000);
    const row = (await lib.findNodes(c, "#" + code))[0];
    ok(!!row && row.text.indexOf("S" + botSid + "·") >= 0, "tab PHÒNG thấy phòng server khác kèm nhãn S" + botSid + "· — " + (row ? row.text : "không thấy"));
    await lib.shot(c, shots + "/room_list.png");
    // bấm VÀO trên đúng dòng (nút cùng hàng y)
    const vao = (await lib.findNodes(c, "VÀO")).filter((n) => n.text === "VÀO" && row && Math.abs(n.y - row.y) < 12)[0];
    if (vao) await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=" + vao.x + "&y=" + vao.y);
    await sleep(2500);
    const st = JSON.parse(await ev("JSON.stringify({room:CoBoss.view&&CoBoss.view._info&&CoBoss.view._info.room&&CoBoss.view._info.room.code,lsv:CoBoss.view&&CoBoss.view._info&&CoBoss.view._info.rules&&CoBoss.view._info.rules.lsv})"));
    ok(String(st.room) === String(code), "bấm VÀO ⇒ đang ở phòng của server khác (" + st.room + ")");
    const labels = await common.labels(c);
    ok(labels.some((t) => t.indexOf("S" + botSid + "·") >= 0), "ghế của bot hiện nhãn S" + botSid + "·");
    ok(["MỜI BANG", "MỜI THẾ GIỚI", "MỜI LIÊN SV"].every((w) => labels.some((t) => t.indexOf(w) >= 0)), "đủ 3 nút mời: BANG · THẾ GIỚI · LIÊN SV (rules.lsv=" + st.lsv + ")");
    await lib.shot(c, shots + "/in_room.png");
    // bấm MỜI LIÊN SV ⇒ có dòng trong chat Liên SV mang mã phòng
    const inv = (await lib.findNodes(c, "MỜI LIÊN SV"))[0];
    if (inv) await lib.getJson("http://127.0.0.1:" + c.player + "/click?x=" + inv.x + "&y=" + inv.y);
    await sleep(1500);
    const h = await rpc("LsvChatHistory", []);
    ok(((h.data && h.data.chats) || []).some((r) => String(r.coboss_room) === String(code)), "bấm MỜI LIÊN SV ⇒ dòng Liên SV có mã phòng " + code);
    const errs = (await common.problems(c).catch(() => [])).filter((e) => !/^HTTP 404/.test(e));
    ok(!errs.length, "không lỗi JS " + JSON.stringify(errs).slice(0, 200));
    try { await rpc("CoBossLeave", []); ws.close(); } catch (e) { /* bỏ */ }
    console.log("KẾT QUẢ " + pass + " PASS / " + fail + " FAIL");
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("LỖI", e && e.stack || e); process.exit(2); });
