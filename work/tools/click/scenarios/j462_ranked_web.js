// J462 — BẤM THẬT trên web toàn bộ Đấu Hạng (thay cho bấm tay mỗi lần sửa/mở rộng/bảo trì).
//   bash tools/click/env.sh up 7
//   node tools/click/scenarios/j462_ranked_web.js --slot 7        (~8–12 phút: mỗi ván engine thật ~60–150 s)
//   node tools/click/scenarios/j462_ranked_web.js --slot 7 --skip-series   (chỉ Giải + nhật ký, ~4 phút)
// Ảnh từng bước: tools/reports/j462_web/<giờ>/NN_tên.jpg (xem ảnh khi có FAIL).
// Kiểm:
//  A. Mở màn Đấu Hạng, ghép trận, Cấm – Chọn (cấm 2), bấm VÀO TRẬN 2 LẦN LIỀN ⇒ server chỉ 1 lần vào ván (mã ván).
//  B. Loạt Bo3 (tunable ranked.bo3_tier=0 trên schema test): popup giữa loạt → NGHỈ CHÚT → ĐÁNH TIẾP quay lại đúng ván,
//     đánh tới hết loạt; RP trên popup = RP chốt trong nhật ký server [rank]; con thắng ván trước phải NGHỈ.
//  C. NHẬT KÝ: loạt đã chốt ⇒ không còn "chờ hết loạt"; XEM LẠI một ván (biên bản nén Z1) phát tới hết.
//  D. Giải Thứ 7 (RankedCupDev seed/play): sơ đồ, popup trận mình (không tự đoán), ✕ quay lại sơ đồ, dự đoán trận khác
//     (log cup-vote), đánh vòng 2, XEM LẠI 1 ván Giải.
//  E. Không lỗi JS (listenerErrors), không toast "lỗi", server audit sạch, RP = tổng delta các dòng chốt.
// Tạo tài khoản MỚI mỗi lần (5 người, cùng server) — không đụng dữ liệu cũ của slot. Cuối cùng trả tunable về mặc định.
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "../../..");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const SLOT = Number(arg("slot", process.env.CLICK_SLOT || 7));
const SKIP_SER = process.argv.includes("--skip-series");
const MOCK = 30000 + 100 * SLOT, PLAYER = MOCK + 2, SCHEMA = "c" + SLOT;
const LOGF = path.join(ROOT, "tools/click/logs", String(SLOT), "mock.log");
const OUT = path.join(ROOT, "tools/reports/j462_web", new Date().toISOString().slice(5, 16).replace(/[-:T]/g, ""));
fs.mkdirSync(OUT, { recursive: true });
const WSC = require(path.join(ROOT, "tools/ws_client"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0, shotN = 0;
const check = (name, ok, info) => { ok ? pass++ : fail++; console.log((ok ? "PASS  " : "FAIL  ") + name + (info ? " — " + String(info).slice(0, 300) : "")); return ok; };

// ---- trình duyệt (player.js của slot)
const get = async (p, q) => (await fetch("http://127.0.0.1:" + PLAYER + p + (q ? "?" + new URLSearchParams(q) : ""))).json();
const click = async (x, y, ms) => { await get("/click", { x, y }); await sleep(ms || 1500); };
const ev = async (js) => (await get("/eval", { js })).value;
const shot = async (name) => { const f = path.join(OUT, String(++shotN).padStart(2, "0") + "_" + name + ".jpg"); await get("/shot", { fmt: "jpeg", quality: 55, scale: 0.7, path: f }); return f; };
async function labels() { const r = await get("/ui", { q: "" }); return (r.nodes || []).filter((n) => n.text && n.w > 0); }
async function find(re) { return (await labels()).filter((n) => re.test(n.text)); }
async function waitText(re, ms) { const end = Date.now() + (ms || 15000); while (Date.now() < end) { const f = await find(re); if (f.length) return f; await sleep(1000); } return null; }
async function clickText(re, ms) { const f = await waitText(re, 8000); if (!f) return false; await click(f[0].x, f[0].y, ms); return true; }
// ô trận VÒNG 1/8 của sơ đồ Giải (luôn có trận của mình — vòng sau thì tuỳ engine thắng/thua). Vị trí phụ thuộc hạt giống
// (RP các tài khoản cũ trong schema) ⇒ tìm theo NHÃN TÊN, không toạ độ cứng. Dung sai x hẹp: màn dưới (BXH) cũng có nhãn tên.
async function cupBoxes(myName) {
  const qf = (await labels()).filter((n) => XY.cupR16X.some((x) => Math.abs(n.x - x) < 15) && /^(Web|Dt)\w+$/.test(n.text));
  const bl = [];   // gom 2 nhãn cùng cột, cách nhau < 45px = một ô trận
  qf.sort((a, b) => a.x - b.x || a.y - b.y).forEach((n) => { const b = bl.find((x) => Math.abs(x[0].x - n.x) < 30 && Math.abs(x[x.length - 1].y - n.y) < 45); if (b) b.push(n); else bl.push([n]); });
  const mineBox = bl.find((b) => b.some((n) => n.text === myName)), otherBox = bl.find((b) => b.length === 2 && !b.some((n) => n.text === myName));
  if (!mineBox || !otherBox) console.log("  (ô vòng 1/8: " + JSON.stringify(bl.map((b) => b.map((n) => n.text + "@" + Math.round(n.x) + "," + Math.round(n.y)))) + ")");
  return { mineBox, otherBox };
}
// toạ độ cố định (nút không có nhãn chữ / ô ninja) — màn 1136×640 của client web
const XY = { foeCard1: [243, 171], foeCard2: [343, 171], fight: [567, 576], resultArrow: [986, 500], draftBtn: [567, 454],
  rest: [457, 486], nextGame: [679, 486], cupR16X: [81, 981], cupClose: [986, 74], vote: [397, 476], cupBtn: [708, 209] };

// ---- nhật ký server [rank] của mock slot
const trace = () => fs.readFileSync(LOGF, "utf8").split("\n").filter((l) => l.includes("[rank] {")).map((l) => { try { return JSON.parse(l.slice(l.indexOf("[rank] {") + 7)); } catch (e) { return null; } }).filter(Boolean);
const LIB = require("../lib");
const psql = (sql) => { const r = LIB.dbSql(LIB.cfg(SLOT), sql); const row = Array.isArray(r) ? r[0] : null; return row ? Object.values(row)[0] : null; };
async function tune(key, val) {
  if (val === null) psql("DELETE FROM server_tunables WHERE key='" + key + "'");
  else psql("INSERT INTO server_tunables(server_id,key,value,reason) VALUES(0,'" + key + "'," + Number(val) + ",'j462_web') ON CONFLICT(server_id,key) DO UPDATE SET value=" + Number(val));
  psql("SELECT pg_notify('ninja_tunables@" + SCHEMA + "','x')"); await sleep(1500);
}
// ---- tài khoản
function fixture(user, extra) {
  const out = execFileSync("node", [path.join(ROOT, "tools/click/fixture.js"), "--slot", String(SLOT), "--user", user, "--pass", "pw_" + user, "--lv", "60", "--guide", "done",
    "--heroes", "10370,10170,10290,10120,10440,10630,10100,10400,10090,10070", "--hero-lv", "55"].concat(extra || []), { encoding: "utf8", cwd: ROOT });
  const j = JSON.parse(out.trim().split("\n").filter((l) => l.startsWith("{")).pop());
  return j;
}
async function ws(user) {
  const r = await (await fetch("http://127.0.0.1:" + MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([user, "pw_" + user]) })).json();
  const s = await WSC.connect(MOCK, { defaultTimeoutMs: 180000 });
  const L = await s.ask("Login", [Number(r[0]), r[1], 3]); await s.ask("PlayerInfo", []);
  s.pid = Number(L.data && L.data.player_id); return s;
}
async function waitFightEnd() { const f = await waitText(/^Dữ liệu$/, 240000); await sleep(800); return !!f; }

(async () => {
  console.log("== j462_ranked_web slot " + SLOT + " · ảnh " + OUT);
  const tag = String(Date.now()).slice(-6);
  let opp = null, me = null; const oppPids = [];
  try {
    // 0. dựng: 1 người chơi (trình duyệt) + 4 đối thủ thật, đăng ký BXH; Hạ Nhẫn cũng đánh Bo3
    me = fixture("rkw" + tag, ["--name", "Web" + tag.slice(-3), "--out", path.join(OUT, "acc.json")]);
    const opps = [];
    for (let i = 1; i <= 4; i++) { oppPids.push(Number(fixture("rko" + tag + i, ["--name", "Dt" + tag.slice(-3) + i]).character_id)); const s = await ws("rko" + tag + i); await s.ask("RankedInfo", []); opps.push(s); }
    opp = opps[0]; opps.slice(1).forEach((s) => s.close());
    await tune("ranked.bo3_tier", 0);
    execFileSync("node", [path.join(ROOT, "tools/click/open.js"), "--slot", String(SLOT), "--acc", path.join(OUT, "acc.json"), "--screen", "home"], { cwd: ROOT, stdio: "ignore" });
    await ev("(Ranked.open(),1)");
    check("A1 mở màn Đấu Hạng", !!(await waitText(/ĐẤU HẠNG NHẪN GIẢ/, 20000)));
    await shot("main");
    const myPid = Number(me.character_id);

    if (!SKIP_SER) {
      // A. ghép trận → Cấm – Chọn
      await clickText(/^ĐẤU HẠNG$/, 3000);
      check("A2 ghép trận", !!(await waitText(/GHÉP TRẬN/, 10000)));
      await click(...XY.draftBtn, 3000);
      check("A3 Cấm – Chọn mở loạt Bo3 ván 1", !!(await waitText(/LOẠT BO3 · VÁN 1/, 10000)));
      await click(...XY.foeCard1, 1000); await click(...XY.foeCard2, 1000);
      check("A4 cấm đủ 2", !!(await waitText(/\(2\/2\)/, 5000)));
      await shot("draft");
      const n0 = trace().filter((t) => t.ev === "start" && t.pid === myPid).length;
      await get("/click", { x: XY.fight[0], y: XY.fight[1] }); await sleep(150); await get("/click", { x: XY.fight[0], y: XY.fight[1] });
      await sleep(5000);
      const starts = trace().filter((t) => t.ev === "start" && t.pid === myPid);
      check("A5 bấm VÀO TRẬN 2 lần ⇒ server vào ván đúng 1 lần, trừ 1 lượt", starts.length - n0 === 1 && starts[starts.length - 1].charged === 1, JSON.stringify(starts.slice(n0)).slice(0, 200));
      const sid = starts[starts.length - 1].sid;
      // B. loạt
      check("B1 ván 1 chạy hết", await waitFightEnd()); await shot("g1_end");
      await click(...XY.resultArrow, 4000);
      check("B2 popup giữa loạt (VÁN 1)", !!(await waitText(/VÁN 1$/, 8000))); await shot("g1_popup");
      await click(...XY.rest, 2000);
      check("B3 nghỉ chút ⇒ nút ĐÁNH TIẾP trên màn chính", !!(await waitText(/^ĐÁNH TIẾP/, 8000)));
      await clickText(/^ĐÁNH TIẾP/, 3000);
      check("B4 đánh tiếp ⇒ đúng ván 2 của loạt", !!(await waitText(/LOẠT BO3 · VÁN 2 · /, 8000)));
      for (let g = 2; g <= 3; g++) {
        if (g === 3) { await click(...XY.nextGame, 3000); check("B5 ván 3 mở đúng", !!(await waitText(/LOẠT BO3 · VÁN 3 · 1–1/, 8000))); await shot("g3_draft"); }
        await click(...XY.foeCard1, 1000); await click(...XY.foeCard2, 1000); await click(...XY.fight, 5000);
        const st = trace().filter((t) => t.ev === "start" && t.sid === sid && t.g === g);
        // luật: ĐỘI THẮNG ván trước phải nghỉ (fearless) ⇒ mình thắng ván g−1 thì lock có ninja, thua thì lock rỗng
        const prevWin = !!(trace().find((t) => t.ev === "game" && t.sid === sid && t.g === g - 1) || {}).win;
        check("B6 ván " + g + " vào, không trừ lượt" + (g === 3 ? ", nghỉ đúng luật (thắng ván trước ⇒ có ninja nghỉ)" : ""),
          st.length === 1 && st[0].charged === 0 && (g < 3 || ((st[0].lock || []).length > 0) === prevWin), JSON.stringify({ prevWin, lock: st[0] && st[0].lock }));
        await waitFightEnd(); await click(...XY.resultArrow, 4000);
        if (trace().some((t) => t.ev === "settle" && t.sid === sid)) break;
      }
      const se = trace().filter((t) => t.ev === "settle" && t.sid === sid)[0];
      check("B7 loạt chốt trong nhật ký server", !!se, se && JSON.stringify({ w: se.w, l: se.l, d: se.d }));
      await shot("series_end");
      if (se) {
        const want = (se.d >= 0 ? "+" : "") + se.d + " RP";
        const shown = await waitText(se.d === 0 ? /^0 RP|\+0 RP/ : new RegExp("^\\" + want.replace("+", "+?") + "$"), 6000);
        check("B8 RP trên popup = RP chốt server (" + want + ")", !!shown);
      }
      await clickText(/^TIẾP TỤC$/, 2000);
      // C. nhật ký + xem lại
      await clickText(/^NHẬT KÝ$/, 3000);
      await shot("history");
      check("C1 loạt đã chốt ⇒ không còn 'chờ hết loạt'", !(await find(/chờ hết loạt/)).length);
      check("C2 dòng ván giữa loạt ghi 'RP ở dòng loạt'", (await find(/RP ở dòng loạt/)).length >= 1);
      const xs = (await find(/^XEM LẠI$/)).sort((a, b) => a.y - b.y);
      if (check("C3 có nút XEM LẠI", xs.length >= 2)) {
        await click(xs[1].x, xs[1].y, 6000); await shot("replay");
        check("C4 xem lại ván (biên bản nén) phát tới hết", await waitFightEnd());
        await click(...XY.resultArrow, 4000);
        check("C5 xem xong quay về màn Đấu Hạng", !!(await waitText(/ĐẤU HẠNG NHẪN GIẢ/, 10000)));
      }
    }
    // D. Giải Thứ 7
    const dev = async (a, b) => { const r = await opp.ask("RankedCupDev", b === undefined ? [a] : [a, b]); return r.error ? { err: r.error } : r.data; };
    const sd = await dev("seed", { min: 2, prefer: [myPid].concat(oppPids) });   // schema slot dồn tài khoản các lần chạy trước ⇒ ép mình + đối thủ vào hạt giống
    check("D1 chốt hạt giống Giải", sd && !sd.cancel && (sd.seeds || []).includes(myPid), JSON.stringify(sd).slice(0, 120));
    await ev("(Ranked.view&&Ranked.view.closePopup&&Ranked.view.closePopup(),Ranked.open(),1)"); await waitText(/ĐẤU HẠNG NHẪN GIẢ/, 15000);
    await click(...XY.cupBtn, 3000);
    check("D2 mở sơ đồ Giải", !!(await waitText(/GIẢI ĐẤU HẠNG · THỨ 7/, 8000))); await shot("cup");
    let { mineBox, otherBox } = await cupBoxes("Web" + tag.slice(-3));
    if (mineBox) await click(mineBox[0].x, mineBox[0].y, 2500);
    check("D3 popup trận của mình: không được tự đoán", !!(await waitText(/không được tự đoán/, 6000))); await shot("cup_mine");
    await click(...XY.cupClose, 2000);
    check("D4 ✕ popup ⇒ quay lại sơ đồ Giải (không văng ra màn chính)", !!(await waitText(/GIẢI ĐẤU HẠNG · THỨ 7/, 4000)));
    if (otherBox) await click(otherBox[0].x, otherBox[0].y, 2500);
    const hasVote = await waitText(/^ĐOÁN /, 5000);
    if (check("D5 trận người khác có nút ĐOÁN", !!hasVote)) {
      const v0 = trace().filter((t) => t.ev === "cup-vote" && t.pid === myPid).length;
      await click(...XY.vote, 2500); await shot("cup_vote");
      check("D6 dự đoán ghi log cup-vote", trace().filter((t) => t.ev === "cup-vote" && t.pid === myPid).length === v0 + 1);
      check("D7 popup hiện 'Bạn đã đoán'", (await find(/Bạn đã đoán/)).length === 1);
    }
    await click(...XY.cupClose, 1500);
    await dev("play", 1);   // đánh vòng 1/8 ⇒ trận của mình có biên bản
    await ev("(Ranked.view.showCup(),1)"); await sleep(3000);
    ({ mineBox, otherBox } = await cupBoxes("Web" + tag.slice(-3)));
    if (mineBox) await click(mineBox[0].x, mineBox[0].y, 2500);
    const cx = (await find(/^XEM LẠI$/)).sort((a, b) => a.x - b.x);
    if (check("D8 trận Giải đã đánh có XEM LẠI từng ván", cx.length >= 2, (await find(/^Ván \d/)).map((n) => n.text).join(" · "))) {
      await click(cx[0].x, cx[0].y, 6000); await shot("cup_replay");
      check("D9 xem lại ván Giải phát tới hết", await waitFightEnd());
      await click(...XY.resultArrow, 4000);
      check("D10 xem xong quay về màn Đấu Hạng", !!(await waitText(/ĐẤU HẠNG NHẪN GIẢ/, 10000)));
    }
    let preErr = { n: 0, e: [] };
    // F. THƯ MÙA thật (bảng quà hiện hành: mùa Truyền Thuyết + top 1 + vô địch Giải) — qua RW.splitMail như payout:
    //    ví $ + khung động KHÔNG nằm trong thư (MailReward.js đọc Config.item[id] ⇒ khung làm lỗi màn thư). Mở thư → Nhận → đối chiếu túi.
    {
      const C = LIB.cfg(SLOT);
      const out = execFileSync("node", ["-e", `
        const RW=require("./ranked_rewards"), M=require("./mail_store");
        (async()=>{ await RW.load(true);
          const all=RW.season(5).concat(RW.top()[0].reward).concat(RW.prize().champ).map(r=>({type:r[0],item_id:r[1],amount:r[2]}));
          const sp=RW.splitMail(all);
          const id=await M.sendSystem(${myPid},{message_type:3,box_id:0,attachments:sp.items,send_name:"Đấu Hạng",params:{kind:"ranked_webtest_"+Date.now(),intro:"Kiểm thư mùa: "+require("./ranked").dynText(sp.dyn)},title:"",body:"",source:"ranked_test"});
          console.log(JSON.stringify({id,items:sp.items,dyn:sp.dyn,cents:sp.cents})); process.exit(0); })().catch(e=>{console.error(e.message);process.exit(1)})`],
        { cwd: path.join(ROOT, "server"), env: Object.assign({}, process.env, { PGDATABASE: C.db, PGOPTIONS: "-c search_path=" + C.schema + ",public" }) }).toString().trim().split("\n").pop();
      const ml = JSON.parse(out);
      // thư gửi từ tiến trình khác ⇒ báo mock như admin gửi thư (NOTIFY mail_new ⇒ nạp lại hòm thư + đẩy MessageInfo)
      await LIB.dbSql(C, "SELECT pg_notify('ninja_admin@" + C.schema + "', '" + JSON.stringify({ type: "mail_new", character_id: myPid }) + "')"); await sleep(1500);
      check("F1 thư mùa không chứa ví $ / khung động", ml.items.every((a) => a.type !== 99 && !(a.type === 1 && a.item_id >= 901 && a.item_id <= 999)) && ml.dyn.length > 0, JSON.stringify(ml).slice(0, 200));
      const want = {}; ml.items.filter((a) => a.type === 1).forEach((a) => { want[a.item_id] = (want[a.item_id] || 0) + a.amount; });
      const have = async () => { const r = await LIB.dbSql(C, "select item_id, amount from character_items where character_id=" + myPid + " and item_id in (" + Object.keys(want).join(",") + ")"); const o = {}; (r || []).forEach((x) => { o[x.item_id] = Number(x.amount); }); return o; };
      const before = await have();
      { const p = await get("/log"); preErr = { n: Number(p.listenerErrorCount) || 0, e: p.listenerErrors }; }   // lỗi A–D trước khi nạp lại trang
      execFileSync("node", [path.join(ROOT, "tools/click/open.js"), "--slot", String(SLOT), "--acc", path.join(OUT, "acc.json"), "--screen", "home"], { cwd: ROOT, stdio: "ignore" });
      const lg0 = await get("/log"), e0 = Number(lg0.listenerErrorCount) || 0, t0 = (lg0.toasts || []).length;   // mốc SAU open.js (nạp lại trang ⇒ log về 0); không xoá log
      await clickText(/^Thư$/, 3000);
      const sender = await waitText(/^Đấu Hạng$/, 8000);   // "Người gửi:" và tên là 2 nhãn riêng; dòng thư là nút rộng ⇒ bấm phía trái tên
      if (sender) await click(sender[0].x - 80, sender[0].y, 2500);
      check("F2 mở thư mùa: đủ icon quà + lời thư", !!(await waitText(/Kiểm thư mùa/, 6000)) && !!(await waitText(/^Nhận$/, 3000))); await shot("season_mail");
      await clickText(/^Nhận$/, 3000);
      const lg = await get("/log");
      check("F3 nhận thư: 'Nhận thành công', không lỗi JS mới", (lg.toasts || []).slice(t0).some((t) => /Nhận thành công/.test(t)) && Number(lg.listenerErrorCount) === e0, JSON.stringify({ t: (lg.toasts || []).slice(t0), e: lg.listenerErrors }).slice(0, 200));
      await sleep(2500);
      const after = await have();
      check("F4 túi tăng đúng số trong thư", Object.keys(want).every((k) => (after[k] || 0) - (before[k] || 0) === want[k]), JSON.stringify({ want, before, after }));
    }
    // E. sạch lỗi + sổ RP
    const lg = await get("/log");
    check("E1 không lỗi JS trên client (cả trước lúc nạp lại trang ở F)", preErr.n + Number(lg.listenerErrorCount) === 0, JSON.stringify([preErr.e, lg.listenerErrors]).slice(0, 300));
    check("E2 không toast lỗi", !(lg.toasts || []).some((t) => /lỗi|thất bại|không hợp lệ/i.test(t)), JSON.stringify(lg.toasts));
    const au = await dev("audit");
    check("E3 server audit sạch (loạt/lượt/RP)", au && Array.isArray(au.bad) && au.bad.length === 0, JSON.stringify(au).slice(0, 300));
    await sleep(2000);
    const rp = Number(psql("SELECT data->>'rp' FROM ranked_entries WHERE pid=" + myPid)) || 0;
    const sum = trace().filter((t) => t.ev === "settle" && t.pid === myPid).reduce((a, t) => a + Number(t.d || 0), 0)
      + trace().filter((t) => t.ev === "settle" && t.def && t.def.pid === myPid).reduce((a, t) => a + Number(t.def.d || 0), 0);
    check("E4 RP người chơi = tổng delta trong nhật ký (" + rp + ")", rp === Math.max(0, sum), "tổng " + sum);
  } catch (e) {
    check("ngoại lệ: " + e.message, false, e.stack);
  } finally {
    try { await tune("ranked.bo3_tier", null); } catch (e) { /* bỏ */ }
    try { opp && opp.close(); } catch (e) { /* bỏ */ }
    console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL · ảnh " + OUT);
    process.exit(fail ? 1 : 0);
  }
})();
