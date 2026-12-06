// J490 — BẤM THẬT trên web: lịch sử mùa (thẻ "MÙA N" trên màn Đấu Hạng → popup LỊCH SỬ MÙA) + thẻ đối thủ có "Mùa trước".
//   bash tools/click/env.sh up 7 && node tools/click/scenarios/j490_ranked_web.js --slot 7
// Dựng: 2 tài khoản mới cùng lực, mỗi người thắng 1–2 trận (MOCK_TEST "WIN"), lùi ranked.season_start ⇒ chốt mùa; cuối cùng trả tunable.
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "../../..");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const SLOT = Number(arg("slot", process.env.CLICK_SLOT || 7));
const SKIP_SER = process.argv.includes("--skip-series");
const MOCK = 30000 + 100 * SLOT, PLAYER = MOCK + 2, SCHEMA = "c" + SLOT;
const LOGF = path.join(ROOT, "tools/click/logs", String(SLOT), "mock.log");
const OUT = path.join(ROOT, "tools/reports/j490_web", new Date().toISOString().slice(5, 16).replace(/[-:T]/g, ""));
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
  else psql("INSERT INTO server_tunables(server_id,key,value,reason) VALUES(0,'" + key + "'," + Number(val) + ",'j490_web') ON CONFLICT(server_id,key) DO UPDATE SET value=" + Number(val));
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
  console.log("== j490_ranked_web slot " + SLOT + " · ảnh " + OUT);
  const tag = String(Date.now()).slice(-6);
  const oldStart = psql("SELECT value FROM server_tunables WHERE server_id=0 AND key='ranked.season_start'");
  let opp = null, mew = null;
  try {
    const me = fixture("rsw" + tag, ["--name", "Web" + tag.slice(-3), "--out", path.join(OUT, "acc.json")]);
    fixture("rso" + tag, ["--name", "Dt" + tag.slice(-3)]);
    mew = await ws("rsw" + tag); opp = await ws("rso" + tag);
    await mew.ask("RankedInfo", []); await opp.ask("RankedInfo", []);
    const winVs = async (s, wantPid) => { for (let k = 0; k < 8; k++) { const fs = ((await s.ask("RankedOpponents", [k ? 1 : 0])).data || {}).fighters || [];
      const f = wantPid ? fs.find((x) => Number(x.fighter_id) === wantPid) : fs[0]; if (!f) continue;
      const r = (await s.ask("RankedFight", [f.fighter_id, f.slot, "WIN"])).data || {}; if (r.isWin === 1) return r; } return null; };
    const r1 = await winVs(mew, opp.pid), r2 = await winVs(mew, 0), r3 = await winVs(opp, 0);
    check("0 dựng: người chơi thắng 2 trận (1 trận người thật), đối thủ thắng 1", !!(r1 && r2 && r3), JSON.stringify([!!r1, !!r2, !!r3]));
    const days = require(path.join(ROOT, "server/tunables")).DEFS["ranked.season_days"].def;
    const cur = Number(((await mew.ask("RankedInfo", [])).data || {}).season) || 1;   // slot dùng lại ⇒ có thể đã sang mùa sau
    let inf = null;
    for (let back = cur; back <= cur + 3 && !(inf && inf.season > cur && (inf.seasons || []).length); back++) {   // lùi thêm từng mùa tới khi chốt
      const d = new Date(Date.now() - (back * days + 1) * 86400000);
      await tune("ranked.season_start", d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate());
      for (let k = 0; k < 10; k++) { inf = (await mew.ask("RankedInfo", [])).data || {}; if (inf.season > cur && (inf.seasons || []).length) break; await sleep(500); }
    }
    const done = Number(((inf.seasons || [])[0] || {}).s) || cur;
    check("1 chốt mùa ⇒ server có dòng lịch sử", (inf.seasons || []).length === 1, JSON.stringify(inf.seasons));
    await opp.ask("RankedInfo", []);
    mew.close(); mew = null;
    execFileSync("node", [path.join(ROOT, "tools/click/open.js"), "--slot", String(SLOT), "--acc", path.join(OUT, "acc.json"), "--screen", "home"], { cwd: ROOT, stdio: "ignore" });
    const lg0 = await get("/log"), e0 = Number(lg0.listenerErrorCount) || 0;
    await ev("(Ranked.open(),1)");
    check("2 mở màn Đấu Hạng", !!(await waitText(/ĐẤU HẠNG NHẪN GIẢ/, 20000)));
    await sleep(2500);
    const chip = await waitText(new RegExp("^MÙA " + done + "$"), 8000);
    check("3 huy hiệu 'MÙA N' hiện cạnh huy hiệu bậc", !!chip, chip && chip[0].text);
    await shot("main_chip");
    if (chip) {
      await click(chip[0].x, chip[0].y - 25, 2000);   // chạm vào huy hiệu (nhãn nằm dưới huy hiệu)
      check("4 chạm ⇒ popup LỊCH SỬ MÙA", !!(await waitText(/LỊCH SỬ MÙA/, 6000)));
      check("5 dòng mùa có số liệu (Cao nhất / Thắng)", !!(await waitText(/^Cao nhất \d/, 4000)) && !!(await waitText(/^Thắng 2 · Thua 0/, 4000)));
      await shot("popup_seasons");
    }
    // thẻ đối thủ: đóng popup (✕) như người chơi rồi ghép trận ⇒ đối thủ (người thật cùng tầm) có "Mùa 1: …"
    await click(986, 74, 1500);
    let seenLast = null;
    for (let k = 0; k < 6 && !seenLast; k++) {
      if (k === 0) await clickText(/^ĐẤU HẠNG$/, 3000); else await clickText(/^TÌM ĐỐI THỦ KHÁC/, 3000);
      await waitText(/GHÉP TRẬN/, 8000);
      const nm = await find(/^Dt\d+$/), ln = await find(new RegExp("^Mùa " + done + ": "));
      if (nm.length && ln.length) seenLast = ln[0].text;
    }
    check("6 thẻ đối thủ người thật có dòng 'Mùa 1: …'", !!seenLast, seenLast);
    await shot("foe_card");
    const lg = await get("/log");
    check("7 không lỗi JS", Number(lg.listenerErrorCount) === 0 || Number(lg.listenerErrorCount) === e0, JSON.stringify(lg.listenerErrors).slice(0, 300));
    check("8 không toast lỗi", !(lg.toasts || []).some((t) => /lỗi|thất bại|không hợp lệ/i.test(t)), JSON.stringify(lg.toasts));
  } catch (e) {
    check("ngoại lệ: " + e.message, false, e.stack);
  } finally {
    try { if (oldStart === null) await tune("ranked.season_start", null); else await tune("ranked.season_start", oldStart); } catch (e) { /* bỏ */ }
    try { opp && opp.close(); mew && mew.close(); } catch (e) { /* bỏ */ }
    console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL · ảnh " + OUT);
    process.exit(fail ? 1 : 0);
  }
})();
